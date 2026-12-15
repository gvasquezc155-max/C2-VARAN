-- VARAN C2 v10 · Perfil (cargo) elegido en el login
-- Cada cuenta tiene un cargo que define con qué perfil puede entrar:
--   administrador  → rol c2, además gestiona usuarios
--   puesto_mando   → rol c2
--   director       → rol ejecutivo (Director de Seguridad)
--   alcalde        → rol ejecutivo
--   patrullero     → rol patrullero (Patrullero / Inspector)
-- El cargo lo fija solo la Edge Function admin-usuarios (service_role); el
-- usuario no puede cambiarse el suyo. Las cuentas C2 existentes quedan como
-- administrador para que nadie pierda el acceso a la gestión de usuarios.
-- Requiere 20261214000000_varan_v10_seguridad.sql. Idempotente.

alter table public.perfiles add column if not exists cargo text;

-- Cargo por defecto según el rol (altas hechas por una versión anterior de la
-- función o directamente en SQL).
create or replace function public.perfiles_cargo_defecto()
returns trigger language plpgsql as $$
begin
  if new.cargo is null or btrim(new.cargo) = '' then
    new.cargo := case new.rol when 'c2' then 'puesto_mando'
                              when 'ejecutivo' then 'director'
                              else 'patrullero' end;
  end if;
  return new;
end $$;

drop trigger if exists perfiles_cargo_defecto on public.perfiles;
create trigger perfiles_cargo_defecto before insert or update on public.perfiles
  for each row execute function public.perfiles_cargo_defecto();

-- Respaldo de las cuentas existentes (solo las que aún no tienen cargo).
update public.perfiles set cargo = case rol when 'c2' then 'administrador'
                                            when 'ejecutivo' then 'director'
                                            else 'patrullero' end
 where cargo is null;

alter table public.perfiles alter column cargo set not null;

alter table public.perfiles drop constraint if exists perfiles_cargo_ok;
alter table public.perfiles add constraint perfiles_cargo_ok check (
     (cargo in ('administrador', 'puesto_mando') and rol = 'c2')
  or (cargo in ('director', 'alcalde') and rol = 'ejecutivo')
  or (cargo = 'patrullero' and rol = 'patrullero')
);

-- ¿El usuario actual es administrador activo? (lo usa la Edge Function)
create or replace function public.es_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.perfiles
                  where id = auth.uid() and activo and rol = 'c2' and cargo = 'administrador')
$$;

revoke all on function public.es_admin() from public, anon;
grant execute on function public.es_admin() to authenticated;
revoke all on function public.perfiles_cargo_defecto() from public, anon, authenticated;
