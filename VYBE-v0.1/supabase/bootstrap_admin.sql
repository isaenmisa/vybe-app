-- Ejecutar UNA VEZ en Supabase (SQL Editor) tras crear tu cuenta en la app o en
-- Authentication → Users. Sustituye el correo. Después, los administradores
-- pueden dar permisos a otros desde el panel (Usuarios y sellos).
insert into public.admins (user_id, note)
select id, 'administración inicial' from auth.users where email = 'tu-correo@ejemplo.com'
on conflict do nothing;
