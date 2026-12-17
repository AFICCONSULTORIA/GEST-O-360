import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Calendar,
  CheckCircle2,
  Heart,
  MapPin,
  QrCode,
  Send,
  Sparkles,
} from 'lucide-react';
import type { Institution } from '../../types';
import { stripTenantFromPath } from '../../lib/subdomain';
import { EventBadgeIcon, getPersonInitials } from './components/EventBadgeIcon';
import {
  fetchPublicEventQrExperience,
  submitPublicEventCardReply,
} from './services/eventsQrService';
import type { PublicEventExperience } from './types';

interface PublicEventCardPageProps {
  currentInstitution?: Institution | null;
}

const REACTIONS = ['❤️', '🥹', '👏', '🙌', '✨'];

function extractEventSlugs(institution?: Institution | null): {
  projectSlug: string;
  cardSlug: string | null;
} {
  if (typeof window === 'undefined') return { projectSlug: '', cardSlug: null };

  const params = new URLSearchParams(window.location.search);
  const queryProj = params.get('evento') || params.get('event') || '';
  const queryCard = params.get('pessoa') || params.get('card') || params.get('recado') || null;
  if (queryProj) {
    return { projectSlug: queryProj.trim(), cardSlug: queryCard ? queryCard.trim() : null };
  }

  const stripped = stripTenantFromPath(window.location.pathname, institution?.subdomain || null);
  const clean = stripped.replace(/\/+$/, '');
  const match = clean.match(/^\/(?:evento|recado)\/([^/]+)(?:\/([^/]+))?$/i);
  if (match) {
    return {
      projectSlug: decodeURIComponent(match[1] || ''),
      cardSlug: match[2] ? decodeURIComponent(match[2]) : null,
    };
  }

  return { projectSlug: '', cardSlug: null };
}

export const PublicEventCardPage: React.FC<PublicEventCardPageProps> = ({
  currentInstitution,
}) => {
  const { projectSlug, cardSlug } = useMemo(
    () => extractEventSlugs(currentInstitution),
    [currentInstitution]
  );

  const [experience, setExperience] = useState<PublicEventExperience | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedReaction, setSelectedReaction] = useState<string>('');
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replySent, setReplySent] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const data = await fetchPublicEventQrExperience(projectSlug, cardSlug);
        if (!cancelled) {
          setExperience(data);
          if (data?.card?.guest_reaction) setSelectedReaction(data.card.guest_reaction);
          if (data?.card?.guest_reply) {
            setReplyText(data.card.guest_reply);
            setReplySent(true);
          }
          if (data?.card) {
            document.title = `${data.card.person_name} · ${data.card.creative_title || data.project.title}`;
          } else if (data?.project) {
            document.title = data.project.title;
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [projectSlug, cardSlug]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!experience?.card || (!selectedReaction && !replyText.trim())) return;
    setSendingReply(true);
    try {
      const ok = await submitPublicEventCardReply(
        experience.project.slug,
        experience.card.slug,
        selectedReaction || '❤️',
        replyText.trim() || null
      );
      if (ok) {
        setReplySent(true);
      }
    } finally {
      setSendingReply(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-neutral-950 text-white p-6">
        <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center animate-pulse mb-4">
          <QrCode size={28} />
        </div>
        <p className="text-sm font-bold tracking-wide text-white/75">
          Preparando seu ambiente especial...
        </p>
      </div>
    );
  }

  if (!experience) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50 dark:bg-neutral-950 p-6">
        <div className="max-w-md w-full bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 p-8 text-center shadow-xl">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-neutral-100 dark:bg-neutral-800 text-neutral-400 flex items-center justify-center mb-4">
            <QrCode size={32} />
          </div>
          <h1 className="text-xl font-black text-neutral-900 dark:text-neutral-100">
            Recado não encontrado
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-2">
            Este QR Code pode estar inativo ou o link foi digitado incorretamente. Verifique com a organização do evento.
          </p>
        </div>
      </div>
    );
  }

  const { project, card } = experience;
  const accent = card?.theme_color || project.accent_color || '#2563eb';
  const showGeneral = card
    ? Boolean(
        project.general_message?.trim() &&
          project.show_general_message_on_cards &&
          card.show_general_message
      )
    : Boolean(project.general_message?.trim());

  return (
    <div
      className="min-h-screen w-full relative overflow-x-hidden flex flex-col items-center justify-center px-4 py-8 sm:py-12"
      style={{
        background: `radial-gradient(circle at 15% 10%, ${accent}38 0%, transparent 45%), radial-gradient(circle at 85% 90%, ${accent}2e 0%, transparent 50%), linear-gradient(180deg, #0b1020 0%, #111827 100%)`,
      }}
    >
      <motion.main
        initial={{ opacity: 0, y: 24, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full max-w-lg"
      >
        <div className="bg-white/95 dark:bg-neutral-900/95 backdrop-blur-xl rounded-[2rem] shadow-2xl border border-white/20 overflow-hidden">
          {/* Topo Personalizado do Ambiente */}
          <div
            className="relative px-6 pt-8 pb-10 text-center text-white overflow-hidden"
            style={{
              background: `linear-gradient(135deg, ${accent}, ${accent}cc)`,
            }}
          >
            <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-white/10 blur-2xl pointer-events-none" />
            <div className="absolute -bottom-12 -left-12 w-36 h-36 rounded-full bg-black/15 blur-2xl pointer-events-none" />

            <div className="relative z-10 flex flex-col items-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-extrabold uppercase tracking-widest mb-5">
                <Sparkles size={13} />
                {card ? 'Recado Exclusivo para Você' : project.title}
              </span>

              {card ? (
                <>
                  <div className="relative mb-4">
                    {card.avatar_url ? (
                      <img
                        src={card.avatar_url}
                        alt={card.person_name}
                        className="w-32 h-36 sm:w-36 sm:h-44 rounded-3xl object-cover object-top border-4 border-white/90 shadow-2xl"
                      />
                    ) : (
                      <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-white/20 backdrop-blur-md border-4 border-white/75 flex items-center justify-center text-4xl font-black shadow-2xl">
                        {getPersonInitials(card.person_name)}
                      </div>
                    )}
                    <div
                      className="absolute -bottom-2 -right-2 w-11 h-11 rounded-full border-3 border-white flex items-center justify-center text-white shadow-xl"
                      style={{ backgroundColor: accent }}
                    >
                      <EventBadgeIcon icon={card.badge_icon} size={20} />
                    </div>
                  </div>

                  {card.creative_title && (
                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                      {card.creative_title}
                    </h1>
                  )}
                  {card.tagline && (
                    <p className="text-sm sm:text-base font-medium text-white/90 mt-1.5 max-w-sm">
                      “{card.tagline}”
                    </p>
                  )}

                  <div className="mt-4 px-4 py-1.5 rounded-2xl bg-black/20 backdrop-blur-sm">
                    <p className="text-base font-extrabold">{card.person_name}</p>
                    {card.role_title && (
                      <p className="text-xs text-white/85 font-medium">{card.role_title}</p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="w-20 h-20 rounded-3xl bg-white/20 backdrop-blur-md border-2 border-white/60 flex items-center justify-center mb-4 shadow-xl">
                    <QrCode size={36} />
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-tight">
                    {project.title}
                  </h1>
                  {project.subtitle && (
                    <p className="text-sm text-white/90 mt-2 max-w-md">{project.subtitle}</p>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Conteúdo das Mensagens */}
          <div className="p-6 sm:p-8 space-y-6">
            {card && card.personal_message && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15, duration: 0.4 }}
                className="rounded-3xl p-5 sm:p-6 border relative"
                style={{
                  backgroundColor: `${accent}0d`,
                  borderColor: `${accent}30`,
                }}
              >
                <div
                  className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider mb-3"
                  style={{ color: accent }}
                >
                  <Heart size={13} /> Mensagem para {card.person_name}
                </div>
                <p className="text-base sm:text-[17px] leading-relaxed text-neutral-800 dark:text-neutral-100 whitespace-pre-line font-medium">
                  {card.personal_message}
                </p>
              </motion.div>
            )}

            {showGeneral && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25, duration: 0.4 }}
                className="rounded-3xl p-5 sm:p-6 bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200/80 dark:border-neutral-700/70"
              >
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-2">
                  {card ? `Mensagem do Evento · ${project.title}` : 'Mensagem Especial'}
                </div>
                <p className="text-sm sm:text-base leading-relaxed text-neutral-700 dark:text-neutral-200 whitespace-pre-line">
                  {project.general_message}
                </p>
              </motion.div>
            )}

            {/* Assinatura e Metadados do Evento */}
            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 text-center space-y-2">
              {project.sender_name && (
                <p className="text-sm font-extrabold text-neutral-900 dark:text-neutral-100">
                  {project.sender_name}
                </p>
              )}
              {(project.event_date || project.event_location) && (
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                  {project.event_date && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar size={12} /> {project.event_date}
                    </span>
                  )}
                  {project.event_location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} /> {project.event_location}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Reação / Recado de Volta (apenas em ambientes individuais) */}
            {card && (
              <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800">
                {replySent ? (
                  <div className="rounded-2xl p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-center space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold">
                      <CheckCircle2 size={15} /> Obrigado! Sua reação foi registrada {selectedReaction}
                    </div>
                    {replyText && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-300 italic">
                        “{replyText}”
                      </p>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSendReply} className="space-y-3">
                    <p className="text-xs font-bold text-center text-neutral-500 dark:text-neutral-400">
                      Gostou do seu recado? Deixe uma reação ou mensagem de volta:
                    </p>
                    <div className="flex items-center justify-center gap-2">
                      {REACTIONS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => setSelectedReaction(emoji)}
                          className={`w-11 h-11 rounded-2xl text-xl flex items-center justify-center border transition-all ${
                            selectedReaction === emoji
                              ? 'scale-110 shadow-md border-transparent'
                              : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 hover:scale-105'
                          }`}
                          style={
                            selectedReaction === emoji
                              ? { backgroundColor: `${accent}22`, borderColor: accent }
                              : undefined
                          }
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={240}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Escreva um agradecimento (opcional)..."
                        className="flex-1 px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-xs text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || (!selectedReaction && !replyText.trim())}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white shadow-md transition-all disabled:opacity-40 shrink-0"
                        style={{ backgroundColor: accent }}
                      >
                        <Send size={14} />
                        Enviar
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-[11px] text-white/50 mt-5 font-medium">
          {currentInstitution?.name ? `${currentInstitution.name} · ` : ''}Gestão 360 Eventos
        </p>
      </motion.main>
    </div>
  );
};
