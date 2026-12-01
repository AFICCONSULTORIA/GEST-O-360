import React from 'react';
import type { NavItem } from './navigationItems';

interface NavItemButtonProps {
  item: NavItem;
  active: boolean;
  collapsed?: boolean;
  badge?: number;
  onClick: () => void;
}

export const NavItemButton: React.FC<NavItemButtonProps> = ({ item, active, collapsed = false, badge = 0, onClick }) => {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? item.label : undefined}
      title={item.label}
      className={`relative w-full flex items-center gap-3 rounded-lg text-sm text-left transition-colors cursor-pointer min-h-11 lg:min-h-9 focus-visible:outline-2 focus-visible:outline-emerald-600 ${
        collapsed ? 'justify-center px-0' : 'px-3 py-1.5'
      } ${
        active
          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
          : 'text-neutral-600 dark:text-neutral-300 font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-white'
      }`}
    >
      <Icon size={18} className="shrink-0" />
      {!collapsed && <span className="line-clamp-2 leading-snug">{item.label}</span>}
      {badge > 0 && (
        <span className={`bg-rose-600 text-white text-[11px] font-bold rounded-full text-center ${
          collapsed ? 'absolute top-1 right-2 w-2 h-2' : 'ml-auto px-1.5 min-w-5'
        }`}>
          {collapsed ? '' : badge}
        </span>
      )}
    </button>
  );
};
