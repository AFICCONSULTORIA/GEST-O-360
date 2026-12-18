import React, { useEffect, useState } from 'react';
import { BellRing, Coffee, Pause, Play, RotateCcw } from 'lucide-react';

const PRESETS_MINUTES = [5, 10, 15] as const;

export const BreakTimerWidget: React.FC = () => {
  const [selectedMinutes, setSelectedMinutes] = useState<number>(5);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(5 * 60);
  const [running, setRunning] = useState<boolean>(false);
  const [finished, setFinished] = useState<boolean>(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const handleSelectPreset = (minutes: number) => {
    setSelectedMinutes(minutes);
    setRemainingSeconds(minutes * 60);
    setRunning(false);
    setFinished(false);
  };

  const handleToggle = () => {
    if (remainingSeconds === 0) {
      setRemainingSeconds(selectedMinutes * 60);
      setFinished(false);
      setRunning(true);
      return;
    }
    setFinished(false);
    setRunning((prev) => !prev);
  };

  const handleReset = () => {
    setRunning(false);
    setFinished(false);
    setRemainingSeconds(selectedMinutes * 60);
  };

  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const secs = String(remainingSeconds % 60).padStart(2, '0');

  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-3 shadow-sm flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
        {finished ? (
          <BellRing size={16} className="text-amber-500 animate-bounce" />
        ) : (
          <Coffee size={16} className="text-emerald-600 dark:text-emerald-400" />
        )}
        <span>{finished ? 'Pausa concluída!' : 'Timer de pausa'}</span>
      </div>

      <div className="flex items-center gap-1 rounded-lg bg-neutral-100 dark:bg-neutral-800 p-0.5">
        {PRESETS_MINUTES.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => handleSelectPreset(m)}
            className={`px-2 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
              selectedMinutes === m
                ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
            }`}
          >
            {m}m
          </button>
        ))}
      </div>

      <span
        className={`font-mono text-base font-bold tabular-nums min-w-[56px] text-center ${
          finished
            ? 'text-amber-600 dark:text-amber-400'
            : running
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-neutral-800 dark:text-neutral-100'
        }`}
        aria-live="polite"
      >
        {mins}:{secs}
      </span>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleToggle}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer"
        >
          {running ? <Pause size={13} /> : <Play size={13} />}
          {running ? 'Pausar' : finished ? 'Reiniciar' : 'Iniciar'}
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Zerar timer de pausa"
          title="Zerar timer"
          className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
        >
          <RotateCcw size={14} />
        </button>
      </div>
    </div>
  );
};
