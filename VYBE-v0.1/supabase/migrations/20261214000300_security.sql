-- =====================================================================
-- VYBE! · Seguridad: RLS, privilegios y almacenamiento
-- Principios
--   * Cada usuario solo lee y modifica sus propios datos y su Pasaporte.
--   * El catálogo (eventos, espacios, sellos) solo lo modifica administración.
--   * Los sellos solo se conceden desde funciones del servidor
--     (redeem_stamp / admin_grant_stamp); el cliente no puede insertarlos.
-- =====================================================================

alter table public.cities               enable row level security;
alter table public.categories           enable row level security;
alter table public.collections          enable row level security;
alter table public.venues               enable row level security;
alter table public.events               enable row level security;
alter table public.event_images         enable row level security;
alter table public.event_qr_codes       enable row level security;
alter table public.stamps               enable row level security;
alter table public.profiles             enable row level security;
alter table public.admins               enable row level security;
alter table public.favorites            enable row level security;
alter table public.validations          enable row level security;
alter table public.user_stamps          enable row level security;
alter table public.passport_pages       enable row level security;
alter table public.passport_placements  enable row level security;

-- Catálogos: lectura pública, escritura de administración
create policy "catalog read" on public.cities      for select using (true);
create policy "catalog read" on public.categories  for select using (true);
create policy "catalog read" on public.collections for select using (true);
create policy "catalog read" on public.venues      for select using (true);
create policy "admin write"  on public.cities      for all using (public.is_admin()) with check (public.is_admin());
create policy "admin write"  on public.categories  for all using (public.is_admin()) with check (public.is_admin());
create policy "admin write"  on public.collections for all using (public.is_admin()) with check (public.is_admin());
create policy "admin write"  on public.venues      for all using (public.is_admin()) with check (public.is_admin());

-- Eventos: los publicados (y cancelados, para avisar) son visibles; borradores solo administración
create policy "events read" on public.events for select
  using (status in ('published', 'cancelled') or public.is_admin());
create policy "events admin" on public.events for all
  using (public.is_admin()) with check (public.is_admin());

create policy "images read" on public.event_images for select
  using (exists (select 1 from public.events e where e.id = event_id));   -- hereda la RLS de events
create policy "images admin" on public.event_images for all
  using (public.is_admin()) with check (public.is_admin());

-- Códigos QR: nunca visibles para usuarios
create policy "qr admin" on public.event_qr_codes for all
  using (public.is_admin()) with check (public.is_admin());

-- Sellos: visibles si el evento es visible o si el usuario ya lo tiene (recuerdo permanente)
create policy "stamps read" on public.stamps for select
  using (exists (select 1 from public.events e where e.id = event_id)
         or exists (select 1 from public.user_stamps us where us.stamp_id = id and us.user_id = auth.uid()));
create policy "stamps admin" on public.stamps for all
  using (public.is_admin()) with check (public.is_admin());

-- Perfiles: privados (VYBE! no es una red social)
create policy "profile own read"   on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profile own update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
-- public_id, city y fechas no son editables desde el cliente
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (display_name, avatar_url, home_location, home_lat, home_lng, preferences) on public.profiles to authenticated;

create policy "admins self" on public.admins for select using (user_id = auth.uid() or public.is_admin());
create policy "admins manage" on public.admins for all using (public.is_admin()) with check (public.is_admin());

-- Favoritos
create policy "favorites own" on public.favorites for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Validaciones: el usuario ve su historial; solo el servidor escribe
create policy "validations own read" on public.validations for select
  using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.validations from anon, authenticated;

-- Sellos conseguidos: solo lectura para el usuario
create policy "user_stamps own read" on public.user_stamps for select
  using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.user_stamps from anon, authenticated;

-- Pasaporte: el usuario controla su composición
create policy "pages own" on public.passport_pages for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "placements own" on public.passport_placements for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Funciones
revoke execute on function public.redeem_stamp(text, double precision, double precision, double precision) from public, anon;
grant  execute on function public.redeem_stamp(text, double precision, double precision, double precision) to authenticated;
revoke execute on function public.admin_event_stats(timestamptz) from public, anon;
revoke execute on function public.admin_list_users(text, int) from public, anon;
revoke execute on function public.admin_grant_stamp(uuid, uuid) from public, anon;
revoke execute on function public.admin_revoke_stamp(uuid, uuid) from public, anon;
revoke execute on function public.admin_rotate_qr(uuid) from public, anon;
revoke execute on function public.admin_purge_demo() from public, anon;
grant execute on function public.admin_event_stats(timestamptz), public.admin_list_users(text, int),
  public.admin_grant_stamp(uuid, uuid), public.admin_revoke_stamp(uuid, uuid),
  public.admin_rotate_qr(uuid), public.admin_purge_demo() to authenticated;
revoke execute on function public.handle_new_user(), public.handle_new_event(), public.sync_stamp_from_event(),
  public.before_placement(), public.after_placement() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Almacenamiento (Supabase Storage)
--   avatars/<uid>/...      fotos de perfil (lectura pública por URL, escritura del dueño)
--   event-media/...        carteles y fotografías (escritura de administración)
--   stamp-art/...          arte personalizado de sellos (administración)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars',     'avatars',     true, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('event-media', 'event-media', true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('stamp-art',   'stamp-art',   true, 5242880,  array['image/png','image/svg+xml','image/webp'])
on conflict (id) do nothing;

create policy "avatars own insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars own select" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "media admin all" on storage.objects for all to authenticated
  using (bucket_id in ('event-media', 'stamp-art') and public.is_admin())
  with check (bucket_id in ('event-media', 'stamp-art') and public.is_admin());
