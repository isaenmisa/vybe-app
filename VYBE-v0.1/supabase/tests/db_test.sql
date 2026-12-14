-- =====================================================================
-- VYBE! · Pruebas de base de datos (RLS, validación QR, Pasaporte)
-- Ejecutar con: ./dev/test-db.sh
-- Cada bloque falla con una excepción si algo no se cumple.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
reset role;

-- helpers (en el esquema public para que existan tras cambiar de rol)
create or replace function public._t_assert(ok boolean, msg text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FALLO: %', msg; end if; raise notice 'ok  · %', msg; end $$;
grant execute on function public._t_assert(boolean, text) to anon, authenticated;

create or replace function public._t_login(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false);
end $$;
grant execute on function public._t_login(uuid) to anon, authenticated;

-- Usuarios de prueba
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'ana@test.vybe',  '{"display_name":"Ana","home_location":"Granada"}'),
  ('22222222-2222-4222-8222-222222222222', 'blas@test.vybe', '{"display_name":"Blas"}'),
  ('33333333-3333-4333-8333-333333333333', 'admin@test.vybe','{"display_name":"Admin"}');
insert into public.admins (user_id, note) values ('33333333-3333-4333-8333-333333333333', 'tests');

-- Evento borrador (no visible) y evento futuro con QR conocido
insert into public.events (id, city_id, venue_id, category_id, title, starts_at, status)
values ('e0000000-0000-4000-8000-00000000000d', 'granada', 'a0000000-0000-4000-8000-000000000001', 'cine', 'Borrador secreto', now() + interval '3 days', 'draft'),
       ('e0000000-0000-4000-8000-00000000000f', 'granada', 'a0000000-0000-4000-8000-000000000002', 'musica', 'Concierto del futuro', now() + interval '5 days', 'published'),
       ('e0000000-0000-4000-8000-00000000000a', 'granada', 'a0000000-0000-4000-8000-000000000004', 'arte', 'Expo con geovalla', now() - interval '1 hour', 'published');
update public.events set require_location = true where id = 'e0000000-0000-4000-8000-00000000000a';
update public.event_qr_codes set token = 'FUTUREtokenFUTUREtoken' where event_id = 'e0000000-0000-4000-8000-00000000000f';
update public.event_qr_codes set token = 'GEOFENCEtokenGEOFENCE1' where event_id = 'e0000000-0000-4000-8000-00000000000a';
update public.event_qr_codes q set token = 'NOWtokenNOWtokenNOWtok'
  from public.events e where e.id = q.event_id and e.title = 'Laboratorio abierto de serigrafía';

select public._t_assert((select count(*) = 3 from public.profiles where public_id ~ '^VYB-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$'),
  'el alta crea perfiles con ID VYBE! único');
select public._t_assert((select display_name = 'Ana' and home_location = 'Granada' from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'el perfil recoge nombre y procedencia del registro');
select public._t_assert((select count(*) from public.stamps s join public.events e on e.id = s.event_id) = (select count(*) from public.events),
  'cada evento tiene su sello');
select public._t_assert((select count(*) from public.event_qr_codes) = (select count(*) from public.events),
  'cada evento tiene su código QR');

-- ---------------------------------------------------------------- anon
set role anon;
select public._t_assert((select count(*) from public.events where title = 'Borrador secreto') = 0, 'anon no ve borradores');
select public._t_assert((select count(*) from public.event_feed where status = 'published') > 20, 'anon ve eventos publicados');
select public._t_assert((select count(*) from public.event_qr_codes) = 0, 'anon no ve códigos QR');
select public._t_assert((select count(*) from public.profiles) = 0, 'anon no ve perfiles');
do $$ begin
  perform public.redeem_stamp('NOWtokenNOWtokenNOWtok');
  raise exception 'FALLO: anon pudo canjear';
exception when insufficient_privilege then raise notice 'ok  · anon no puede canjear sellos';
end $$;

-- ---------------------------------------------------------------- Ana
reset role; set role authenticated; select public._t_login('11111111-1111-4111-8111-111111111111');
select public._t_assert((select count(*) from public.profiles) = 1, 'Ana solo ve su perfil');
select public._t_assert((select count(*) from public.event_qr_codes) = 0, 'Ana no ve códigos QR');
update public.profiles set display_name = 'Ana G.' where id = '11111111-1111-4111-8111-111111111111';
select public._t_assert((select display_name from public.profiles where id = auth.uid()) = 'Ana G.', 'Ana edita su nombre');
do $$ begin
  update public.profiles set public_id = 'VYB-HACK-HACK' where id = auth.uid();
  raise exception 'FALLO: se pudo cambiar el ID';
exception when insufficient_privilege then raise notice 'ok  · el ID VYBE! no es editable';
end $$;
update public.profiles set display_name = 'pirata' where id = '22222222-2222-4222-8222-222222222222';
reset role;
select public._t_assert((select display_name from public.profiles where id = '22222222-2222-4222-8222-222222222222') = 'Blas', 'Ana no puede editar el perfil de Blas');
set role authenticated; select public._t_login('11111111-1111-4111-8111-111111111111');

do $$ begin
  insert into public.user_stamps (user_id, stamp_id) select auth.uid(), id from public.stamps limit 1;
  raise exception 'FALLO: insertó sello directamente';
exception when insufficient_privilege then raise notice 'ok  · el cliente no puede concederse sellos';
end $$;
do $$ begin
  insert into public.events (city_id, category_id, title, starts_at, lat, lng) values ('granada','cine','Hack', now(), 37, -3);
  raise exception 'FALLO: usuario creó evento';
exception when insufficient_privilege then raise notice 'ok  · un usuario no puede crear eventos';
end $$;

-- Favoritos
insert into public.favorites (user_id, event_id) select auth.uid(), id from public.events where title = 'Concierto del futuro';
select public._t_assert((select count(*) from public.favorites) = 1, 'Ana guarda un favorito');
do $$ begin
  insert into public.favorites (user_id, event_id) select '22222222-2222-4222-8222-222222222222', id from public.events limit 1;
  raise exception 'FALLO: favorito ajeno';
exception when insufficient_privilege then raise notice 'ok  · no se pueden crear favoritos ajenos';
end $$;
select public._t_assert((select count(*) from public.user_stamps) = 0, 'guardar en favoritos no concede sello');

-- Validación QR
select public._t_assert((public.redeem_stamp('codigo-que-no-existe')->>'result') = 'invalid_code', 'QR inexistente → invalid_code');
select public._t_assert((public.redeem_stamp('FUTUREtokenFUTUREtoken')->>'result') = 'too_early', 'QR de evento futuro → too_early');
select public._t_assert((public.redeem_stamp('GEOFENCEtokenGEOFENCE1')->>'result') = 'location_required', 'evento con ubicación obligatoria sin posición → location_required');
select public._t_assert((public.redeem_stamp('GEOFENCEtokenGEOFENCE1', 37.1910, -3.6200, 20)->>'result') = 'too_far', 'posición lejana → too_far');
select public._t_assert((public.redeem_stamp('GEOFENCEtokenGEOFENCE1', 37.17605, -3.59860, 15)->>'result') = 'ok', 'posición en el espacio → ok');
select public._t_assert((public.redeem_stamp('https://vybe.app/s/NOWtokenNOWtokenNOWtok?utm=x')->>'ok')::boolean, 'QR como URL https://…/s/<token> → sello desbloqueado');
select public._t_assert((public.redeem_stamp('NOWtokenNOWtokenNOWtok')->>'result') = 'already', 'segundo escaneo → already (sin duplicar)');
select public._t_assert((select count(*) from public.user_stamps) = 2, 'Ana tiene exactamente 2 sellos');
select public._t_assert((select count(*) from public.validations) = 7, 'cada intento queda registrado');
select public._t_assert((select count(*) from public.user_stamps where placed) = 0, 'conseguir ≠ estampar (sellos sin colocar)');

-- Pasaporte: colocar, mover, retirar
insert into public.passport_placements (user_id, stamp_id, collection_id, page, x, y, scale, rotation)
select auth.uid(), us.stamp_id, 'cine' /* el servidor lo corrige */, 3, 0.4, 0.6, 1.2, -12
from public.user_stamps us join public.stamps s on s.id = us.stamp_id where s.label like 'LABORATORIO%';
select public._t_assert((select collection_id = 'arte' from public.passport_placements), 'la colección la impone el sello');
select public._t_assert((select pages = 4 from public.passport_pages where collection_id = 'arte'), 'colocar en la página 4 amplía el cuaderno');
select public._t_assert((select count(*) from public.user_stamps where placed) = 1, 'estampado → placed = true');
update public.passport_placements set x = 0.7, y = 0.2, rotation = 33, scale = 0.8 where user_id = auth.uid();
select public._t_assert((select x::numeric = 0.7 and rotation::numeric = 33 from public.passport_placements), 'posición y rotación persistidas');
do $$ begin
  update public.passport_placements set scale = 5 where user_id = auth.uid();
  raise exception 'FALLO: escala fuera de límites';
exception when check_violation then raise notice 'ok  · el tamaño está limitado';
end $$;
do $$ begin
  update public.passport_pages set pages = 2 where collection_id = 'arte';
  raise exception 'FALLO: se quitó una página con sellos';
exception when raise_exception then raise notice 'ok  · no se puede quitar una página con sellos';
end $$;
do $$ begin
  insert into public.passport_placements (user_id, stamp_id, collection_id, page, x, y)
  select auth.uid(), s.id, s.collection_id, 0, .5, .5 from public.stamps s
  where not exists (select 1 from public.user_stamps us where us.stamp_id = s.id) limit 1;
  raise exception 'FALLO: colocó un sello no conseguido';
exception when foreign_key_violation then raise notice 'ok  · no se puede estampar un sello no conseguido';
end $$;
delete from public.passport_placements where user_id = auth.uid();
select public._t_assert((select count(*) from public.user_stamps) = 2 and (select count(*) from public.user_stamps where placed) = 0,
  'retirar un sello de la página no lo pierde: vuelve a la bandeja');
-- recolocar para la prueba de privacidad
insert into public.passport_placements (user_id, stamp_id, collection_id, page, x, y)
select auth.uid(), stamp_id, 'arte', 0, .5, .5 from public.user_stamps limit 1;

-- Búsqueda y calendario
select public._t_assert((select count(*) from public.search_events('MUSICA')) >= 5, 'búsqueda por categoría sin tildes');
select public._t_assert((select count(*) from public.search_events('planta baja')) >= 3, 'búsqueda por espacio cultural');
select public._t_assert((select count(*) from public.search_events('albaicin')) >= 1, 'búsqueda por barrio');
select public._t_assert((select count(*) from public.search_events('estampacion')) >= 1, 'búsqueda por nombre sin tildes');
select public._t_assert((select count(*) from public.search_events(null, 'cine')) = (select count(*) from public.events where category_id = 'cine' and status = 'published'), 'filtro de categoría');
select public._t_assert((select count(*) from public.search_events(null, null, null, null, 'granada', true)) >= 5, 'filtro Destacados');
select public._t_assert((select count(*) from public.search_events(null, null, now(), now() + interval '1 day')) >= 2, 'filtro por fechas (incluye exposiciones en curso)');
select public._t_assert((select count(*) from public.calendar_markers(current_date, current_date + 30) where array_length(categories, 1) > 1) >= 1,
  'el calendario devuelve varios colores en un mismo día');
select public._t_assert((select bool_and(categories <@ array['musica','arte','naturaleza','talleres','cine']) from public.calendar_markers(current_date - 10, current_date + 30)),
  'los indicadores solo usan las cinco categorías');
do $$ begin
  perform * from public.admin_event_stats();
  raise exception 'FALLO: usuario vio estadísticas';
exception when insufficient_privilege then raise notice 'ok  · las estadísticas son solo de administración';
end $$;

-- ---------------------------------------------------------------- Blas
reset role; set role authenticated; select public._t_login('22222222-2222-4222-8222-222222222222');
select public._t_assert((select count(*) from public.passport_placements) = 0, 'Blas no ve el Pasaporte de Ana');
select public._t_assert((select count(*) from public.user_stamps) = 0, 'Blas no ve los sellos de Ana');
select public._t_assert((select count(*) from public.favorites) = 0, 'Blas no ve los favoritos de Ana');
select public._t_assert((select count(*) from public.validations) = 0, 'Blas no ve las validaciones de Ana');
delete from public.passport_placements;  -- no afecta a filas ajenas
-- límite de intentos
do $$ declare r jsonb; begin
  for i in 1..12 loop perform public.redeem_stamp('mal' || i); end loop;
  r := public.redeem_stamp('NOWtokenNOWtokenNOWtok');
  perform public._t_assert(r->>'result' = 'rate_limited', 'demasiados intentos fallidos → rate_limited');
end $$;

-- ---------------------------------------------------------------- Admin
reset role; set role authenticated; select public._t_login('33333333-3333-4333-8333-333333333333');
select public._t_assert((select count(*) from public.events where title = 'Borrador secreto') = 1, 'admin ve borradores');
select public._t_assert((select count(*) from public.event_qr_codes) > 20, 'admin ve los códigos QR');
select public._t_assert((select stamps_granted from public.admin_event_stats() where title = 'Laboratorio abierto de serigrafía') = 1, 'estadísticas de asistencia');
select public._t_assert((select count(*) from public.admin_list_users('ana')) = 1, 'admin busca usuarios');
insert into public.events (city_id, category_id, title, starts_at, lat, lng, address, status)
values ('granada', 'naturaleza', 'Ruta creada por admin', now() + interval '2 days', 37.18, -3.59, 'Sacromonte', 'published');
select public._t_assert((select count(*) from public.stamps s join public.events e on e.id = s.event_id where e.title = 'Ruta creada por admin') = 1,
  'el evento creado en el panel genera su sello');
select public._t_assert((public.admin_grant_stamp('22222222-2222-4222-8222-222222222222', (select id from public.events where title = 'Ruta creada por admin'))->>'granted')::boolean,
  'concesión manual registrada');
do $$ begin
  delete from public.events where title = 'Laboratorio abierto de serigrafía';
  raise exception 'FALLO: se borró un evento con sellos concedidos';
exception when foreign_key_violation then raise notice 'ok  · un evento con sellos concedidos no se borra (se archiva)';
end $$;
select public._t_assert(length(public.admin_rotate_qr((select id from public.events where title = 'Concierto del futuro'))) = 22, 'rotación de QR');
select public._t_assert(((public.admin_purge_demo())->>'archived')::int = 1, 'purga demo: archiva los que tienen sellos');
select public._t_assert((select count(*) from public.events where is_demo) = 1, 'purga demo: borra el resto');

-- ---------------------------------------------------------------- Almacenamiento
reset role; set role authenticated; select public._t_login('11111111-1111-4111-8111-111111111111');
insert into storage.objects (bucket_id, name, owner) values ('avatars', '11111111-1111-4111-8111-111111111111/avatar.jpg', auth.uid());
select public._t_assert(true, 'Ana sube su foto a su carpeta');
do $$ begin
  insert into storage.objects (bucket_id, name) values ('avatars', '22222222-2222-4222-8222-222222222222/avatar.jpg');
  raise exception 'FALLO: subió a carpeta ajena';
exception when insufficient_privilege then raise notice 'ok  · nadie escribe en la carpeta de otro usuario';
end $$;
do $$ begin
  insert into storage.objects (bucket_id, name) values ('event-media', 'hack.jpg');
  raise exception 'FALLO: usuario subió carteles';
exception when insufficient_privilege then raise notice 'ok  · solo administración sube carteles';
end $$;

-- ---------------------------------------------------------------- Eliminación de cuenta
reset role; set role authenticated; select public._t_login('11111111-1111-4111-8111-111111111111');
select public.delete_my_account();
reset role;
select public._t_assert((select count(*) from auth.users where id = '11111111-1111-4111-8111-111111111111') = 0, 'eliminar cuenta borra el usuario');
select public._t_assert((select count(*) from public.profiles where id = '11111111-1111-4111-8111-111111111111') = 0
  and (select count(*) from public.user_stamps where user_id = '11111111-1111-4111-8111-111111111111') = 0
  and (select count(*) from public.passport_placements where user_id = '11111111-1111-4111-8111-111111111111') = 0
  and (select count(*) from public.favorites where user_id = '11111111-1111-4111-8111-111111111111') = 0,
  'y en cascada todos sus datos personales');
select public._t_assert((select count(*) from public.profiles) = 2, 'sin afectar a otros usuarios');

reset role;
\echo '✔ Todas las pruebas de base de datos han pasado'
