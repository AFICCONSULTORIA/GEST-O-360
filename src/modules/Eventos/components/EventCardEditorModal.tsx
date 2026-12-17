import React, { useEffect, useMemo, useState } from 'react';
import { Image as ImageIcon, Save, Trash2, Upload, User, X } from 'lucide-react';
import { generateQrSvgSync } from '../../../utils/qrCodeGenerator';
import type { Institution } from '../../../types';
import { EVENT_BADGE_ICONS, EVENT_THEME_PRESETS } from '../data/defaultTeamProject';
import { buildPublicEventQrUrl, slugifyEventSegment } from '../services/eventsQrService';
import type { EventBadgeIconId, EventQrCard, EventQrCardInput, EventQrProject } from '../types';
import { EventBadgeIcon, getPersonInitials } from './EventBadgeIcon';

interface EventCardEditorModalProps {
  isOpen: boolean;
  project: EventQrProject;
  card?: EventQrCard | null;
  institution?: Institution | null;
  nextOrder: number;
  onClose: () => void;
  onSave: (input: EventQrCardInput, existingId?: string | null) => Promise<void>;
}

/** Redimensiona imagem para data URL leve (< ~180KB) para salvar com segurança */
async function compressImageToDataUrl(file: File, maxDim = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const EventCardEditorModal: React.FC<EventCardEditorModalProps> = ({
  isOpen,
  project,
  card,
  institution,
  nextOrder,
  onClose,
  onSave,
}) => {
  const [personName, setPersonName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [roleTitle, setRoleTitle] = useState('');
  const [creativeTitle, setCreativeTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [personalMessage, setPersonalMessage] = useState('');
  const [showGeneralMessage, setShowGeneralMessage] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [badgeIcon, setBadgeIcon] = useState<EventBadgeIconId>('sparkles');
  const [themeColor, setThemeColor] = useState('#2563eb');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (card) {
      setPersonName(card.person_name);
      setSlug(card.slug);
      setSlugEdited(true);
      setRoleTitle(card.role_title || '');
      setCreativeTitle(card.creative_title || '');
      setTagline(card.tagline || '');
      setPersonalMessage(card.personal_message || '');
      setShowGeneralMessage(card.show_general_message ?? true);
      setAvatarUrl(card.avatar_url || null);
      setBadgeIcon((card.badge_icon as EventBadgeIconId) || 'sparkles');
      setThemeColor(card.theme_color || project.accent_color || '#2563eb');
      setIsActive(card.is_active ?? true);
    } else {
      setPersonName('');
      setSlug('');
      setSlugEdited(false);
      setRoleTitle('');
      setCreativeTitle('');
      setTagline('');
      setPersonalMessage('');
      setShowGeneralMessage(true);
      setAvatarUrl(null);
      setBadgeIcon('sparkles');
      setThemeColor(project.accent_color || '#2563eb');
      setIsActive(true);
    }
  }, [isOpen, card, project]);

  const previewSlug = slugifyEventSegment(slug || personName || 'convidado', 'convidado');
  const previewUrl = useMemo(
    () => buildPublicEventQrUrl(project.slug, previewSlug, institution),
    [project.slug, previewSlug, institution]
  );
  const previewQrSvg = useMemo(() => generateQrSvgSync(previewUrl, 112), [previewUrl]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setAvatarUrl(dataUrl);
    } catch (err) {
      console.error('Erro ao carregar imagem:', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personName.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          person_name: personName.trim(),
          slug: previewSlug,
          role_title: roleTitle.trim(),
          creative_title: creativeTitle.trim(),
          tagline: tagline.trim(),
          personal_message: personalMessage.trim(),
          show_general_message: showGeneralMessage,
          avatar_url: avatarUrl,
          badge_icon: badgeIcon,
          theme_color: themeColor,
          display_order: card?.display_order ?? nextOrder,
          is_active: isActive,
        },
        card?.id || null
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-md"
              style={{ backgroundColor: themeColor }}
            >
              <EventBadgeIcon icon={badgeIcon} size={20} />
            </div>
            <div>
              <h3 className="text-lg font-black text-neutral-900 dark:text-neutral-100">
                {card ? `Ambiente de ${card.person_name}` : 'Novo Ambiente Individual (QR Code)'}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Personalize a identidade visual, foto/ilustração e o recado exclusivo desta pessoa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            {/* Formulário */}
            <div className="lg:col-span-3 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                    <User size={13} /> Nome da Pessoa *
                  </label>
                  <input
                    type="text"
                    required
                    value={personName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPersonName(val);
                      if (!slugEdited) {
                        setSlug(slugifyEventSegment(val, ''));
                      }
                    }}
                    placeholder="Ex: Carlos Eduardo"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                    Cargo / Função
                  </label>
                  <input
                    type="text"
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="Ex: Técnico Administrativo"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                    Título Criativo / Apelido
                  </label>
                  <input
                    type="text"
                    value={creativeTitle}
                    onChange={(e) => setCreativeTitle(e.target.value)}
                    placeholder="Ex: Domador de Papelada"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                    Frase de Destaque
                  </label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="Ex: Nenhum documento escapa dele."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                  Identificador Único do Link (Slug)
                </label>
                <div className="flex items-center rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 overflow-hidden">
                  <span className="px-3 text-xs font-mono text-neutral-400 border-r border-neutral-200 dark:border-neutral-700 truncate max-w-[180px]">
                    /evento/{project.slug}/
                  </span>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugEdited(true);
                      setSlug(slugifyEventSegment(e.target.value, ''));
                    }}
                    placeholder="carlos-eduardo"
                    className="w-full px-3 py-2 bg-transparent text-sm font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                  Recado Personalizado (Só para esta pessoa)
                </label>
                <textarea
                  rows={5}
                  value={personalMessage}
                  onChange={(e) => setPersonalMessage(e.target.value)}
                  placeholder="Escreva a mensagem especial que esta pessoa verá ao apontar a câmera para o QR Code dela..."
                  className="w-full px-4 py-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
                />
              </div>

              {/* Foto / Ilustração */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                  <ImageIcon size={13} /> Foto ou Ilustração (Opcional)
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-xs font-bold text-neutral-700 dark:text-neutral-200 cursor-pointer transition-colors">
                    <Upload size={14} />
                    Enviar Imagem
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    >
                      <Trash2 size={14} />
                      Remover foto
                    </button>
                  )}
                </div>
              </div>

              {/* Cor e Ícone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                    Cor do Ambiente
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {EVENT_THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.color}
                        type="button"
                        title={preset.label}
                        onClick={() => setThemeColor(preset.color)}
                        className={`w-7 h-7 rounded-full border-2 transition-transform ${
                          themeColor === preset.color
                            ? 'scale-110 border-neutral-900 dark:border-white'
                            : 'border-transparent hover:scale-105'
                        }`}
                        style={{ backgroundColor: preset.color }}
                      />
                    ))}
                    <input
                      type="color"
                      value={themeColor}
                      onChange={(e) => setThemeColor(e.target.value)}
                      className="w-7 h-7 rounded-full cursor-pointer border border-neutral-200 dark:border-neutral-700"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                    Ícone do Selo (Badge)
                  </label>
                  <div className="grid grid-cols-8 gap-1.5">
                    {EVENT_BADGE_ICONS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        onClick={() => setBadgeIcon(item.id)}
                        className={`w-8 h-8 rounded-xl flex items-center justify-center border transition-all ${
                          badgeIcon === item.id
                            ? 'text-white border-transparent shadow-sm scale-105'
                            : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100'
                        }`}
                        style={badgeIcon === item.id ? { backgroundColor: themeColor } : undefined}
                      >
                        <EventBadgeIcon icon={item.id} size={15} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showGeneralMessage}
                    onChange={(e) => setShowGeneralMessage(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600"
                  />
                  <span>Mostrar também a mensagem geral do evento</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600"
                  />
                  <span>Ambiente ativo (QR Code funcionando)</span>
                </label>
              </div>
            </div>

            {/* Pré-visualização ao vivo do Cartão */}
            <div className="lg:col-span-2 flex flex-col">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                Pré-visualização do Cartão
              </p>
              <div className="rounded-3xl border border-neutral-200 dark:border-neutral-700 overflow-hidden bg-white dark:bg-neutral-950 shadow-lg flex flex-col">
                <div
                  className="relative h-44 flex items-center justify-center overflow-hidden"
                  style={{
                    background: `linear-gradient(135deg, ${themeColor}ee, ${themeColor}88)`,
                  }}
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={personName || 'Avatar'}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-white/20 backdrop-blur-md border-2 border-white/50 flex items-center justify-center text-white text-3xl font-black shadow-inner">
                      {getPersonInitials(personName || 'EV')}
                    </div>
                  )}
                  <div
                    className="absolute top-3 left-3 w-10 h-10 rounded-full border-2 border-white flex items-center justify-center text-white shadow-lg"
                    style={{ backgroundColor: themeColor }}
                  >
                    <EventBadgeIcon icon={badgeIcon} size={18} />
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <div>
                    <h4 className="text-xl font-black text-neutral-900 dark:text-neutral-100 leading-tight">
                      {creativeTitle || 'Título Criativo'}
                    </h4>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {tagline || 'Frase especial de destaque.'}
                    </p>
                  </div>

                  <div className="pt-1 border-t border-neutral-100 dark:border-neutral-800">
                    <p className="text-base font-extrabold text-neutral-900 dark:text-neutral-100">
                      {personName || 'Nome da Pessoa'}
                    </p>
                    <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                      {roleTitle || 'Cargo / Função'}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <div
                      className="p-1.5 bg-white rounded-xl border border-neutral-200 shadow-sm shrink-0"
                      dangerouslySetInnerHTML={{ __html: previewQrSvg }}
                    />
                    <p className="text-xs font-bold text-neutral-700 dark:text-neutral-300 leading-snug">
                      {project.qr_call_to_action || 'Aponte a câmera: tem um recado só para você'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-3 p-3 rounded-2xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200/70 dark:border-neutral-700/70 text-[11px] text-neutral-500 dark:text-neutral-400 break-all">
                <span className="font-bold text-neutral-700 dark:text-neutral-200">URL exclusiva:</span>{' '}
                {previewUrl}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-5 mt-6 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !personName.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-lg transition-all disabled:opacity-50"
              style={{ backgroundColor: themeColor }}
            >
              <Save size={16} />
              {saving ? 'Salvando...' : card ? 'Salvar Ambiente' : 'Criar Ambiente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
