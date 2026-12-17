import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  FileSpreadsheet,
  MapPin,
  Plus,
  Save,
  Sparkles,
  Users,
} from 'lucide-react';
import { PHOTO_CHECKLIST_PHASES } from '../data/defaultPhotoChecklists';
import type {
  EventPhotoChecklistItem,
  EventPhotoChecklistPhase,
  EventPhotoConfig,
  EventQrProject,
} from '../types';
import { calculatePhotoSheets } from '../utils/eventPhotoMath';

interface EventPhotosOrganizationTabProps {
  project: EventQrProject;
  config: EventPhotoConfig;
  checklists: EventPhotoChecklistItem[];
  savingConfig: boolean;
  onChangeConfig: (patch: Partial<EventPhotoConfig>) => void;
  onSaveConfig: () => Promise<void>;
  onToggleChecklist: (item: EventPhotoChecklistItem, checked: boolean) => Promise<void>;
  onAddChecklistItem: (phase: EventPhotoChecklistPhase, label: string) => Promise<void>;
}

function formatDateTimePtBr(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const EventPhotosOrganizationTab: React.FC<EventPhotosOrganizationTabProps> = ({
  project,
  config,
  checklists,
  savingConfig,
  onChangeConfig,
  onSaveConfig,
  onToggleChecklist,
  onAddChecklistItem,
}) => {
  const [newItemByPhase, setNewItemByPhase] = useState<Record<EventPhotoChecklistPhase, string>>({
    materiais: '',
    antes: '',
    durante: '',
    depois: '',
  });
  const [addingPhase, setAddingPhase] = useState<EventPhotoChecklistPhase | null>(null);

  const sheetCalc = useMemo(
    () => calculatePhotoSheets(config.planned_photos),
    [config.planned_photos]
  );

  const checklistStats = useMemo(() => {
    const total = checklists.length;
    const done = checklists.filter((i) => i.checked).length;
    return {
      total,
      done,
      percent: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  }, [checklists]);

  const handleAddCustomItem = async (phase: EventPhotoChecklistPhase) => {
    const label = (newItemByPhase[phase] || '').trim();
    if (!label) return;
    setAddingPhase(phase);
    try {
      await onAddChecklistItem(phase, label);
      setNewItemByPhase((prev) => ({ ...prev, [phase]: '' }));
    } finally {
      setAddingPhase(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Dados reaproveitados do evento */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-5 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Dados do evento selecionado
            </span>
            <h3 className="text-lg font-black text-neutral-900 dark:text-neutral-100 mt-0.5">
              {project.title}
            </h3>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-neutral-600 dark:text-neutral-300">
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={14} className="text-blue-500" />
                {project.event_date ? project.event_date : 'Data não informada no evento'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin size={14} className="text-rose-500" />
                {project.event_location ? project.event_location : 'Local não informado no evento'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onSaveConfig}
            disabled={savingConfig}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-600/20 transition-all disabled:opacity-50 shrink-0"
          >
            <Save size={15} />
            {savingConfig ? 'Salvando...' : 'Salvar Organização'}
          </button>
        </div>
      </div>

      {/* Planejamento + Cálculo automático de folhas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-blue-600 dark:text-blue-400" />
            <h4 className="text-sm font-black text-neutral-900 dark:text-neutral-100">
              Planejamento e Responsáveis
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
                Público esperado
              </label>
              <input
                type="number"
                min={0}
                value={config.expected_audience || ''}
                onChange={(e) =>
                  onChangeConfig({
                    expected_audience: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                  })
                }
                placeholder="Ex.: 250"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
                Quantidade prevista de fotos
              </label>
              <input
                type="number"
                min={0}
                value={config.planned_photos || ''}
                onChange={(e) =>
                  onChangeConfig({
                    planned_photos: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                  })
                }
                placeholder="Ex.: 100"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
                Responsável pela fotografia
              </label>
              <input
                type="text"
                value={config.photographer_name}
                onChange={(e) => onChangeConfig({ photographer_name: e.target.value })}
                placeholder="Nome do responsável"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
                Responsável pela impressão
              </label>
              <input
                type="text"
                value={config.printer_operator_name}
                onChange={(e) => onChangeConfig({ printer_operator_name: e.target.value })}
                placeholder="Nome do responsável"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
                Responsável pela entrega
              </label>
              <input
                type="text"
                value={config.delivery_responsible_name}
                onChange={(e) => onChangeConfig({ delivery_responsible_name: e.target.value })}
                placeholder="Nome do responsável"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        {/* Card de Cálculo Automático de Folhas */}
        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-3xl p-5 text-white shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-blue-100">
                Cálculo automático (A4)
              </span>
              <FileSpreadsheet size={18} className="text-blue-200" />
            </div>
            <p className="text-xs text-blue-100 mt-1">
              8 fotos por folha (2 × 4), arredondado para cima.
            </p>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3.5">
                <span className="text-[11px] font-bold text-blue-100 block">Folhas base</span>
                <span className="text-3xl font-black tracking-tight" data-testid="calc-base-sheets">
                  {sheetCalc.baseSheets}
                </span>
                <span className="text-[11px] text-blue-100 block mt-0.5">
                  para {sheetCalc.photosCount} foto{sheetCalc.photosCount === 1 ? '' : 's'}
                </span>
              </div>

              <div className="rounded-2xl bg-white/20 backdrop-blur-sm p-3.5 border border-white/25">
                <span className="text-[11px] font-bold text-amber-100 block">Com 10% sobra</span>
                <span
                  className="text-3xl font-black tracking-tight text-amber-200"
                  data-testid="calc-margin-sheets"
                >
                  {sheetCalc.sheetsWithMargin}
                </span>
                <span className="text-[11px] text-blue-100 block mt-0.5">
                  +{sheetCalc.extraSheets} folha{sheetCalc.extraSheets === 1 ? '' : 's'} reserva
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-blue-100/90 mt-4 leading-relaxed">
            Dica: leve sempre o total com 10% de sobra para testes de cor, cortes e eventuais reimpressões.
          </p>
        </div>
      </div>

      {/* Checklists (Materiais, Antes, Durante, Depois) */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-5 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck size={20} className="text-emerald-600 dark:text-emerald-400" />
            <div>
              <h4 className="text-sm font-black text-neutral-900 dark:text-neutral-100">
                Checklists do Evento
              </h4>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Cada marcação registra automaticamente quem marcou e a data/hora.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-xs font-black text-neutral-900 dark:text-neutral-100">
                {checklistStats.done}/{checklistStats.total} concluídos ({checklistStats.percent}%)
              </span>
              <div className="w-36 h-2 rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden mt-1">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${checklistStats.percent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {PHOTO_CHECKLIST_PHASES.map((phase) => {
            const phaseItems = checklists
              .filter((i) => i.phase === phase.id)
              .sort((a, b) => a.display_order - b.display_order);
            const phaseDone = phaseItems.filter((i) => i.checked).length;

            return (
              <div
                key={phase.id}
                className="rounded-2xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-950/60 p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-neutral-200/70 dark:border-neutral-800">
                    <div>
                      <h5 className="text-xs font-black uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                        {phase.title}
                      </h5>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {phase.subtitle}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 shrink-0">
                      {phaseDone}/{phaseItems.length}
                    </span>
                  </div>

                  <div className="divide-y divide-neutral-200/60 dark:divide-neutral-800/80 mt-2">
                    {phaseItems.map((item) => (
                      <label
                        key={item.item_key}
                        className="flex items-start gap-3 py-2.5 cursor-pointer group"
                      >
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={(e) => void onToggleChecklist(item, e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <span
                            className={`text-xs font-semibold block leading-snug transition-colors ${
                              item.checked
                                ? 'line-through text-neutral-400 dark:text-neutral-500'
                                : 'text-neutral-800 dark:text-neutral-200 group-hover:text-neutral-950 dark:group-hover:text-white'
                            }`}
                          >
                            {item.label}
                          </span>
                          {item.checked && (item.checked_by || item.checked_at) && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 mt-1">
                              <CheckCircle2 size={11} />
                              Marcado por <strong>{item.checked_by || 'Servidor'}</strong>
                              {item.checked_at ? ` em ${formatDateTimePtBr(item.checked_at)}` : ''}
                            </span>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Adicionar item customizado */}
                <div className="mt-3 pt-3 border-t border-neutral-200/70 dark:border-neutral-800 flex items-center gap-2">
                  <input
                    type="text"
                    value={newItemByPhase[phase.id]}
                    onChange={(e) =>
                      setNewItemByPhase((prev) => ({ ...prev, [phase.id]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddCustomItem(phase.id);
                      }
                    }}
                    placeholder={`Adicionar item em "${phase.title}"...`}
                    className="flex-1 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddCustomItem(phase.id)}
                    disabled={addingPhase === phase.id || !newItemByPhase[phase.id].trim()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 hover:opacity-90 disabled:opacity-40"
                  >
                    <Plus size={13} />
                    Adicionar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Resultado final */}
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200/80 dark:border-neutral-800 p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-violet-600 dark:text-violet-400" />
            <h4 className="text-sm font-black text-neutral-900 dark:text-neutral-100">
              Resultado Final do Evento
            </h4>
          </div>
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Preencha após o evento para histórico e melhoria contínua
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
              Fotos entregues
            </label>
            <input
              type="number"
              min={0}
              value={config.delivered_photos || ''}
              onChange={(e) =>
                onChangeConfig({
                  delivered_photos: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                })
              }
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
              Folhas A4 usadas
            </label>
            <input
              type="number"
              min={0}
              value={config.sheets_used || ''}
              onChange={(e) =>
                onChangeConfig({
                  sheets_used: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                })
              }
              placeholder="0"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
              Custo total (R$)
            </label>
            <div className="relative">
              <DollarSign
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                value={config.total_cost || ''}
                onChange={(e) =>
                  onChangeConfig({
                    total_cost: Math.max(0, parseFloat(e.target.value || '0') || 0),
                  })
                }
                placeholder="0,00"
                className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-neutral-600 dark:text-neutral-300 mb-1.5">
            O que melhorar nos próximos eventos
          </label>
          <textarea
            rows={3}
            value={config.lessons_learned}
            onChange={(e) => onChangeConfig({ lessons_learned: e.target.value })}
            placeholder="Registre observações sobre fluxo da fila, iluminação, papel, cortes, entrega..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onSaveConfig}
            disabled={savingConfig}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-xs font-extrabold text-white bg-blue-600 hover:bg-blue-700 shadow-md shadow-blue-600/20 transition-all disabled:opacity-50"
          >
            <Save size={15} />
            {savingConfig ? 'Salvando...' : 'Salvar Resultado Final'}
          </button>
        </div>
      </div>
    </div>
  );
};
