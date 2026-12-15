-- Simula lo mínimo de Supabase para probar la migración en un PostgreSQL local.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
-- Esquema heredado v9 (tipos aproximados; "timestamp" como texto a propósito)
create table public.usuarios (id text primary key, username text, password_hash text, rol text);
create table public.unidades (id text primary key, operador text, tipo text, dotacion int, estado text,
  lat double precision, lng double precision, velocidad double precision, tarea_tipo text, tarea_detalle text);
create table public.novedades (id text primary key, unidad_id text, operador text, categoria text, subtipo text,
  descripcion text, criticidad text, foto text, lat double precision, lng double precision, "timestamp" text,
  estado_c2 text, unidad_asignada text);
create table public.areas_patrulla (id text primary key, nombre text, color text, unidad_asignada text, coords jsonb);
grant all on all tables in schema public to anon, authenticated;
insert into public.usuarios values ('USR-1','admin','abc','c2');
insert into public.unidades values ('MOVIL-01','Insp. Rojas','camioneta',2,'EN_PATRULLA',-33.02,-71.55,0,'Sin orden asignada','');
insert into public.novedades values ('NOV-000001','MOVIL-01','Insp. Rojas','ASEO','Microbasural','Legado',null,null,-33.02,-71.55,'2026-12-01T22:30:00.000Z','ABIERTA','');
insert into public.novedades values ('NOV-000002','MOVIL-01','Insp. Rojas','TRANSITO','x','fecha rota',null,null,-33.02,-71.55,'no-es-fecha','CERRADA','');
-- Valor malicioso heredado: debe seguir existiendo (NOT VALID) pero no aceptarse en filas nuevas
insert into public.areas_patrulla values ('AREA-1','Centro','#000" onmouseover="x','', '[[-33,-71],[-33.1,-71],[-33,-71.1]]');
