import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  LogOut,
  MoreVertical,
  Share,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { Institution } from '../../types';
import {
  GuardianSessionState,
  logoutGuardianSession,
  readStoredGuardianSession
} from '../../lib/api/familyPortal';
import { FamilyPortalView, FamilyPortalStudentContext } from './components/FamilyPortalView';
import { GuardianAuthCard } from './components/family/GuardianAuthCard';
import { showToast } from '../../components/ui/Toast';

interface PublicFamilyPortalProps {
  darkMode?: boolean;
  currentInstitution?: Institution | null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PublicFamilyPortal: React.FC<PublicFamilyPortalProps> = ({
  currentInstitution
}) => {
  const [session, setSession] = useState<GuardianSessionState | null>(() =>
    readStoredGuardianSession()
  );
  const [selectedStudentId, setSelectedStudentId] = useState<string>(() => {
    const stored = readStoredGuardianSession();
    return stored?.students[0]?.student_id || '';
  });
  const [showFamilySwitcher, setShowFamilySwitcher] = useState(false);
  const [isLinkingAnotherChild, setIsLinkingAnotherChild] = useState(false);
  const [showInstallTip, setShowInstallTip] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() => {
    return (window.__deferredInstallPrompt as BeforeInstallPromptEvent | undefined) || null;
  });
  const [isInstalledApp, setIsInstalledApp] = useState(false);

  const isIOS = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return /iPad|iPhone|iPod/i.test(navigator.userAgent);
  }, []);

  useEffect(() => {
    const checkStandalone = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
      setIsInstalledApp(standalone);
    };
    checkStandalone();

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      window.__deferredInstallPrompt = e as BeforeInstallPromptEvent;
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      window.__deferredInstallPrompt = undefined;
      setDeferredPrompt(null);
      setIsInstalledApp(true);
      setShowInstallTip(false);
      showToast('App instalado na tela inicial do seu telefone!', 'success');
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  // Verifica periodicamente expiração da sessão no aparelho
  useEffect(() => {
    if (!session) return;
    const msLeft = new Date(session.expiresAt).getTime() - Date.now();
    if (msLeft <= 0) {
      void logoutGuardianSession(session.sessionToken);
      setSession(null);
      setSelectedStudentId('');
      showToast('Sua sessão expirou por segurança. Faça login novamente.', 'info');
      return;
    }
    const timer = window.setTimeout(() => {
      void logoutGuardianSession(session.sessionToken);
      setSession(null);
      setSelectedStudentId('');
      showToast('Sua sessão expirou por segurança. Faça login novamente.', 'info');
    }, Math.min(msLeft, 60 * 60 * 1000));
    return () => window.clearTimeout(timer);
  }, [session]);

  const handleInstallClick = async () => {
    const promptEvent =
      deferredPrompt || (window.__deferredInstallPrompt as BeforeInstallPromptEvent | undefined);
    if (promptEvent) {
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === 'accepted') {
          window.__deferredInstallPrompt = undefined;
          setDeferredPrompt(null);
          setIsInstalledApp(true);
          return;
        }
      } catch {
        // segue para instruções manuais
      }
    }
    setShowInstallTip(true);
  };

  const handleAuthenticated = (nextSession: GuardianSessionState) => {
    setSession(nextSession);
    setSelectedStudentId(nextSession.students[0]?.student_id || '');
    setIsLinkingAnotherChild(false);
    setShowFamilySwitcher(false);
    showToast(`Bem-vindo(a), ${nextSession.guardian.name}!`, 'success');
  };

  const handleLogoutDevice = async () => {
    await logoutGuardianSession(session?.sessionToken);
    setSession(null);
    setSelectedStudentId('');
    setShowFamilySwitcher(false);
    setIsLinkingAnotherChild(false);
    showToast('Sessão encerrada neste aparelho.', 'info');
  };

  const selectedLinked =
    session?.students.find((s) => s.student_id === selectedStudentId) ||
    session?.students[0] ||
    null;

  const selectedStudentContext: FamilyPortalStudentContext | null = selectedLinked
    ? {
        id: selectedLinked.student_id,
        name: selectedLinked.student_name,
        className: selectedLinked.class_name
      }
    : null;

  const renderInstallModal = () => {
    if (!showInstallTip) return null;
    return (
      <div
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={() => setShowInstallTip(false)}
      >
        <div
          className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-neutral-900 dark:text-white">
                Instalar App no Telefone
              </h3>
              <p className="text-xs text-neutral-500">
                Acesse o Família &amp; Escola direto da tela inicial.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInstallTip(false)}
              className="p-2 rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <X size={18} />
            </button>
          </div>
          <div className="space-y-2 text-xs text-neutral-700 dark:text-neutral-300">
            <div className="p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800 flex items-start gap-2">
              {isIOS ? <Share size={15} className="shrink-0 mt-0.5 text-emerald-600" /> : <MoreVertical size={15} className="shrink-0 mt-0.5 text-indigo-600" />}
              <p>
                {isIOS
                  ? 'No Safari, toque em Compartilhar e escolha "Adicionar à Tela de Início".'
                  : 'No Chrome, toque nos 3 pontinhos (⋮) e escolha "Instalar aplicativo".'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowInstallTip(false)}
            className="w-full py-3 rounded-2xl bg-amber-500 text-neutral-950 font-black text-xs uppercase tracking-wider"
          >
            Entendi
          </button>
        </div>
      </div>
    );
  };

  if (session && selectedStudentContext) {
    return (
      <div className="min-h-dvh bg-neutral-100 dark:bg-neutral-950 family-app-shell overflow-x-hidden">
        <header className="bg-neutral-950/95 backdrop-blur-md border-b border-amber-500/25 sticky top-0 z-40 safe-pt text-white">
          <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowFamilySwitcher(true)}
              className="flex items-center gap-2.5 min-w-0 text-left group"
              title="Trocar filho vinculado"
            >
              <img
                src="/familia-icon.png"
                alt="Família & Escola"
                className="w-9 h-9 rounded-xl shadow-xs shrink-0 border border-amber-500/40 object-cover"
              />
              <div className="min-w-0">
                <div className="text-xs font-black text-amber-400 truncate flex items-center gap-1.5">
                  <span>Família &amp; Escola</span>
                  {session.students.length > 1 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[9px] font-black">
                      {session.students.length} filhos
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-neutral-300 truncate">
                  {selectedStudentContext.name}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsLinkingAnotherChild(false);
                  setShowFamilySwitcher(true);
                }}
                className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-amber-300 text-[11px] font-bold"
              >
                {session.students.length > 1 ? <Users size={13} /> : <UserPlus size={13} />}
                <span className="hidden sm:inline">
                  {session.students.length > 1 ? 'Filhos' : '+ Filho'}
                </span>
              </button>
              {!isInstalledApp && (
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-amber-500 text-neutral-950 text-[11px] font-black"
                >
                  <Smartphone size={13} />
                  <span className="hidden sm:inline">Instalar App</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleLogoutDevice()}
                className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-xl border border-neutral-700 text-neutral-200 hover:bg-neutral-800 text-[11px] font-bold"
                title="Encerrar sessão e sair deste aparelho"
              >
                <LogOut size={13} />
                <span className="hidden sm:inline">Sair deste aparelho</span>
              </button>
            </div>
          </div>
        </header>

        <main className="px-3 sm:px-6 py-4 sm:py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-8">
          <FamilyPortalView
            mode="student"
            initialStudentId={selectedStudentContext.id}
            studentProfile={selectedStudentContext}
            guardianSessionToken={session.sessionToken}
            institutionId={session.guardian.institution_id || currentInstitution?.id || 'inst_1'}
          />
        </main>

        {showFamilySwitcher && (
          <div
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => {
              setShowFamilySwitcher(false);
              setIsLinkingAnotherChild(false);
            }}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-t-3xl sm:rounded-3xl border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-neutral-900 dark:text-white">
                  {isLinkingAnotherChild ? 'Vincular outro filho (Código)' : 'Filhos Vinculados'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowFamilySwitcher(false);
                    setIsLinkingAnotherChild(false);
                  }}
                  className="p-2 rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <X size={18} />
                </button>
              </div>

              {!isLinkingAnotherChild ? (
                <>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {session.students.map((st) => {
                      const active = st.student_id === selectedStudentContext.id;
                      return (
                        <button
                          key={st.student_id}
                          type="button"
                          onClick={() => {
                            setSelectedStudentId(st.student_id);
                            setShowFamilySwitcher(false);
                            showToast(`Acompanhando ${st.student_name}.`, 'success');
                          }}
                          className={`w-full flex items-center justify-between gap-2 p-3 rounded-2xl border text-left ${
                            active
                              ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                              : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-800/50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-black text-neutral-900 dark:text-white truncate">
                              {st.student_name}
                            </p>
                            <p className="text-[11px] text-neutral-500 truncate">
                              {st.class_name || 'Rede Municipal'} · {st.relationship}
                            </p>
                          </div>
                          {active && <Check size={16} className="text-emerald-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsLinkingAnotherChild(true)}
                    className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2"
                  >
                    <UserPlus size={15} /> Vincular outro filho com código
                  </button>
                </>
              ) : (
                <GuardianAuthCard
                  institutionId={session.guardian.institution_id || currentInstitution?.id}
                  onAuthenticated={handleAuthenticated}
                />
              )}
            </div>
          </div>
        )}

        {renderInstallModal()}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-gradient-to-b from-neutral-950 via-neutral-900 to-neutral-950 family-app-shell overflow-x-hidden flex flex-col justify-center px-4 py-8">
      <div className="max-w-md w-full mx-auto space-y-6">
        <div className="text-center space-y-2.5">
          <img
            src="/familia-icon.png"
            alt="Família & Escola"
            className="w-20 h-20 mx-auto rounded-2xl shadow-2xl shadow-amber-500/20 border border-amber-500/40 object-cover"
          />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-black uppercase tracking-wider">
            <ShieldCheck size={13} />
            <span>{currentInstitution?.name || 'Rede Municipal de Ensino'}</span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">Família &amp; Escola</h1>
          <p className="text-sm text-neutral-300">
            Acesso protegido por código da escola e PIN pessoal do responsável.
          </p>
        </div>

        <GuardianAuthCard
          institutionId={currentInstitution?.id}
          onAuthenticated={handleAuthenticated}
        />

        {!isInstalledApp && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-2xl bg-neutral-900 border border-amber-500/35 text-amber-300 text-xs font-black"
            >
              <Download size={15} />
              <span>Instalar App no Telefone</span>
            </button>
          </div>
        )}
      </div>
      {renderInstallModal()}
    </div>
  );
};
