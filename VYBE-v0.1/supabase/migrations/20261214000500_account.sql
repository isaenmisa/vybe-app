-- =====================================================================
-- VYBE! · Eliminación de cuenta desde la app (requisito de App Store /
-- Google Play y derecho de supresión del RGPD).
-- Borra el usuario de Supabase Auth; el resto de datos personales cae en
-- cascada (perfil, favoritos, sellos, Pasaporte, validaciones).
-- La foto de perfil se borra antes desde el cliente (Storage API).
-- =====================================================================
create or replace function public.delete_my_account()
returns void language plpgsql security definer
set search_path = ''
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  delete from auth.users where id = uid;
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
