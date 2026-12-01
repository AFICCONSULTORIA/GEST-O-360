import React, { useMemo, useState } from 'react';
import { BarChart3, BookOpen, Plus, Sparkles, Star, X } from 'lucide-react';
import { SupportCaseWithAssignment } from '../../../lib/api/supportDesk';
import {
  SupportArticle,
  SupportMacro,
  computeSupportDeskMetrics,
  saveSupportArticle,
  saveSupportMacro
} from '../../../lib/api/supportKnowledge';
import { showToast } from '../../../components/ui/Toast';

interface SupportManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  cases: SupportCaseWithAssignment[];
  articles: SupportArticle[];
  macros: SupportMacro[];
  canManage: boolean;
  onRefreshKnowledge: () => void;
}

export const SupportManagementModal: React.FC<SupportManagementModalProps> = ({
  isOpen,
  onClose,
  cases,
  articles,
  macros,
  canManage,
  onRefreshKnowledge
}) => {
  const [tab, setTab] = useState<'metrics' | 'articles' | 'macros'>('metrics');
  const [artTitle, setArtTitle] = useState('');
  const [artModule, setArtModule] = useState('geral');
  const [artSummary, setArtSummary] = useState('');
  const [artContent, setArtContent] = useState('');
  const [macShortcut, setMacShortcut] = useState('');
  const [macTitle, setMacTitle] = useState('');
  const [macContent, setMacContent] = useState('');
  const [saving, setSaving] = useState(false);

  const metrics = useMemo(() => computeSupportDeskMetrics(cases), [cases]);

  if (!isOpen) return null;

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!artTitle.trim() || !artSummary.trim() || !artContent.trim()) return;
    setSaving(true);
    const res = await saveSupportArticle({
      title: artTitle,
      moduleKey: artModule,
      summary: artSummary,
      content: artContent
    });
    setSaving(false);
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    showToast('Artigo publicado na base de conhecimento.', 'success');
    setArtTitle('');
    setArtSummary('');
    setArtContent('');
    onRefreshKnowledge();
  };

  const handleSaveMacro = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!macShortcut.trim() || !macTitle.trim() || !macContent.trim()) return;
    setSaving(true);
    const res = await saveSupportMacro({
      shortcut: macShortcut,
      title: macTitle,
      category: 'atendimento',
      content: macContent
    });
    setSaving(false);
    if (res.error) {
      showToast(res.error, 'error');
      return;
    }
    showToast('Resposta pronta salva.', 'success');
    setMacShortcut('');
    setMacTitle('');
    setMacContent('');
    onRefreshKnowledge();
  };

  return (
    <div className="fixed inset-0 z-[190] bg-neutral-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-neutral-900 w-full max-w-3xl rounded-3xl shadow-2xl border border-neutral-200 dark:border-neutral-800 overflow-hidden">
        <div className="px-6 py-4 bg-neutral-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BarChart3 size={18} className="text-emerald-400" />
            <div>
              <h3 className="text-sm font-black">Gestão, Indicadores & Base de Conhecimento</h3>
              <p className="text-[11px] text-neutral-400">
                Acompanhamento de SLA sem planilha, artigos de autoatendimento e macros da equipe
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

        <div className="px-6 pt-4 pb-3 border-b border-neutral-100 dark:border-neutral-800 flex gap-2 flex-wrap">
          {[
            { id: 'metrics', label: 'Indicadores & SLA', icon: BarChart3 },
            { id: 'articles', label: `Base de Conhecimento (${articles.length})`, icon: BookOpen },
            { id: 'macros', label: `Respostas Prontas (${macros.length})`, icon: Sparkles }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'metrics' | 'articles' | 'macros')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                tab === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
              }`}
            >
              <t.icon size={13} /> {t.label}
            </button>
          ))}
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto space-y-5">
          {tab === 'metrics' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
                <span className="text-[10px] font-black uppercase text-neutral-400">Total de chamados</span>
                <p className="text-2xl font-black text-neutral-900 dark:text-white mt-1">{metrics.total}</p>
              </div>
              <div className="p-4 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800">
                <span className="text-[10px] font-black uppercase text-sky-700 dark:text-sky-300">Em aberto</span>
                <p className="text-2xl font-black text-sky-700 dark:text-sky-300 mt-1">{metrics.openCount}</p>
                <p className="text-[10px] text-sky-600">Sem dono: {metrics.unassignedCount}</p>
              </div>
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
                <span className="text-[10px] font-black uppercase text-rose-700 dark:text-rose-300">SLA em risco</span>
                <p className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-1">{metrics.slaAtRiskCount}</p>
                <p className="text-[10px] text-rose-600">Vencendo em ≤ 60 min</p>
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                <span className="text-[10px] font-black uppercase text-emerald-700 dark:text-emerald-300">Resolvidos</span>
                <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">{metrics.resolvedCount}</p>
              </div>
              <div className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700">
                <span className="text-[10px] font-black uppercase text-neutral-400">1ª resposta média</span>
                <p className="text-2xl font-black text-neutral-900 dark:text-white mt-1">
                  {metrics.avgFirstResponseMinutes !== null ? `${metrics.avgFirstResponseMinutes} min` : '—'}
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <span className="text-[10px] font-black uppercase text-amber-700 dark:text-amber-300">Satisfação média</span>
                <p className="text-2xl font-black text-amber-700 dark:text-amber-300 mt-1 flex items-center gap-1">
                  <Star size={18} className="fill-amber-500 text-amber-500" />
                  {metrics.avgRating !== null ? metrics.avgRating.toFixed(1) : '—'}
                </p>
                <p className="text-[10px] text-amber-700">{metrics.ratedCount} avaliação(ões)</p>
              </div>
            </div>
          )}

          {tab === 'articles' && (
            <div className="space-y-4">
              {canManage && (
                <form
                  onSubmit={handleSaveArticle}
                  className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-2.5"
                >
                  <h4 className="text-xs font-black uppercase text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5">
                    <Plus size={14} className="text-emerald-600" /> Novo artigo de autoatendimento
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={artTitle}
                      onChange={(e) => setArtTitle(e.target.value)}
                      placeholder="Título do artigo"
                      className="sm:col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
                    />
                    <input
                      type="text"
                      value={artModule}
                      onChange={(e) => setArtModule(e.target.value)}
                      placeholder="Módulo (ex.: education)"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={artSummary}
                    onChange={(e) => setArtSummary(e.target.value)}
                    placeholder="Resumo curto (1 linha)"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs"
                  />
                  <textarea
                    required
                    rows={3}
                    value={artContent}
                    onChange={(e) => setArtContent(e.target.value)}
                    placeholder="Passo a passo completo para o servidor..."
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs resize-none"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Publicando...' : 'Publicar artigo'}
                  </button>
                </form>
              )}

              <div className="space-y-2">
                {articles.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-neutral-900 dark:text-white">{a.title}</span>
                      <span className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-[10px] font-bold text-neutral-500">
                        {a.module_key}
                      </span>
                    </div>
                    <p className="text-neutral-500">{a.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'macros' && (
            <div className="space-y-4">
              {canManage && (
                <form
                  onSubmit={handleSaveMacro}
                  className="p-4 rounded-2xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700 space-y-2.5"
                >
                  <h4 className="text-xs font-black uppercase text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5">
                    <Plus size={14} className="text-emerald-600" /> Nova resposta pronta (macro)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={macShortcut}
                      onChange={(e) => setMacShortcut(e.target.value)}
                      placeholder="Atalho (ex.: /print)"
                      className="px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-mono font-bold"
                    />
                    <input
                      type="text"
                      required
                      value={macTitle}
                      onChange={(e) => setMacTitle(e.target.value)}
                      placeholder="Título da resposta"
                      className="sm:col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={macContent}
                    onChange={(e) => setMacContent(e.target.value)}
                    placeholder="Texto da resposta pronta..."
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-xs resize-none"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'Salvando...' : 'Salvar macro'}
                  </button>
                </form>
              )}

              <div className="space-y-2">
                {macros.map((m) => (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-2xl border border-neutral-200 dark:border-neutral-800 space-y-1 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-[10px] font-black">
                        {m.shortcut}
                      </span>
                      <span className="font-black text-neutral-900 dark:text-white">{m.title}</span>
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-300">{m.content}</p>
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
