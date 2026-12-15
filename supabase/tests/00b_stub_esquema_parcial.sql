-- Variante: tablas heredadas creadas a mano, sin "timestamp" (con created_at)
-- y con columnas faltantes. La migración debe completarlas sin error.
-- Los roles son globales del servidor: pueden existir ya por la primera variante.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create table public.unidades (id text primary key, operador text, lat double precision not null, lng double precision not null,
  campo_v9 text not null);
create table public.novedades (id text primary key, categoria text, descripcion text,
  created_at timestamptz default now(), estado_c2 text);
create table public.areas_patrulla (id text primary key, nombre text);
grant all on all tables in schema public to anon, authenticated;
insert into public.novedades values ('NOV-1', 'ASEO', 'Legado', '2026-12-01T22:30:00Z', 'ABIERTA');
insert into public.novedades (id, categoria, descripcion, created_at) values ('NOV-2', 'OTROS', 'sin fecha', null);
