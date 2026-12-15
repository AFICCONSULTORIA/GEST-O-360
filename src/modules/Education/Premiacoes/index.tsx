import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bookmark,
  Calendar,
  ChevronDown,
  ClipboardList,
  FolderOpen,
  LayoutDashboard,
  Menu,
  Plus,
  RefreshCw,
  School,
  Settings,
  ShieldAlert,
  Target,
  TrendingUp,
  Trophy,
  Wrench,
  X
} from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { showToast } from '../../../components/ui/Toast';
import { Premiacao, PremiacoesBundle, PremiacoesSectionId } from './types';
import {
  calculatePremiacaoProgress,
  fetchPremiacoesBundle,
  logPremiacoesAudit,
  premiacoesErrorMessage,
  seedOfficialPremiacoesCatalog
} from './premiacoesService';
import { getGrupoPremiacao } from './guia';
import { PainelConformidade } from './components/guia/PainelConformidade';
import { GuiaPassoAPasso } from './components/guia/GuiaPassoAPasso';
import { PastaEvidencias } from './components/guia/PastaEvidencias';
import { PremiacaoFormModal } from './components/PremiacaoFormModal';
import { NotasComparativoDashboard } from './components/NotasComparativoDashboard';
import { MetasIndicadores } from './components/MetasIndicadores';
import { PlanoAcaoManager } from './components/PlanoAcaoManager';
import { AcompanhamentoEscolas } from './components/AcompanhamentoEscolas';
import { DocumentacaoManager } from './components/DocumentacaoManager';
import { CalendarioPrazos } from './components/CalendarioPrazos';
import { HistoricoConquistas } from './components/HistoricoConquistas';
import { RelatoriosGerenciais } from './components/RelatoriosGerenciais';
import { ConfiguracoesRegulamentos } from './components/ConfiguracoesRegulamentos';

interface PremiacoesUser {
  name?: string | null;
  full_name?: string | null;
  email?: string | null;
  role?: string | null;
  institution_id?: string | null;
}

interface EducationPremiacoesManagerProps {
  currentInstitution?: { id: string; name?: string; subdomain?: string } | null;
  currentUser?: PremiacoesUser | null;
  onExit?: () => void;
}

type ToolSectionId = Exclude<PremiacoesSectionId, 'dashboard' | 'catalogo' | 'pasta'>;

/** Ferramentas de apoio — ficam recolhidas para não poluir o guia. */
const TOOL_SECTIONS: Array<{ id: ToolSectionId; label: string; icon: React.FC<{ size?: number; className?: string }> }> = [
  { id: 'notas_comparativo', label: 'Notas & Comparativo (IDEB/SAEB)', icon: TrendingUp },
  { id: 'indicadores', label: 'Metas e Indicadores', icon: Target },
  { id: 'plano_acao', label: 'Plano de Ação', icon: ClipboardList },
  { id: 'escolas', label: 'Acompanhamento das Escolas', icon: School },
  { id: 'calendario', label: 'Calendário de Prazos', icon: Calendar },
  { id: 'conquistas', label: 'Histórico de Conquistas', icon: Award },
  { id: 'documentacao', label: 'Documentos avulsos', icon: FolderOpen },
  { id: 'relatorios', label: 'Relatórios (PDF / Excel)', icon: BarChart3 },
  { id: 'configuracoes', label: 'Regulamentos & Auditoria', icon: Settings }
];

const EMPTY_BUNDLE: PremiacoesBundle = {
  premiacoes: [],
  edicoes: [],
  categorias: [],
  requisitos: [],
  indicadores: [],
  vinculos: [],
  historicoIndicadores: [],
  tarefas: [],
  documentos: [],
  escolasResultados: [],
  prazos: [],
  conquistas: [],
  auditLogs: [],
  notasMunicipio: [],
  realStats: { schools: [], totalStudents: 0, buscaAtivaActiveCount: 0, trainingsCompletedCount: 0, proficiencyCount: 0 }
};

export const EducationPremiacoesManager: React.FC<EducationPremiacoesManagerProps> = ({ currentInstitution, currentUser, onExit }) => {
  const institutionId = currentInstitution?.id || currentUser?.institution_id || 'inst_1';
  const institutionName = currentInstitution?.name || 'Secretaria Municipal de Educação';
  const userName = currentUser?.name || currentUser?.full_name || currentUser?.email || 'Gestor Educação';
  const userRole = String(currentUser?.role || 'admin').toLowerCase();

  const canEdit = !['viewer', 'consulta', 'leitura', 'student', 'parent'].includes(userRole);
  const canDelete =
    ['super_admin', 'superadmin', 'admin', 'prefeito', 'secretario', 'secretario_educacao', 'diretor', 'coordenador'].includes(userRole) || canEdit;

  const [activeSection, setActiveSection] = useState<PremiacoesSectionId>('dashboard');
  const [selectedPremiacaoId, setSelectedPremiacaoId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bundle, setBundle] = useState<PremiacoesBundle>(EMPTY_BUNDLE);
  const [isLoading, setIsLoading] = useState(true);
  const [isSeeding, setIsSeeding] = useState(false);
  const [showProgramas, setShowProgramas] = useState(false);
  const [showTools, setShowTools] = useState(false);
  const [premModal, setPremModal] = useState<{ open: boolean; editing: Premiacao | null }>({ open: false, editing: null });

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      setBundle(await fetchPremiacoesBundle(institutionId));
    } catch (err) {
      console.error('[Premiacoes] Erro ao carregar módulo:', err);
      showToast(`Erro ao carregar dados: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsLoading(false);
    }
  }, [institutionId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSeedCatalog = async () => {
    setIsSeeding(true);
    try {
      const { createdAwards, createdSteps } = await seedOfficialPremiacoesCatalog(institutionId, userName);
      showToast(
        createdAwards + createdSteps > 0
          ? `Guia atualizado: ${createdAwards} item(ns) e ${createdSteps} passo(s) adicionados.`
          : 'O guia já está atualizado.',
        'success'
      );
      await loadData();
    } catch (err) {
      showToast(`Erro ao carregar o guia: ${premiacoesErrorMessage(err)}`, 'error');
    } finally {
      setIsSeeding(false);
    }
  };

  const openPremiacao = (id: string) => {
    setSelectedPremiacaoId(id);
    setActiveSection('catalogo');
    setMobileMenuOpen(false);
  };

  const navigate = (section: PremiacoesSectionId) => {
    setActiveSection(section);
    setMobileMenuOpen(false);
  };

  const handleDeletePrem = async (p: Premiacao) => {
    if (!confirm(`Excluir "${p.nome}" com todos os seus passos?`)) return;
    const { error } = await supabase.from('edu_premiacoes').delete().eq('id', p.id).eq('institution_id', institutionId);
    if (error) {
      showToast(`Erro ao excluir: ${error.message}`, 'error');
      return;
    }
    await logPremiacoesAudit(institutionId, 'premiacao', 'EXCLUIR', `"${p.nome}" excluída.`, userName, p.id);
    showToast('Item excluído.', 'success');
    setSelectedPremiacaoId(null);
    setActiveSection('dashboard');
    await loadData();
  };

  const grupos = useMemo(() => {
    const byGrupo = (g: ReturnType<typeof getGrupoPremiacao>) => bundle.premiacoes.filter(p => getGrupoPremiacao(p) === g);
    const premiacoes = byGrupo('premiacao').sort((a, b) => Number(b.rumo_ao_ouro) - Number(a.rumo_ao_ouro));
    return { condicionalidades: byGrupo('condicionalidade'), premiacoes, programas: byGrupo('programa') };
  }, [bundle.premiacoes]);

  const activePremiacao = useMemo(
    () => bundle.premiacoes.find(p => p.id === selectedPremiacaoId) || null,
    [bundle.premiacoes, selectedPremiacaoId]
  );

  const pageTitle =
    activeSection === 'dashboard'
      ? 'Painel'
      : activeSection === 'pasta'
        ? 'Pasta de Evidências'
        : activeSection === 'catalogo'
          ? activePremiacao?.sigla || activePremiacao?.nome || 'Guia'
          : TOOL_SECTIONS.find(s => s.id === activeSection)?.label || 'Premiações';

  const navBtn = (active: boolean) =>
    `w-full text-left px-2.5 py-2 rounded-xl text-xs transition-all flex items-center gap-2 ${
      active ? 'bg-indigo-600 text-white font-bold shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
    }`;

  const renderItem = (p: Premiacao) => {
    const prog = calculatePremiacaoProgress(p.id, bundle.requisitos, bundle.documentos);
    const isSelected = activeSection === 'catalogo' && activePremiacao?.id === p.id;
    return (
      <button key={p.id} type="button" onClick={() => openPremiacao(p.id)} className={`${navBtn(isSelected)} justify-between`}>
        <span className="truncate">{p.sigla || p.nome}</span>
        <span
          className={`px-1.5 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
            isSelected
              ? 'bg-white/20 text-white'
              : prog.percentualPreparacao === 100
                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
          }`}
        >
          {prog.percentualPreparacao}%
        </span>
      </button>
    );
  };

  const renderGroupTitle = (icon: React.ReactNode, label: string, tone: string) => (
    <p className={`px-2.5 text-[10px] font-black uppercase tracking-widest mb-1.5 flex items-center gap-1 ${tone}`}>
      {icon} {label}
    </p>
  );

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
        {onExit && (
          <button type="button" onClick={onExit} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold">
            <ArrowLeft size={14} /> Voltar para Educação
          </button>
        )}
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 via-yellow-500 to-amber-400 text-slate-950 flex items-center justify-center shrink-0">
            <Trophy size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-black text-slate-900 dark:text-white font-['Montserrat'] leading-tight truncate">Premiações & Ouro</h2>
            <p className="text-[10px] text-slate-500 truncate">Guia de conformidade • {institutionName}</p>
          </div>
        </div>
        <div className="space-y-1">
          <button type="button" onClick={() => navigate('dashboard')} className={navBtn(activeSection === 'dashboard')}>
            <LayoutDashboard size={14} /> Painel
          </button>
          <button type="button" onClick={() => navigate('pasta')} className={navBtn(activeSection === 'pasta')}>
            <FolderOpen size={14} /> Pasta de Evidências
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5">
        {grupos.condicionalidades.length > 0 && (
          <div>
            {renderGroupTitle(<ShieldAlert size={11} />, 'Condicionalidades', 'text-rose-600 dark:text-rose-400')}
            <div className="space-y-0.5">{grupos.condicionalidades.map(renderItem)}</div>
          </div>
        )}

        {grupos.premiacoes.length > 0 && (
          <div>
            {renderGroupTitle(<Trophy size={11} />, 'Premiações & Selos', 'text-amber-600 dark:text-amber-400')}
            <div className="space-y-0.5">{grupos.premiacoes.map(renderItem)}</div>
          </div>
        )}

        {grupos.programas.length > 0 && (
          <div>
            <button type="button" onClick={() => setShowProgramas(v => !v)} className="w-full flex items-center justify-between px-2.5 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5">
              <span className="flex items-center gap-1"><Bookmark size={11} /> Programas federais ({grupos.programas.length})</span>
              <ChevronDown size={12} className={showProgramas ? 'rotate-180' : ''} />
            </button>
            {showProgramas && <div className="space-y-0.5">{grupos.programas.map(renderItem)}</div>}
          </div>
        )}

        {canEdit && (
          <button
            type="button"
            onClick={() => setPremModal({ open: true, editing: null })}
            className="w-full py-2 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Plus size={14} /> Novo item
          </button>
        )}

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={() => setShowTools(v => !v)} className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-slate-400">
            <span className="flex items-center gap-1"><Wrench size={11} /> Mais ferramentas</span>
            <ChevronDown size={12} className={showTools || TOOL_SECTIONS.some(s => s.id === activeSection) ? 'rotate-180' : ''} />
          </button>
          {(showTools || TOOL_SECTIONS.some(s => s.id === activeSection)) && (
            <div className="space-y-0.5 mt-1.5">
              {TOOL_SECTIONS.map(sec => (
                <button key={sec.id} type="button" onClick={() => navigate(sec.id)} className={navBtn(activeSection === sec.id)}>
                  <sec.icon size={14} className="shrink-0" />
                  <span className="truncate">{sec.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const commonProps = { institutionId, userName, canEdit, canDelete, bundle, onRefresh: loadData };

  return (
    <div className="fixed inset-0 z-50 flex bg-slate-50 dark:bg-slate-950 font-['Inter'] overflow-hidden">
      <aside className="hidden lg:flex lg:w-72 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shrink-0">
        {renderSidebarContent()}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-80 max-w-[85vw] bg-white dark:bg-slate-900 h-full shadow-2xl border-r border-slate-200 dark:border-slate-800">
            {renderSidebarContent()}
          </div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="h-14 px-4 md:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200" aria-label="Abrir menu">
              <Menu size={18} />
            </button>
            <h1 className="text-sm font-black text-slate-900 dark:text-white truncate font-['Montserrat']">{pageTitle}</h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={() => void loadData()} disabled={isLoading} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5">
              <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Atualizar</span>
            </button>
            {onExit && (
              <button type="button" onClick={onExit} className="lg:hidden px-3 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl text-xs font-bold flex items-center gap-1">
                <X size={13} /> Sair
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-6xl mx-auto pb-12">
            {isLoading && bundle.premiacoes.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center text-sm text-slate-500">
                Carregando guia de conformidade...
              </div>
            ) : (
              <>
                {activeSection === 'dashboard' && (
                  <PainelConformidade
                    bundle={bundle}
                    canEdit={canEdit}
                    isSeeding={isSeeding}
                    onSeedCatalog={() => void handleSeedCatalog()}
                    onOpenPremiacao={openPremiacao}
                    onOpenPasta={() => navigate('pasta')}
                  />
                )}

                {activeSection === 'pasta' && (
                  <PastaEvidencias bundle={bundle} institutionName={institutionName} onOpenPremiacao={openPremiacao} />
                )}

                {activeSection === 'catalogo' && activePremiacao && (
                  <GuiaPassoAPasso
                    {...commonProps}
                    premiacao={activePremiacao}
                    institutionName={institutionName}
                    onEditPremiacao={p => setPremModal({ open: true, editing: p })}
                    onDeletePremiacao={p => void handleDeletePrem(p)}
                  />
                )}

                {activeSection === 'catalogo' && !activePremiacao && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center text-sm text-slate-500">
                    Escolha uma condicionalidade ou premiação no menu.
                  </div>
                )}

                {activeSection === 'notas_comparativo' && (
                  <NotasComparativoDashboard
                    {...commonProps}
                    onOpenVaarChecklist={() => {
                      const vaar = bundle.premiacoes.find(p => p.codigo === 'FIN-VAAR-FUNDEB' || /vaar/i.test(p.nome));
                      if (vaar) openPremiacao(vaar.id);
                      else showToast('Carregue o guia oficial no Painel para abrir o VAAR/Fundeb.', 'info');
                    }}
                  />
                )}
                {activeSection === 'indicadores' && <MetasIndicadores {...commonProps} />}
                {activeSection === 'plano_acao' && <PlanoAcaoManager {...commonProps} />}
                {activeSection === 'escolas' && <AcompanhamentoEscolas {...commonProps} />}
                {activeSection === 'documentacao' && <DocumentacaoManager {...commonProps} />}
                {activeSection === 'calendario' && <CalendarioPrazos {...commonProps} />}
                {activeSection === 'conquistas' && <HistoricoConquistas {...commonProps} />}
                {activeSection === 'relatorios' && <RelatoriosGerenciais bundle={bundle} institutionName={institutionName} />}
                {activeSection === 'configuracoes' && (
                  <ConfiguracoesRegulamentos
                    bundle={bundle}
                    canEdit={canEdit}
                    userRoleLabel={currentUser?.role || 'Administrador'}
                    onSeedCatalog={() => void handleSeedCatalog()}
                    isSeeding={isSeeding}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {premModal.open && (
        <PremiacaoFormModal
          institutionId={institutionId}
          userName={userName}
          editing={premModal.editing}
          onClose={() => setPremModal({ open: false, editing: null })}
          onSaved={async id => {
            setPremModal({ open: false, editing: null });
            if (id) openPremiacao(id);
            await loadData();
          }}
        />
      )}
    </div>
  );
};
