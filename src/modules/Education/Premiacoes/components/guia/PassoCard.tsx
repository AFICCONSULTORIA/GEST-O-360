import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  Paperclip,
  RotateCcw,
  Scale,
  Trash2,
  UploadCloud
} from 'lucide-react';
import { showToast } from '../../../../../components/ui/Toast';
import type { Premiacao, PremiacaoDocumento, PremiacaoRequisito } from '../../types';
import type { GuiaPasso } from '../../guia';
import {
  attachFilesToRequisito,
  deletePremiacaoDocumento,
  premiacoesErrorMessage,
  updateRequisitoPlanejamento,
  updateRequisitoStatus
} from '../../premiacoesService';

interface PassoCardProps {
  numero: number;
  premiacao: Premiacao;
  requisito: PremiacaoRequisito;
  guia: GuiaPasso | null;
  documentos: PremiacaoDocumento[];
  isProximo: boolean;
  defaultOpen: boolean;
  institutionId: string;
  userName: string;
  canEdit: boolean;
  onRefresh: () => Promise<void>;
}

const STATUS_STYLE: Record<PremiacaoRequisito['status'], { label: string; chip: string; bubble: string }> = {
  pendente: { label: 'A fazer', chip: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300', bubble: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200' },
  em_andamento: { label: 'Em andamento', chip: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300', bubble: 'bg-amber-500 text-white' },
  concluido: { label: 'Concluído', chip: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300', bubble: 'bg-emerald-600 text-white' },
  nao_aplicavel: { label: 'Não se aplica', chip: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400', bubble: 'bg-slate-300 text-slate-600 dark:bg-slate-700 dark:text-slate-400' }
};

export const PassoCard: React.FC<PassoCardProps> = ({
  numero,
  premiacao,
  requisito,
  guia,
  documentos,
  isProximo,
  defaultOpen,
  institutionId,
  userName,
  canEdit,
  onRefresh
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [isBusy, setIsBusy] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [descricao, setDescricao] = useState('');
  const [naMode, setNaMode] = useState(false);
  const [naJustificativa, setNaJustificativa] = useState(requisito.justificativa_nao_aplicavel || '');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const style = STATUS_STYLE[requisito.status];
  const docsValidos = documentos.filter(d => d.situacao_validacao !== 'rejeitado');
  const faltaArquivo = requisito.exige_documento && requisito.status !== 'nao_aplicavel' && docsValidos.length === 0;
  const atrasado = Boolean(
    requisito.prazo && requisito.status !== 'concluido' && requisito.status !== 'nao_aplicavel' && requisito.prazo < new Date().toISOString().slice(0, 10)
  );

  const run = async (action: () => Promise<void>, successMsg?: string) => {
    setIsBusy(true);
    try {
      await action();
      if (successMsg) showToast(successMsg, 'success');
      await onRefresh();
    } catch (err) {
      showToast(premiacoesErrorMessage(err), 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !canEdit) return;
    const files = Array.from(fileList);
    void run(async () => {
      await attachFilesToRequisito({ institutionId, premiacaoId: premiacao.id, requisito, files, userName, descricaoEvidencia: descricao });
      setDescricao('');
    }, `${files.length} arquivo(s) juntado(s) à pasta deste passo.`);
  };

  const handleConcluir = () => {
    if (faltaArquivo && !confirm('Este passo ainda não tem nenhum arquivo comprobatório. Concluir mesmo assim?')) return;
    void run(() => updateRequisitoStatus(institutionId, requisito.id, 'concluido', userName), 'Passo concluído!');
  };

  const handleNaoAplica = (e: React.FormEvent) => {
    e.preventDefault();
    if (!naJustificativa.trim()) return;
    void run(async () => {
      await updateRequisitoStatus(institutionId, requisito.id, 'nao_aplicavel', userName, naJustificativa.trim());
      setNaMode(false);
    }, 'Passo marcado como não aplicável.');
  };

  const handlePlanejamento = (field: 'responsavel_nome' | 'prazo', value: string) => {
    const current = field === 'prazo' ? requisito.prazo || '' : requisito.responsavel_nome || '';
    if (value === current) return;
    void run(() => updateRequisitoPlanejamento(institutionId, requisito.id, { [field]: value || null }));
  };

  const handleRemoveDoc = (doc: PremiacaoDocumento) => {
    if (!confirm(`Remover o arquivo "${doc.nome}" desta pasta?`)) return;
    void run(() => deletePremiacaoDocumento(institutionId, doc.id), 'Arquivo removido.');
  };

  return (
    <div
      className={`rounded-2xl border bg-white dark:bg-slate-900 transition-shadow ${
        isProximo ? 'border-indigo-400 dark:border-indigo-600 shadow-md shadow-indigo-500/10' : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <button type="button" onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-3 p-4 text-left">
        <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${style.bubble}`}>
          {requisito.status === 'concluido' ? <CheckCircle2 size={16} /> : numero}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
            {isProximo && <span className="px-1.5 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-black uppercase">Próximo passo</span>}
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${style.chip}`}>{style.label}</span>
            {faltaArquivo && <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">Sem arquivo</span>}
            {atrasado && <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-rose-600 text-white">Prazo vencido</span>}
          </div>
          <p className={`text-sm font-bold ${requisito.status === 'nao_aplicavel' ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'}`}>
            {requisito.titulo}
          </p>
        </div>
        <span className="flex items-center gap-1 text-[11px] font-bold text-slate-500 shrink-0">
          <Paperclip size={12} /> {docsValidos.length}
        </span>
        <ChevronDown size={16} className={`text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 pl-[3.75rem] space-y-4">
          {requisito.descricao && <p className="text-xs text-slate-600 dark:text-slate-300">{requisito.descricao}</p>}

          {guia && (
            <div className="grid md:grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3">
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-2">O que fazer</p>
                <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200 list-decimal pl-4">
                  {guia.comoFazer.map(item => <li key={item}>{item}</li>)}
                </ol>
              </div>
              <div className="rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 p-3">
                <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 mb-2">Arquivos para juntar</p>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                  {guia.evidencias.map(item => (
                    <li key={item} className="flex gap-1.5"><FileText size={13} className="text-indigo-500 shrink-0 mt-0.5" /> {item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {(guia?.baseLegal || guia?.atencao) && (
            <div className="space-y-1.5 text-[11px]">
              {guia.baseLegal && <p className="flex gap-1.5 text-slate-500"><Scale size={13} className="shrink-0 mt-0.5" /> {guia.baseLegal}</p>}
              {guia.atencao && <p className="flex gap-1.5 text-amber-700 dark:text-amber-300 font-semibold"><AlertTriangle size={13} className="shrink-0 mt-0.5" /> {guia.atencao}</p>}
            </div>
          )}

          {requisito.status === 'nao_aplicavel' && requisito.justificativa_nao_aplicavel && (
            <p className="text-xs text-slate-500 italic">Justificativa: {requisito.justificativa_nao_aplicavel}</p>
          )}

          {/* PASTA DO PASSO */}
          <div className="space-y-2">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Pasta deste passo</p>
            {documentos.length > 0 && (
              <ul className="space-y-1">
                {documentos.map(doc => (
                  <li key={doc.id} className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                    <FileText size={14} className={doc.situacao_validacao === 'rejeitado' ? 'text-rose-500' : 'text-slate-400'} />
                    <span className={`flex-1 truncate font-medium ${doc.situacao_validacao === 'rejeitado' ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>{doc.nome}</span>
                    {doc.arquivo_url && (
                      <a href={doc.arquivo_url} target="_blank" rel="noreferrer" className="text-indigo-600 dark:text-indigo-400 font-bold flex items-center gap-1">
                        Abrir <ExternalLink size={11} />
                      </a>
                    )}
                    {canEdit && (
                      <button type="button" onClick={() => handleRemoveDoc(doc)} className="text-slate-400 hover:text-rose-600" aria-label="Remover arquivo">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {canEdit && requisito.status !== 'nao_aplicavel' && (
              <div
                onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={e => { e.preventDefault(); setIsDragging(false); handleFiles(e.dataTransfer.files); }}
                className={`rounded-xl border-2 border-dashed p-3 flex flex-col sm:flex-row sm:items-center gap-2 transition-colors ${
                  isDragging ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/40' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <input
                  value={descricao}
                  onChange={e => setDescricao(e.target.value)}
                  placeholder="Descrição opcional (ex.: Lei nº 123/2025)"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-xs"
                />
                <input ref={fileInputRef} type="file" multiple className="hidden" onChange={e => { handleFiles(e.target.files); e.target.value = ''; }} />
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                >
                  <UploadCloud size={14} /> {isBusy ? 'Enviando...' : 'Juntar arquivos'}
                </button>
                <span className="text-[10px] text-slate-400 hidden sm:inline">ou arraste aqui</span>
              </div>
            )}
          </div>

          {/* PLANEJAMENTO */}
          <div className="grid sm:grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">
              <span className="font-bold text-slate-500">Responsável</span>
              <input
                key={`resp-${requisito.updated_at}`}
                defaultValue={requisito.responsavel_nome || ''}
                disabled={!canEdit}
                onBlur={e => handlePlanejamento('responsavel_nome', e.target.value.trim())}
                placeholder="Quem cuida deste passo"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-500">Prazo interno</span>
              <input
                type="date"
                key={`prazo-${requisito.updated_at}`}
                defaultValue={requisito.prazo || ''}
                disabled={!canEdit}
                onBlur={e => handlePlanejamento('prazo', e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
          </div>

          {/* AÇÕES */}
          {canEdit && (
            <div className="flex flex-wrap gap-2 pt-1">
              {requisito.status !== 'concluido' && requisito.status !== 'nao_aplicavel' && (
                <button type="button" disabled={isBusy} onClick={handleConcluir} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5">
                  <CheckCircle2 size={14} /> Concluir passo
                </button>
              )}
              {(requisito.status === 'concluido' || requisito.status === 'nao_aplicavel') && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void run(() => updateRequisitoStatus(institutionId, requisito.id, 'em_andamento', userName), 'Passo reaberto.')}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5"
                >
                  <RotateCcw size={14} /> Reabrir
                </button>
              )}
              {requisito.status !== 'nao_aplicavel' && !naMode && (
                <button type="button" onClick={() => setNaMode(true)} className="px-4 py-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1.5">
                  <Ban size={14} /> Não se aplica
                </button>
              )}
            </div>
          )}

          {naMode && (
            <form onSubmit={handleNaoAplica} className="flex flex-col sm:flex-row gap-2">
              <input
                autoFocus
                required
                value={naJustificativa}
                onChange={e => setNaJustificativa(e.target.value)}
                placeholder="Por que este passo não se aplica ao município?"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 dark:bg-slate-800 text-xs"
              />
              <button type="submit" disabled={isBusy} className="px-3 py-2 rounded-lg bg-slate-800 text-white text-xs font-bold">Confirmar</button>
              <button type="button" onClick={() => setNaMode(false)} className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold">Cancelar</button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
