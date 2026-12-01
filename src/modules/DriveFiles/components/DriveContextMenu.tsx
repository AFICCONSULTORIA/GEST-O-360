import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Download, Eye, FolderInput, Pencil, Star, Trash2 } from 'lucide-react';

export type ContextAction = 'open' | 'rename' | 'move' | 'star' | 'download' | 'delete';

export interface ContextMenuItem {
  action: ContextAction;
  label: string;
  disabled?: boolean;
}

interface DriveContextMenuProps {
  x: number;
  y: number;
  title: string;
  items: ContextMenuItem[];
  onAction: (action: ContextAction) => void;
  onClose: () => void;
}

const ICONS: Record<ContextAction, React.ReactNode> = {
  open: <Eye size={14} />,
  rename: <Pencil size={14} />,
  move: <FolderInput size={14} />,
  star: <Star size={14} />,
  download: <Download size={14} />,
  delete: <Trash2 size={14} />
};

/** Menu de contexto (botão direito ou botão "⋮") posicionado dentro da janela. */
export const DriveContextMenu: React.FC<DriveContextMenuProps> = ({ x, y, title, items, onAction, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const margin = 8;
    const rect = el.getBoundingClientRect();
    setPos({
      left: Math.max(margin, Math.min(x, window.innerWidth - rect.width - margin)),
      top: Math.max(margin, Math.min(y, window.innerHeight - rect.height - margin))
    });
  }, [x, y]);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  const onMenuKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const buttons: HTMLButtonElement[] = ref.current
      ? Array.from(ref.current.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))
      : [];
    const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown' ? (idx + 1) % buttons.length : (idx - 1 + buttons.length) % buttons.length;
    buttons[next]?.focus();
  };

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={title}
      onKeyDown={onMenuKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-[60] min-w-[200px] max-w-[280px] rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-2xl p-1.5"
    >
      <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-black uppercase tracking-wider text-neutral-400 truncate">{title}</p>
      {items.map((item) => (
        <button
          key={item.action}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            onClose();
            onAction(item.action);
          }}
          className={`w-full px-2.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2.5 text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:bg-neutral-100 dark:focus:bg-neutral-800 ${
            item.action === 'delete'
              ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
              : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
          }`}
        >
          {ICONS[item.action]}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
};
