import React from 'react';
import {
  AlertTriangle,
  Building2,
  Clock,
  ExternalLink,
  Eye,
  Globe,
  Layers,
  Monitor,
  User,
  UserPlus,
  XCircle
} from 'lucide-react';
import {
  SupportCasePriority,
  SupportCaseStatus,
  getSignedSupportAttachmentUrl
} from '../../../lib/api/supportCases';
import { SupportCaseWithAssignment } from '../../../lib/api/supportDesk';
import {
  SupportSession,
  getSessionRemainingSeconds,
  isSupportSessionCurrentlyActive
} from '../../../lib/api/supportSessions';
import { showToast } from '../../../components/ui/Toast';

interface SupportDeskContextColumnProps {
  selectedCase: SupportCaseWithAssignment | null;
  activeOrPendingSession: SupportSession | null;
  isUpdating: boolean;
  onClaimCase: () => void;
  onRequestSession: () => void;
  onEndSession: (sessionId: string) => void;
  onOpenAuditedActions: () => void;
  onStatusChange: (status: SupportCaseStatus) => void;
  onPriorityChange: (priority: SupportCasePriority) => void;
}

export const SupportDeskContextColumn: React.FC<SupportDeskContextColumnProps> = ({
  selectedCase,
  activeOrPendingSession,
  isUpdating,
  onClaimCase,
  onRequestSession,
  onEndSession,
  onOpenAuditedActions,
  onStatusChange,
  onPriorityChange
}) => {
  if (!selectedCase) {
    return (
      <div className="lg:col-span-3 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm p-6 text-xs text-neutral-400">
        Detalhes técnicos do chamado aparecerão aqui.
      </div>
    );
  }

  const handleOpenAttachment = async (path: string) => {
    const res = await getSignedSupportAttachmentUrl(path);
    if (res.error || !res.data) {
      showToast(res.error || 'Não foi possível abrir o anexo.', 'error');
      return;
    }
    window.open(res.data, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="lg:col-span-3 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-100 dark:border-neutral-800 shadow-sm p-4 space-y-4 max-h-[740px] overflow-y-auto">
      <div className="space-y-2">
        <h4 className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
          Atendimento
        </h4>
        <button
          type="button"
          disabled={isUpdating}
          onClick={onClaimCase}
          className="w-full px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <UserPlus size={14} />
          {selectedCase.assigned_agent_name
            ? `Assumido: ${selectedCase.assigned_agent_name}`
            : 'Assumir chamado'}
        </button>

        {/* Sessão Assistida (Níveis 1 e 2) */}
        {activeOrPendingSession && isSupportSessionCurrentlyActive(activeOrPendingSession) ? (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2 text-[11px]">
            <div className="flex items-center justify-between font-black text-emerald-800 dark:text-emerald-300">
              <span className="inline-flex items-center gap-1">
                <Eye size={12} /> Sessão Nível {activeOrPendingSession.level} ativa
              </span>
              <span className="font-mono inline-flex items-center gap-1">
                <Clock size={11} />
                {Math.ceil(getSessionRemainingSeconds(activeOrPendingSession) / 60)}m
              </span>
            </div>
            <button
              type="button"
              onClick={() => onEndSession(activeOrPendingSession.id)}
              className="w-full py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-black text-[10px] uppercase flex items-center justify-center gap-1 cursor-pointer"
            >
              <XCircle size={12} /> Encerrar sessão
            </button>
          </div>
        ) : activeOrPendingSession?.status === 'pending' ? (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1.5 text-[11px]">
            <p className="font-black text-amber-800 dark:text-amber-300">
              Aguardando autorização do usuário...
            </p>
            <button
              type="button"
              onClick={() => onEndSession(activeOrPendingSession.id)}
              className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
            >
              Cancelar pedido
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isUpdating}
            onClick={onRequestSession}
            className="w-full px-3.5 py-2 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity"
          >
            <Eye size={14} /> Solicitar acesso assistido
          </button>
        )}

        <button
          type="button"
          onClick={onOpenAuditedActions}
          className="w-full px-3.5 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-100 text-xs font-black cursor-pointer transition-colors"
        >
          Ações Auditadas & Resolução
        </button>

        <div className="grid grid-cols-1 gap-2 pt-1">
          <div>
            <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
              Status
            </label>
            <select
              disabled={isUpdating}
              value={selectedCase.status}
              onChange={(e) => onStatusChange(e.target.value as SupportCaseStatus)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white outline-none"
            >
              <option value="aberto">Aberto</option>
              <option value="em_atendimento">Em atendimento</option>
              <option value="aguardando_usuario">Aguardando usuário</option>
              <option value="resolvido">Resolvido</option>
              <option value="fechado">Encerrado</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-neutral-400 mb-1">
              Prioridade
            </label>
            <select
              disabled={isUpdating}
              value={selectedCase.priority}
              onChange={(e) => onPriorityChange(e.target.value as SupportCasePriority)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white outline-none"
            >
              <option value="baixa">Baixa</option>
              <option value="media">Média</option>
              <option value="alta">Alta</option>
              <option value="critica">Crítica</option>
            </select>
          </div>
        </div>
      </div>

      {/* Solicitante & Prefeitura */}
      <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2 text-xs">
        <h4 className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
          Solicitante
        </h4>
        <div className="flex items-start gap-2 text-neutral-700 dark:text-neutral-200">
          <User size={14} className="text-emerald-500 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold truncate">{selectedCase.requester_name}</p>
            {selectedCase.requester_email && (
              <p className="text-[11px] text-neutral-500 truncate">
                {selectedCase.requester_email}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 text-neutral-700 dark:text-neutral-200">
          <Building2 size={14} className="text-emerald-500 shrink-0" />
          <span className="font-semibold truncate">
            {selectedCase.institution_name || selectedCase.institution_id}
          </span>
        </div>
      </div>

      {/* Contexto Técnico */}
      <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2 text-xs">
        <h4 className="text-[10px] font-black uppercase tracking-wider text-neutral-400">
          Contexto técnico (LGPD)
        </h4>
        <div className="space-y-1.5 text-[11px] text-neutral-600 dark:text-neutral-300">
          <p className="flex items-center gap-2">
            <Layers size={13} className="text-neutral-400 shrink-0" />
            <span>
              Módulo: <strong>{selectedCase.module || '—'}</strong>
            </span>
          </p>
          <p className="flex items-center gap-2">
            <Globe size={13} className="text-neutral-400 shrink-0" />
            <span className="truncate font-mono">{selectedCase.route_url || '/'}</span>
          </p>
          <p className="flex items-center gap-2">
            <Monitor size={13} className="text-neutral-400 shrink-0" />
            <span className="truncate">
              {selectedCase.browser_info || '—'} · v{selectedCase.app_version || '—'}
            </span>
          </p>
        </div>

        {selectedCase.last_error && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-1">
            <span className="text-[10px] font-black uppercase text-amber-800 dark:text-amber-300 flex items-center gap-1">
              <AlertTriangle size={11} /> Último erro capturado
            </span>
            <p className="font-mono text-[10px] text-amber-950 dark:text-amber-100 break-words">
              {selectedCase.last_error}
            </p>
          </div>
        )}

        {selectedCase.attachment_path && (
          <button
            type="button"
            onClick={() => void handleOpenAttachment(selectedCase.attachment_path!)}
            className="w-full px-3 py-2 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ExternalLink size={13} /> Abrir print anexado
          </button>
        )}
      </div>
    </div>
  );
};
