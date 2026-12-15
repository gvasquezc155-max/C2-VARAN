-- VARAN C2 v10 · Asignación de áreas de patrulla a varias unidades
-- Al asignar un área, cada patrulla recibe una orden "Patrullaje de área"
-- (con aviso y acuse de recibo, como cualquier orden). Al quitarla, su orden
-- pendiente de esa área se cancela. También valida las coordenadas de las
-- áreas (dibujadas o ingresadas a mano).
-- Requiere 20261214000000_varan_v10_seguridad.sql. Idempotente.

alter table public.areas_patrulla
  add column if not exists unidades text[] not null default '{}';
alter table public.ordenes
  add column if not exists area_id text;
create index if not exists ordenes_area_idx on public.ordenes (area_id) where area_id is not null;

-- Áreas antiguas con una sola unidad asignada pasan al arreglo.
update public.areas_patrulla
   set unidades = array[unidad_asignada]
 where coalesce(unidad_asignada, '') <> '' and unidades = '{}' and position(',' in unidad_asignada) = 0;

-- Polígono válido: arreglo de 3 a 200 vértices [lat, lng] numéricos en rango.
create or replace function public.coords_validas(p jsonb)
returns boolean language sql immutable as $$
  select jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) between 3 and 200
     and not exists (
       select 1 from jsonb_array_elements(p) e
        where jsonb_typeof(e) <> 'array' or jsonb_array_length(e) <> 2
           or jsonb_typeof(e -> 0) <> 'number' or jsonb_typeof(e -> 1) <> 'number'
           or (e ->> 0)::double precision not between -90 and 90
           or (e ->> 1)::double precision not between -180 and 180)
$$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'areas_coords_ok'
                  and conrelid = 'public.areas_patrulla'::regclass) then
    -- NOT VALID: no revisa áreas antiguas, sí todas las nuevas y las editadas.
    alter table public.areas_patrulla
      add constraint areas_coords_ok check (public.coords_validas(coords::jsonb)) not valid;
  end if;
end $$;

create or replace function public.asignar_area(p_area text, p_unidades text[], p_detalle text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_area public.areas_patrulla;
  v_nuevas text[];
  v_antes text[];
  v_tipo text;
  v_detalle text;
  v_u text;
  v_enviadas text[] := '{}';
begin
  perform public.exigir_rol(array['c2']);
  select * into v_area from public.areas_patrulla where id = p_area for update;
  if not found then raise exception 'Área no encontrada'; end if;

  -- Solo unidades existentes, sin repetir.
  select coalesce(array_agg(distinct u.id order by u.id), '{}') into v_nuevas
    from public.unidades u
   where u.id = any (coalesce(p_unidades, '{}'));
  if cardinality(coalesce(p_unidades, '{}')) > cardinality(v_nuevas) then
    raise exception 'Una o más patrullas no existen';
  end if;

  v_antes := coalesce(v_area.unidades, '{}');
  v_tipo := left('Patrullaje de área: ' || coalesce(v_area.nombre, 'Sector'), 120);
  v_detalle := left(coalesce(nullif(btrim(p_detalle), ''),
                    'Patrullar el área "' || coalesce(v_area.nombre, 'Sector') || '" marcada en su mapa.'), 1000);

  -- Patrullas quitadas: se cancela su orden pendiente de esta área.
  foreach v_u in array v_antes loop
    if not (v_u = any (v_nuevas)) then
      if exists (select 1 from public.ordenes where unidad_id = v_u and area_id = p_area and estado = 'EMITIDA') then
        update public.ordenes set estado = 'CANCELADA', cancelada_at = now()
         where unidad_id = v_u and area_id = p_area and estado = 'EMITIDA';
        update public.unidades set tarea_tipo = 'Sin orden asignada', tarea_detalle = ''
         where id = v_u and tarea_tipo = v_tipo;
      end if;
    end if;
  end loop;

  -- Patrullas asignadas: orden nueva para quien no tenga ya una pendiente de
  -- esta área (o para todas si cambiaron las instrucciones).
  foreach v_u in array v_nuevas loop
    if not exists (select 1 from public.ordenes
                    where unidad_id = v_u and area_id = p_area and estado = 'EMITIDA'
                      and detalle = v_detalle) then
      update public.ordenes set estado = 'CANCELADA', cancelada_at = now()
       where unidad_id = v_u and estado = 'EMITIDA';
      insert into public.ordenes (unidad_id, tipo, detalle, area_id)
      values (v_u, v_tipo, v_detalle, p_area);
      update public.unidades set tarea_tipo = v_tipo, tarea_detalle = left(v_detalle, 500)
       where id = v_u;
      v_enviadas := v_enviadas || v_u;
    end if;
  end loop;

  update public.areas_patrulla
     set unidades = v_nuevas,
         unidad_asignada = left(array_to_string(v_nuevas, ','), 200)
   where id = p_area;

  return jsonb_build_object('unidades', to_jsonb(v_nuevas), 'ordenes_enviadas', to_jsonb(v_enviadas));
end $$;

revoke all on function public.asignar_area(text, text[], text) from public, anon;
grant execute on function public.asignar_area(text, text[], text) to authenticated;
revoke all on function public.coords_validas(jsonb) from public, anon;
grant execute on function public.coords_validas(jsonb) to authenticated;
