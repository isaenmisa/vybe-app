// Capacidades del dispositivo: ubicación (solo con permiso), vibración,
// notificaciones locales y tratamiento de imágenes.
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';

export const isNative = () => Capacitor.isNativePlatform();

export type Position = { lat: number; lng: number; accuracy: number };
export type LocationOutcome = { ok: true; pos: Position } | { ok: false; reason: 'denied' | 'unavailable' | 'timeout' };

/** Pide la ubicación. Nunca se llama sin una acción explícita del usuario. */
export async function getLocation(): Promise<LocationOutcome> {
  try {
    if (isNative()) {
      let perm = await Geolocation.checkPermissions();
      if (perm.location !== 'granted') perm = await Geolocation.requestPermissions({ permissions: ['location'] });
      if (perm.location !== 'granted') return { ok: false, reason: 'denied' };
    }
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
    return { ok: true, pos: { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy } };
  } catch (e) {
    const msg = String((e as Error)?.message || e).toLowerCase();
    if (msg.includes('denied') || msg.includes('permission') || (e as { code?: number })?.code === 1) return { ok: false, reason: 'denied' };
    if (msg.includes('timeout')) return { ok: false, reason: 'timeout' };
    return { ok: false, reason: 'unavailable' };
  }
}

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371008.8, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const formatDistance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

/** Golpe táctil discreto (estampación, guardar) */
export async function tap(strength: 'light' | 'medium' | 'heavy' = 'light') {
  try {
    if (isNative()) await Haptics.impact({ style: strength === 'heavy' ? ImpactStyle.Heavy : strength === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light });
    else navigator.vibrate?.(strength === 'heavy' ? 18 : 8);
  } catch { /* sin vibración disponible */ }
}

// ----------------------------------------------------------------- notificaciones locales
/** Recordatorio de un evento guardado (solo en la app instalada y con permiso) */
export async function scheduleReminder(ev: { id: string; title: string; starts_at: string; venue_name?: string | null }, minutesBefore: number) {
  if (!isNative()) return false;
  const at = new Date(new Date(ev.starts_at).getTime() - minutesBefore * 60000);
  if (at.getTime() < Date.now() + 60000) return false;
  let perm = await LocalNotifications.checkPermissions();
  if (perm.display !== 'granted') perm = await LocalNotifications.requestPermissions();
  if (perm.display !== 'granted') return false;
  await LocalNotifications.schedule({
    notifications: [{ id: reminderId(ev.id), title: ev.title, body: `Empieza pronto${ev.venue_name ? ` · ${ev.venue_name}` : ''}`, schedule: { at }, extra: { eventId: ev.id } }],
  });
  return true;
}
export async function cancelReminder(eventId: string) {
  if (!isNative()) return;
  await LocalNotifications.cancel({ notifications: [{ id: reminderId(eventId) }] }).catch(() => {});
}
const reminderId = (id: string) => parseInt(id.replace(/-/g, '').slice(0, 7), 16);

// ----------------------------------------------------------------- imágenes
/** Recorta en cuadrado y reduce la foto de perfil a JPEG de 512 px */
export async function squareJpeg(file: Blob, size = 512): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const g = c.getContext('2d')!;
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
  return new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('No se pudo procesar la imagen'))), 'image/jpeg', 0.86));
}
