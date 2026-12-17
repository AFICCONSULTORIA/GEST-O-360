import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Globe,
  Heart,
  MessageSquareHeart,
  Plus,
  Printer,
  QrCode,
  Save,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { showToast } from '../../components/ui/Toast';
import type { AdminUser, Institution } from '../../types';
import { generateQrSvgSync } from '../../utils/qrCodeGenerator';
import {
  downloadGeneralQrCardPng,
  downloadIndividualQrCardPng,
} from './utils/qrCardImageExporter';
import { EventBadgeIcon, getPersonInitials } from './components/EventBadgeIcon';
import { EventCardEditorModal } from './components/EventCardEditorModal';
import { EventProjectModal } from './components/EventProjectModal';
import { EventPhotosSection } from './components/EventPhotosSection';
import { PrintQrCardsModal } from './components/PrintQrCardsModal';
import {
  buildPublicEventQrUrl,
  deleteEventQrCard,
  deleteEventQrProject,
  listEventQrCards,
  listEventQrProjects,
  saveEventQrCard,
  saveEventQrProject,
  seedDefaultTeam12Project,
} from './services/eventsQrService';
import type { EventQrCard, EventQrCardInput, EventQrProject, EventQrProjectInput } from './types';

interface EventosModuleProps {
  currentInstitution?: Institution | null;
  currentUser?: AdminUser | null;
}

type EventosSubTab = 'individuals' | 'general' | 'photos';

export const EventosModule: React.FC<EventosModuleProps> = ({
  currentInstitution,
  currentUser,
}) => {
  const institutionId = currentInstitution?.id || 'inst_1';
  const actorName = currentUser?.name || currentUser?.email || 'Servidor';

  const [projects, setProjects] = useState<EventQrProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [cards, setCards] = useState<EventQrCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [seedingTeam, setSeedingTeam] = useState(false);
  const [usingLocalFallback, setUsingLocalFallback] = useState(false);

  const [activeTab, setActiveTab] = useState<EventosSubTab>('individuals');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Modais
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<EventQrProject | null>(null);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<EventQrCard | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);

  // Edição rápida da mensagem geral
  const [quickGeneralMsg, setQuickGeneralMsg] = useState('');
  const [quickSenderName, setQuickSenderName] = useState('');
  const [quickShowOnCards, setQuickShowOnCards] = useState(true);
  const [savingGeneral, setSavingGeneral] = useState(false);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || projects[0] || null,
    [projects, selectedProjectId]
  );

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listEventQrProjects(institutionId, currentInstitution);
      setProjects(result.projects);
      setUsingLocalFallback(result.usingLocalFallback);
      if (result.projects.length > 0) {
        setSelectedProjectId((prev) =>
          prev && result.projects.some((p) => p.id === prev) ? prev : result.projects[0].id
        );
      } else {
        setSelectedProjectId(null);
        setCards([]);
      }
    } catch (err) {
      console.error('[Eventos] Erro ao carregar eventos:', err);
      showToast('Erro ao carregar eventos de QR Code.', 'error');
    } finally {
      setLoading(false);
    }
  }, [institutionId, currentInstitution]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    if (!selectedProject) {
      setCards([]);
      return;
    }
    setQuickGeneralMsg(selectedProject.general_message || '');
    setQuickSenderName(selectedProject.sender_name || '');
    setQuickShowOnCards(selectedProject.show_general_message_on_cards ?? true);

    let cancelled = false;
    (async () => {
      try {
        const list = await listEventQrCards(selectedProject.id, currentInstitution);
        if (!cancelled) setCards(list);
      } catch (err) {
        console.error('[Eventos] Erro ao carregar ambientes:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedProject, currentInstitution]);

  const filteredCards = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter(
      (c) =>
        c.person_name.toLowerCase().includes(q) ||
        (c.creative_title || '').toLowerCase().includes(q) ||
        (c.role_title || '').toLowerCase().includes(q) ||
        (c.tagline || '').toLowerCase().includes(q)
    );
  }, [cards, searchTerm]);

  const totalScans = useMemo(
    () =>
      (selectedProject?.general_scan_count || 0) +
      cards.reduce((sum, c) => sum + (c.scan_count || 0), 0),
    [selectedProject, cards]
  );

  const totalReplies = useMemo(
    () => cards.filter((c) => Boolean(c.guest_reaction || c.guest_reply)).length,
    [cards]
  );

  const handleSeedTeam12 = async () => {
    setSeedingTeam(true);
    try {
      const { project, cards: seededCards } = await seedDefaultTeam12Project(
        institutionId,
        actorName,
        currentInstitution
      );
      setProjects((prev) => [project, ...prev.filter((p) => p.id !== project.id)]);
      setSelectedProjectId(project.id);
      setCards(seededCards);
      showToast('Projeto da Equipe (12 pessoas) criado com ambientes individuais!', 'success');
    } catch (err) {
      console.error('[Eventos] Erro ao criar projeto das 12 pessoas:', err);
      showToast('Não foi possível criar o projeto das 12 pessoas.', 'error');
    } finally {
      setSeedingTeam(false);
    }
  };

  const handleSaveProject = async (input: EventQrProjectInput, existingId?: string | null) => {
    const saved = await saveEventQrProject(
      institutionId,
      input,
      existingId,
      actorName,
      currentInstitution
    );
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
    });
    setSelectedProjectId(saved.id);
    showToast(existingId ? 'Evento atualizado!' : 'Novo evento criado com sucesso!', 'success');
  };

  const handleDeleteProject = async (project: EventQrProject) => {
    if (!window.confirm(`Deseja excluir o evento "${project.title}" e todos os seus QR Codes?`)) {
      return;
    }
    try {
      await deleteEventQrProject(project.id, currentInstitution);
      const remaining = projects.filter((p) => p.id !== project.id);
      setProjects(remaining);
      setSelectedProjectId(remaining[0]?.id || null);
      showToast('Evento removido.', 'success');
    } catch (err) {
      console.error(err);
      showToast('Erro ao remover evento.', 'error');
    }
  };

  const handleSaveCard = async (input: EventQrCardInput, existingId?: string | null) => {
    if (!selectedProject) return;
    const saved = await saveEventQrCard(
      selectedProject.id,
      institutionId,
      input,
      existingId,
      actorName,
      currentInstitution
    );
    setCards((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      const next = exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved];
      return next.sort((a, b) => a.display_order - b.display_order);
    });
    showToast(
      existingId
        ? `Ambiente de ${saved.person_name} atualizado!`
        : `Ambiente de ${saved.person_name} criado!`,
      'success'
    );
  };

  const handleDeleteCard = async (card: EventQrCard) => {
    if (!window.confirm(`Remover o ambiente e QR Code de "${card.person_name}"?`)) return;
    try {
      await deleteEventQrCard(card.id, currentInstitution);
      setCards((prev) => prev.filter((c) => c.id !== card.id));
      showToast(`Ambiente de ${card.person_name} removido.`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Erro ao remover ambiente.', 'error');
    }
  };

  const handleQuickSaveGeneral = async () => {
    if (!selectedProject) return;
    setSavingGeneral(true);
    try {
      await handleSaveProject(
        {
          title: selectedProject.title,
          slug: selectedProject.slug,
          subtitle: selectedProject.subtitle || '',
          event_date: selectedProject.event_date || '',
          event_location: selectedProject.event_location || '',
          general_message: quickGeneralMsg,
          sender_name: quickSenderName,
          qr_call_to_action: selectedProject.qr_call_to_action,
          accent_color: selectedProject.accent_color,
          show_general_message_on_cards: quickShowOnCards,
          is_active: selectedProject.is_active,
        },
        selectedProject.id
      );
    } finally {
      setSavingGeneral(false);
    }
  };

  const handleCopyUrl = async (url: string, key: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(key);
      showToast('Link do QR Code copiado!', 'success');
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      showToast('Não foi possível copiar o link.', 'error');
    }
  };

  const handleDownloadIndividualCardPng = async (card: EventQrCard, url: string) => {
    if (!selectedProject) return;
    setDownloadingId(card.id);
    try {
      await downloadIndividualQrCardPng(card, selectedProject, url, currentInstitution?.name);
      showToast(`Cartão QR Code de ${card.person_name} baixado em alta resolução!`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Erro ao gerar imagem do cartão QR Code.', 'error');
    } finally {
      setDownloadingId((prev) => (prev === card.id ? null : prev));
    }
  };

  const handleDownloadGeneralCardPng = async (url: string) => {
    if (!selectedProject) return;
    setDownloadingId('general');
    try {
      await downloadGeneralQrCardPng(selectedProject, url, currentInstitution?.name);
      showToast('Cartão QR Code geral do evento baixado em alta resolução!', 'success');
    } catch (err) {
      console.error(err);
      showToast('Erro ao gerar imagem do cartão QR Code geral.', 'error');
    } finally {
      setDownloadingId((prev) => (prev === 'general' ? null : prev));
    }
  };

  const generalQrUrl = selectedProject
    ? buildPublicEventQrUrl(selectedProject.slug, null, currentInstitution)
    : '';
  const generalQrSvg = useMemo(
    () => (generalQrUrl ? generateQrSvgSync(generalQrUrl, 190) : ''),
    [generalQrUrl]
  );

  return (
    <div className="space-y-6 pb-20 animate-in fade-in duration-300">
      {/* Header Principal */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0"
              style={{ backgroundColor: selectedProject?.accent_color || '#2563eb' }}
            >
              <QrCode size={28} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black text-neutral-900 dark:text-neutral-100 tracking-tight">
                  Eventos & QR Codes Personalizados
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60">
                  Módulo Eventos
                </span>
              </div>
              <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
                Crie experiências exclusivas via QR Code com mensagem coletiva para o evento e ambiente individual para cada participante.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSeedTeam12}
              disabled={seedingTeam}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-all disabled:opacity-50"
            >
              <Sparkles size={15} />
              {seedingTeam ? 'Criando 12 ambientes...' : 'Carregar Projeto: Equipe (12 Pessoas)'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-extrabold text-white bg-neutral-900 dark:bg-white dark:text-neutral-950 hover:opacity-90 shadow-md transition-all"
            >
              <Plus size={15} />
              Novo Evento
            </button>
          </div>
        </div>

        {usingLocalFallback && (
          <div className="mt-4 px-4 py-2.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-200">
            <strong>Modo Local Ativo:</strong> Os dados estão sendo salvos localmente neste navegador até que a migração SQL do módulo Eventos seja aplicada no Supabase.
          </div>
        )}

        {/* Seletor de Eventos */}
        {projects.length > 0 && (
          <div className="mt-5 pt-5 border-t border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {projects.map((proj) => {
                const active = proj.id === selectedProject?.id;
                return (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => setSelectedProjectId(proj.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                      active
                        ? 'text-white border-transparent shadow-md'
                        : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-700'
                    }`}
                    style={active ? { backgroundColor: proj.accent_color || '#2563eb' } : undefined}
                  >
                    <QrCode size={14} />
                    {proj.title}
                  </button>
                );
              })}
            </div>

            {selectedProject && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPrintModalOpen(true)}
                  disabled={cards.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors disabled:opacity-40"
                >
                  <Printer size={14} />
                  Imprimir Cartões (PDF)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProject(selectedProject);
                    setProjectModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
                >
                  <Settings2 size={14} />
                  Configurar
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteProject(selectedProject)}
                  className="p-2 rounded-xl text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                  title="Excluir evento"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Estado de Carregamento */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-52 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 animate-pulse"
            />
          ))}
        </div>
      ) : !selectedProject ? (
        /* Empty State amigável com botão de 1 clique para o projeto das 12 pessoas */
        <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-12 text-center shadow-sm">
          <div className="w-20 h-20 mx-auto rounded-3xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-5">
            <QrCode size={40} />
          </div>
          <h2 className="text-xl font-black text-neutral-900 dark:text-neutral-100">
            Comece seu primeiro projeto de QR Codes Personalizados
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 max-w-lg mx-auto mt-2">
            Você pode iniciar com o modelo pronto do seu projeto das <strong>12 pessoas da equipe</strong> (cada uma já com título criativo, frase, cor, ícone e ambiente individual exclusivo) ou criar um evento do zero.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleSeedTeam12}
              disabled={seedingTeam}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl text-sm font-extrabold text-white bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-600/20 transition-all disabled:opacity-50"
            >
              <Sparkles size={17} />
              {seedingTeam ? 'Criando 12 ambientes...' : 'Criar Projeto das 12 Pessoas Agora'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl text-sm font-bold text-neutral-700 dark:text-neutral-200 bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-all"
            >
              <Plus size={17} />
              Criar Evento em Branco
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Cards de KPI */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-4">
              <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-xs font-bold">
                <span>Ambientes Individuais</span>
                <Users size={16} className="text-blue-500" />
              </div>
              <p className="text-2xl font-black text-neutral-900 dark:text-neutral-100 mt-1.5">
                {cards.length}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                {cards.filter((c) => c.is_active).length} ativos para leitura
              </p>
            </div>

            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-4">
              <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-xs font-bold">
                <span>Leituras de QR Code</span>
                <Eye size={16} className="text-emerald-500" />
              </div>
              <p className="text-2xl font-black text-neutral-900 dark:text-neutral-100 mt-1.5">
                {totalScans}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Geral + individuais somados
              </p>
            </div>

            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-4">
              <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-xs font-bold">
                <span>Reações & Recados</span>
                <Heart size={16} className="text-rose-500" />
              </div>
              <p className="text-2xl font-black text-neutral-900 dark:text-neutral-100 mt-1.5">
                {totalReplies}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                Homenageados que responderam
              </p>
            </div>

            <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 p-4">
              <div className="flex items-center justify-between text-neutral-500 dark:text-neutral-400 text-xs font-bold">
                <span>QR Code Geral</span>
                <Globe size={16} className="text-violet-500" />
              </div>
              <p className="text-sm font-black text-neutral-900 dark:text-neutral-100 mt-2 truncate">
                /evento/{selectedProject.slug}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                {selectedProject.general_scan_count || 0} acessos no link geral
              </p>
            </div>
          </div>

          {/* Sub-abas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex p-1.5 rounded-2xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setActiveTab('individuals')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
                  activeTab === 'individuals'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <Users size={15} />
                Ambientes Individuais ({cards.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('general')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
                  activeTab === 'general'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <MessageSquareHeart size={15} />
                Mensagem Geral & QR Coletivo
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('photos')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
                  activeTab === 'photos'
                    ? 'bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200'
                }`}
              >
                <Camera size={15} />
                Fotos
              </button>
            </div>

            {activeTab === 'individuals' && (
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1 sm:w-64">
                  <Search
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400"
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Buscar pessoa, apelido ou cargo..."
                    className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCard(null);
                    setCardModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white shadow-md transition-all hover:opacity-90 shrink-0"
                  style={{ backgroundColor: selectedProject.accent_color || '#2563eb' }}
                >
                  <Plus size={15} />
                  Adicionar Pessoa
                </button>
              </div>
            )}
          </div>

          {/* Conteúdo: Ambientes Individuais */}
          {activeTab === 'individuals' ? (
            filteredCards.length === 0 ? (
              <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-10 text-center">
                <p className="text-sm font-bold text-neutral-600 dark:text-neutral-300">
                  {cards.length === 0
                    ? 'Nenhuma pessoa cadastrada neste evento ainda.'
                    : 'Nenhuma pessoa encontrada para a busca informada.'}
                </p>
                {cards.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCard(null);
                      setCardModalOpen(true);
                    }}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700"
                  >
                    <Plus size={15} />
                    Criar Primeiro Ambiente Individual
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredCards.map((card) => {
                  const cardUrl = buildPublicEventQrUrl(
                    selectedProject.slug,
                    card.slug,
                    currentInstitution
                  );
                  const qrSvg = generateQrSvgSync(cardUrl, 86);

                  return (
                    <div
                      key={card.id}
                      className="group bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 overflow-hidden shadow-sm hover:shadow-xl transition-all flex flex-col"
                    >
                      {/* Faixa de identidade visual da pessoa */}
                      <div
                        className="p-4 flex items-center gap-3.5 text-white relative"
                        style={{
                          background: `linear-gradient(135deg, ${card.theme_color || '#2563eb'}, ${card.theme_color || '#2563eb'}cc)`,
                        }}
                      >
                        <div className="relative shrink-0">
                          {card.avatar_url ? (
                            <img
                              src={card.avatar_url}
                              alt={card.person_name}
                              className="w-14 h-14 rounded-2xl object-cover object-top border-2 border-white/80 shadow-md"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-2xl bg-white/20 backdrop-blur-sm border-2 border-white/50 flex items-center justify-center text-lg font-black">
                              {getPersonInitials(card.person_name)}
                            </div>
                          )}
                          <div
                            className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full border-2 border-white flex items-center justify-center shadow"
                            style={{ backgroundColor: card.theme_color || '#2563eb' }}
                          >
                            <EventBadgeIcon icon={card.badge_icon} size={13} />
                          </div>
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-white/80 truncate">
                            {card.creative_title || 'Ambiente Exclusivo'}
                          </p>
                          <h3 className="text-lg font-black leading-tight truncate">
                            {card.person_name}
                          </h3>
                          <p className="text-xs text-white/85 truncate">{card.role_title}</p>
                        </div>

                        {!card.is_active && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-black/40 text-white">
                            Pausado
                          </span>
                        )}
                      </div>

                      {/* Corpo do card */}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                          <div className="flex-1 min-w-0 space-y-2">
                            {card.tagline && (
                              <p className="text-xs font-bold italic text-neutral-700 dark:text-neutral-300">
                                “{card.tagline}”
                              </p>
                            )}
                            <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-3 leading-relaxed">
                              {card.personal_message || 'Sem recado individual configurado ainda.'}
                            </p>
                          </div>

                          <div
                            className="p-1.5 bg-white rounded-xl border border-neutral-200 shadow-sm shrink-0"
                            title="QR Code exclusivo desta pessoa"
                            dangerouslySetInnerHTML={{ __html: qrSvg }}
                          />
                        </div>

                        {/* Reação recebida (se houver) */}
                        {(card.guest_reaction || card.guest_reply) && (
                          <div className="px-3 py-2 rounded-2xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 text-xs">
                            <span className="font-bold text-rose-700 dark:text-rose-300">
                              {card.guest_reaction || '❤️'} Recado recebido:
                            </span>{' '}
                            <span className="text-neutral-700 dark:text-neutral-300">
                              {card.guest_reply || 'Reagiu ao ambiente!'}
                            </span>
                          </div>
                        )}

                        {/* Rodapé com ações */}
                        <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-400">
                            <Eye size={13} />
                            {card.scan_count || 0} leitura{(card.scan_count || 0) !== 1 ? 's' : ''}
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCard(card);
                                setCardModalOpen(true);
                              }}
                              title="Editar recado, foto e tema"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors"
                            >
                              <Edit3 size={13} />
                              Editar
                            </button>

                            <a
                              href={cardUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Abrir ambiente próprio em nova aba"
                              className="p-1.5 rounded-xl text-neutral-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors"
                            >
                              <ExternalLink size={15} />
                            </a>

                            <button
                              type="button"
                              onClick={() => handleCopyUrl(cardUrl, card.id)}
                              title="Copiar link exclusivo"
                              className="p-1.5 rounded-xl text-neutral-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                            >
                              {copiedId === card.id ? <Check size={15} /> : <Copy size={15} />}
                            </button>

                            <button
                              type="button"
                              disabled={downloadingId === card.id}
                              onClick={() => handleDownloadIndividualCardPng(card, cardUrl)}
                              title="Baixar cartão QR Code personalizado (PNG HD)"
                              className="p-1.5 rounded-xl text-neutral-500 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-950/40 transition-colors disabled:opacity-40"
                            >
                              <Download size={15} className={downloadingId === card.id ? 'animate-bounce' : ''} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteCard(card)}
                              title="Excluir ambiente"
                              className="p-1.5 rounded-xl text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : activeTab === 'photos' ? (
            /* Conteúdo: Fotos do Evento (Organização, Moldura e Montar/Imprimir) */
            <EventPhotosSection
              project={selectedProject}
              institutionId={institutionId}
              actorName={actorName}
              currentInstitution={currentInstitution}
            />
          ) : (
            /* Conteúdo: Mensagem Geral & QR Coletivo */
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <div className="lg:col-span-3 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-6 space-y-5 shadow-sm">
                <div>
                  <h2 className="text-lg font-black text-neutral-900 dark:text-neutral-100">
                    Mensagem Geral (Para Todo o Evento)
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Esta mensagem é exibida no QR Code coletivo do evento e pode aparecer também como mensagem complementar dentro do ambiente individual de cada pessoa.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                    Texto da Mensagem Coletiva
                  </label>
                  <textarea
                    rows={6}
                    value={quickGeneralMsg}
                    onChange={(e) => setQuickGeneralMsg(e.target.value)}
                    placeholder="Escreva a mensagem para todos os participantes do evento..."
                    className="w-full px-4 py-3 rounded-2xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                    Assinatura / Remetente
                  </label>
                  <input
                    type="text"
                    value={quickSenderName}
                    onChange={(e) => setQuickSenderName(e.target.value)}
                    placeholder="Ex: Com carinho, Equipe da Educação"
                    className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-sm text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quickShowOnCards}
                    onChange={(e) => setQuickShowOnCards(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600"
                  />
                  <span>Exibir esta mensagem coletiva junto com o recado individual de cada pessoa</span>
                </label>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleQuickSaveGeneral}
                    disabled={savingGeneral}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-lg transition-all disabled:opacity-50"
                    style={{ backgroundColor: selectedProject.accent_color || '#2563eb' }}
                  >
                    <Save size={16} />
                    {savingGeneral ? 'Salvando...' : 'Salvar Mensagem Geral'}
                  </button>
                </div>
              </div>

              {/* Card do QR Code Coletivo */}
              <div className="lg:col-span-2 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-6 flex flex-col items-center justify-between text-center shadow-sm">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300">
                    <Globe size={13} /> QR Code Geral do Evento
                  </span>
                  <h3 className="text-lg font-black text-neutral-900 dark:text-neutral-100 pt-1">
                    {selectedProject.title}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Ideal para telão, banner, convite coletivo ou mural do evento
                  </p>
                </div>

                <div className="my-5 p-4 bg-white rounded-3xl border border-neutral-200 shadow-md">
                  <div dangerouslySetInnerHTML={{ __html: generalQrSvg }} />
                </div>

                <div className="w-full space-y-2.5">
                  <div className="px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-800 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 break-all">
                    {generalQrUrl}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={generalQrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100 hover:bg-neutral-200 dark:hover:bg-neutral-700"
                    >
                      <ExternalLink size={14} /> Abrir
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(generalQrUrl, 'general')}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-100 hover:bg-neutral-200 dark:hover:bg-neutral-700"
                    >
                      {copiedId === 'general' ? <Check size={14} /> : <Copy size={14} />} Copiar
                    </button>
                    <button
                      type="button"
                      disabled={downloadingId === 'general'}
                      onClick={() => handleDownloadGeneralCardPng(generalQrUrl)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white shadow disabled:opacity-50"
                      style={{ backgroundColor: selectedProject.accent_color || '#2563eb' }}
                    >
                      <Download size={14} className={downloadingId === 'general' ? 'animate-bounce' : ''} />{' '}
                      {downloadingId === 'general' ? 'Gerando...' : 'Cartão PNG'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modais */}
      <EventProjectModal
        isOpen={projectModalOpen}
        project={editingProject}
        onClose={() => setProjectModalOpen(false)}
        onSave={handleSaveProject}
      />

      {selectedProject && (
        <>
          <EventCardEditorModal
            isOpen={cardModalOpen}
            project={selectedProject}
            card={editingCard}
            institution={currentInstitution}
            nextOrder={cards.length + 1}
            onClose={() => setCardModalOpen(false)}
            onSave={handleSaveCard}
          />

          <PrintQrCardsModal
            isOpen={printModalOpen}
            project={selectedProject}
            cards={cards}
            institution={currentInstitution}
            onClose={() => setPrintModalOpen(false)}
          />
        </>
      )}
    </div>
  );
};
