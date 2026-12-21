import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Printer,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import {
  GeneratedGuardianCodeResult,
  generateGuardianActivationCode
} from '../../../lib/api/education';
import { EducationStudentRecord } from '../utils/studentSpreadsheet';
import { generateQrDataUrl } from '../../../utils/qrCodeGenerator';
import { showToast } from '../../../components/ui/Toast';

interface GuardianActivationModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: EducationStudentRecord[];
  institutionName?: string;
}

interface TicketItem extends GeneratedGuardianCodeResult {
  class_name: string;
}

const VALIDITY_OPTIONS = [
  { hours: 72, label: '3 dias (72 horas)' },
  { hours: 168, label: '7 dias (recomendado para agenda)' },
  { hours: 360, label: '15 dias' },
  { hours: 720, label: '30 dias' }
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const GuardianActivationModal: React.FC<GuardianActivationModalProps> = ({
  isOpen,
  onClose,
  students,
  institutionName = 'Rede Municipal de Ensino'
}) => {
  const isSingle = students.length === 1;
  const [guardianName, setGuardianName] = useState('');
  const [relationship, setRelationship] = useState('Responsável');
  const [validHours, setValidHours] = useState<number>(168);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [failedCount, setFailedCount] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const familyPortalUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'https://gestao360.app/familia';
    return `${window.location.origin}/familia`;
  }, []);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    if (students.length === 0 || isGenerating) return;
    setIsGenerating(true);
    setFailedCount(0);
    const generated: TicketItem[] = [];
    let errors = 0;

    for (const st of students) {
      const res = await generateGuardianActivationCode({
        studentId: st.id,
        guardianName: isSingle ? guardianName.trim() || undefined : undefined,
        relationship: isSingle ? relationship : 'Responsável',
        validHours
      });
      if (res.data) {
        generated.push({
          ...res.data,
          class_name: st.class_name || 'Sem Turma'
        });
      } else {
        errors += 1;
      }
    }

    setTickets(generated);
    setFailedCount(errors);
    setIsGenerating(false);

    if (generated.length > 0 && errors === 0) {
      showToast(
        generated.length === 1
          ? 'Código de ativação gerado com sucesso!'
          : `${generated.length} códigos de ativação gerados!`,
        'success'
      );
    } else if (generated.length > 0) {
      showToast(
        `${generated.length} gerado(s), ${errors} com erro. Verifique se os alunos estão sincronizados no banco.`,
        'warning'
      );
    } else {
      showToast(
        'Não foi possível gerar os códigos. Confirme se os alunos já estão salvos no Supabase e se você tem permissão.',
        'error'
      );
    }
  };

  const handleCopyCode = async (ticket: TicketItem) => {
    const message = [
      `Portal Família & Escola — ${institutionName}`,
      `Aluno(a): ${ticket.student_name} (${ticket.class_name})`,
      `Acesse: ${familyPortalUrl}`,
      `Código de Ativação: ${ticket.activation_code}`,
      `Validade: ${ticket.expires_at ? new Date(ticket.expires_at).toLocaleDateString('pt-BR') : '7 dias'}`,
      'No primeiro acesso, informe este código + o CPF do aluno e crie seu PIN de 4 a 6 dígitos.'
    ].join('\n');

    try {
      await navigator.clipboard.writeText(message);
      setCopiedId(ticket.student_id);
      showToast('Convite e código copiados! Pronto para enviar no WhatsApp.', 'success');
      window.setTimeout(() => setCopiedId(null), 2500);
    } catch {
      showToast('Não foi possível copiar automaticamente. Selecione o código manualmente.', 'warning');
    }
  };

  const handlePrintTickets = async () => {
    if (tickets.length === 0 || isPrinting) return;
    setIsPrinting(true);
    try {
      const qrDataUrl = await generateQrDataUrl(familyPortalUrl, 160);
      const printWin = window.open('', '_blank', 'width=960,height=720');
      if (!printWin) {
        showToast('Permita pop-ups no navegador para abrir a folha de impressão.', 'warning');
        return;
      }

      const cardsHtml = tickets
        .map((t) => {
          const expiresLabel = t.expires_at
            ? new Date(t.expires_at).toLocaleDateString('pt-BR')
            : `${Math.round(validHours / 24)} dias`;
          return `
            <div class="ticket">
              <div class="ticket-header">
                <div>
                  <div class="school">${escapeHtml(institutionName)}</div>
                  <div class="title">Acesso ao App Família &amp; Escola</div>
                </div>
                <div class="badge">${escapeHtml(t.class_name)}</div>
              </div>
              <div class="ticket-body">
                <div class="info">
                  <div class="label">Estudante</div>
                  <div class="student">${escapeHtml(t.student_name)}</div>
                  <div class="label" style="margin-top:8px;">Código de Ativação (uso único)</div>
                  <div class="code">${escapeHtml(t.activation_code)}</div>
                  <div class="meta">Válido até ${escapeHtml(expiresLabel)}</div>
                  <ol class="steps">
                    <li>Aponte a câmera para o QR Code ou acesse <strong>${escapeHtml(familyPortalUrl)}</strong></li>
                    <li>Toque em <strong>Primeiro Acesso</strong> e digite o código acima + <strong>CPF do aluno</strong></li>
                    <li>Crie seu <strong>PIN pessoal</strong> para acompanhar notas, frequência e recados</li>
                  </ol>
                </div>
                <div class="qr-box">
                  ${qrDataUrl ? `<img src="${qrDataUrl}" alt="QR Code Portal da Família" />` : ''}
                  <span>Escaneie com o celular</span>
                </div>
              </div>
            </div>
          `;
        })
        .join('');

      const htmlDoc = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Bilhetes de Ativação — Portal da Família</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; margin: 12mm; color: #111827; background: #fff; }
    .grid { display: grid; grid-template-columns: 1fr; gap: 10mm; }
    .ticket { border: 1.5px dashed #9ca3af; border-radius: 12px; padding: 14px 16px; page-break-inside: avoid; }
    .ticket-header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px; margin-bottom: 10px; }
    .school { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #4f46e5; letter-spacing: 0.04em; }
    .title { font-size: 15px; font-weight: 900; color: #111827; margin-top: 2px; }
    .badge { font-size: 11px; font-weight: 800; background: #eef2ff; color: #3730a3; padding: 4px 10px; border-radius: 999px; }
    .ticket-body { display: flex; gap: 16px; align-items: center; justify-content: space-between; }
    .info { flex: 1; }
    .label { font-size: 10px; text-transform: uppercase; font-weight: 700; color: #6b7280; }
    .student { font-size: 15px; font-weight: 800; color: #111827; margin-top: 2px; }
    .code { display: inline-block; margin-top: 4px; font-family: "Courier New", monospace; font-size: 20px; font-weight: 900; letter-spacing: 2px; background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; padding: 6px 12px; border-radius: 8px; }
    .meta { font-size: 10px; color: #6b7280; margin-top: 4px; }
    .steps { margin: 10px 0 0 16px; padding: 0; font-size: 11px; line-height: 1.45; color: #374151; }
    .qr-box { width: 125px; text-align: center; flex-shrink: 0; }
    .qr-box img { width: 116px; height: 116px; display: block; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; padding: 4px; }
    .qr-box span { display: block; font-size: 9px; font-weight: 700; color: #6b7280; margin-top: 4px; }
    @media print {
      body { margin: 8mm; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="grid">${cardsHtml}</div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

      printWin.document.open();
      printWin.document.write(htmlDoc);
      printWin.document.close();
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <KeyRound size={20} />
            </div>
            <div>
              <h4 className="text-base font-black text-neutral-900 dark:text-white">
                {isSingle
                  ? `Código de Ativação — ${students[0].name}`
                  : `Gerar Códigos de Ativação (${students.length} alunos)`}
              </h4>
              <p className="text-xs text-neutral-500">
                Libere o 1º acesso seguro dos pais/responsáveis no Portal da Família ({familyPortalUrl})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {tickets.length === 0 ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-indigo-50/80 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/25 flex items-start gap-3 text-xs text-indigo-900 dark:text-indigo-200">
                <ShieldCheck size={18} className="shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                <div>
                  <p className="font-black">Como funciona o acesso dos pais:</p>
                  <p className="mt-1 opacity-90">
                    Cada código gerado tem uso único e formato <strong>FAM-XXXX-XXXX</strong>. O responsável acessa{' '}
                    <strong>/familia</strong>, digita o código + CPF do estudante e cria um PIN pessoal para acompanhar
                    boletim, frequência e recados.
                  </p>
                </div>
              </div>

              {isSingle ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                      Nome do Responsável (opcional)
                    </label>
                    <input
                      type="text"
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      placeholder="Ex: Maria da Silva"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                      Parentesco
                    </label>
                    <select
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                    >
                      <option value="Responsável">Responsável Legal</option>
                      <option value="Mãe">Mãe</option>
                      <option value="Pai">Pai</option>
                      <option value="Avô/Avó">Avô / Avó</option>
                      <option value="Tio/Tia">Tio / Tia</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-700 flex items-center gap-3 text-xs">
                  <Users size={18} className="text-indigo-500 shrink-0" />
                  <span className="font-semibold text-neutral-700 dark:text-neutral-200">
                    Serão emitidos <strong>{students.length}</strong> códigos individuais (um por aluno) prontos para
                    impressão em folha A4 e envio na agenda escolar.
                  </span>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-black uppercase text-neutral-500 mb-1">
                  Prazo de validade do código
                </label>
                <select
                  value={validHours}
                  onChange={(e) => setValidHours(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm font-bold"
                >
                  {VALIDITY_OPTIONS.map((opt) => (
                    <option key={opt.hours} value={opt.hours}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleGenerate()}
                className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-neutral-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Gerando códigos seguros...</span>
                  </>
                ) : (
                  <>
                    <KeyRound size={16} />
                    <span>{isSingle ? 'Gerar Código de Ativação' : `Gerar ${students.length} Códigos Agora`}</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30">
                <div className="text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-black">
                    {tickets.length} código(s) pronto(s) para entrega!
                    {failedCount > 0 ? ` (${failedCount} não gerado(s))` : ''}
                  </p>
                  <p className="opacity-85 mt-0.5">
                    Imprima os bilhetes com QR Code ou copie o convite para enviar pelo WhatsApp da turma.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isPrinting}
                  onClick={() => void handlePrintTickets()}
                  className="px-4 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                >
                  <Printer size={14} />
                  <span>{isPrinting ? 'Preparando...' : 'Imprimir Bilhetes (A4)'}</span>
                </button>
              </div>

              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
                {tickets.map((t) => (
                  <div
                    key={`${t.student_id}-${t.activation_code}`}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-neutral-900"
                  >
                    <div>
                      <div className="text-sm font-black text-neutral-900 dark:text-white">
                        {t.student_name}
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        {t.class_name} · Válido até{' '}
                        {t.expires_at ? new Date(t.expires_at).toLocaleDateString('pt-BR') : '—'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 font-mono text-sm font-black text-amber-800 dark:text-amber-300 tracking-wider">
                        {t.activation_code}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyCode(t)}
                        className="px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        title="Copiar convite para WhatsApp"
                      >
                        {copiedId === t.student_id ? (
                          <>
                            <Check size={13} className="text-emerald-600" />
                            <span className="text-emerald-600">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
