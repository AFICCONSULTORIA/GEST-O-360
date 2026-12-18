import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Frame, Printer } from 'lucide-react';
import { showToast } from '../../../components/ui/Toast';
import type { Institution } from '../../../types';
import {
  addCustomChecklistItem,
  buildEmptyEventPhotoConfig,
  deleteSavedEventPhotoFrame,
  loadEventPhotoChecklists,
  loadEventPhotoConfig,
  loadEventPhotoFrameDataUrl,
  removeActiveEventPhotoFrame,
  saveEventPhotoConfig,
  toggleEventPhotoChecklistItem,
  uploadEventPhotoFrame,
} from '../services/eventPhotosService';
import type {
  EventPhotoChecklistItem,
  EventPhotoChecklistPhase,
  EventPhotoConfig,
  EventPhotoSavedFrame,
  EventQrProject,
} from '../types';
import { EventPhotosBuilderTab } from './EventPhotosBuilderTab';
import { EventPhotosFrameTab } from './EventPhotosFrameTab';
import { EventPhotosOrganizationTab } from './EventPhotosOrganizationTab';

interface EventPhotosSectionProps {
  project: EventQrProject;
  institutionId: string;
  actorName: string;
  currentInstitution?: Institution | null;
}

type PhotosPartTab = 'organization' | 'frame' | 'builder';

export const EventPhotosSection: React.FC<EventPhotosSectionProps> = ({
  project,
  institutionId,
  actorName,
  currentInstitution,
}) => {
  const [activePart, setActivePart] = useState<PhotosPartTab>('organization');
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [uploadingFrame, setUploadingFrame] = useState(false);

  const [config, setConfig] = useState<EventPhotoConfig>(() =>
    buildEmptyEventPhotoConfig(project.id, institutionId)
  );
  const [checklists, setChecklists] = useState<EventPhotoChecklistItem[]>([]);
  const [frameDataUrl, setFrameDataUrl] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, chkRes] = await Promise.all([
        loadEventPhotoConfig(project.id, institutionId, currentInstitution),
        loadEventPhotoChecklists(project.id, institutionId, currentInstitution),
      ]);
      setConfig(cfgRes.config);
      setChecklists(chkRes.items);

      if (cfgRes.config.frame_storage_path) {
        const dataUrl = await loadEventPhotoFrameDataUrl(
          project.id,
          cfgRes.config.frame_storage_path,
          currentInstitution
        );
        setFrameDataUrl(dataUrl);
      } else {
        setFrameDataUrl(null);
      }
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao carregar seção de fotos:', err);
      showToast('Erro ao carregar dados de Fotos do evento.', 'error');
    } finally {
      setLoading(false);
    }
  }, [project.id, institutionId, currentInstitution]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleChangeConfig = (patch: Partial<EventPhotoConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      const res = await saveEventPhotoConfig(config, actorName, currentInstitution);
      setConfig(res.config);
      showToast('Organização de fotos salva com sucesso!', 'success');
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao salvar organização:', err);
      showToast('Erro ao salvar organização de fotos.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleChecklist = async (item: EventPhotoChecklistItem, checked: boolean) => {
    // Atualização otimista imediata
    const optimisticNow = new Date().toISOString();
    setChecklists((prev) =>
      prev.map((i) =>
        i.item_key === item.item_key
          ? {
              ...i,
              checked,
              checked_by: checked ? actorName : null,
              checked_at: checked ? optimisticNow : null,
            }
          : i
      )
    );

    try {
      const saved = await toggleEventPhotoChecklistItem(
        item,
        checked,
        actorName,
        currentInstitution
      );
      setChecklists((prev) =>
        prev.map((i) => (i.item_key === saved.item_key ? saved : i))
      );
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao atualizar checklist:', err);
      showToast('Erro ao salvar marcação do checklist.', 'error');
    }
  };

  const handleAddChecklistItem = async (phase: EventPhotoChecklistPhase, label: string) => {
    const phaseItems = checklists.filter((i) => i.phase === phase);
    const nextOrder =
      phaseItems.reduce((max, i) => Math.max(max, i.display_order || 0), 0) + 1;
    try {
      const created = await addCustomChecklistItem(
        project.id,
        institutionId,
        phase,
        label,
        nextOrder,
        currentInstitution
      );
      setChecklists((prev) => [...prev, created]);
      showToast('Item adicionado ao checklist!', 'success');
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao adicionar item:', err);
      showToast('Não foi possível adicionar o item.', 'error');
    }
  };

  const handleUploadFrame = async (file: File, width: number, height: number) => {
    setUploadingFrame(true);
    try {
      const res = await uploadEventPhotoFrame({
        projectId: project.id,
        institutionId,
        file,
        width,
        height,
        actorName,
        currentConfig: config,
        institution: currentInstitution,
      });
      setConfig(res.config);
      setFrameDataUrl(res.frameDataUrl);
      showToast('Moldura PNG salva e pronta para uso offline!', 'success');
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao enviar moldura:', err);
      showToast('Erro ao salvar a moldura PNG.', 'error');
    } finally {
      setUploadingFrame(false);
    }
  };

  const handleSelectSavedFrame = async (frame: EventPhotoSavedFrame) => {
    if (!frame.storage_path) return;
    try {
      const dataUrl = await loadEventPhotoFrameDataUrl(
        project.id,
        frame.storage_path,
        currentInstitution
      );
      const updatedConfig: EventPhotoConfig = {
        ...config,
        frame_storage_path: frame.storage_path,
        frame_file_name: frame.name,
        frame_width: frame.width,
        frame_height: frame.height,
        frame_updated_at: new Date().toISOString(),
      };
      const res = await saveEventPhotoConfig(updatedConfig, actorName, currentInstitution);
      setConfig(res.config);
      setFrameDataUrl(dataUrl);
      showToast(`Moldura "${frame.name}" ativada!`, 'success');
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao trocar moldura:', err);
      showToast('Não foi possível carregar a moldura selecionada.', 'error');
    }
  };

  const handleRemoveActiveFrame = async () => {
    if (!window.confirm('Remover a moldura ativa deste evento?')) return;
    try {
      const updated = await removeActiveEventPhotoFrame(config, actorName, currentInstitution);
      setConfig(updated);
      setFrameDataUrl(null);
      showToast('Moldura removida.', 'success');
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao remover moldura:', err);
      showToast('Erro ao remover moldura.', 'error');
    }
  };

  const handleDeleteSavedFrame = async (frame: EventPhotoSavedFrame) => {
    if (!window.confirm(`Excluir a moldura "${frame.name}" deste evento?`)) return;
    try {
      const wasActive = frame.storage_path === config.frame_storage_path;
      const updated = await deleteSavedEventPhotoFrame(
        config,
        frame,
        actorName,
        currentInstitution
      );
      setConfig(updated);
      if (wasActive) setFrameDataUrl(null);
      showToast(`Moldura "${frame.name}" excluída.`, 'success');
    } catch (err) {
      console.error('[Eventos/Fotos] Erro ao excluir moldura salva:', err);
      showToast('Erro ao excluir moldura.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Navegação das 3 partes de Fotos do Evento */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-sm w-fit max-w-full">
        <button
          type="button"
          onClick={() => setActivePart('organization')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            activePart === 'organization'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
          }`}
        >
          <ClipboardList size={15} />
          1. Organização
        </button>

        <button
          type="button"
          onClick={() => setActivePart('frame')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            activePart === 'frame'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
          }`}
        >
          <Frame size={15} />
          2. Moldura
        </button>

        <button
          type="button"
          onClick={() => setActivePart('builder')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all ${
            activePart === 'builder'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
          }`}
        >
          <Printer size={15} />
          3. Montar e imprimir
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 animate-pulse" />
      ) : activePart === 'organization' ? (
        <EventPhotosOrganizationTab
          project={project}
          config={config}
          checklists={checklists}
          savingConfig={savingConfig}
          onChangeConfig={handleChangeConfig}
          onSaveConfig={handleSaveConfig}
          onToggleChecklist={handleToggleChecklist}
          onAddChecklistItem={handleAddChecklistItem}
        />
      ) : activePart === 'frame' ? (
        <EventPhotosFrameTab
          config={config}
          frameDataUrl={frameDataUrl}
          uploadingFrame={uploadingFrame}
          onUploadFrame={handleUploadFrame}
          onSelectSavedFrame={handleSelectSavedFrame}
          onDeleteSavedFrame={handleDeleteSavedFrame}
          onRemoveActiveFrame={handleRemoveActiveFrame}
        />
      ) : (
        <EventPhotosBuilderTab
          projectId={project.id}
          institutionId={institutionId}
          actorName={actorName}
          currentInstitution={currentInstitution}
          eventTitle={project.title}
          eventSlug={project.slug}
          frameDataUrl={frameDataUrl}
          onGoToFrameTab={() => setActivePart('frame')}
        />
      )}
    </div>
  );
};
