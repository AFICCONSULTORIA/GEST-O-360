import React from 'react';
import { File as FileIcon, FileSpreadsheet, FileText, Image as ImageIcon } from 'lucide-react';
import { getFileTypeCategory } from '../lib/fileTypes';

export const DriveFileIcon: React.FC<{ mime?: string | null; name?: string; size?: number }> = ({ mime, name, size = 19 }) => {
  const t = getFileTypeCategory(mime, name);
  if (t === 'image') return <ImageIcon size={size} className="text-blue-500" />;
  if (t === 'sheet') return <FileSpreadsheet size={size} className="text-emerald-500" />;
  if (t === 'pdf') return <FileText size={size} className="text-rose-500" />;
  if (t === 'doc') return <FileText size={size} className="text-indigo-500" />;
  return <FileIcon size={size} className="text-neutral-500" />;
};
