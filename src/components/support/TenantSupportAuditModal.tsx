import React, { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { SupportAuditEntry, fetchSupportAuditHistory } from '../../lib/api/supportAudit';

interface TenantSupportAuditModalProps {
  isOpen: boolean;
  onClose: () => void;
  institutionId: string;
}

export const TenantSupportAuditModal: React.FC<TenantSupportAuditModalProps> = ({
  isOpen,
  onClose,
  institutionId
}) => {
  const [entries, setEntries] = useState<SupportAuditEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen || !institutionId) return;
    setLoading(true);
    void fetchSupportAuditHistory({ institutionId, limit: 60 }).then((res) => {
      setEntries(res.data || []);
      setLoading(false);
    });
  }, [isOpen, institutionId]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[190] bg-neutral-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        <div className="px-6 py-4 bg-neutral-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck size={18} className="text-emerald-400" />
            <div>
              <h3 className="text-sm font-black">Histórico de Acessos do Suporte</h3>
              <p className="text-[11px] text-neutral-400">
                Trilha imutável de quem acessou, quando, por quê e o que foi alterado na prefeitura
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto space-y-2.5">
          {loading ? (
            <p className="text-center text-xs text-neutral-400 py-8">Carregando auditoria...</p>
          ) : entries.length === 0 ? (
            <p className="text-center text-xs text-neutral-400 py-8">
              Nenhum acesso assistido ou ação de suporte registrado nesta prefeitura.
            </p>
          ) : (
            entries.map((ev) => (
              <div
                key={ev.id}
                className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-emerald-700 dark:text-emerald-400">
                    {ev.action}
                  </span>
                  <span className="text-[10px] font-mono text-neutral-400">
                    {new Date(ev.created_at).toLocaleString('pt-BR')}
                  </span>
                </div>
                <p className="text-neutral-700 dark:text-neutral-200">
                  Responsável: <strong>{ev.actor_email || ev.actor_user_id || 'Sistema'}</strong>
                  {ev.module_key ? ` · Módulo: ${ev.module_key}` : ''}
                </p>
                {Object.keys(ev.changed_fields || {}).length > 0 && (
                  <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 break-words">
                    {JSON.stringify(ev.changed_fields)}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
