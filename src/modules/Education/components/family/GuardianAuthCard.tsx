import React, { useState } from 'react';
import { AlertCircle, ArrowRight, KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { formatCPF, validateCPF } from '../../../../lib/masks';
import {
  GuardianSessionState,
  activateGuardianAccess,
  loginGuardianSession
} from '../../../../lib/api/familyPortal';

interface GuardianAuthCardProps {
  institutionId?: string;
  onAuthenticated: (session: GuardianSessionState) => void;
}

export const GuardianAuthCard: React.FC<GuardianAuthCardProps> = ({
  institutionId,
  onAuthenticated
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'activate'>('login');
  const [guardianCpf, setGuardianCpf] = useState('');
  const [pin, setPin] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [childCpf, setChildCpf] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [phone, setPhone] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!validateCPF(guardianCpf)) {
      setErrorMsg('Informe um CPF válido do responsável.');
      return;
    }
    if (pin.trim().length < 4) {
      setErrorMsg('Informe seu PIN ou senha (mínimo 4 dígitos).');
      return;
    }

    setIsLoading(true);
    const { session, error } = await loginGuardianSession({
      guardianCpf,
      pin,
      institutionId
    });
    setIsLoading(false);

    if (error || !session) {
      setErrorMsg(error || 'Não foi possível entrar. Verifique CPF e PIN.');
      return;
    }
    onAuthenticated(session);
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (activationCode.trim().length < 6) {
      setErrorMsg('Informe o código de ativação entregue pela escola.');
      return;
    }
    if (!validateCPF(childCpf)) {
      setErrorMsg('Informe um CPF válido da criança.');
      return;
    }
    if (!validateCPF(guardianCpf)) {
      setErrorMsg('Informe um CPF válido do responsável.');
      return;
    }
    if (pin.trim().length < 4) {
      setErrorMsg('Crie um PIN ou senha com pelo menos 4 caracteres.');
      return;
    }

    setIsLoading(true);
    const { session, error } = await activateGuardianAccess({
      activationCode: activationCode.trim().toUpperCase(),
      childCpf,
      guardianName: guardianName.trim(),
      guardianCpf,
      pin: pin.trim(),
      phone: phone.trim() || undefined
    });
    setIsLoading(false);

    if (error || !session) {
      setErrorMsg(error || 'Não foi possível ativar o acesso.');
      return;
    }
    onAuthenticated(session);
  };

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-xl p-6 sm:p-8 space-y-5">
      <div className="flex rounded-2xl bg-neutral-100 dark:bg-neutral-800 p-1 gap-1">
        <button
          type="button"
          onClick={() => {
            setAuthMode('login');
            setErrorMsg(null);
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            authMode === 'login'
              ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <Lock size={14} /> Já tenho PIN
        </button>
        <button
          type="button"
          onClick={() => {
            setAuthMode('activate');
            setErrorMsg(null);
          }}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            authMode === 'activate'
              ? 'bg-white dark:bg-neutral-900 text-emerald-700 dark:text-emerald-300 shadow-sm'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <UserPlus size={14} /> Primeiro acesso (Código)
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-start gap-2">
          <AlertCircle size={16} className="shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {authMode === 'login' ? (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
              CPF do Responsável
            </label>
            <input
              type="text"
              inputMode="numeric"
              required
              value={guardianCpf}
              onChange={(e) => setGuardianCpf(formatCPF(e.target.value))}
              placeholder="000.000.000-00"
              className="w-full px-4 py-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
              PIN ou Senha do Responsável
            </label>
            <input
              type="password"
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Digite seu PIN"
              className="w-full px-4 py-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
          >
            {isLoading ? 'Verificando...' : 'Acessar Portal da Família'}
            <ArrowRight size={16} />
          </button>
        </form>
      ) : (
        <form onSubmit={handleActivate} className="space-y-3.5">
          <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
            <KeyRound size={15} className="shrink-0 mt-0.5 text-emerald-600" />
            <span>
              Use o <strong>código de ativação único</strong> entregue pela secretaria da escola e o
              CPF da criança para criar seu PIN de acesso seguro.
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
              Código de Ativação da Escola *
            </label>
            <input
              type="text"
              required
              value={activationCode}
              onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
              placeholder="FAM-XXXX-XXXX"
              className="w-full px-4 py-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm font-mono uppercase text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                CPF da Criança *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={childCpf}
                onChange={(e) => setChildCpf(formatCPF(e.target.value))}
                placeholder="000.000.000-00"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                CPF do Responsável *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                value={guardianCpf}
                onChange={(e) => setGuardianCpf(formatCPF(e.target.value))}
                placeholder="000.000.000-00"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                Seu Nome Completo *
              </label>
              <input
                type="text"
                required
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="Nome do responsável"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                Telefone (opcional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(00) 90000-0000"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
              Crie seu PIN ou Senha (mín. 4 caracteres) *
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Escolha um PIN fácil de lembrar"
              className="w-full px-4 py-2.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3.5 px-5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck size={16} />
            {isLoading ? 'Ativando...' : 'Ativar Acesso Seguro'}
          </button>
        </form>
      )}
    </div>
  );
};
