import React, { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, ShieldCheck } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { reportError } from '../../../lib/logger';

interface SupportMfaGateProps {
  onVerified: () => void;
}

interface TotpEnrollmentState {
  factorId: string;
  qrCode: string;
  secret: string;
}

export const SupportMfaGate: React.FC<SupportMfaGateProps> = ({ onVerified }) => {
  const [existingFactorId, setExistingFactorId] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<TotpEnrollmentState | null>(null);
  const [code, setCode] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void supabase.auth.mfa.listFactors().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        reportError('SupportMfaGate:listFactors', error);
        setErrorMsg('Não foi possível consultar seus fatores de autenticação.');
      } else {
        const verifiedTotp = (data?.totp || []).find((f) => f.status === 'verified');
        setExistingFactorId(verifiedTotp?.id || null);
      }
      setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleStartEnroll = async () => {
    setErrorMsg(null);
    setIsSubmitting(true);
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Suporte Gestão 360'
    });
    setIsSubmitting(false);
    if (error || !data) {
      if (error) reportError('SupportMfaGate:enroll', error);
      setErrorMsg('Não foi possível iniciar a configuração do autenticador. Tente novamente.');
      return;
    }
    setEnrollment({
      factorId: data.id,
      qrCode: data.totp.qr_code,
      secret: data.totp.secret
    });
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetFactorId = enrollment?.factorId || existingFactorId;
    const cleanCode = code.replace(/\D/g, '').trim();
    if (!targetFactorId || cleanCode.length !== 6) {
      setErrorMsg('Digite o código de 6 dígitos do aplicativo autenticador.');
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: targetFactorId,
      code: cleanCode
    });
    setIsSubmitting(false);

    if (error) {
      reportError('SupportMfaGate:challengeAndVerify', error);
      setErrorMsg('Código inválido ou expirado. Confira o autenticador e tente novamente.');
      return;
    }
    onVerified();
  };

  return (
    <div className="max-w-lg mx-auto my-8 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-lg overflow-hidden">
      <div className="px-6 py-5 bg-emerald-700 text-white flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
          <ShieldCheck size={20} />
        </div>
        <div>
          <h3 className="text-sm font-black">Verificação em duas etapas (MFA) obrigatória</h3>
          <p className="text-[11px] text-emerald-100">
            Seu perfil de atendimento exige autenticação TOTP ativa (nível AAL2) para acessar a fila.
          </p>
        </div>
      </div>

      <div className="p-6 space-y-4">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
            <AlertCircle size={14} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {isLoading ? (
          <p className="text-xs text-neutral-500">Verificando status do autenticador...</p>
        ) : !existingFactorId && !enrollment ? (
          <div className="space-y-3">
            <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              Você ainda não possui um aplicativo autenticador (Google Authenticator, Microsoft
              Authenticator ou Authy) vinculado a esta conta.
            </p>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleStartEnroll()}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <KeyRound size={14} />
              {isSubmitting ? 'Gerando chave...' : 'Configurar autenticador (TOTP)'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            {enrollment && (
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-3 text-center">
                <p className="text-xs font-bold text-neutral-700 dark:text-neutral-200">
                  Escaneie o QR Code no seu aplicativo autenticador ou copie a chave abaixo:
                </p>
                <div className="flex justify-center">
                  <img
                    src={enrollment.qrCode}
                    alt="QR Code MFA TOTP"
                    className="w-40 h-40 rounded-xl bg-white p-2 border border-neutral-200"
                  />
                </div>
                <code className="block text-[11px] font-mono bg-white dark:bg-neutral-900 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 break-all select-all">
                  {enrollment.secret}
                </code>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1.5">
                Código de 6 dígitos do autenticador
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="w-full px-4 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-center font-mono text-lg tracking-[0.4em] text-neutral-900 dark:text-white outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || code.length !== 6}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Verificando...' : 'Confirmar código MFA'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
