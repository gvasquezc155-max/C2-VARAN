-- VARAN C2 v10 · Ubicación del Puesto de Mando editable
-- El C2 fija latitud, longitud y nombre desde Configuración; todos los
-- usuarios ven el ícono actualizado en vivo. Mientras no se fije, la app usa
-- BASE de js/config.js.
-- Requiere 20261214000000_varan_v10_seguridad.sql. Idempotente.

create table if not exists public.puesto_mando (
  id smallint primary key default 1,
  nombre text not null default 'Puesto de Mando C2',
  lat double precision not null,
  lng double precision not null,
  actualizado_at timestamptz not null default now(),
  actualizado_por uuid default auth.uid(),
  constraint puesto_mando_unico check (id = 1),
  constraint puesto_mando_nombre_ok check (char_length(btrim(nombre)) between 1 and 80),
  constraint puesto_mando_coords_ok check (lat between -90 and 90 and lng between -180 and 180)
);

alter table public.puesto_mando enable row level security;
revoke all on table public.puesto_mando from anon, authenticated;
grant select on public.puesto_mando to authenticated;
grant select, insert, update, delete on public.puesto_mando to service_role;

drop policy if exists puesto_mando_select on public.puesto_mando;
create policy puesto_mando_select on public.puesto_mando for select to authenticated
  using (public.auth_rol() is not null);

create or replace function public.fijar_puesto_mando(p_lat double precision, p_lng double precision, p_nombre text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_nombre text := left(btrim(coalesce(p_nombre, '')), 80);
  v_row public.puesto_mando;
begin
  perform public.exigir_rol(array['c2']);
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Coordenadas fuera de rango (latitud −90 a 90, longitud −180 a 180)';
  end if;
  insert into public.puesto_mando (id, nombre, lat, lng, actualizado_at, actualizado_por)
  values (1, coalesce(nullif(v_nombre, ''), 'Puesto de Mando C2'), p_lat, p_lng, now(), auth.uid())
  on conflict (id) do update
     set nombre = coalesce(nullif(v_nombre, ''), public.puesto_mando.nombre),
         lat = excluded.lat, lng = excluded.lng,
         actualizado_at = now(), actualizado_por = auth.uid()
  returning * into v_row;
  return to_jsonb(v_row);
end $$;

revoke all on function public.fijar_puesto_mando(double precision, double precision, text) from public, anon;
grant execute on function public.fijar_puesto_mando(double precision, double precision, text) to authenticated;

-- Bitácora: queda registro de cada cambio de ubicación.
drop trigger if exists puesto_mando_bitacora on public.puesto_mando;
create trigger puesto_mando_bitacora after insert or update or delete on public.puesto_mando
  for each row execute function public.registrar_bitacora();

-- Realtime
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'Publicación supabase_realtime no existe: se omite';
    return;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'puesto_mando') then
    alter publication supabase_realtime add table public.puesto_mando;
  end if;
end $$;
