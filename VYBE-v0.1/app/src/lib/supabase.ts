import { createClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configError = !url || !anon
  ? 'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (ver app/.env.example).'
  : null;

/** En iOS/Android la sesión se guarda en el almacenamiento nativo (no se borra con la caché del WebView) */
const nativeStorage = {
  getItem: async (key: string) => (await Preferences.get({ key })).value,
  setItem: async (key: string, value: string) => { await Preferences.set({ key, value }); },
  removeItem: async (key: string) => { await Preferences.remove({ key }); },
};

export const supabase = createClient(url || 'http://localhost', anon || 'missing', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: !Capacitor.isNativePlatform(),
    storage: Capacitor.isNativePlatform() ? nativeStorage : window.localStorage,
    storageKey: 'vybe.auth',
  },
});

export const APP_URL = (import.meta.env.VITE_APP_URL as string | undefined) || window.location.origin;
/** Destino de los enlaces de recuperación: web → /reset · app nativa → esquema propio */
export const RESET_REDIRECT = Capacitor.isNativePlatform() ? 'es.vybe.app://reset' : `${APP_URL}/reset`;

/** Traduce errores de Supabase a mensajes de interfaz */
export function humanError(e: unknown): string {
  const err = e as { message?: string; code?: string; error_code?: string; status?: number };
  const m = (err?.message || String(e || '')).toLowerCase();
  if (m.includes('invalid login credentials')) return 'Correo, teléfono o contraseña incorrectos.';
  if (m.includes('already registered') || m.includes('already exists')) return 'Ya existe una cuenta con ese correo o teléfono.';
  if (m.includes('password should be') || m.includes('weak')) return 'La contraseña es demasiado débil.';
  if (m.includes('email not confirmed')) return 'Confirma tu correo antes de entrar (revisa tu bandeja).';
  if (m.includes('expired') || m.includes('invalid') && m.includes('token')) return 'El código o el enlace ha caducado. Pide uno nuevo.';
  if (m.includes('rate limit') || err?.status === 429) return 'Demasiados intentos. Espera un momento.';
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed')) return 'Sin conexión. Revisa tu red e inténtalo de nuevo.';
  if (m.includes('page_not_empty')) return 'Esa página tiene sellos: muévelos antes de quitarla.';
  return 'Algo no ha ido bien. Inténtalo de nuevo.';
}
