import React, { useEffect, useState } from 'react';
import { Calendar, MapPin, QrCode, Save, Sparkles, X } from 'lucide-react';
import { EVENT_THEME_PRESETS } from '../data/defaultTeamProject';
import { slugifyEventSegment } from '../services/eventsQrService';
import type { EventQrProject, EventQrProjectInput } from '../types';

interface EventProjectModalProps {
  isOpen: boolean;
  project?: EventQrProject | null;
  onClose: () => void;
  onSave: (input: EventQrProjectInput, existingId?: string | null) => Promise<void>;
}

export const EventProjectModal: React.FC<EventProjectModalProps> = ({
  isOpen,
  project,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [subtitle, setSubtitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [generalMessage, setGeneralMessage] = useState('');
  const [senderName, setSenderName] = useState('');
  const [qrCallToAction, setQrCallToAction] = useState('Aponte a câmera: tem um recado só para você');
  const [accentColor, setAccentColor] = useState('#2563eb');
  const [showGeneralOnCards, setShowGeneralOnCards] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (project) {
      setTitle(project.title);
      setSlug(project.slug);
      setSlugEdited(true);
      setSubtitle(project.subtitle || '');
      setEventDate(project.event_date || '');
      setEventLocation(project.event_location || '');
      setGeneralMessage(project.general_message || '');
      setSenderName(project.sender_name || '');
      setQrCallToAction(project.qr_call_to_action || 'Aponte a câmera: tem um recado só para você');
      setAccentColor(project.accent_color || '#2563eb');
      setShowGeneralOnCards(project.show_general_message_on_cards ?? true);
      setIsActive(project.is_active ?? true);
    } else {
      setTitle('');
      setSlug('');
      setSlugEdited(false);
      setSubtitle('');
      setEventDate(new Date().toISOString().slice(0, 10));
      setEventLocation('');
      setGeneralMessage('');
      setSenderName('');
      setQrCallToAction('Aponte a câmera: tem um recado só para você');
      setAccentColor('#2563eb');
      setShowGeneralOnCards(true);
      setIsActive(true);
    }
  }, [isOpen, project]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          slug: slugifyEventSegment(slug || title, 'evento'),
          subtitle: subtitle.trim(),
          event_date: eventDate.trim(),
          event_location: eventLocation.trim(),
          general_message: generalMessage.trim(),
          sender_name: senderName.trim(),
          qr_call_to_action: qrCallToAction.trim() || 'Aponte a câmera: tem um recado só para você',
          accent_color: accentColor,
          show_general_message_on_cards: showGeneralOnCards,
          is_active: isActive,
        },
        project?.id || null
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col">
        <div className="px-6 py-5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-md"
              style={{ backgroundColor: accentColor }}
            >
              <QrCode size={20} />
            </div>
            <div>
              <h3 className="text-lg font-black text-neutral-900 dark:text-neutral-100">
                {project ? 'Configurar Evento' : 'Novo Evento de QR Codes'}
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Defina a mensagem geral e o estilo dos ambientes individuais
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

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                Nome do Evento / Projeto *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (!slugEdited) {
                    setSlug(slugifyEventSegment(val, 'evento'));
                  }
                }}
                placeholder="Ex: Homenagem Especial da Equipe 2026"
                className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                Link Curto (Slug)
              </label>
              <div className="flex items-center rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 overflow-hidden">
                <span className="px-3 text-xs font-mono text-neutral-400 border-r border-neutral-200 dark:border-neutral-700">
                  /evento/
                </span>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => {
                    setSlugEdited(true);
                    setSlug(slugifyEventSegment(e.target.value, ''));
                  }}
                  placeholder="equipe-especial"
                  className="w-full px-3 py-2.5 bg-transparent text-sm font-mono text-neutral-900 dark:text-neutral-100 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                Assinatura / Remetente
              </label>
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Ex: Com carinho, Equipe da Educação"
                className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                <Calendar size={13} /> Data do Evento
              </label>
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                <MapPin size={13} /> Local / Secretaria
              </label>
              <input
                type="text"
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                placeholder="Ex: Secretaria Municipal de Educação"
                className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                Subtítulo / Boas-vindas
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Ex: Cada pessoa faz a diferença no nosso dia a dia"
                className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                Texto ao lado do QR Code (Impressão)
              </label>
              <input
                type="text"
                value={qrCallToAction}
                onChange={(e) => setQrCallToAction(e.target.value)}
                placeholder="Aponte a câmera: tem um recado só para você"
                className="w-full px-4 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="md:col-span-2">
              <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1.5">
                <Sparkles size={13} /> Mensagem Geral / Coletiva (Para Todos)
              </label>
              <textarea
                rows={4}
                value={generalMessage}
                onChange={(e) => setGeneralMessage(e.target.value)}
                placeholder="Escreva uma mensagem coletiva que aparece no QR Code geral e, se desejado, como complemento nos ambientes individuais..."
                className="w-full px-4 py-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
              Cor Principal do Evento
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {EVENT_THEME_PRESETS.map((preset) => (
                <button
                  key={preset.color}
                  type="button"
                  title={preset.label}
                  onClick={() => setAccentColor(preset.color)}
                  className={`w-8 h-8 rounded-full border-2 transition-transform ${
                    accentColor === preset.color
                      ? 'scale-110 border-neutral-900 dark:border-white ring-2 ring-offset-2 ring-blue-500'
                      : 'border-transparent hover:scale-105'
                  }`}
                  style={{ backgroundColor: preset.color }}
                />
              ))}
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                title="Escolher outra cor"
                className="w-8 h-8 rounded-full cursor-pointer border border-neutral-200 dark:border-neutral-700 bg-transparent"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 pt-1">
            <label className="flex items-center gap-2.5 text-sm text-neutral-700 dark:text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showGeneralOnCards}
                onChange={(e) => setShowGeneralOnCards(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
              />
              <span>Exibir mensagem geral nos ambientes individuais</span>
            </label>

            <label className="flex items-center gap-2.5 text-sm text-neutral-700 dark:text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
              />
              <span>Evento ativo para leitura via QR Code</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100 dark:border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-lg transition-all disabled:opacity-50"
              style={{ backgroundColor: accentColor }}
            >
              <Save size={16} />
              {saving ? 'Salvando...' : project ? 'Salvar Alterações' : 'Criar Evento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
