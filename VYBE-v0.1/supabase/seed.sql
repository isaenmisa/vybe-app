-- =====================================================================
-- VYBE! · Semilla de DEMOSTRACIÓN
-- * Espacios culturales reales de Granada (coordenadas aproximadas:
--   revísalas en el panel antes de usar geovalidación estricta).
-- * Eventos de DEMOSTRACIÓN marcados con is_demo = true. Sus fechas son
--   relativas al día en que se ejecuta la semilla. Se eliminan desde el
--   panel («Purgar demo») cuando se cargue la programación real.
-- =====================================================================

insert into public.venues (id, city_id, name, address, neighborhood, lat, lng) values
  ('a0000000-0000-4000-8000-000000000001','granada','Centro Federico García Lorca','Plaza de la Romanilla, s/n','Centro',37.17698,-3.60024),
  ('a0000000-0000-4000-8000-000000000002','granada','Teatro Isabel la Católica','Acera del Casino, s/n','Centro',37.17183,-3.59813),
  ('a0000000-0000-4000-8000-000000000003','granada','Sala Planta Baja','C. Horno de Abad, 11','Centro',37.17826,-3.60645),
  ('a0000000-0000-4000-8000-000000000004','granada','Centro José Guerrero','C. Oficios, 8','Centro',37.17598,-3.59858),
  ('a0000000-0000-4000-8000-000000000005','granada','Parque de las Ciencias','Av. de la Ciencia, s/n','Zaidín',37.16262,-3.60554),
  ('a0000000-0000-4000-8000-000000000006','granada','Carmen de los Mártires','Paseo de los Mártires, s/n','Realejo',37.17150,-3.58925),
  ('a0000000-0000-4000-8000-000000000007','granada','Mirador de San Nicolás','Plaza de San Nicolás','Albaicín',37.18110,-3.59280),
  ('a0000000-0000-4000-8000-000000000008','granada','Auditorio Manuel de Falla','Paseo de los Mártires, s/n','Realejo',37.17010,-3.58800),
  ('a0000000-0000-4000-8000-000000000009','granada','La Madraza · Centro de Cultura Contemporánea','C. Oficios, 14','Centro',37.17630,-3.59830),
  ('a0000000-0000-4000-8000-000000000010','granada','Huerta de San Vicente','C. Virgen Blanca, s/n','Parque García Lorca',37.16930,-3.61100),
  ('a0000000-0000-4000-8000-000000000011','granada','Corral del Carbón','C. Mariana Pineda, s/n','Centro',37.17470,-3.59860),
  ('a0000000-0000-4000-8000-000000000012','granada','Hospital Real · Universidad de Granada','Av. del Hospicio, s/n','Fígares',37.18460,-3.60080)
on conflict (id) do nothing;

-- Eventos de demostración
with d as (select current_date as t),
rows(venue, cat, title, summary, day_off, hh, dur_h, featured, price, lat, lng, addr) as (values
  ('a0000000-0000-4000-8000-000000000003','musica','Directo: guitarras y ruido','Tres bandas locales de rock independiente en una sola noche.',0, 21, 3, true,  '12 €', null::float8, null::float8, null::text),
  ('a0000000-0000-4000-8000-000000000001','cine','Ciclo de cine mudo con piano en directo','Proyección en 35 mm acompañada al piano.',0, 19, 2, false, '5 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000004','arte','Exposición: tipografías de la ciudad','Rótulos, letreros y letras pintadas de Granada.',-3, 10, 24*20, true, 'Gratis', null, null, null),
  ('a0000000-0000-4000-8000-000000000011','talleres','Taller de estampación con gomas de borrar','Diseña y talla tu propio sello. Material incluido.',1, 18, 2, false, '15 €', null, null, null),
  (null,'naturaleza','Ruta al amanecer por la Vereda de la Estrella','Senderismo de dificultad media. Llevar agua y frontal.',2, 7, 5, true, 'Gratis', 37.1418, -3.4320, 'Güéjar Sierra · inicio en el aparcamiento de Maitena'),
  ('a0000000-0000-4000-8000-000000000003','musica','Sesión DJ: vinilo y nada más','Cuatro horas de house y disco en vinilo.',2, 23, 4, false, '8 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000002','musica','Concierto de cámara de invierno','Cuarteto de cuerda: repertorio romántico.',3, 20, 2, false, '18 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000012','cine','Cineclub: noches de ciencia ficción','Proyección y coloquio posterior.',3, 20, 3, false, 'Gratis', null, null, null),
  ('a0000000-0000-4000-8000-000000000005','talleres','Taller familiar: constelaciones de papel','Para familias con peques de 6 a 12 años.',4, 11, 2, false, '6 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000007','naturaleza','Paseo fotográfico al atardecer en el Albaicín','Recorrido guiado de luz y sombras.',4, 16, 2, false, 'Gratis', null, null, null),
  ('a0000000-0000-4000-8000-000000000009','arte','Inauguración: grabado contemporáneo','Obra gráfica de artistas emergentes.',5, 19, 3, true, 'Gratis', null, null, null),
  ('a0000000-0000-4000-8000-000000000008','musica','Orquesta joven: suite de invierno','Programa sinfónico para todos los públicos.',6, 19, 2, true, '10–25 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000006','naturaleza','Visita botánica a los jardines del Carmen','Árboles singulares y estanques románticos.',7, 11, 2, false, 'Gratis', null, null, null),
  ('a0000000-0000-4000-8000-000000000001','talleres','Taller de fanzine en una tarde','Recorta, pega, fotocopia. Te llevas tu fanzine.',7, 17, 3, false, '10 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000010','cine','Cine al aire libre de invierno','Clásico en blanco y negro con mantas.',8, 18, 2, false, '4 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000003','musica','Noche de jazz de cámara','Trío de contrabajo, piano y batería.',9, 21, 2, false, '10 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000004','arte','Visita comentada a la colección','Recorrido de 45 minutos con mediación.',10, 12, 1, false, 'Gratis', null, null, null),
  ('a0000000-0000-4000-8000-000000000011','talleres','Taller de cerámica: cuencos','Iniciación al torno. Plazas limitadas.',11, 10, 3, false, '25 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000012','cine','Maratón de cortometrajes andaluces','Doce cortos y votación del público.',12, 18, 4, true, '3 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000003','musica','Sesión DJ: electrónica de madrugada','Techno y electro hasta el cierre.',13, 0, 5, false, '10 €', null, null, null),
  (null,'naturaleza','Ruta por la Dehesa del Generalife','Itinerario circular de 8 km.',14, 9, 4, false, 'Gratis', 37.1795, -3.5795, 'Cuesta del Rey Chico · Albaicín'),
  ('a0000000-0000-4000-8000-000000000009','arte','Exposición: archivo de carteles','Cien carteles de conciertos de la ciudad.',-10, 10, 24*40, false, 'Gratis', null, null, null),
  ('a0000000-0000-4000-8000-000000000002','musica','Flamenco en el teatro','Cante, toque y baile.',15, 21, 2, true, '22 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000001','musica','Ciclo de canción de autor','Voces y guitarras en formato íntimo.',-2, 20, 2, false, '8 €', null, null, null),
  ('a0000000-0000-4000-8000-000000000003','musica','Sesión DJ: tarde de soul','Soul, funk y boogie para empezar el finde.',-5, 19, 4, false, 'Gratis', null, null, null),
  ('a0000000-0000-4000-8000-000000000005','talleres','Taller de cianotipia','Fotografía sin cámara con luz solar.',-6, 11, 3, false, '12 €', null, null, null)
)
insert into public.events (city_id, venue_id, category_id, title, summary, description, starts_at, ends_at,
                           price_info, status, is_featured, lat, lng, address, is_demo)
select 'granada', venue::uuid, cat, title, summary,
       summary || E'\n\nEvento de demostración de VYBE!. Sustitúyelo por la programación real desde el panel de administración.',
       ((d.t + day_off) + make_interval(hours => hh)) at time zone 'Europe/Madrid',
       ((d.t + day_off) + make_interval(hours => hh + dur_h)) at time zone 'Europe/Madrid',
       price, 'published', featured, lat, lng, addr, true
from rows, d;

-- Las sesiones DJ van a su propia colección
update public.stamps s set collection_id = 'dj'
from public.events e where e.id = s.event_id and e.title ilike 'Sesión DJ%';

-- Un evento «en curso» para poder probar la validación QR en cualquier momento
insert into public.events (city_id, venue_id, category_id, title, summary, description, starts_at, ends_at, price_info,
                           status, is_featured, is_demo, validation_opens_before, validation_closes_after)
values ('granada','a0000000-0000-4000-8000-000000000009','arte','Laboratorio abierto de serigrafía',
        'Estampa tu camiseta en directo. Puertas abiertas toda la semana.',
        'Laboratorio abierto durante toda la semana. Evento de demostración para probar la validación por QR.',
        now() - interval '1 day', now() + interval '6 days', 'Gratis', 'published', true, true, '1 hour', '3 hours');
