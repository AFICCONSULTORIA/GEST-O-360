import React, { useMemo, useState } from 'react';
import { premiacoesErrorMessage } from '../premiacoesService';
import { FileCheck2, Upload, Plus, ExternalLink, Trash2, AlertTriangle, CheckCircle2, XCircle, Search } from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { showToast } from '../../../../components/ui/Toast';
import { DOCUMENTO_TIPOS, DocumentoValidacao, PremiacaoDocumento, PremiacoesBundle } from '../types';
import { logPremiacoesAudit, uploadPremiacaoDocumentFile } from '../premiacoesService';

interface DocumentacaoManagerProps {
  institutionId: string;
  userName: string;
  canEdit: boolean;
  canDelete: boolean;
  bundle: PremiacoesBundle;
  onRefresh: () => Promise<void>;
}

export const DocumentacaoManager: React.FC<DocumentacaoManagerProps> = ({
  institutionId,
  userName,
  canEdit,
  canDelete,
  bundle,
  onRefresh
}) => {
  const { documentos, premiacoes, requisitos } = bundle;
  const [premFilter, setPremFilter] = useState('todas');
  const [valFilter, setValFilter] = useState('todos');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    nome: '',
    tipo: 'lei_municipal',
    premiacao_id: premiacoes[0]?.id || '',
    requisito_id: '',
    data_emissao: new Date().toISOString().slice(0, 10),
    data_validade: '',
    observacoes: ''
  });

  const todayIso = new Date().toISOString().slice(0, 10);

  const alerts = useMemo(() => {
    const vencidos = documentos.filter(d => d.data_validade && d.data_validade < todayIso).length;
    const pendentesValidacao = documentos.filter(d => d.situacao_validacao === 'pendente').length;
    const requisitosSemDoc = requisitos.filter(r => {
      if (r.status === 'nao_aplicavel' || !r.exige_documento) return false;
      return !documentos.some(d => d.requisito_id === r.id && d.situacao_validacao !== 'rejeitado');
    });
    return { vencidos, pendentesValidacao, requisitosSemDoc };
  }, [documentos, requisitos, todayIso]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documentos.filter(d => {
      if (premFilter !== 'todas' && d.premiacao_id !== premFilter) return false;
      if (valFilter !== 'todos' && d.situacao_validacao !== valFilter) return false;
      if (q && !`${d.nome} ${d.tipo} ${d.responsavel_envio || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [documentos, premFilter, valFilter, search]);

  const handleUploadAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim() || !form.premiacao_id || !form.requisito_id) {
      showToast('Informe o nome, a premiação e o requisito vinculado.', 'warning');
      return;
    }
    setIsSaving(true);
    try {
      let arquivo_url: string | null = null;
      let arquivo_nome: string | null = null;
      if (selectedFile) {
        const up = await uploadPremiacaoDocumentFile(institutionId, selectedFile);
        arquivo_url = up.url;
        arquivo_nome = up.fileName;
      }

      const { error } = await supabase.from('edu_premiacoes_documentos').insert({
        institution_id: institutionId,
        nome: form.nome.trim(),
        tipo: form.tipo,
        premiacao_id: form.premiacao_id,
        requisito_id: form.requisito_id,
        data_emissao: form.data_emissao || null,
        data_validade: form.data_validade || null,
        responsavel_envio: userName,
        arquivo_url,
        arquivo_nome,
        situacao_validacao: 'pendente',
        observacoes: form.observacoes.trim() || null
      });
      if (error) throw error;

      await logPremiacoesAudit(institutionId, 'documento', 'ANEXAR', `Documento "${form.nome.trim()}" anexado.`, userName);
      showToast('Documento comprobatório salvo com sucesso.', 'success');
      setShowModal(false);
      setSelectedFile(null);
      await onRefresh();
    } catch (err) {
      showToast(`Erro ao salvar documento: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleValidate = async (doc: PremiacaoDocumento, status: DocumentoValidacao) => {
    const { error } = await supabase
      .from('edu_premiacoes_documentos')
      .update({
        situacao_validacao: status,
        validado_por: userName,
        validado_em: new Date().toISOString()
      })
      .eq('id', doc.id)
      .eq('institution_id', institutionId);
    if (!error) {
      await logPremiacoesAudit(institutionId, 'documento', 'VALIDACAO', `Documento "${doc.nome}" marcado como ${status}.`, userName, doc.id);
      showToast(`Documento marcado como ${status}.`, 'success');
      await onRefresh();
    }
  };

  const handleDelete = async (doc: PremiacaoDocumento) => {
    if (!confirm(`Excluir o documento "${doc.nome}"?`)) return;
    const { error } = await supabase.from('edu_premiacoes_documentos').delete().eq('id', doc.id).eq('institution_id', institutionId);
    if (!error) {
      showToast('Documento removido.', 'success');
      await onRefresh();
    }
  };

  return (
    <div className="space-y-5">
      {/* ALERTAS DE DOCUMENTAÇÃO */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-center gap-3">
          <AlertTriangle size={20} className="text-rose-600 shrink-0" />
          <div>
            <p className="text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">Requisitos sem Documento</p>
            <p className="text-xl font-black text-rose-900 dark:text-white">{alerts.requisitosSemDoc.length}</p>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex items-center gap-3">
          <FileCheck2 size={20} className="text-amber-600 shrink-0" />
          <div>
            <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">Pendentes de Validação</p>
            <p className="text-xl font-black text-amber-900 dark:text-white">{alerts.pendentesValidacao}</p>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <XCircle size={20} className="text-slate-500 shrink-0" />
          <div>
            <p className="text-[10px] font-bold uppercase text-slate-500">Documentos Vencidos</p>
            <p className="text-xl font-black text-slate-900 dark:text-white">{alerts.vencidos}</p>
          </div>
        </div>
      </div>

      {/* BARRA DE FILTROS */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar documento..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs" />
          </div>
          <select value={premFilter} onChange={e => setPremFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold max-w-[220px]">
            <option value="todas">Todas Premiações</option>
            {premiacoes.map(p => <option key={p.id} value={p.id}>{p.sigla || p.nome}</option>)}
          </select>
          <select value={valFilter} onChange={e => setValFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold">
            <option value="todos">Todas Validações</option>
            <option value="pendente">Pendente</option>
            <option value="validado">Validado</option>
            <option value="rejeitado">Rejeitado</option>
          </select>
        </div>

        {canEdit && (
          <button type="button" onClick={() => setShowModal(true)} className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs self-start lg:self-auto">
            <Upload size={14} /> Anexar Documento
          </button>
        )}
      </div>

      {/* LISTA DE DOCUMENTOS */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-xs">
        {filtered.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <FileCheck2 size={32} className="mx-auto text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Nenhum documento comprobatório anexado</p>
            <p className="text-xs text-slate-400 mt-1">Anexe leis, decretos, portarias, atas, relatórios e certificados vinculados aos requisitos.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-2.5 px-3">Documento / Tipo</th>
                  <th className="py-2.5 px-3">Premiação & Requisito</th>
                  <th className="py-2.5 px-3">Emissão / Validade</th>
                  <th className="py-2.5 px-3">Validação</th>
                  <th className="py-2.5 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(doc => {
                  const prem = premiacoes.find(p => p.id === doc.premiacao_id);
                  const req = requisitos.find(r => r.id === doc.requisito_id);
                  const tipoLabel = DOCUMENTO_TIPOS.find(t => t.value === doc.tipo)?.label || doc.tipo;
                  const expired = Boolean(doc.data_validade && doc.data_validade < todayIso);
                  return (
                    <tr key={doc.id} className="border-b border-slate-100 dark:border-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-3">
                        <p className="font-bold text-slate-900 dark:text-white">{doc.nome}</p>
                        <span className="text-[10px] text-slate-400">{tipoLabel} • Enviado por {doc.responsavel_envio || '—'}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-bold text-indigo-600 dark:text-indigo-400 block">{prem?.sigla || prem?.nome || '—'}</span>
                        <span className="text-[10px] text-slate-500 line-clamp-1">{req?.titulo || '—'}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span>{doc.data_emissao ? new Date(`${doc.data_emissao}T00:00:00`).toLocaleDateString('pt-BR') : '—'}</span>
                        {doc.data_validade && (
                          <span className={`block text-[10px] font-bold ${expired ? 'text-rose-600' : 'text-slate-400'}`}>
                            Val: {new Date(`${doc.data_validade}T00:00:00`).toLocaleDateString('pt-BR')} {expired && '(Vencido)'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          doc.situacao_validacao === 'validado'
                            ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            : doc.situacao_validacao === 'rejeitado'
                              ? 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                        }`}>
                          {doc.situacao_validacao}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {doc.arquivo_url && (
                          <a href={doc.arquivo_url} target="_blank" rel="noreferrer" className="inline-flex p-1.5 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950 rounded-lg" title="Abrir arquivo">
                            <ExternalLink size={14} />
                          </a>
                        )}
                        {canEdit && doc.situacao_validacao !== 'validado' && (
                          <button type="button" onClick={() => handleValidate(doc, 'validado')} className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950 rounded-lg" title="Validar documento">
                            <CheckCircle2 size={14} />
                          </button>
                        )}
                        {canDelete && (
                          <button type="button" onClick={() => handleDelete(doc)} className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg" title="Excluir">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL ANEXAR DOCUMENTO */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 w-full max-w-lg shadow-2xl">
            <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">Anexar Documento Comprobatório</h3>
            <form onSubmit={handleUploadAndSave} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-500 block mb-1">Nome do Documento *</label>
                <input required value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} placeholder="Ex: Lei Municipal da Política de Alfabetização" className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Tipo</label>
                  <select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    {DOCUMENTO_TIPOS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Premiação *</label>
                  <select required value={form.premiacao_id} onChange={e => setForm({ ...form, premiacao_id: e.target.value, requisito_id: '' })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                    <option value="">Selecione...</option>
                    {premiacoes.map(p => <option key={p.id} value={p.id}>{p.sigla || p.nome}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-500 block mb-1">Requisito Comprovado *</label>
                <select required value={form.requisito_id} onChange={e => setForm({ ...form, requisito_id: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700">
                  <option value="">Selecione o requisito...</option>
                  {requisitos.filter(r => r.premiacao_id === form.premiacao_id).map(r => (
                    <option key={r.id} value={r.id}>{r.codigo ? `${r.codigo} — ` : ''}{r.titulo}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Data de Emissão</label>
                  <input type="date" value={form.data_emissao} onChange={e => setForm({ ...form, data_emissao: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
                <div>
                  <label className="font-bold text-slate-500 block mb-1">Validade (Opcional)</label>
                  <input type="date" value={form.data_validade} onChange={e => setForm({ ...form, data_validade: e.target.value })} className="w-full p-2.5 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-500 block mb-1">Arquivo (PDF, Imagem, Planilha)</label>
                <input type="file" onChange={e => setSelectedFile(e.target.files?.[0] || null)} className="w-full p-2 rounded-xl border dark:bg-slate-800 dark:border-slate-700" />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-100 dark:bg-slate-800 rounded-xl font-bold">Cancelar</button>
                <button type="submit" disabled={isSaving} className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold">
                  {isSaving ? 'Enviando...' : 'Salvar Documento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
