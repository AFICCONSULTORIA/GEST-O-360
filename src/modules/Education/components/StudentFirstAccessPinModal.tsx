import React, { useState } from 'react';
import { AlertCircle, KeyRound, ShieldCheck } from 'lucide-react';
import { changeStudentPinViaServer } from '../../../lib/api/studentPortalAuth';

interface StudentFirstAccessPinModalProps {
  studentName: string;
  onCompleted: () => void;
}

export const StudentFirstAccessPinModal: React.FC<StudentFirstAccessPinModalProps> = ({
  studentName,
  onCompleted
}) => {
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (newPin.trim().length < 4) {
      setErrorMsg('Escolha um PIN ou senha com pelo menos 4 caracteres.');
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setErrorMsg('A confirmação do PIN não confere.');
      return;
    }

    setIsSaving(true);
    const res = await changeStudentPinViaServer(newPin.trim());
    setIsSaving(false);

    if (!res.ok) {
      setErrorMsg(res.error || 'Não foi possível atualizar seu PIN.');
      return;
    }
    onCompleted();
  };

  return (
    <div className="fixed inset-0 z-[200] bg-neutral-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 bg-emerald-600 text-white flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <KeyRound size={20} />
          </div>
          <div>
            <h3 className="text-sm font-black">Primeiro acesso — Crie seu novo PIN</h3>
            <p className="text-[11px] text-emerald-100">
              Olá, {studentName}! Por segurança, troque o PIN inicial entregue pela escola.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
              Novo PIN ou Senha (mín. 4 caracteres)
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="Digite seu novo PIN"
              className="w-full px-4 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
              Confirme o novo PIN
            </label>
            <input
              type="password"
              required
              minLength={4}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              placeholder="Repita o novo PIN"
              className="w-full px-4 py-2.5 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-sm text-neutral-900 dark:text-white outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <ShieldCheck size={15} />
            {isSaving ? 'Salvando...' : 'Salvar PIN e entrar'}
          </button>
        </form>
      </div>
    </div>
  );
};
