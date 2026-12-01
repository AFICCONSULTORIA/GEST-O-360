import React from 'react';
import { Download, ExternalLink } from 'lucide-react';
import type { DriveFileRecord } from '../../../../lib/api/driveFiles';
import { formatBytes } from '../../lib/fileTypes';
import { getExtension } from '../../lib/previewKinds';
import { DriveFileIcon } from '../DriveFileIcon';

/** Card para formatos sem pré-visualização: ícone, metadados e ações. */
export const GenericPreviewer: React.FC<{ file: DriveFileRecord; reason: string; onDownload: () => void }> = ({
  file,
  reason,
  onDownload
}) => (
  <div className="m-auto text-center space-y-3 max-w-md p-6">
    <div className="w-16 h-16 mx-auto rounded-2xl bg-white dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 flex items-center justify-center">
      <DriveFileIcon mime={file.mime_type} name={file.file_name} size={28} />
    </div>
    <div>
      <p className="text-sm font-black text-neutral-800 dark:text-neutral-100 break-words">{file.file_name}</p>
      <p className="text-[11px] font-semibold text-neutral-500 mt-1">
        {(getExtension(file.file_name) || 'arquivo').toUpperCase()} • {formatBytes(file.size_bytes)}
      </p>
    </div>
    <p className="text-xs text-neutral-500">{reason}</p>
    <div className="flex items-center justify-center gap-2 pt-1">
      <button
        type="button"
        onClick={onDownload}
        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
      >
        <Download size={14} /> Baixar
      </button>
      {file.web_view_link && (
        <a
          href={file.web_view_link}
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <ExternalLink size={14} /> Abrir no Drive
        </a>
      )}
    </div>
  </div>
);
