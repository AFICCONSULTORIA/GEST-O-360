import React, { useEffect, useState } from 'react';
import { AdminUser, Institution } from '../../types';
import { HelpRequestModal } from './HelpRequestModal';
import { AssistedSessionBanner } from './AssistedSessionBanner';
import { initSupportErrorTracker } from './supportContextTracker';

export const OPEN_SUPPORT_HELP_EVENT = 'gestao360:open-help-modal';

export function openSupportHelpModal(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_SUPPORT_HELP_EVENT));
  }
}

interface SupportHelpLauncherProps {
  activeView: string;
  currentUser: AdminUser | null;
  currentInstitution: Institution | null;
  onOpenMyCases: () => void;
}

/**
 * Controlador global de suporte integrado ao chat da IA (Sexta-Feira).
 * Não renderiza um segundo botão flutuante: o usuário aciona "Preciso de ajuda"
 * diretamente pelo botão/chat unificado da IA.
 */
export const SupportHelpLauncher: React.FC<SupportHelpLauncherProps> = ({
  activeView,
  currentUser,
  currentInstitution,
  onOpenMyCases
}) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    initSupportErrorTracker();
    const handleOpen = () => setIsOpen(true);
    window.addEventListener(OPEN_SUPPORT_HELP_EVENT, handleOpen);
    return () => {
      window.removeEventListener(OPEN_SUPPORT_HELP_EVENT, handleOpen);
    };
  }, []);

  if (!currentUser) return null;

  return (
    <>
      <AssistedSessionBanner />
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
