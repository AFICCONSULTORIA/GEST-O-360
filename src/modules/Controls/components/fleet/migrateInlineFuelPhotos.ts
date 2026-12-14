import { supabase } from '../../../../lib/supabase';
import { uploadOptimizedImageToStorage } from '../../../../lib/imageUpload';

/**
 * Migra fotos de bomba/odômetro gravadas como Base64 em `fuel_supply_orders`
 * (fallback antigo quando o upload do posto falhava) para o Storage, deixando
 * apenas a URL pública na ordem. Isso reduz drasticamente o peso de cada consulta
 * de ordens do módulo de Frotas.
 *
 * Roda em segundo plano, em lotes pequenos, e nunca apaga a foto se o envio falhar.
 */

const PHOTO_COLUMNS = [
  { column: 'pump_photo_url', folder: 'pumps' },
  { column: 'odometer_photo_url', folder: 'odometers' },
] as const;

const BATCH_SIZE = 5;
const MAX_PER_SESSION = 120;

const runningInstitutions = new Set<string>();

async function dataUrlToFile(dataUrl: string, baseName: string): Promise<File> {
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type.split('/')[1] || 'jpg';
  return new File([blob], `${baseName}.${ext}`, { type: blob.type || 'image/jpeg' });
}

/** Retorna quantas fotos foram migradas nesta execução. */
export async function migrateInlineFuelPhotosToStorage(institutionId: string): Promise<number> {
  if (!institutionId || runningInstitutions.has(institutionId)) return 0;
  runningInstitutions.add(institutionId);
  let migrated = 0;
  let attempts = 0;

  try {
    for (const { column, folder } of PHOTO_COLUMNS) {
      const failedIds = new Set<string>();
      while (attempts < MAX_PER_SESSION) {
        let query = supabase
          .from('fuel_supply_orders')
          .select(`id, ${column}`)
          .eq('institution_id', institutionId)
          .like(column, 'data:image/%')
          .limit(BATCH_SIZE);
        if (failedIds.size > 0) query = query.not('id', 'in', `(${[...failedIds].join(',')})`);

        const { data, error } = await query;
        if (error) {
          console.warn('[FleetPhotos] Falha ao listar fotos Base64 para migração:', error);
          return migrated;
        }
        const rows = (data || []) as unknown as Array<Record<string, string>>;
        if (rows.length === 0) break;

        for (const row of rows) {
          attempts += 1;
          const dataUrl = row[column];
          try {
            const file = await dataUrlToFile(dataUrl, `${folder}_${row.id}`);
            const publicUrl = await uploadOptimizedImageToStorage(file, {
              buckets: ['fleet-fuel-receipts'],
              folder,
              maxDimension: 960,
              quality: 0.68,
              preferWebp: true,
            });
            // Só substitui se a coluna ainda estiver em Base64 (não sobrescreve foto trocada nesse meio-tempo)
            const { data: updated, error: updErr } = await supabase
              .from('fuel_supply_orders')
              .update({ [column]: publicUrl })
              .eq('id', row.id)
              .like(column, 'data:image/%')
              .select('id');
            if (updErr) throw updErr;
            // RLS pode bloquear o UPDATE sem erro (0 linhas): trata como falha para não repetir o envio
            if (!updated || updated.length === 0) throw new Error('ordem não atualizada (sem permissão ou já alterada)');
            migrated += 1;
          } catch (err) {
            failedIds.add(row.id);
            console.warn(`[FleetPhotos] Não foi possível migrar ${column} da ordem ${row.id}; mantida em Base64.`, err);
          }
        }
      }
    }
  } finally {
    runningInstitutions.delete(institutionId);
  }

  return migrated;
}
