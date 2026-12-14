-- =====================================================================
-- VYBE! · Funciones, disparadores y vistas
-- =====================================================================

-- ---------------------------------------------------------------------
-- Utilidades
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = ''
as $$ select exists (select 1 from public.admins a where a.user_id = auth.uid()) $$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql
set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

create trigger venues_touch     before update on public.venues     for each row execute function public.touch_updated_at();
create trigger events_touch     before update on public.events     for each row execute function public.touch_updated_at();
create trigger stamps_touch     before update on public.stamps     for each row execute function public.touch_updated_at();
create trigger profiles_touch   before update on public.profiles   for each row execute function public.touch_updated_at();
create trigger placements_touch before update on public.passport_placements for each row execute function public.touch_updated_at();

-- Distancia en metros (haversine)
create or replace function public.distance_m(lat1 double precision, lng1 double precision,
                                             lat2 double precision, lng2 double precision)
returns double precision language sql immutable parallel safe
set search_path = ''
as $$
  select 2 * 6371008.8 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- Cadena aleatoria criptográficamente segura sobre un alfabeto sin ambigüedades
create or replace function public.random_code(len int, alphabet text default '23456789ABCDEFGHJKLMNPQRSTUVWXYZ')
returns text language plpgsql volatile
set search_path = ''
as $$
declare
  b bytea := extensions.gen_random_bytes(len);
  n int := length(alphabet);
  out text := '';
begin
  for i in 0 .. len - 1 loop
    out := out || substr(alphabet, (get_byte(b, i) % n) + 1, 1);
  end loop;
  return out;
end $$;

-- ---------------------------------------------------------------------
-- Alta de usuario → perfil con ID VYBE! único
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer
set search_path = ''
as $$
declare
  pid text;
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  loop
    pid := 'VYB-' || public.random_code(4) || '-' || public.random_code(4);
    exit when not exists (select 1 from public.profiles p where p.public_id = pid);
  end loop;
  insert into public.profiles (id, public_id, display_name, avatar_url, home_location)
  values (
    new.id, pid,
    left(coalesce(nullif(trim(meta->>'display_name'), ''), 'Viajero VYBE!'), 40),
    nullif(meta->>'avatar_url', ''),
    left(nullif(trim(meta->>'home_location'), ''), 80)
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Evento nuevo → sello asociado + código QR único
-- ---------------------------------------------------------------------
create or replace function public.default_collection_for(cat text)
returns text language sql immutable
set search_path = ''
as $$ select case cat
  when 'musica' then 'musica' when 'cine' then 'cine' when 'arte' then 'arte'
  when 'naturaleza' then 'naturaleza' when 'talleres' then 'talleres' else 'musica' end $$;

create or replace function public.handle_new_event()
returns trigger language plpgsql security definer
set search_path = ''
as $$
declare
  tz text;
  place text;
begin
  select c.timezone into tz from public.cities c where c.id = new.city_id;
  select v.name into place from public.venues v where v.id = new.venue_id;
  insert into public.stamps (event_id, collection_id, label, stamp_date, place_label, design)
  values (
    new.id,
    public.default_collection_for(new.category_id),
    upper(left(new.title, 60)),
    (new.starts_at at time zone coalesce(tz, 'Europe/Madrid'))::date,
    coalesce(place, new.address),
    jsonb_build_object('seed', (get_byte(extensions.gen_random_bytes(1), 0) * 256 + get_byte(extensions.gen_random_bytes(1), 0)))
  );
  insert into public.event_qr_codes (event_id, token)
  values (new.id, public.random_code(22, '23456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ'));
  return new;
end $$;

create trigger on_event_created
  after insert on public.events
  for each row execute function public.handle_new_event();

-- Mantener fecha/lugar impresos del sello mientras nadie lo haya conseguido
create or replace function public.sync_stamp_from_event()
returns trigger language plpgsql security definer
set search_path = ''
as $$
declare tz text; place text;
begin
  if exists (select 1 from public.user_stamps us join public.stamps s on s.id = us.stamp_id where s.event_id = new.id) then
    return new;  -- el sello ya es un recuerdo de alguien: no se reescribe
  end if;
  select c.timezone into tz from public.cities c where c.id = new.city_id;
  select v.name into place from public.venues v where v.id = new.venue_id;
  update public.stamps s set
    stamp_date  = (new.starts_at at time zone coalesce(tz, 'Europe/Madrid'))::date,
    place_label = coalesce(place, new.address),
    label = case when s.label = upper(left(old.title, 60)) then upper(left(new.title, 60)) else s.label end
  where s.event_id = new.id;
  return new;
end $$;

create trigger on_event_updated
  after update of title, starts_at, venue_id, address on public.events
  for each row execute function public.sync_stamp_from_event();

-- ---------------------------------------------------------------------
-- Composición del Pasaporte: coherencia y estado de estampación
-- ---------------------------------------------------------------------
create or replace function public.before_placement()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  -- la colección la decide el sello, no el cliente
  select s.collection_id into new.collection_id from public.stamps s where s.id = new.stamp_id;
  -- la página debe existir: si se coloca más allá, el cuaderno crece
  insert into public.passport_pages (user_id, collection_id, pages)
  values (new.user_id, new.collection_id, greatest(2, new.page + 1))
  on conflict (user_id, collection_id)
  do update set pages = greatest(public.passport_pages.pages, excluded.pages);
  return new;
end $$;

create trigger placement_before
  before insert or update on public.passport_placements
  for each row execute function public.before_placement();

create or replace function public.after_placement()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.user_stamps set placed = false where user_id = old.user_id and stamp_id = old.stamp_id;
    return old;
  end if;
  update public.user_stamps set placed = true where user_id = new.user_id and stamp_id = new.stamp_id and not placed;
  return new;
end $$;

create trigger placement_after
  after insert or delete on public.passport_placements
  for each row execute function public.after_placement();

-- No se puede quitar una página que contiene sellos
create or replace function public.before_pages_update()
returns trigger language plpgsql
set search_path = ''
as $$
declare maxpage int;
begin
  select max(page) into maxpage from public.passport_placements p
   where p.user_id = new.user_id and p.collection_id = new.collection_id;
  if maxpage is not null and new.pages <= maxpage then
    raise exception 'page_not_empty' using errcode = 'P0001',
      hint = 'Mueve los sellos de la última página antes de quitarla';
  end if;
  return new;
end $$;

create trigger pages_before_update
  before update on public.passport_pages
  for each row execute function public.before_pages_update();

-- ---------------------------------------------------------------------
-- Vista de eventos para la app (hereda RLS del usuario que consulta)
-- ---------------------------------------------------------------------
create or replace view public.event_feed with (security_invoker = true) as
select
  e.id, e.city_id, e.category_id, c.name as category_name, c.color as category_color,
  e.title, e.summary, e.description, e.cover_url, e.starts_at, e.ends_at,
  e.price_info, e.ticket_url, e.extra_info, e.status, e.is_featured,
  e.venue_id, v.name as venue_name, coalesce(v.address, e.address) as address, v.neighborhood,
  coalesce(e.lat, v.lat) as lat, coalesce(e.lng, v.lng) as lng,
  s.id as stamp_id, s.collection_id, s.design as stamp_design, s.label as stamp_label,
  s.stamp_date, s.place_label as stamp_place, s.image_url as stamp_image_url,
  (select coalesce(jsonb_agg(jsonb_build_object('url', i.url, 'caption', i.caption) order by i.sort), '[]'::jsonb)
     from public.event_images i where i.event_id = e.id) as images,
  ci.timezone
from public.events e
join public.categories c on c.id = e.category_id
join public.cities ci on ci.id = e.city_id
left join public.venues v on v.id = e.venue_id
left join public.stamps s on s.event_id = e.id;

-- ---------------------------------------------------------------------
-- Búsqueda: nombre, categoría, fecha, localización y espacio cultural
-- ---------------------------------------------------------------------
create or replace function public.search_events(
  q            text default null,
  p_category   text default null,
  p_from       timestamptz default null,
  p_to         timestamptz default null,
  p_city       text default 'granada',
  p_featured   boolean default null,
  p_limit      int default 60
)
returns setof public.event_feed
language sql stable
set search_path = ''
as $$
  with term as (select public.f_unaccent(lower(trim(coalesce(q, '')))) as t)
  select f.*
  from public.event_feed f, term
  where f.status = 'published'
    and (p_city is null or f.city_id = p_city)
    and (p_category is null or f.category_id = p_category)
    and (p_featured is null or f.is_featured = p_featured)
    -- solapamiento con el rango: los eventos de varios días (exposiciones) cuentan
    and (p_from is null or coalesce(f.ends_at, f.starts_at) >= p_from)
    and (p_to   is null or f.starts_at < p_to)
    and (term.t = '' or
         public.f_unaccent(lower(
           f.title || ' ' || coalesce(f.summary,'') || ' ' || f.category_name || ' ' ||
           coalesce(f.venue_name,'') || ' ' || coalesce(f.address,'') || ' ' || coalesce(f.neighborhood,'')
         )) like '%' || term.t || '%'
         or extensions.similarity(public.f_unaccent(lower(f.title)), term.t) > 0.3
         or extensions.similarity(public.f_unaccent(lower(coalesce(f.venue_name,''))), term.t) > 0.35)
  order by
    -- primero las coincidencias literales, después las aproximadas
    case when term.t = '' then 0
         when public.f_unaccent(lower(f.title || ' ' || coalesce(f.venue_name,'') || ' ' || coalesce(f.neighborhood,''))) like '%' || term.t || '%' then 0
         else 1 end,
    case when term.t = '' then 0
         else 1 - greatest(extensions.similarity(public.f_unaccent(lower(f.title)), term.t),
                           extensions.similarity(public.f_unaccent(lower(coalesce(f.venue_name,''))), term.t)) end,
    f.starts_at
  limit least(greatest(p_limit, 1), 200)
$$;

-- Indicadores del calendario: categorías presentes cada día (hora local).
-- Un evento marca el día en que empieza; los de hasta 3 días marcan todos
-- sus días. Las exposiciones largas no saturan el calendario (siguen
-- apareciendo en el listado de cada día en que están abiertas).
create or replace function public.calendar_markers(p_from date, p_to date, p_city text default 'granada')
returns table(day date, categories text[], featured boolean)
language sql stable
set search_path = ''
as $$
  with tz as (select timezone from public.cities where id = p_city),
  days as (select d::date as day from generate_series(p_from, p_to, interval '1 day') d),
  ev as (
    select e.category_id, e.is_featured,
           (e.starts_at at time zone tz.timezone)::date as d0,
           (coalesce(e.ends_at, e.starts_at) at time zone tz.timezone)::date as d1
    from public.events e cross join tz
    where e.city_id = p_city and e.status = 'published'
  )
  select d.day,
         array_agg(distinct ev.category_id order by ev.category_id),
         bool_or(ev.is_featured)
  from days d
  join ev on ev.d0 = d.day or (ev.d1 - ev.d0 <= 2 and d.day between ev.d0 and ev.d1)
  group by d.day
  order by d.day
$$;

-- ---------------------------------------------------------------------
-- VALIDACIÓN DE ASISTENCIA (servidor) → desbloqueo de sello
-- El cliente solo envía lo escaneado y, si lo autoriza, su posición.
-- ---------------------------------------------------------------------
create or replace function public.redeem_stamp(
  p_code      text,
  p_lat       double precision default null,
  p_lng       double precision default null,
  p_accuracy  double precision default null
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid       uuid := auth.uid();
  tok       text;
  qr        public.event_qr_codes;
  ev        public.events;
  st        public.stamps;
  tz        text;
  ev_lat    double precision;
  ev_lng    double precision;
  dist      double precision;
  opens_at  timestamptz;
  closes_at timestamptz;
  vid       bigint;
  res       text;
  inserted  int;
  code_in   text := left(coalesce(p_code, ''), 300);
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- límite de intentos fallidos (protección frente a fuerza bruta)
  if (select count(*) from public.validations v
       where v.user_id = uid and v.result not in ('ok','already','admin_grant')
         and v.created_at > now() - interval '10 minutes') >= 12 then
    return jsonb_build_object('ok', false, 'result', 'rate_limited');
  end if;

  -- admite el token solo o una URL https://…/s/<token>
  tok := regexp_replace(trim(code_in), '^.*/s/', '');
  tok := regexp_replace(tok, '[?#].*$', '');

  select * into qr from public.event_qr_codes where token = tok;
  if not found then
    insert into public.validations (user_id, code_used, result) values (uid, code_in, 'invalid_code');
    return jsonb_build_object('ok', false, 'result', 'invalid_code');
  end if;

  select * into ev from public.events where id = qr.event_id;
  select * into st from public.stamps where event_id = ev.id;
  select c.timezone into tz from public.cities c where c.id = ev.city_id;

  if exists (select 1 from public.user_stamps us where us.user_id = uid and us.stamp_id = st.id) then
    insert into public.validations (user_id, event_id, code_used, result) values (uid, ev.id, tok, 'already');
    return jsonb_build_object('ok', false, 'result', 'already', 'event_id', ev.id, 'stamp_id', st.id);
  end if;

  if ev.status <> 'published' then
    res := 'not_available';
  else
    opens_at  := ev.starts_at - ev.validation_opens_before;
    closes_at := coalesce(ev.ends_at, ev.starts_at + interval '4 hours') + ev.validation_closes_after;
    if now() < opens_at then res := 'too_early';
    elsif now() > closes_at then res := 'too_late';
    end if;
  end if;

  if res is null then
    select coalesce(ev.lat, v.lat), coalesce(ev.lng, v.lng) into ev_lat, ev_lng
      from (select 1) x left join public.venues v on v.id = ev.venue_id;
    if p_lat is not null and p_lng is not null then
      dist := public.distance_m(p_lat, p_lng, ev_lat, ev_lng);
      if dist > ev.geofence_radius_m + least(coalesce(p_accuracy, 0), 500) then
        res := 'too_far';
      end if;
    elsif ev.require_location then
      res := 'location_required';
    end if;
  end if;

  insert into public.validations (user_id, event_id, code_used, result, distance_m, lat, lng, accuracy_m)
  values (uid, ev.id, tok, coalesce(res, 'ok'), round(dist)::int,
          -- la posición solo se guarda redondeada (~100 m) y solo como prueba de la validación
          round(p_lat::numeric, 3)::double precision, round(p_lng::numeric, 3)::double precision,
          round(p_accuracy)::int)
  returning id into vid;

  if res is not null then
    return jsonb_build_object('ok', false, 'result', res, 'event_id', ev.id,
                              'opens_at', opens_at, 'closes_at', closes_at,
                              'distance_m', round(dist)::int);
  end if;

  insert into public.user_stamps (user_id, stamp_id, validation_id)
  values (uid, st.id, vid)
  on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then
    update public.validations set result = 'already' where id = vid;
    return jsonb_build_object('ok', false, 'result', 'already', 'event_id', ev.id, 'stamp_id', st.id);
  end if;

  return jsonb_build_object(
    'ok', true, 'result', 'ok',
    'event_id', ev.id, 'stamp_id', st.id, 'collection_id', st.collection_id,
    'label', st.label, 'stamp_date', st.stamp_date, 'place', st.place_label,
    'design', st.design, 'category_id', ev.category_id, 'image_url', st.image_url
  );
end $$;

-- ---------------------------------------------------------------------
-- Administración
-- ---------------------------------------------------------------------
create or replace function public.admin_event_stats(p_from timestamptz default now() - interval '90 days')
returns table(event_id uuid, title text, starts_at timestamptz, status public.event_status,
              category_id text, stamps_granted bigint, attempts bigint, failed bigint, favorites bigint)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select e.id, e.title, e.starts_at, e.status, e.category_id,
         (select count(*) from public.user_stamps us join public.stamps s on s.id = us.stamp_id where s.event_id = e.id),
         (select count(*) from public.validations v where v.event_id = e.id),
         (select count(*) from public.validations v where v.event_id = e.id and v.result not in ('ok','already','admin_grant')),
         (select count(*) from public.favorites f where f.event_id = e.id)
  from public.events e
  where coalesce(e.ends_at, e.starts_at) >= p_from
  order by e.starts_at desc;
end $$;

create or replace function public.admin_list_users(q text default null, p_limit int default 100)
returns table(id uuid, public_id text, display_name text, contact text, created_at timestamptz,
              stamps bigint, is_admin boolean)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
  select p.id, p.public_id, p.display_name, coalesce(u.email, u.phone)::text, p.created_at,
         (select count(*) from public.user_stamps us where us.user_id = p.id),
         exists (select 1 from public.admins a where a.user_id = p.id)
  from public.profiles p join auth.users u on u.id = p.id
  where q is null or q = ''
     or p.public_id ilike '%' || q || '%' or p.display_name ilike '%' || q || '%'
     or coalesce(u.email, u.phone, '') ilike '%' || q || '%'
  order by p.created_at desc
  limit least(greatest(p_limit, 1), 500);
end $$;

-- Concesión manual (incidencias: QR dañado, fallo de cobertura…). Queda registrada.
create or replace function public.admin_grant_stamp(p_user uuid, p_event uuid)
returns jsonb language plpgsql security definer
set search_path = ''
as $$
declare sid uuid; vid bigint; n int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into sid from public.stamps where event_id = p_event;
  if sid is null then raise exception 'stamp_not_found'; end if;
  insert into public.validations (user_id, event_id, code_used, result)
  values (p_user, p_event, 'admin:' || auth.uid()::text, 'admin_grant') returning id into vid;
  insert into public.user_stamps (user_id, stamp_id, validation_id) values (p_user, sid, vid)
  on conflict do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('granted', n = 1);
end $$;

create or replace function public.admin_revoke_stamp(p_user uuid, p_stamp uuid)
returns void language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.user_stamps where user_id = p_user and stamp_id = p_stamp;
end $$;

create or replace function public.admin_rotate_qr(p_event uuid)
returns text language plpgsql security definer
set search_path = ''
as $$
declare t text := public.random_code(22, '23456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ');
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.event_qr_codes set token = t, rotated_at = now() where event_id = p_event;
  return t;
end $$;

-- Borra los eventos de demostración sin sellos concedidos; archiva el resto
create or replace function public.admin_purge_demo()
returns jsonb language plpgsql security definer
set search_path = ''
as $$
declare d int; a int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.events e set status = 'archived'
   where e.is_demo and exists (select 1 from public.user_stamps us join public.stamps s on s.id = us.stamp_id where s.event_id = e.id);
  get diagnostics a = row_count;
  delete from public.events e
   where e.is_demo and not exists (select 1 from public.user_stamps us join public.stamps s on s.id = us.stamp_id where s.event_id = e.id);
  get diagnostics d = row_count;
  return jsonb_build_object('deleted', d, 'archived', a);
end $$;
