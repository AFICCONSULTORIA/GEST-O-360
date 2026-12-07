import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Fuel, ShieldCheck, Truck } from 'lucide-react';

interface FleetLoadingScreenProps {
  institutionName?: string;
  isDone?: boolean;
  onComplete?: () => void;
}

export const FleetLoadingScreen: React.FC<FleetLoadingScreenProps> = ({
  institutionName,
  isDone = false,
  onComplete,
}) => {
  const [percent, setPercent] = useState(6);

  useEffect(() => {
    if (isDone) {
      setPercent(100);
      const timer = window.setTimeout(() => onComplete?.(), 380);
      return () => window.clearTimeout(timer);
    }

    const interval = window.setInterval(() => {
      setPercent((prev) => {
        if (prev >= 92) return prev;
        const step = Math.max(0.45, (92 - prev) * 0.075);
        return Math.min(92, prev + step);
      });
    }, 120);

    return () => window.clearInterval(interval);
  }, [isDone, onComplete]);

  const truckLeft = Math.min(96, Math.max(5, percent));

  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[68vh] w-full flex items-center justify-center p-6"
    >
      <div className="w-full max-w-md bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 rounded-3xl shadow-xl p-8 flex flex-col items-center text-center gap-5">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md flex items-center justify-center">
          <Fuel size={26} />
        </div>

        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-lg font-black tracking-tight text-neutral-900 dark:text-white">
            Controle & Auditoria de Frotas
          </h2>
          <p className="m-0 text-xs font-medium text-neutral-500 dark:text-neutral-400 truncate max-w-[300px]">
            {institutionName || 'Prefeitura Municipal'}
          </p>
        </div>

        {/* Pista com caminhãozinho acompanhando o progresso real do carregamento */}
        <div className="w-full pt-4 pb-1">
          <div className="relative w-full h-10 flex items-end">
            <div className="relative w-full h-2.5 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden border border-neutral-200/70 dark:border-neutral-700/70">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-sky-400"
                animate={{ width: `${percent}%` }}
                transition={{ duration: isDone ? 0.32 : 0.25, ease: 'easeOut' }}
              />
            </div>

            <motion.div
              className="absolute bottom-2.5 -ml-5 flex items-center gap-0.5 text-blue-600 dark:text-blue-400 drop-shadow-xs"
              animate={{ left: `${truckLeft}%` }}
              transition={{ duration: isDone ? 0.32 : 0.25, ease: 'easeOut' }}
            >
              <motion.span
                className="w-1.5 h-1.5 rounded-full bg-neutral-300 dark:bg-neutral-600"
                animate={{ opacity: [0.2, 0.8, 0.2], scale: [0.7, 1.15, 0.7] }}
                transition={{ duration: 0.6, repeat: Infinity }}
              />
              <motion.div
                animate={{ y: isDone ? 0 : [0, -1.5, 0] }}
                transition={{ duration: 0.35, repeat: isDone ? 0 : Infinity }}
              >
                <Truck size={24} strokeWidth={2.2} />
              </motion.div>
            </motion.div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-neutral-600 dark:text-neutral-300">
              {isDone
                ? 'Dados prontos!'
                : 'Carregando veículos, ordens de abastecimento e postos...'}
            </span>
            <span className="font-mono font-bold text-blue-600 dark:text-blue-400 shrink-0">
              {Math.round(percent)}%
            </span>
          </div>
        </div>

        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 w-full inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
          <ShieldCheck size={13} className="text-emerald-600 dark:text-emerald-400" />
          <span>Auditoria antifraude e controle de tanque ativos</span>
        </div>
      </div>
    </div>
  );
};
