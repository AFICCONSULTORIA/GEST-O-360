import React from 'react';
import {
  Download,
  Edit3,
  Eye,
  Lock,
  MoveRight,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import { DriveFileRecord } from '../../../lib/api/driveFiles';
import {
  AuditLogEntry,
  deriveShortExt,
  FileExtendedMeta,
  SidebarFilter,
} from '../lib/arquivoMunicipalMeta';

interface EnrichedFile {
  file: DriveFileRecord;
  meta: FileExtendedMeta;
}

interface ArquivoDetailsPanelProps {
  activeSel: EnrichedFile | null;
  userName: string;
  sidebarFilter: SidebarFilter;
  drivePathLabel: string;
  selectedFileLogs: AuditLogEntry[];
  onToggleStar: (file: DriveFileRecord) => void;
  onRestoreFromTrash: (file: DriveFileRecord) => void;
  canDeleteFiles?: boolean;
  onDeleteFile: (file: DriveFileRecord) => void;
  onOpenPreview: (file: DriveFileRecord) => void;
  onDownload: (file: DriveFileRecord) => void;
  onRequestRelease: (file: DriveFileRecord) => void;
  onOpenEdit: (file: DriveFileRecord) => void;
  onOpenMetaEdit: (file: DriveFileRecord) => void;
  onMoveFile: (file: DriveFileRecord) => void;
  onOpenAudit: () => void;
}

export const ArquivoDetailsPanel: React.FC<ArquivoDetailsPanelProps> = ({
  activeSel,
  userName,
  sidebarFilter,
  drivePathLabel,
  selectedFileLogs,
  onToggleStar,
  onRestoreFromTrash,
  canDeleteFiles = false,
  onDeleteFile,
  onOpenPreview,
  onDownload,
  onRequestRelease,
  onOpenEdit,
  onOpenMetaEdit,
  onMoveFile,
  onOpenAudit,
}) => {
  return (
    <aside
      aria-label="Detalhes do arquivo"
      className="flex-[1_1_320px] max-w-full lg:max-w-[370px] w-full bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl shadow-xs p-5 flex flex-col gap-4"
    >
      {!activeSel ? (
        <div className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
          Selecione um documento para visualizar detalhes, controle de edição e histórico.
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[10px] font-black px-2.5 py-1 rounded-lg text-white tracking-wide"
                style={{ backgroundColor: deriveShortExt(activeSel.file.file_name, activeSel.file.mime_type).bg }}
              >
                {deriveShortExt(activeSel.file.file_name, activeSel.file.mime_type).label}
              </span>
              <button
                type="button"
                onClick={() => onToggleStar(activeSel.file)}
                className="p-2 rounded-xl hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                title={activeSel.file.is_starred ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
              >
                <Star
                  size={16}
                  className={
                    activeSel.file.is_starred
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-neutral-400 dark:text-neutral-500'
                  }
                />
              </button>
            </div>
            <h2 className="m-0 text-base font-black leading-snug text-neutral-900 dark:text-white break-words">
              {activeSel.file.file_name}
            </h2>
            <span className="font-mono text-xs font-semibold text-neutral-500 dark:text-neutral-400">
              {activeSel.meta.protocol} · v{activeSel.meta.version}
            </span>
          </div>

          {activeSel.meta.lockedBy && (
            <div className="flex gap-2.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 rounded-xl p-3 text-xs leading-relaxed">
              <Lock size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Bloqueado para edição</strong> por {activeSel.meta.lockedBy} desde{' '}
                {activeSel.meta.lockedAt || 'agora'}. Você pode abrir em modo leitura ou pedir a liberação.
              </span>
            </div>
          )}

          {sidebarFilter === 'trash' ? (
            <div className="grid grid-cols-2 gap-2">
              {(() => {
                const deletedTs = activeSel.file.deleted_at ? new Date(activeSel.file.deleted_at).getTime() : NaN;
                const daysLeft = Number.isNaN(deletedTs)
                  ? 30
                  : Math.max(0, Math.ceil((deletedTs + 30 * 24 * 60 * 60 * 1000 - Date.now()) / (24 * 60 * 60 * 1000)));
                return (
                  <div className="col-span-2 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60 px-3 py-2 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    {daysLeft > 0
                      ? `Exclusão automática definitiva em ${daysLeft} ${daysLeft === 1 ? 'dia' : 'dias'}.`
                      : 'Prazo de 30 dias encerrado — será removido automaticamente.'}
                  </div>
                );
              })()}
              <button
                type="button"
                onClick={() => onRestoreFromTrash(activeSel.file)}
                className="col-span-2 h-10 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <RotateCcw size={14} />
                <span>Restaurar arquivo</span>
              </button>
              {canDeleteFiles && (
                <button
                  type="button"
                  onClick={() => onDeleteFile(activeSel.file)}
                  className="col-span-2 h-10 border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Excluir definitivamente</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onOpenPreview(activeSel.file)}
                  className="h-10 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 rounded-xl text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Eye size={14} />
                  <span>Visualizar</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDownload(activeSel.file)}
                  className="h-10 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-700 rounded-xl text-xs font-bold text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download size={14} />
                  <span>Baixar</span>
                </button>
                {activeSel.meta.lockedBy && activeSel.meta.lockedBy !== userName ? (
                  <button
                    type="button"
                    onClick={() => onRequestRelease(activeSel.file)}
                    className="col-span-2 h-10 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold flex items-center justify-center cursor-pointer shadow-xs"
                  >
                    {canDeleteFiles ? 'Liberar bloqueio (Admin)' : 'Solicitar liberação da edição'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenEdit(activeSel.file)}
                    className="col-span-2 h-10 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold flex items-center justify-center cursor-pointer shadow-xs"
                  >
                    {activeSel.meta.status === 'Assinado'
                      ? 'Criar nova versão a partir desta'
                      : 'Editar (bloqueia para outros)'}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => onOpenMetaEdit(activeSel.file)}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 size={13} />
                  <span>Metadados</span>
                </button>
                <button
                  type="button"
                  onClick={() => onMoveFile(activeSel.file)}
                  className="text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:text-blue-600 dark:hover:text-blue-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <MoveRight size={13} />
                  <span>Mover</span>
                </button>
                {canDeleteFiles && (
                  <button
                    type="button"
                    onClick={() => onDeleteFile(activeSel.file)}
                    className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    <span>Lixeira</span>
                  </button>
                )}
              </div>
            </>
          )}

          <dl className="m-0 grid grid-cols-[115px_minmax(0,1fr)] gap-x-3 gap-y-2 text-xs bg-neutral-50 dark:bg-neutral-800/50 rounded-xl p-3.5 border border-neutral-100 dark:border-neutral-800">
            <dt className="text-neutral-500 dark:text-neutral-400 font-medium">Responsável</dt>
            <dd className="m-0 font-bold text-neutral-800 dark:text-neutral-100 truncate">
              {activeSel.file.uploaded_by_name || 'Servidor'}
            </dd>
            <dt className="text-neutral-500 dark:text-neutral-400 font-medium">Tipo documental</dt>
            <dd className="m-0 font-medium text-neutral-700 dark:text-neutral-200">{activeSel.meta.doctype}</dd>
            <dt className="text-neutral-500 dark:text-neutral-400 font-medium">Nível de acesso</dt>
            <dd className="m-0 font-medium text-neutral-700 dark:text-neutral-200">{activeSel.meta.access}</dd>
            <dt className="text-neutral-500 dark:text-neutral-400 font-medium">Prazo de guarda</dt>
            <dd className="m-0 font-medium text-neutral-700 dark:text-neutral-200">{activeSel.meta.retention}</dd>
            <dt className="text-neutral-500 dark:text-neutral-400 font-medium">Pasta no Drive</dt>
            <dd className="m-0 font-mono text-[11px] text-neutral-600 dark:text-neutral-300 break-words">
              {drivePathLabel}
            </dd>
          </dl>

          <div className="flex flex-col gap-2.5 border-t border-neutral-100 dark:border-neutral-800 pt-3.5">
            <div className="flex justify-between items-baseline">
              <h3 className="m-0 text-xs font-black uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Atividade recente
              </h3>
              <button
                type="button"
                onClick={onOpenAudit}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Ver log completo
              </button>
            </div>

            {selectedFileLogs.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 m-0">
                Nenhuma ação recente registrada para este arquivo nesta sessão.
              </p>
            ) : (
              selectedFileLogs.slice(0, 3).map((act) => (
                <div key={act.id} className="grid grid-cols-[8px_minmax(0,1fr)] gap-2.5 text-xs leading-snug">
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full mt-1.5"
                    style={{
                      backgroundColor:
                        act.action === 'Bloqueou'
                          ? '#D97706'
                          : act.action === 'Criou'
                          ? '#10B981'
                          : act.action === 'Editou'
                          ? '#2563EB'
                          : '#94A3B8',
                    }}
                  />
                  <span className="text-neutral-700 dark:text-neutral-200">
                    <strong className="font-bold text-neutral-900 dark:text-white">{act.who}</strong> {act.detail}
                    <br />
                    <span className="text-neutral-400 dark:text-neutral-500 text-[11px]">{act.when}</span>
                  </span>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </aside>
  );
};
