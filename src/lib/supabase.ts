import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_URL);
const supabaseAnonKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) || (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY);

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('As variáveis de ambiente do Supabase estão ausentes. Certifique-se de configurar o arquivo .env');
}

const memoryAuthFallback = new Map<string, string>();

function evictHeavyCachesFromLocalStorage(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const removable: Array<{ key: string; size: number }> = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const k = window.localStorage.key(i);
    if (!k || k.startsWith('sb-')) continue;
    const val = window.localStorage.getItem(k) || '';
    if (
      val.length > 65_536 ||
      k.startsWith('@gestao360:official_templates:') ||
      k.startsWith('gestao360_edu_students_') ||
      k === 'gestao360_students' ||
      k === 'gestao360_classes'
    ) {
      removable.push({ key: k, size: val.length });
    }
  }
  removable.sort((a, b) => b.size - a.size);
  for (const item of removable) {
    window.localStorage.removeItem(item.key);
  }
}

const safeAuthStorage = {
  getItem(key: string): string | null {
    if (typeof window === 'undefined' || !window.localStorage) {
      return memoryAuthFallback.get(key) ?? null;
    }
    try {
      return window.localStorage.getItem(key) ?? memoryAuthFallback.get(key) ?? null;
    } catch {
      return memoryAuthFallback.get(key) ?? null;
    }
  },
  setItem(key: string, value: string): void {
    memoryAuthFallback.set(key, value);
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      try {
        evictHeavyCachesFromLocalStorage();
        window.localStorage.setItem(key, value);
      } catch {
        // Mantém a sessão no fallback em memória sem interromper o login
      }
    }
  },
  removeItem(key: string): void {
    memoryAuthFallback.delete(key);
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignora erro de storage indisponível ao remover sessão
    }
  }
};

let lastJwtSkewRetryAt = 0;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: safeAuthStorage
  },
  global: {
    fetch: async (url, options) => {
      const resp = await fetch(url, { ...options, cache: 'no-store' });
      if (resp.status === 401 && Date.now() - lastJwtSkewRetryAt > 15_000) {
        try {
          const text = await resp.clone().text();
          if (text.includes('JWT issued at future')) {
            lastJwtSkewRetryAt = Date.now();
            await new Promise((r) => setTimeout(r, 800));
            return fetch(url, { ...options, cache: 'no-store' });
          }
        } catch {
          // Segue com a resposta original
        }
      }
      return resp;
    }
  }
});

/**
 * Cliente anônimo desvinculado de sessões do usuário.
 * Usado para operações públicas (QR Code, validação na bomba) e para contornar
 * bloqueios de RLS quando a sessão autenticada não possui claims de tenant.
 */
export const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: 'gestao360-public-anon-client'
  },
  global: {
    fetch: async (url, options) => {
      const resp = await fetch(url, { ...options, cache: 'no-store' });
      if (resp.status === 401) {
        try {
          const text = await resp.clone().text();
          if (text.includes('JWT issued at future')) {
            await new Promise((r) => setTimeout(r, 2000));
            return fetch(url, { ...options, cache: 'no-store' });
          }
        } catch {
          // Segue com a resposta original
        }
      }
      return resp;
    }
  }
});

function generateSecureTempPassword(length: number = 16): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  const values = new Uint32Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(values);
  } else {
    for (let i = 0; i < length; i++) values[i] = Math.floor(Math.random() * charset.length);
  }
  return Array.from(values, (v) => charset[v % charset.length]).join('');
}

export async function getApiAuthHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra
  };
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Segue sem token caso não haja sessão ativa
  }
  return headers;
}

export const signUpNewUser = async (email: string, password?: string) => {
  const secondary = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const initialPassword = password || generateSecureTempPassword(16);
  return secondary.auth.signUp({ email, password: initialPassword });
};
