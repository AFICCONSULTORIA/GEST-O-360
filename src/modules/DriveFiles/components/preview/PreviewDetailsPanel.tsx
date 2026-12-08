import React from 'react';
import { Folder, FolderInput, Pencil, Star, Tag, Trash2, User, Calendar, HardDrive } from 'lucide-react';
import type { DriveFileRecord } from '../../../../lib/api/driveFiles';
import { formatBytes } from '../../lib/fileTypes';

interface PreviewDetailsPanelProps {
  file: DriveFileRecord;
  folderPath: string;
  onRename: () => void;
  onMove: () => void;
  onToggleStar: () => void;
  canDelete?: boolean;
  onDelete: () => void;
}

const Row: React.FC<{ icon: React.ReactNode; label: string; children: React.ReactNode }> = ({ icon, label, children }) => (
  <div className="flex items-start gap-2.5">
    <span className="mt-0.5 text-neutral-400 shrink-0">{icon}</span>
    <div className="min-w-0">
      <dt className="text-[10px] font-black uppercase tracking-wider text-neutral-400">{label}</dt>
      <dd className="text-xs font-semibold text-neutral-800 dark:text-neutral-100 break-words">{children}</dd>
    </div>
  </div>
);

/** Painel lateral com detalhes e ações do arquivo pré-visualizado. */
export const PreviewDetailsPanel: React.FC<PreviewDetailsPanelProps> = ({ file, folderPath, onRename, onMove, onToggleStar, canDelete = false, onDelete }) => {
  const tags = Array.isArray(file.tags) ? file.tags : [];
  const action =
    'w-full px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200';
  return (
    <aside aria-label="Detalhes do arquivo" className="w-full sm:w-72 shrink-0 border-t sm:border-t-0 sm:border-l border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 space-y-4 overflow-y-auto">
      <dl className="space-y-3">
        <Row icon={<Folder size={14} />} label="Pasta">{folderPath}</Row>
        <Row icon={<HardDrive size={14} />} label="Tamanho">{formatBytes(file.size_bytes)}</Row>
        <Row icon={<User size={14} />} label="Enviado por">{file.uploaded_by_name}</Row>
        <Row icon={<Calendar size={14} />} label="Data">{new Date(file.created_at).toLocaleString('pt-BR')}</Row>
        <Row icon={<Tag size={14} />} label="Etiquetas">
          {tags.length > 0 ? (
            <span className="flex flex-wrap gap-1">
              {tags.map((t) => (
                <span key={t} className="px-1.5 py-0.5 rounded-md bg-neutral-100 dark:bg-neutral-800 text-[10px] font-bold">
                  #{t}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-neutral-400">Nenhuma</span>
          )}
        </Row>
        <Row icon={<Pencil size={14} />} label="Descrição">
          {file.description || <span className="text-neutral-400">Sem descrição</span>}
        </Row>
      </dl>
      <div className="space-y-1.5 pt-3 border-t border-neutral-100 dark:border-neutral-800">
        <button type="button" onClick={onRename} className={action}>
          <Pencil size={14} /> Renomear / editar detalhes
        </button>
        <button type="button" onClick={onMove} className={action}>
          <FolderInput size={14} /> Mover para…
        </button>
        <button type="button" onClick={onToggleStar} className={action} aria-pressed={Boolean(file.is_starred)}>
          <Star size={14} className={file.is_starred ? 'text-amber-400 fill-amber-400' : ''} />
          {file.is_starred ? 'Remover dos favoritos' : 'Favoritar'}
        </button>
        {canDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="w-full px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400"
          >
            <Trash2 size={14} /> Excluir
          </button>
        )}
      </div>
    </aside>
  );
};
