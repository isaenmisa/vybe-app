import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL as string, import.meta.env.VITE_SUPABASE_ANON_KEY as string, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'vybe.admin.auth' },
});
export const QR_BASE = ((import.meta.env.VITE_QR_BASE_URL as string) || 'https://vybe.app').replace(/\/$/, '');

export function errMsg(e: unknown) {
  const m = (e as { message?: string; code?: string })?.message || String(e);
  const code = (e as { code?: string })?.code;
  if (code === '23503' || m.includes('violates foreign key')) return 'No se puede borrar: hay sellos concedidos o datos relacionados. Archívalo en su lugar.';
  if (code === '42501' || m.includes('row-level security')) return 'Sin permisos para esta operación.';
  if (code === '23514') return 'Hay valores fuera de rango. Revisa el formulario.';
  return m;
}

export async function uploadImage(bucket: 'event-media' | 'stamp-art', file: File): Promise<string> {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: false });
  if (error) throw error;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
