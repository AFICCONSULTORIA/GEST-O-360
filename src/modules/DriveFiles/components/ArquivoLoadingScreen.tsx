import React from 'react';
import { FolderSync, HardDrive, ShieldCheck } from 'lucide-react';

interface ArquivoLoadingScreenProps {
  institutionName: string;
}

export const ArquivoLoadingScreen: React.FC<ArquivoLoadingScreenProps> = ({ institutionName }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F9F9F8] dark:bg-neutral-950 px-6 transition-opacity duration-300"
    >
      <div className="w-full max-w-sm bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-xl p-8 flex flex-col items-center text-center gap-5">
        <div className="relative flex items-center justify-center">
          <div className="absolute -inset-2.5 rounded-2xl bg-blue-500/20 blur-md animate-pulse" />
          <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 shadow-md flex items-center justify-center text-white">
            <HardDrive size={26} />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-lg font-black tracking-tight text-neutral-900 dark:text-white">
            Arquivo Municipal
          </h1>
          <p className="m-0 text-xs font-medium text-neutral-500 dark:text-neutral-400 truncate max-w-[260px]">
            {institutionName || 'Prefeitura Municipal'}
          </p>
        </div>

        <div className="w-full flex flex-col gap-2.5 pt-1">
          <div className="w-full h-1.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden">
            <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-blue-400 animate-pulse" />
          </div>
          <div className="flex items-center justify-center gap-2 text-xs font-medium text-neutral-600 dark:text-neutral-300">
            <FolderSync size={14} className="animate-spin text-blue-600 dark:text-blue-400" />
            <span>Carregando pastas e documentos do acervo...</span>
          </div>
        </div>

        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 w-full inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
          <ShieldCheck size={13} className="text-emerald-600 dark:text-emerald-400" />
          <span>Ambiente seguro · Auditoria e controle de versões</span>
        </div>
      </div>
    </div>
  );
};
