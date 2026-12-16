import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Save,
  User,
  Award,
  ShieldCheck,
  AlertTriangle,
  Layers,
  CheckCircle2,
  Ban,
} from 'lucide-react';
import {
  CertificateEventType,
  CertificatePresetTheme,
  CertificateRecipientRole,
  CertificateStatus,
  IssuedCertificate,
} from '../types/certificates';
import { formatCPF } from '../../../lib/masks';

export interface CertificateEditSubmitPayload {
  recipientUpdates: {
    recipient_name: string;
    recipient_document: string;
    recipient_email: string | null;
    recipient_role: CertificateRecipientRole;
    status: CertificateStatus;
  };
  templateUpdates: {
    title: string;
    event_type: CertificateEventType;
    workload_hours: number;
    event_date_start: string;
    event_date_end: string | null;
    issuer_name: string;
    issuer_role: string;
    secretariat_name: string | null;
    preset_theme: CertificatePresetTheme;
    program_content: string | null;
  };
  templateScope: 'single' | 'batch';
}

interface CertificateEditModalProps {
  certificate: IssuedCertificate | null;
  sharedTemplateCount: number;
  activityTypes: Array<{ value: string; label: string }>;
  isSaving: boolean;
  onClose: () => void;
  onSave: (payload: CertificateEditSubmitPayload) => Promise<void>;
}

const PRESET_THEMES: Array<{ value: CertificatePresetTheme; label: string; swatch: string }> = [
  { value: 'classico_azul', label: 'Clássico Azul', swatch: 'bg-blue-700' },
  { value: 'verde_institucional', label: 'Verde Institucional', swatch: 'bg-emerald-700' },
  { value: 'elegante_dourado', label: 'Elegante Dourado', swatch: 'bg-amber-600' },
];

export const CertificateEditModal: React.FC<CertificateEditModalProps> = ({
  certificate,
  sharedTemplateCount,
  activityTypes,
  isSaving,
  onClose,
  onSave,
}) => {
  const [recipientName, setRecipientName] = useState('');
  const [recipientDocument, setRecipientDocument] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientRole, setRecipientRole] = useState<CertificateRecipientRole>('participante');
  const [status, setStatus] = useState<CertificateStatus>('valido');

  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<CertificateEventType>('curso');
  const [workloadHours, setWorkloadHours] = useState<number>(40);
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [issuerName, setIssuerName] = useState('');
  const [issuerRole, setIssuerRole] = useState('');
  const [secretariatName, setSecretariatName] = useState('');
  const [presetTheme, setPresetTheme] = useState<CertificatePresetTheme>('classico_azul');
  const [programContent, setProgramContent] = useState('');
  const [templateScope, setTemplateScope] = useState<'single' | 'batch'>('single');

  useEffect(() => {
    if (!certificate) return;
    const tmpl = certificate.template;
    setRecipientName(certificate.recipient_name || '');
    setRecipientDocument(certificate.recipient_document || '');
    setRecipientEmail(certificate.recipient_email || '');
    setRecipientRole(certificate.recipient_role || 'participante');
    setStatus(certificate.status || 'valido');

    setTitle(tmpl?.title || '');
    setEventType(tmpl?.event_type || 'curso');
    setWorkloadHours(tmpl?.workload_hours ?? 40);
    setDateStart(tmpl?.event_date_start || certificate.created_at.split('T')[0]);
    setDateEnd(tmpl?.event_date_end || '');
    setIssuerName(tmpl?.issuer_name || '');
    setIssuerRole(tmpl?.issuer_role || '');
    setSecretariatName(tmpl?.secretariat_name || '');
    setPresetTheme(tmpl?.preset_theme || 'classico_azul');
    setProgramContent(tmpl?.program_content || '');
    setTemplateScope('single');
  }, [certificate]);

  const hasTemplateChanges = useMemo(() => {
    if (!certificate?.template) return true;
    const t = certificate.template;
    return (
      title.trim() !== (t.title || '') ||
      eventType !== (t.event_type || 'curso') ||
      Number(workloadHours) !== Number(t.workload_hours ?? 40) ||
      dateStart !== (t.event_date_start || '') ||
      (dateEnd || null) !== (t.event_date_end || null) ||
      issuerName.trim() !== (t.issuer_name || '') ||
      issuerRole.trim() !== (t.issuer_role || '') ||
      (secretariatName.trim() || null) !== (t.secretariat_name || null) ||
      presetTheme !== (t.preset_theme || 'classico_azul') ||
      (programContent.trim() || null) !== (t.program_content || null)
    );
  }, [
    certificate,
    title,
    eventType,
    workloadHours,
    dateStart,
    dateEnd,
    issuerName,
    issuerRole,
    secretariatName,
    presetTheme,
    programContent,
  ]);

  if (!certificate) return null;

  const isDeclaration =
    certificate.template?.document_kind === 'declaracao' ||
    certificate.document_kind === 'declaracao' ||
    (certificate.validation_hash || '').toUpperCase().startsWith('DECL-');

  const handleDocChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    if (/^[\d.\-\s]*$/.test(rawVal)) {
      setRecipientDocument(formatCPF(rawVal));
    } else {
      setRecipientDocument(rawVal);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientName.trim()) return;
    if (!title.trim()) return;

    await onSave({
      recipientUpdates: {
        recipient_name: recipientName.trim(),
        recipient_document: recipientDocument.trim() || 'Documento não informado',
        recipient_email: recipientEmail.trim() || null,
        recipient_role: recipientRole,
        status,
      },
      templateUpdates: {
        title: title.trim(),
        event_type: eventType,
        workload_hours: Math.max(1, Number(workloadHours) || 1),
        event_date_start: dateStart || certificate.created_at.split('T')[0],
        event_date_end: dateEnd || null,
        issuer_name: issuerName.trim() || 'Coordenação Pedagógica Municipal',
        issuer_role: issuerRole.trim() || 'Formador(a)',
        secretariat_name: secretariatName.trim() || null,
        preset_theme: presetTheme,
        program_content: programContent.trim() || null,
      },
      templateScope,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* HEADER */}
        <div className="p-5 border-b border-neutral-200 dark:border-neutral-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-black text-neutral-900 dark:text-white">
                Alterar {isDeclaration ? 'Declaração Emitida' : 'Certificado Emitido'}
              </h3>
              <span className="font-mono font-bold text-[11px] bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 px-2.5 py-0.5 rounded-lg">
                {certificate.validation_hash}
              </span>
            </div>
            <p className="text-xs text-neutral-500 mt-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>
                O código de autenticidade e o QR Code permanecem os mesmos após a correção.
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="p-2 rounded-xl text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* FORMULÁRIO */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* SEÇÃO 1: PARTICIPANTE */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              <User className="w-3.5 h-3.5 text-amber-500" />
              <span>Dados do Participante</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-neutral-50 dark:bg-neutral-950/60 p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800">
              <div className="sm:col-span-7">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  CPF ou Matrícula
                </label>
                <input
                  type="text"
                  value={recipientDocument}
                  onChange={handleDocChange}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  E-mail (opcional)
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="participante@municipio.gov.br"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Função / Papel
                </label>
                <select
                  value={recipientRole}
                  onChange={(e) => setRecipientRole(e.target.value as CertificateRecipientRole)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500"
                >
                  <option value="participante">Participante</option>
                  <option value="palestrante">Palestrante</option>
                  <option value="monitor">Monitor(a)</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Status
                </label>
                <div className="inline-flex w-full rounded-xl bg-neutral-100 dark:bg-neutral-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => setStatus('valido')}
                    className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      status === 'valido'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-neutral-500'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    Válido
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('revogado')}
                    className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      status === 'revogado'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-neutral-500'
                    }`}
                  >
                    <Ban className="w-3 h-3" />
                    Revogado
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* SEÇÃO 2: ATIVIDADE / MODELO */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              <Award className="w-3.5 h-3.5 text-amber-500" />
              <span>Dados da Atividade Formativa e Modelo</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-neutral-50 dark:bg-neutral-950/60 p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800">
              <div className="sm:col-span-8">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Título do Curso / Evento *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Tipo de Atividade
                </label>
                <select
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500"
                >
                  {!activityTypes.some((t) => t.value === eventType) && eventType && (
                    <option value={eventType}>{eventType}</option>
                  )}
                  {activityTypes.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Carga Horária (horas)
                </label>
                <input
                  type="number"
                  min={1}
                  max={2000}
                  value={workloadHours}
                  onChange={(e) => setWorkloadHours(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-bold focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Data Início
                </label>
                <input
                  type="date"
                  value={dateStart}
                  onChange={(e) => setDateStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Data Término
                </label>
                <input
                  type="date"
                  value={dateEnd}
                  onChange={(e) => setDateEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Responsável / Assinatura
                </label>
                <input
                  type="text"
                  value={issuerName}
                  onChange={(e) => setIssuerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Cargo do Responsável
                </label>
                <input
                  type="text"
                  value={issuerRole}
                  onChange={(e) => setIssuerRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Secretaria / Órgão Emissor
                </label>
                <input
                  type="text"
                  value={secretariatName}
                  onChange={(e) => setSecretariatName(e.target.value)}
                  placeholder="Secretaria Municipal de Educação"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                  Tema Visual
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {PRESET_THEMES.map((theme) => (
                    <button
                      key={theme.value}
                      type="button"
                      onClick={() => setPresetTheme(theme.value)}
                      className={`px-2 py-2 rounded-xl border text-[10px] font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        presetTheme === theme.value
                          ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${theme.swatch}`} />
                      <span className="truncate">{theme.label.split(' ')[1]}</span>
                    </button>
                  ))}
                </div>
              </div>

              {!isDeclaration && (
                <div className="sm:col-span-12">
                  <label className="block font-bold text-neutral-600 dark:text-neutral-300 mb-1">
                    Conteúdo Programático (Verso do Certificado)
                  </label>
                  <textarea
                    rows={3}
                    value={programContent}
                    onChange={(e) => setProgramContent(e.target.value)}
                    placeholder="Liste os módulos ou temas abordados na formação..."
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}
            </div>
          </div>

          {/* ESCOPO QUANDO MODELO É COMPARTILHADO */}
          {sharedTemplateCount > 1 && hasTemplateChanges && (
            <div className="p-4 rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-black text-amber-900 dark:text-amber-200 block">
                    Este evento possui {sharedTemplateCount} certificados no mesmo lote
                  </span>
                  <span className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                    Escolha onde aplicar as alterações feitas nos dados da atividade (título, carga horária, datas, assinatura ou conteúdo):
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setTemplateScope('single')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    templateScope === 'single'
                      ? 'border-amber-500 bg-white dark:bg-neutral-900 shadow-xs'
                      : 'border-amber-200/70 dark:border-amber-900/50 bg-transparent hover:bg-white/60 dark:hover:bg-neutral-900/50'
                  }`}
                >
                  <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-amber-600" />
                    <span>Apenas este certificado</span>
                  </div>
                  <p className="text-[10px] text-neutral-500 mt-0.5">
                    Os demais {sharedTemplateCount - 1} certificados do lote permanecem inalterados.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setTemplateScope('batch')}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    templateScope === 'batch'
                      ? 'border-amber-500 bg-white dark:bg-neutral-900 shadow-xs'
                      : 'border-amber-200/70 dark:border-amber-900/50 bg-transparent hover:bg-white/60 dark:hover:bg-neutral-900/50'
                  }`}
                >
                  <div className="font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-amber-600" />
                    <span>Todos os {sharedTemplateCount} do lote</span>
                  </div>
                  <p className="text-[10px] text-neutral-500 mt-0.5">
                    Corrige o título, datas, carga horária ou assinatura para todo o evento de uma só vez.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* RODAPÉ */}
          <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 font-bold text-xs hover:bg-neutral-50 dark:hover:bg-neutral-800 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving || !recipientName.trim() || !title.trim()}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-neutral-950 font-black text-xs inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Salvando...' : 'Salvar Alterações'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
