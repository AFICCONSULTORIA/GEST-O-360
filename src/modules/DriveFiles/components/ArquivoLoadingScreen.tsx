import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { FileCheck2, FileSpreadsheet, FileText, FolderOpen, HardDrive, ShieldCheck } from 'lucide-react';

interface ArquivoLoadingScreenProps {
  institutionName: string;
  isDone?: boolean;
  onComplete?: () => void;
}

const DOC_BADGES = [
  { Icon: FileText, color: 'text-rose-500 bg-rose-50 dark:bg-rose-950/60 border-rose-200/70 dark:border-rose-800/60', delay: 0 },
  { Icon: FileSpreadsheet, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/70 dark:border-emerald-800/60', delay: 0.45 },
  { Icon: FileCheck2, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/60 border-blue-200/70 dark:border-blue-800/60', delay: 0.9 },
];

export const ArquivoLoadingScreen: React.FC<ArquivoLoadingScreenProps> = ({
  institutionName,
  isDone = false,
  onComplete,
}) => {
  const [percent, setPercent] = useState(8);

  useEffect(() => {
    if (isDone) {
      setPercent(100);
      const timer = window.setTimeout(() => onComplete?.(), 360);
      return () => window.clearTimeout(timer);
    }

    const interval = window.setInterval(() => {
      setPercent((prev) => {
        if (prev >= 92) return prev;
        const step = Math.max(0.5, (92 - prev) * 0.085);
        return Math.min(92, prev + step);
      });
    }, 110);

    return () => window.clearInterval(interval);
  }, [isDone, onComplete]);

  const statusText = isDone
    ? 'Acervo pronto!'
    : percent < 35
    ? 'Conectando ao acervo municipal...'
    : percent < 70
    ? 'Indexando secretarias e subpastas...'
    : 'Sincronizando documentos e protocolos...';

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#F9F9F8] dark:bg-neutral-950 px-6 overflow-hidden"
    >
      {/* Halo sutil com a identidade Gestão 360 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[420px] h-[420px] rounded-full bg-gradient-to-tr from-blue-600/10 via-indigo-500/10 to-sky-400/10 blur-3xl"
      />

      <div className="relative w-full max-w-md bg-white/95 dark:bg-neutral-900/95 backdrop-blur-md border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-2xl p-8 flex flex-col items-center text-center gap-5">
        {/* Selo Gestão 360 */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/60 text-[11px] font-black text-blue-700 dark:text-blue-300 tracking-wide uppercase">
          <HardDrive size={12} />
          <span>Gestão 360 · Acervo Digital</span>
        </div>

        {/* Animação de documentos entrando e sendo organizados na pasta */}
        <div className="relative h-24 w-44 flex items-end justify-center pt-4">
          {DOC_BADGES.map(({ Icon, color, delay }, idx) => (
            <motion.div
              key={idx}
              className={`absolute top-1 w-9 h-10 rounded-xl border shadow-xs flex items-center justify-center ${color}`}
              initial={{ x: (idx - 1) * 44, y: -6, opacity: 0, scale: 0.8 }}
              animate={
                isDone
                  ? { x: 0, y: 26, opacity: 0, scale: 0.55 }
                  : {
                      x: [(idx - 1) * 44, (idx - 1) * 14, 0],
                      y: [-6, 12, 32],
                      opacity: [0, 1, 0],
                      scale: [0.85, 1, 0.65],
                    }
              }
              transition={{
                duration: 1.45,
                delay,
                repeat: isDone ? 0 : Infinity,
                ease: 'easeInOut',
              }}
            >
              <Icon size={18} />
            </motion.div>
          ))}

          <motion.div
            animate={isDone ? { scale: [1, 1.08, 1] } : { scale: [1, 1.03, 1] }}
            transition={{ duration: 1.5, repeat: isDone ? 0 : Infinity, ease: 'easeInOut' }}
            className="relative z-10 w-16 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg flex items-center justify-center"
          >
            <FolderOpen size={28} strokeWidth={2.1} />
          </motion.div>
        </div>

        {/* Título + Município */}
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-xl font-black tracking-tight text-neutral-900 dark:text-white">
            Arquivo Municipal
          </h1>
          <p className="m-0 text-xs font-semibold text-neutral-500 dark:text-neutral-400 truncate max-w-[300px]">
            {institutionName || 'Prefeitura Municipal'}
          </p>
        </div>

        {/* Barra de progresso adaptativa real */}
        <div className="w-full flex flex-col gap-2 pt-1">
          <div className="w-full h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden border border-neutral-200/60 dark:border-neutral-700/60">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-sky-400"
              animate={{ width: `${percent}%` }}
              transition={{ duration: isDone ? 0.3 : 0.22, ease: 'easeOut' }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-neutral-600 dark:text-neutral-300 truncate">
              {statusText}
            </span>
            <span className="font-mono font-bold text-blue-600 dark:text-blue-400 shrink-0">
              {Math.round(percent)}%
            </span>
          </div>
        </div>

        {/* Rodapé institucional */}
        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 w-full inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
          <ShieldCheck size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>Auditoria imutável, LAI/LGPD e controle de versões</span>
        </div>
      </div>
    </motion.div>
  );
};
