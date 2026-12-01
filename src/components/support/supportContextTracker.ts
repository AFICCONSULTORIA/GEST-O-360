import versionInfo from '../../config/version.json';

export interface SupportTechnicalContext {
  module: string;
  routeUrl: string;
  appVersion: string;
  browserInfo: string;
  lastError: string | null;
}

const MAX_ERROR_LENGTH = 320;
let lastCapturedError: string | null = null;
let trackerInitialized = false;

/**
 * Remove dados pessoais (CPF, e-mail, tokens JWT, telefones) de mensagens técnicas
 * antes de gravar no chamado de suporte (conformidade LGPD).
 */
export function sanitizeTechnicalText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*/g, '[TOKEN]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF]')
    .replace(/\b(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?9?\d{4}-?\d{4}\b/g, '[TELEFONE]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_ERROR_LENGTH);
}

export function recordSupportError(errorLike: unknown): void {
  let msg = '';
  if (errorLike instanceof Error) {
    msg = `${errorLike.name}: ${errorLike.message}`;
  } else if (typeof errorLike === 'string') {
    msg = errorLike;
  } else if (errorLike && typeof errorLike === 'object' && 'message' in errorLike) {
    msg = String((errorLike as { message: unknown }).message);
  }
  const cleaned = sanitizeTechnicalText(msg);
  if (cleaned) {
    lastCapturedError = cleaned;
  }
}

export function getLastCapturedSupportError(): string | null {
  return lastCapturedError;
}

export function clearLastCapturedSupportError(): void {
  lastCapturedError = null;
}

export function initSupportErrorTracker(): void {
  if (trackerInitialized || typeof window === 'undefined') return;
  trackerInitialized = true;

  window.addEventListener('error', (event) => {
    if (event.error) {
      recordSupportError(event.error);
    } else if (event.message) {
      recordSupportError(event.message);
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    recordSupportError(event.reason);
  });
}

export function getBrowserSummary(): string {
  if (typeof navigator === 'undefined') return 'Desconhecido';
  const ua = navigator.userAgent;
  let browser = 'Navegador';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/OPR\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  const viewport =
    typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : '';
  return viewport ? `${browser} (${os} · ${viewport})` : `${browser} (${os})`;
}

export function collectSupportTechnicalContext(activeModule: string): SupportTechnicalContext {
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  return {
    module: activeModule || 'home',
    routeUrl: sanitizeTechnicalText(pathname),
    appVersion: versionInfo.version || '0.0.0',
    browserInfo: getBrowserSummary(),
    lastError: lastCapturedError
  };
}
