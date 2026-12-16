import React, { useState } from 'react';
import { AlertOctagon, Compass, Eye, ShieldBan, WifiOff, Wrench } from 'lucide-react';
import { ModuleMaintenanceScreen } from '../../components/ModuleMaintenanceScreen';
import { SystemErrorPage, type SystemErrorVariant } from '../../components/SystemErrorPage';
import { showToast } from '../../components/ui/Toast';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  DEFAULT_MAINTENANCE_TITLE,
} from '../../services/moduleMaintenanceService';

type PreviewScreenId = 'maintenance' | SystemErrorVariant;

const PREVIEW_OPTIONS: {
  id: PreviewScreenId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'maintenance',
    label: 'Manutenção (3D)',
    subtitle: 'Aba em manutenção programada',
    icon: Wrench,
  },
  {
    id: '404',
    label: '404 • Não Encontrada',
    subtitle: 'Rota ou módulo inexistente',
    icon: Compass,
  },
  {
    id: '403',
    label: '403 • Acesso Restrito',
    subtitle: 'Perfil sem permissão',
    icon: ShieldBan,
  },
  {
    id: '500',
    label: '500 • Erro Inesperado',
    subtitle: 'Captura do ErrorBoundary',
    icon: AlertOctagon,
  },
  {
    id: 'offline',
    label: 'Offline • Sem Conexão',
    subtitle: 'Queda de internet',
    icon: WifiOff,
  },
];

export const SaaSControlCenterSystemScreensPreview: React.FC = () => {
  const [selectedScreen, setSelectedScreen] = useState<PreviewScreenId>('maintenance');

  const sampleEstimatedReturn = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Barra de seleção das telas */}
      <div className="bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs font-bold text-neutral-700 dark:text-neutral-200">
            <Eye className="w-4 h-4 text-amber-500" />
            <span>Selecione a tela para visualizar em tamanho real como o servidor verá:</span>
          </div>
          <span className="text-[11px] font-mono text-neutral-400">
            Modo de pré-visualização interativa
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {PREVIEW_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isActive = selectedScreen === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedScreen(opt.id)}
                className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                  isActive
                    ? 'bg-amber-500/15 border-amber-500 text-neutral-900 dark:text-white shadow-xs'
                    : 'bg-neutral-50 dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-400'
                    }`}
                  />
                  <span className="text-xs font-bold truncate">{opt.label}</span>
                </div>
                <span className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                  {opt.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Palco de pré-visualização */}
      <div className="rounded-3xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-100/70 dark:bg-neutral-950/70 p-3 sm:p-6">
        {selectedScreen === 'maintenance' ? (
          <ModuleMaintenanceScreen
            moduleLabel="Educação"
            config={{
              title: DEFAULT_MAINTENANCE_TITLE,
              message: DEFAULT_MAINTENANCE_MESSAGE,
              estimated_return: sampleEstimatedReturn,
            }}
            onGoHome={() => showToast('Pré-visualização: botão "Voltar ao Início" clicado.', 'info')}
            onOpenSupport={() =>
              showToast('Pré-visualização: botão "Falar com o Suporte" clicado.', 'info')
            }
          />
        ) : (
          <SystemErrorPage
            variant={selectedScreen}
            details={
              selectedScreen === '500'
                ? "TypeError: Cannot read properties of undefined (reading 'institution_id')\n    at ExemploModulo (src/modules/Exemplo/index.tsx:42:18)"
                : undefined
            }
            onPrimaryAction={() =>
              showToast(`Pré-visualização (${selectedScreen.toUpperCase()}): ação principal clicada.`, 'info')
            }
            secondaryActionLabel={selectedScreen === '500' ? 'Voltar ao Início' : 'Falar com o Suporte'}
            onSecondaryAction={() =>
              showToast(`Pré-visualização (${selectedScreen.toUpperCase()}): ação secundária clicada.`, 'info')
            }
          />
        )}
      </div>
    </div>
  );
};

export default SaaSControlCenterSystemScreensPreview;
