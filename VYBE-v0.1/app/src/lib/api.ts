// Acceso a datos. Toda la lógica sensible (concesión de sellos, permisos)
// vive en el servidor; aquí solo hay consultas autorizadas por RLS.
import type { EventFeed, Placement, Profile, RedeemResult, Stamp, UserStamp } from '@vybe/shared';
import { addDays, dayStartUtc } from '@vybe/shared';
import { supabase } from './supabase';

const CITY = 'granada';

function check<T>(r: { data: T | null; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data as T;
}

// ----------------------------------------------------------------- eventos
export async function eventsForDay(day: string): Promise<EventFeed[]> {
  const from = dayStartUtc(day), to = dayStartUtc(addDays(day, 1));
  return check(await supabase.rpc('search_events', { q: null, p_from: from, p_to: to, p_city: CITY, p_limit: 120 })) as EventFeed[];
}
export async function eventsInRange(fromDay: string, toDayExclusive: string, category?: string | null, featured?: boolean | null) {
  return check(await supabase.rpc('search_events', {
    q: null, p_category: category ?? null, p_featured: featured ?? null,
    p_from: dayStartUtc(fromDay), p_to: dayStartUtc(toDayExclusive), p_city: CITY, p_limit: 200,
  })) as EventFeed[];
}
export async function searchEvents(q: string, opts: { category?: string | null; from?: string | null; to?: string | null; featured?: boolean | null }) {
  return check(await supabase.rpc('search_events', {
    q: q.trim() || null, p_category: opts.category ?? null, p_featured: opts.featured ?? null,
    p_from: opts.from ? dayStartUtc(opts.from) : new Date(Date.now() - 6 * 3600e3).toISOString(),
    p_to: opts.to ? dayStartUtc(opts.to) : null, p_city: CITY, p_limit: 80,
  })) as EventFeed[];
}
export async function eventById(id: string): Promise<EventFeed | null> {
  return check(await supabase.from('event_feed').select('*').eq('id', id).maybeSingle()) as EventFeed | null;
}
export async function calendarMarkers(fromDay: string, toDay: string) {
  const rows = check(await supabase.rpc('calendar_markers', { p_from: fromDay, p_to: toDay, p_city: CITY })) as { day: string; categories: string[]; featured: boolean }[];
  return new Map(rows.map((r) => [String(r.day).slice(0, 10), r]));
}
/** Primer evento que empieza después del día indicado (las exposiciones en curso no cuentan) */
export async function nextDayWithEvents(afterDay: string) {
  const from = dayStartUtc(addDays(afterDay, 1));
  const r = check(await supabase.rpc('search_events', { q: null, p_from: from, p_city: CITY, p_limit: 40 })) as EventFeed[];
  return r.find((e) => new Date(e.starts_at) >= new Date(from)) ?? null;
}
export async function venuesSearch(q: string) {
  const t = q.trim(); if (!t) return [];
  return check(await supabase.from('venues').select('id,name,address,neighborhood,lat,lng').ilike('name', `%${t}%`).limit(8)) as
    { id: string; name: string; address: string | null; neighborhood: string | null; lat: number; lng: number }[];
}

// ----------------------------------------------------------------- perfil
// Las consultas «mías» filtran siempre por usuario: un administrador puede
// leer filas de otros por RLS y no debe mezclarlas en su propia app.
export async function myProfile(userId: string): Promise<Profile> {
  return check(await supabase.from('profiles').select('*').eq('id', userId).single()) as Profile;
}
export async function updateProfile(id: string, patch: Partial<Pick<Profile, 'display_name' | 'avatar_url' | 'home_location' | 'home_lat' | 'home_lng' | 'preferences'>>) {
  return check(await supabase.from('profiles').update(patch).eq('id', id).select('*').single()) as Profile;
}
export async function uploadAvatar(userId: string, jpeg: Blob): Promise<string> {
  const path = `${userId}/avatar-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars').upload(path, await jpeg.arrayBuffer(), { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
}

// ----------------------------------------------------------------- favoritos
export async function favoriteIds(userId: string): Promise<Set<string>> {
  const rows = check(await supabase.from('favorites').select('event_id').eq('user_id', userId)) as { event_id: string }[];
  return new Set(rows.map((r) => r.event_id));
}
export async function setFavorite(userId: string, eventId: string, on: boolean) {
  if (on) {
    const r = await supabase.from('favorites').upsert({ user_id: userId, event_id: eventId }, { onConflict: 'user_id,event_id', ignoreDuplicates: true });
    if (r.error) throw r.error;
  } else {
    const r = await supabase.from('favorites').delete().eq('user_id', userId).eq('event_id', eventId);
    if (r.error) throw r.error;
  }
}

// ----------------------------------------------------------------- sellos y Pasaporte
export async function redeemStamp(code: string, pos?: { lat: number; lng: number; accuracy: number } | null): Promise<RedeemResult> {
  return check(await supabase.rpc('redeem_stamp', { p_code: code, p_lat: pos?.lat ?? null, p_lng: pos?.lng ?? null, p_accuracy: pos?.accuracy ?? null })) as RedeemResult;
}
export async function myStamps(userId: string): Promise<UserStamp[]> {
  return check(await supabase.from('user_stamps').select('stamp_id,unlocked_at,placed').eq('user_id', userId).order('unlocked_at', { ascending: true })) as UserStamp[];
}
export async function stampsByIds(ids: string[]): Promise<Stamp[]> {
  if (!ids.length) return [];
  return check(await supabase.from('stamps').select('id,event_id,collection_id,label,stamp_date,place_label,design,image_url').in('id', ids)) as Stamp[];
}
/** Sellos de eventos pasados o en curso, para las siluetas discretas de cada colección */
export async function recentStampsCatalog(limit = 60): Promise<Stamp[]> {
  return check(await supabase.from('stamps').select('id,event_id,collection_id,label,stamp_date,place_label,design,image_url')
    .lte('stamp_date', addDays(new Date().toISOString().slice(0, 10), 1)).order('stamp_date', { ascending: false }).limit(limit)) as Stamp[];
}
export async function myPlacements(userId: string): Promise<Placement[]> {
  return check(await supabase.from('passport_placements').select('stamp_id,collection_id,page,x,y,scale,rotation,z').eq('user_id', userId)) as Placement[];
}
export async function savePlacement(userId: string, p: Placement) {
  const r = await supabase.from('passport_placements').upsert({ user_id: userId, ...p }, { onConflict: 'user_id,stamp_id' });
  if (r.error) throw r.error;
}
export async function removePlacement(userId: string, stampId: string) {
  const r = await supabase.from('passport_placements').delete().eq('user_id', userId).eq('stamp_id', stampId);
  if (r.error) throw r.error;
}
export async function myPages(userId: string): Promise<Record<string, number>> {
  const rows = check(await supabase.from('passport_pages').select('collection_id,pages').eq('user_id', userId)) as { collection_id: string; pages: number }[];
  return Object.fromEntries(rows.map((r) => [r.collection_id, r.pages]));
}
export async function setPages(userId: string, collectionId: string, pages: number) {
  const r = await supabase.from('passport_pages').upsert({ user_id: userId, collection_id: collectionId, pages }, { onConflict: 'user_id,collection_id' });
  if (r.error) throw r.error;
}
export async function myValidations(userId: string, limit = 50) {
  return check(await supabase.from('validations').select('id,event_id,result,created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)) as
    { id: number; event_id: string | null; result: string; created_at: string }[];
}

// ----------------------------------------------------------------- cuenta
/** Elimina la cuenta: primero la foto (Storage), después el usuario y en cascada sus datos */
export async function deleteMyAccount(avatarUrl: string | null) {
  const m = avatarUrl?.match(/\/avatars\/(.+)$/);
  if (m) await supabase.storage.from('avatars').remove([decodeURIComponent(m[1])]).catch(() => {});
  const r = await supabase.rpc('delete_my_account');
  if (r.error) throw r.error;
  await supabase.auth.signOut({ scope: 'local' });
}
