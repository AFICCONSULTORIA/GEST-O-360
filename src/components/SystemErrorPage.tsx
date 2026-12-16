import React, { useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Compass,
  LifeBuoy,
  RefreshCw,
  ShieldBan,
  WifiOff,
} from 'lucide-react';
import { LogoCompass } from './LogoCompass';
import { Error403Bouncer } from './Error403Bouncer';
import { Error500StackTrace } from './Error500StackTrace';
import { ErrorOfflinePlug } from './ErrorOfflinePlug';

export type SystemErrorVariant = '404' | '403' | '500' | 'offline';

export interface SystemErrorPageProps {
  variant: SystemErrorVariant;
  title?: string;
  description?: string;
  details?: string;
  illustrationSrc?: string;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  fullScreen?: boolean;
}

interface VariantPreset {
  code: string;
  badge: string;
  title: string;
  description: string;
  tips: string[];
  accentBg: string;
  accentText: string;
  accentBorder: string;
  icon: React.ComponentType<{ className?: string }>;
}

const VARIANT_PRESETS: Record<SystemErrorVariant, VariantPreset> = {
  '404': {
    code: '404',
    badge: 'Página Não Encontrada',
    title: 'Não encontramos o que você procurava',
    description:
      'O endereço digitado ou a aba solicitada não existe, foi movida ou não está disponível para este município.',
    tips: [
      'Verifique se o endereço (URL) foi digitado corretamente',
      'Use o menu lateral ou a busca rápida (Ctrl + K) para localizar o módulo',
      'Se o link veio de um favorito antigo, volte à tela inicial',
    ],
    accentBg: 'bg-emerald-500/15',
    accentText: 'text-emerald-700 dark:text-emerald-400',
    accentBorder: 'border-emerald-500/30',
    icon: Compass,
  },
  '403': {
    code: '403',
    badge: 'Acesso Restrito',
    title: 'Você não tem permissão para esta área',
    description:
      'Este módulo ou recurso exige uma permissão específica no seu perfil de servidor ou contratação ativa para o município.',
    tips: [
      'Solicite a liberação de acesso ao administrador da sua prefeitura',
      'Confirme se você está conectado com a conta institucional correta',
      'Caso acredite ser um engano, acione o suporte técnico',
    ],
    accentBg: 'bg-amber-500/15',
    accentText: 'text-amber-700 dark:text-amber-400',
    accentBorder: 'border-amber-500/30',
    icon: ShieldBan,
  },
  '500': {
    code: '500',
    badge: 'Erro Inesperado',
    title: 'Algo saiu do previsto ao carregar esta tela',
    description:
      'Identificamos uma falha técnica inesperada. Seus dados continuam seguros — tente recarregar a tela ou retornar ao início.',
    tips: [
      'Clique em "Tentar novamente" ou recarregue a página',
      'Se o problema persistir, informe o ocorrido ao suporte do Gestão 360',
      'Você pode continuar utilizando as demais abas normalmente',
    ],
    accentBg: 'bg-rose-500/15',
    accentText: 'text-rose-700 dark:text-rose-400',
    accentBorder: 'border-rose-500/30',
    icon: AlertOctagon,
  },
  offline: {
    code: 'OFFLINE',
    badge: 'Sem Conexão',
    title: 'Sem conexão com a internet',
    description:
      'Não foi possível se comunicar com os servidores do Gestão 360. Assim que sua rede voltar, a página poderá ser recarregada.',
    tips: [
      'Verifique o Wi-Fi ou cabo de rede do seu computador/dispositivo',
      'Aguarde alguns instantes e clique em "Tentar novamente"',
      'Evite fechar formulários em aberto até a conexão estabilizar',
    ],
    accentBg: 'bg-sky-500/15',
    accentText: 'text-sky-700 dark:text-sky-400',
    accentBorder: 'border-sky-500/30',
    icon: WifiOff,
  },
};

export const SystemErrorPage: React.FC<SystemErrorPageProps> = ({
  variant,
  title,
  description,
  details,
  illustrationSrc,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
  fullScreen = false,
}) => {
  const [showDetails, setShowDetails] = useState(false);
  const preset = VARIANT_PRESETS[variant];
  const Icon = preset.icon;

  const resolvedTitle = title?.trim() || preset.title;
  const resolvedDescription = description?.trim() || preset.description;

  if (variant === '404') {
    const fourOhFourContent = (
      <div className="mx-auto w-full max-w-3xl bg-white rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-xl overflow-hidden animate-in fade-in duration-300">
        {/* Topo discreto Gestão 360 */}
        <div className="px-6 py-3.5 border-b border-neutral-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LogoCompass size={22} disableExpand />
            <span className="text-xs font-black tracking-wide text-neutral-900">
              GESTÃO 360
            </span>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            Erro 404
          </span>
        </div>

        <section className="py-8 px-4 sm:px-8 bg-white text-center">
          <div
            className="h-[340px] sm:h-[400px] bg-center bg-no-repeat bg-contain flex items-start justify-center"
            style={{
              backgroundImage: `url(${illustrationSrc || 'https://cdn.dribbble.com/users/285475/screenshots/2083086/dribbble_1.gif'})`,
            }}
          >
            <h1 className="text-7xl sm:text-[84px] font-black text-neutral-900 leading-none tracking-tight select-none">
              404
            </h1>
          </div>

          <div className="-mt-10 sm:-mt-12 relative z-10 max-w-md mx-auto">
            <h2 className="text-2xl sm:text-3xl font-black text-neutral-900 tracking-tight">
              {title?.trim() || 'Parece que você se perdeu'}
            </h2>
            <p className="mt-2 text-sm text-neutral-600">
              {description?.trim() || 'A página que você está procurando não está disponível!'}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {onPrimaryAction && (
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#39ac31] hover:bg-[#2f9428] text-white font-bold text-xs sm:text-sm shadow-md shadow-[#39ac31]/25 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {primaryActionLabel || 'Voltar ao Início'}
                </button>
              )}
              {onSecondaryAction && (
                <button
                  type="button"
                  onClick={onSecondaryAction}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border border-neutral-200 font-bold text-xs sm:text-sm transition cursor-pointer"
                >
                  <LifeBuoy className="w-4 h-4" />
                  {secondaryActionLabel || 'Falar com o Suporte'}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    );

    if (fullScreen) {
      return (
        <div className="min-h-dvh w-full bg-[#F9F9F8] dark:bg-neutral-950 flex items-center justify-center p-4 sm:p-8">
          {fourOhFourContent}
        </div>
      );
    }

    return <div className="py-6 sm:py-10 px-2">{fourOhFourContent}</div>;
  }

  if (variant === '403') {
    const forbiddenContent = (
      <div className="mx-auto w-full max-w-3xl bg-white rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-xl overflow-hidden animate-in fade-in duration-300">
        {/* Topo discreto Gestão 360 */}
        <div className="px-6 py-3.5 border-b border-neutral-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LogoCompass size={22} disableExpand />
            <span className="text-xs font-black tracking-wide text-neutral-900">
              GESTÃO 360
            </span>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
            Erro 403 • Acesso Restrito
          </span>
        </div>

        {/* Ilustração interativa The Bouncer at 403 */}
        <Error403Bouncer />

        {/* Texto e ações */}
        <div className="px-6 sm:px-10 py-7 bg-white border-t border-neutral-100 text-center">
          <h2 className="text-2xl sm:text-3xl font-black text-neutral-900 tracking-tight">
            {title?.trim() || 'Acesso restrito a esta área'}
          </h2>
          <p className="mt-2 text-sm text-neutral-600 max-w-lg mx-auto leading-relaxed">
            {description?.trim() ||
              'Seu perfil ou município não possui permissão para entrar nesta aba. Solicite a liberação ao administrador da prefeitura.'}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {onPrimaryAction && (
              <button
                type="button"
                onClick={onPrimaryAction}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-xs sm:text-sm shadow-md shadow-amber-500/25 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                {primaryActionLabel || 'Voltar ao Início'}
              </button>
            )}
            {onSecondaryAction && (
              <button
                type="button"
                onClick={onSecondaryAction}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 border border-neutral-200 font-bold text-xs sm:text-sm transition cursor-pointer"
              >
                <LifeBuoy className="w-4 h-4" />
                {secondaryActionLabel || 'Falar com o Suporte'}
              </button>
            )}
          </div>
        </div>
      </div>
    );

    if (fullScreen) {
      return (
        <div className="min-h-dvh w-full bg-[#F9F9F8] dark:bg-neutral-950 flex items-center justify-center p-4 sm:p-8">
          {forbiddenContent}
        </div>
      );
    }

    return <div className="py-6 sm:py-10 px-2">{forbiddenContent}</div>;
  }

  if (variant === '500') {
    const serverErrorContent = (
      <div className="mx-auto w-full max-w-4xl bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-xl overflow-hidden animate-in fade-in duration-300">
        {/* Topo discreto Gestão 360 */}
        <div className="px-6 py-3.5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LogoCompass size={22} disableExpand />
            <span className="text-xs font-black tracking-wide text-neutral-900 dark:text-white">
              GESTÃO 360
            </span>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 px-2.5 py-0.5 rounded-full">
            Erro 500 • Falha Interna
          </span>
        </div>

        <div className="p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Coluna Esquerda: 500 + Texto + Ações */}
          <div className="lg:col-span-5 text-center lg:text-left">
            <div className="leading-none select-none">
              <h1 className="text-7xl sm:text-[96px] font-black text-neutral-900 dark:text-white tracking-tight">
                500
              </h1>
              <p className="-mt-2 text-2xl sm:text-3xl font-bold uppercase tracking-[0.3em] text-rose-600 dark:text-rose-400">
                erro
              </p>
            </div>

            <h2 className="mt-4 text-lg font-black text-neutral-900 dark:text-white">
              {title?.trim() || 'Algo saiu do previsto nos bastidores'}
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {description?.trim() ||
                'Identificamos uma falha técnica inesperada ao carregar esta tela. Seus dados continuam seguros — tente novamente ou volte ao início.'}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
              {onPrimaryAction && (
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold text-xs hover:opacity-90 transition shadow-sm cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  {primaryActionLabel || 'Tentar novamente'}
                </button>
              )}
              {onSecondaryAction && (
                <button
                  type="button"
                  onClick={onSecondaryAction}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700 font-bold text-xs transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {secondaryActionLabel || 'Voltar ao Início'}
                </button>
              )}
            </div>
          </div>

          {/* Coluna Direita: Pilha 3D animada de Stack Trace */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center overflow-hidden py-4">
            <Error500StackTrace />
            <p className="mt-2 text-[11px] text-neutral-400 dark:text-neutral-500 text-center">
              Passe o mouse ou clique nos cartões de log para interagir
            </p>
          </div>
        </div>

        {/* Detalhes técnicos recolhíveis */}
        {details && (
          <div className="px-6 sm:px-10 pb-6 border-t border-neutral-100 dark:border-neutral-800 pt-4">
            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 transition cursor-pointer"
            >
              {showDetails ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              {showDetails ? 'Ocultar detalhes técnicos' : 'Ver detalhes técnicos do erro'}
            </button>
            {showDetails && (
              <pre className="mt-2 p-3 rounded-xl bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 overflow-x-auto whitespace-pre-wrap break-words max-h-40">
                {details}
              </pre>
            )}
          </div>
        )}
      </div>
    );

    if (fullScreen) {
      return (
        <div className="min-h-dvh w-full bg-[#F9F9F8] dark:bg-neutral-950 flex items-center justify-center p-4 sm:p-8">
          {serverErrorContent}
        </div>
      );
    }

    return <div className="py-6 sm:py-10 px-2">{serverErrorContent}</div>;
  }

  if (variant === 'offline') {
    const offlineContent = (
      <div className="mx-auto w-full max-w-3xl bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-xl overflow-hidden animate-in fade-in duration-300">
        {/* Topo discreto Gestão 360 */}
        <div className="px-6 py-3.5 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <LogoCompass size={22} disableExpand />
            <span className="text-xs font-black tracking-wide text-neutral-900 dark:text-white">
              GESTÃO 360
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400 bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/25 px-2.5 py-0.5 rounded-full">
            <WifiOff className="w-3 h-3" />
            Offline • Sem Conexão
          </span>
        </div>

        {/* Animação interativa de cabo desconectado + Wi-Fi */}
        <ErrorOfflinePlug />

        {/* Texto e ações */}
        <div className="px-6 sm:px-10 py-7 bg-white dark:bg-neutral-900 text-center">
          <h2 className="text-2xl sm:text-3xl font-black text-neutral-900 dark:text-white tracking-tight">
            {title?.trim() || 'Sem conexão com a internet'}
          </h2>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300 max-w-lg mx-auto leading-relaxed">
            {description?.trim() ||
              'Não foi possível se comunicar com os servidores do Gestão 360. Verifique o Wi-Fi ou cabo de rede e tente novamente.'}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {onPrimaryAction && (
              <button
                type="button"
                onClick={onPrimaryAction}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-md shadow-emerald-600/25 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                {primaryActionLabel || 'Tentar novamente'}
              </button>
            )}
            {onSecondaryAction && (
              <button
                type="button"
                onClick={onSecondaryAction}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700 font-bold text-xs sm:text-sm transition cursor-pointer"
              >
                <LifeBuoy className="w-4 h-4" />
                {secondaryActionLabel || 'Falar com o Suporte'}
              </button>
            )}
          </div>
        </div>
      </div>
    );

    if (fullScreen) {
      return (
        <div className="min-h-dvh w-full bg-[#F9F9F8] dark:bg-neutral-950 flex items-center justify-center p-4 sm:p-8">
          {offlineContent}
        </div>
      );
    }

    return <div className="py-6 sm:py-10 px-2">{offlineContent}</div>;
  }

  const content = (
    <div className="mx-auto w-full max-w-3xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-3xl shadow-xl overflow-hidden animate-in fade-in duration-300">
      {/* Barra superior institucional */}
      <div className="px-6 sm:px-8 py-4 bg-neutral-50 dark:bg-neutral-950/70 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <LogoCompass size={26} disableExpand />
          <div>
            <p className="text-xs font-black tracking-wide text-neutral-900 dark:text-white">
              GESTÃO 360
            </p>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Sistema Integrado de Gestão Pública
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${preset.accentBg} ${preset.accentText} ${preset.accentBorder}`}
        >
          <Icon className="w-3.5 h-3.5" />
          {preset.badge}
        </span>
      </div>

      {/* Corpo principal */}
      <div className="p-6 sm:p-10">
        <div className="flex flex-col md:flex-row items-center md:items-start gap-6 sm:gap-8">
          {/* Bloco visual (pronto para receber ilustração 3D no futuro via illustrationSrc) */}
          <div className="shrink-0 flex flex-col items-center">
            {illustrationSrc ? (
              <div className="w-52 sm:w-60 rounded-2xl overflow-hidden border border-neutral-200 dark:border-neutral-800 shadow-md">
                <img
                  src={illustrationSrc}
                  alt={resolvedTitle}
                  className="w-full h-auto block object-cover"
                />
              </div>
            ) : (
              <div
                className={`w-28 h-28 sm:w-32 sm:h-32 rounded-3xl border flex flex-col items-center justify-center gap-1.5 ${preset.accentBg} ${preset.accentText} ${preset.accentBorder}`}
              >
                <Icon className="w-10 h-10 sm:w-11 sm:h-11" />
                <span className="text-lg sm:text-xl font-black tracking-tight font-mono">
                  {preset.code}
                </span>
              </div>
            )}
          </div>

          {/* Texto e orientações */}
          <div className="flex-1 text-center md:text-left">
            <p className="text-xs font-black uppercase tracking-widest text-neutral-400 dark:text-neutral-500 font-mono">
              Código {preset.code}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-black text-neutral-900 dark:text-white tracking-tight leading-tight">
              {resolvedTitle}
            </h1>
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {resolvedDescription}
            </p>

            <ul className="mt-5 space-y-2 text-left bg-neutral-50 dark:bg-neutral-950/60 border border-neutral-200/80 dark:border-neutral-800 rounded-2xl p-4">
              {preset.tips.map((tip) => (
                <li
                  key={tip}
                  className="flex items-start gap-2.5 text-xs text-neutral-600 dark:text-neutral-300"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>

            {/* Ações */}
            <div className="mt-6 flex flex-wrap items-center justify-center md:justify-start gap-3">
              {onPrimaryAction && (
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 font-bold text-xs hover:opacity-90 transition shadow-sm cursor-pointer"
                >
                  {variant === '500' || variant === 'offline' ? (
                    <RefreshCw className="w-4 h-4" />
                  ) : (
                    <ArrowLeft className="w-4 h-4" />
                  )}
                  {primaryActionLabel ||
                    (variant === '500' || variant === 'offline'
                      ? 'Tentar novamente'
                      : 'Voltar ao Início')}
                </button>
              )}

              {onSecondaryAction && (
                <button
                  type="button"
                  onClick={onSecondaryAction}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-100 dark:bg-neutral-800 hover:bg-neutral-200 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700 font-bold text-xs transition cursor-pointer"
                >
                  {secondaryActionLabel?.toLowerCase().includes('suporte') ? (
                    <LifeBuoy className="w-4 h-4" />
                  ) : (
                    <ArrowLeft className="w-4 h-4" />
                  )}
                  {secondaryActionLabel || 'Falar com o Suporte'}
                </button>
              )}
            </div>

            {/* Detalhes técnicos recolhíveis (útil para diagnóstico no suporte) */}
            {details && (
              <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 text-left">
                <button
                  type="button"
                  onClick={() => setShowDetails((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 transition cursor-pointer"
                >
                  {showDetails ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                  {showDetails ? 'Ocultar detalhes técnicos' : 'Ver detalhes técnicos'}
                </button>
                {showDetails && (
                  <pre className="mt-2 p-3 rounded-xl bg-neutral-100 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-[11px] font-mono text-neutral-600 dark:text-neutral-400 overflow-x-auto whitespace-pre-wrap break-words max-h-40">
                    {details}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-dvh w-full bg-[#F9F9F8] dark:bg-neutral-950 flex items-center justify-center p-4 sm:p-8">
        {content}
      </div>
    );
  }

  return <div className="py-6 sm:py-12 px-2">{content}</div>;
};

export const NotFoundPage: React.FC<Omit<SystemErrorPageProps, 'variant'>> = (props) => (
  <SystemErrorPage variant="404" {...props} />
);

export const ForbiddenPage: React.FC<Omit<SystemErrorPageProps, 'variant'>> = (props) => (
  <SystemErrorPage variant="403" {...props} />
);

export const ServerErrorPage: React.FC<Omit<SystemErrorPageProps, 'variant'>> = (props) => (
  <SystemErrorPage variant="500" {...props} />
);

export const OfflinePage: React.FC<Omit<SystemErrorPageProps, 'variant'>> = (props) => (
  <SystemErrorPage variant="offline" {...props} />
);

export default SystemErrorPage;
