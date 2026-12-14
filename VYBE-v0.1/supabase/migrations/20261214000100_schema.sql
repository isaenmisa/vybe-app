-- =====================================================================
-- VYBE! · Esquema principal
-- Calendario cultural interactivo · Granada (preparado para más ciudades)
--
-- Convenciones
--   * Todo vive en el esquema public, protegido con RLS.
--   * Las coordenadas viven en venues; un evento solo las lleva si no
--     tiene espacio asociado (rutas, actividades al aire libre).
--   * Los sellos desbloqueados (user_stamps) nunca se borran por acciones
--     del usuario. Un evento con sellos concedidos no puede eliminarse:
--     se archiva.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm  with schema extensions;

-- unaccent() no es IMMUTABLE; este envoltorio permite usarlo en índices.
create or replace function public.f_unaccent(text)
returns text language sql immutable parallel safe strict
set search_path = ''
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

-- ---------------------------------------------------------------------
-- Catálogos
-- ---------------------------------------------------------------------
create table public.cities (
  id            text primary key check (id ~ '^[a-z0-9-]+$'),
  name          text not null,
  region        text not null,               -- comunidad autónoma
  country       text not null default 'ES',
  center_lat    double precision not null,
  center_lng    double precision not null,
  default_zoom  real not null default 13,
  timezone      text not null default 'Europe/Madrid',
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table public.categories (
  id     text primary key check (id ~ '^[a-z0-9-]+$'),
  name   text not null,
  color  text not null check (color ~ '^#[0-9A-F]{6}$'),
  sort   smallint not null default 0
);

create table public.collections (
  id           text primary key check (id ~ '^[a-z0-9-]+$'),
  name         text not null,
  category_id  text not null references public.categories(id),
  description  text,
  sort         smallint not null default 0
);

create table public.venues (
  id            uuid primary key default gen_random_uuid(),
  city_id       text not null references public.cities(id),
  name          text not null,
  address       text,
  neighborhood  text,
  lat           double precision not null check (lat between -90 and 90),
  lng           double precision not null check (lng between -180 and 180),
  url           text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index venues_city_idx on public.venues(city_id);
create index venues_search_idx on public.venues
  using gin (public.f_unaccent(lower(name || ' ' || coalesce(address,'') || ' ' || coalesce(neighborhood,''))) extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------
-- Eventos
-- ---------------------------------------------------------------------
create type public.event_status as enum ('draft', 'published', 'cancelled', 'archived');

create table public.events (
  id                    uuid primary key default gen_random_uuid(),
  city_id               text not null references public.cities(id),
  venue_id              uuid references public.venues(id) on delete restrict,
  category_id           text not null references public.categories(id),
  title                 text not null check (length(title) between 2 and 140),
  summary               text check (length(summary) <= 280),       -- información breve (tarjeta)
  description           text,
  cover_url             text,                                       -- cartel / imagen principal
  starts_at             timestamptz not null,
  ends_at               timestamptz,
  price_info            text,
  ticket_url            text,
  extra_info            text,                                       -- información adicional
  -- coordenadas propias solo si no hay espacio (venue)
  address               text,
  lat                   double precision check (lat between -90 and 90),
  lng                   double precision check (lng between -180 and 180),
  status                public.event_status not null default 'draft',
  is_featured           boolean not null default false,             -- «Destacados»
  -- validación de asistencia
  validation_opens_before interval not null default '1 hour',
  validation_closes_after interval not null default '3 hours',
  require_location      boolean not null default false,
  geofence_radius_m     integer not null default 350 check (geofence_radius_m between 50 and 20000),
  is_demo               boolean not null default false,             -- datos de prueba, purgables
  created_by            uuid references auth.users(id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint events_end_after_start check (ends_at is null or ends_at >= starts_at),
  constraint events_has_location check (venue_id is not null or (lat is not null and lng is not null))
);
create index events_city_time_idx on public.events(city_id, starts_at);
create index events_category_idx on public.events(category_id);
create index events_status_idx on public.events(status);
create index events_search_idx on public.events
  using gin (public.f_unaccent(lower(title || ' ' || coalesce(summary,''))) extensions.gin_trgm_ops);

create table public.event_images (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events(id) on delete cascade,
  url        text not null,
  caption    text,
  sort       smallint not null default 0,
  created_at timestamptz not null default now()
);
create index event_images_event_idx on public.event_images(event_id, sort);

-- Código QR por evento. Solo administración puede leerlo.
create table public.event_qr_codes (
  event_id    uuid primary key references public.events(id) on delete cascade,
  token       text not null unique check (length(token) >= 16),
  created_at  timestamptz not null default now(),
  rotated_at  timestamptz
);

-- ---------------------------------------------------------------------
-- Sellos
-- ---------------------------------------------------------------------
create table public.stamps (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null unique references public.events(id) on delete cascade,
  collection_id  text not null references public.collections(id),
  -- información identificativa impresa en el sello (registro histórico:
  -- se conserva aunque el evento cambie o se archive)
  label          text not null,
  stamp_date     date not null,
  place_label    text,
  -- diseño gráfico: forma, glifo, semilla de imperfecciones… (ver shared/stamps)
  design         jsonb not null default '{}'::jsonb,
  image_url      text,          -- arte personalizado opcional subido por administración
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index stamps_collection_idx on public.stamps(collection_id);

-- ---------------------------------------------------------------------
-- Usuarios
-- ---------------------------------------------------------------------
-- El correo o teléfono y la contraseña (hash bcrypt) viven en auth.users,
-- gestionados por Supabase Auth: no se duplican aquí.
create table public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  public_id      text not null unique,                 -- ID VYBE! visible en el Pasaporte
  display_name   text not null check (length(display_name) between 1 and 40),
  avatar_url     text,
  home_location  text check (length(home_location) <= 80),   -- procedencia
  home_lat       double precision,
  home_lng       double precision,
  city_id        text not null default 'granada' references public.cities(id),
  preferences    jsonb not null default '{"notify_stamps": true, "notify_favorites": true, "reminder_minutes": 120}'::jsonb,
  created_at     timestamptz not null default now(),   -- fecha de incorporación
  updated_at     timestamptz not null default now()
);

create table public.admins (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  note        text,
  created_at  timestamptz not null default now()
);

create table public.favorites (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  event_id    uuid not null references public.events(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, event_id)
);
create index favorites_event_idx on public.favorites(event_id);

-- Registro de intentos de validación (auditoría y estadísticas)
create table public.validations (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  event_id     uuid references public.events(id) on delete set null,
  code_used    text not null,
  result       text not null check (result in
                 ('ok','already','invalid_code','not_available','too_early','too_late',
                  'too_far','location_required','rate_limited','admin_grant')),
  distance_m   integer,
  lat          double precision,
  lng          double precision,
  accuracy_m   integer,
  created_at   timestamptz not null default now()
);
create index validations_user_idx on public.validations(user_id, created_at desc);
create index validations_event_idx on public.validations(event_id, result);

-- Sellos conseguidos. Clave primaria (usuario, sello) → imposible duplicar.
create table public.user_stamps (
  user_id        uuid not null references public.profiles(id) on delete cascade,
  stamp_id       uuid not null references public.stamps(id) on delete restrict,
  unlocked_at    timestamptz not null default now(),
  validation_id  bigint references public.validations(id) on delete set null,
  placed         boolean not null default false,       -- estado de estampación
  primary key (user_id, stamp_id)
);
create index user_stamps_stamp_idx on public.user_stamps(stamp_id);

-- Número de páginas de cada colección en el Pasaporte de cada usuario
create table public.passport_pages (
  user_id        uuid not null references public.profiles(id) on delete cascade,
  collection_id  text not null references public.collections(id),
  pages          smallint not null default 2 check (pages between 1 and 60),
  primary key (user_id, collection_id)
);

-- Composición del Pasaporte: dónde y cómo está estampado cada sello.
-- x, y: centro del sello en fracción del ancho/alto de la página (0..1).
create table public.passport_placements (
  user_id        uuid not null,
  stamp_id       uuid not null,
  collection_id  text not null references public.collections(id),
  page           smallint not null check (page between 0 and 59),
  x              real not null check (x between 0 and 1),
  y              real not null check (y between 0 and 1),
  scale          real not null default 1 check (scale between 0.55 and 1.8),
  rotation       real not null default 0 check (rotation between -180 and 180),
  z              integer not null default 0,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (user_id, stamp_id),
  foreign key (user_id, stamp_id) references public.user_stamps(user_id, stamp_id) on delete cascade
);
create index passport_placements_page_idx on public.passport_placements(user_id, collection_id, page);
