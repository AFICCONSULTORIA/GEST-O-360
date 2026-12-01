import React, { useEffect, useState } from 'react';
import { LifeBuoy } from 'lucide-react';
import { AdminUser, Institution } from '../../types';
import { HelpRequestModal } from './HelpRequestModal';
import { AssistedSessionBanner } from './AssistedSessionBanner';
import { initSupportErrorTracker } from './supportContextTracker';

interface SupportHelpLauncherProps {
  activeView: string;
  currentUser: AdminUser | null;
  currentInstitution: Institution | null;
  onOpenMyCases: () => void;
}

export const SupportHelpLauncher: React.FC<SupportHelpLauncherProps> = ({
  activeView,
  currentUser,
  currentInstitution,
  onOpenMyCases
}) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    initSupportErrorTracker();
  }, []);

  if (!currentUser) return null;

  return (
    <>
      <AssistedSessionBanner />
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        title="Abrir chamado de suporte técnico"
        className="fixed bottom-24 right-5 z-[90] px-3.5 py-2.5 rounded-full bg-white dark:bg-neutral-900 hover:bg-emerald-50 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 shadow-lg flex items-center gap-2 text-xs font-black transition-all cursor-pointer print:hidden"
      >
        <LifeBuoy size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span className="hidden sm:inline">Preciso de ajuda</span>
      </button>

      <HelpRequestModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        activeModule={activeView}
        currentUser={currentUser}
        currentInstitution={currentInstitution}
        onOpenMyCases={onOpenMyCases}
      />
    </>
  );
};
