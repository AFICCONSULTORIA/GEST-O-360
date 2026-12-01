import React from 'react';
import { AlertTriangle, Database, Sparkles } from 'lucide-react';
import type { DriveStatus } from '../hooks/useDriveData';

/** Alertas de diagnóstico (OAuth pendente, tabelas/migrações ausentes). */
export const DriveAlerts: React.FC<{ status: DriveStatus }> = ({ status }) => (
  <>
    {!status.isConfigured && (
      <div role="alert" className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 flex items-start gap-3">
        <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <p className="font-black">Configuração OAuth pendente no servidor (Vercel)</p>
          <p>{status.configMessage || 'Defina GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET e GOOGLE_DRIVE_REFRESH_TOKEN na Vercel.'}</p>
        </div>
      </div>
    )}

    {status.isConfigured && (status.dbTableMissing || status.dbError) && (
      <div role="alert" className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/80 flex items-start gap-3">
        <Database size={18} className="text-rose-600 shrink-0 mt-0.5" />
        <div className="text-xs text-rose-900 dark:text-rose-200 space-y-1">
          <p className="font-black">
            {status.dbTableMissing ? 'Tabela do Banco de Arquivos não encontrada' : 'Aviso ao consultar Supabase'}
          </p>
          <p>{status.dbError}</p>
        </div>
      </div>
    )}

    {status.isConfigured && !status.dbTableMissing && status.foldersTableMissing && (
      <div className="p-3.5 rounded-2xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/80 flex items-center gap-2 text-xs text-blue-900 dark:text-blue-200">
        <Sparkles size={15} className="text-blue-600 shrink-0" />
        <span>
          Para ativar <strong>pastas, subpastas, favoritos e tags</strong>, execute as migrações{' '}
          <code className="font-mono bg-white/80 dark:bg-neutral-900 px-1.5 py-0.5 rounded-md text-[11px]">20261127010000</code> e{' '}
          <code className="font-mono bg-white/80 dark:bg-neutral-900 px-1.5 py-0.5 rounded-md text-[11px]">20261201010000</code> no Supabase.
        </span>
      </div>
    )}
  </>
);
