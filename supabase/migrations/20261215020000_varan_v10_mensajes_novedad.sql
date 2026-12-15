-- VARAN C2 v10 · Mensajes de texto sobre una novedad
-- El Puesto de Mando responde con texto libre a la patrulla que reportó una
-- novedad (o a la que fue despachada), además de las órdenes predefinidas.
-- La patrulla puede contestar en el mismo hilo.
-- Requiere 20261214000000_varan_v10_seguridad.sql. Idempotente.

create table if not exists public.mensajes_novedad (
  id uuid primary key default gen_random_uuid(),
  novedad_id text not null references public.novedades (id) on delete cascade,
  autor_id uuid default auth.uid(),
  autor_rol text not null,
  autor_nombre text not null default '',
  texto text not null,
  created_at timestamptz not null default now(),
  leido_at timestamptz,
  constraint mensajes_rol_ok check (autor_rol in ('c2', 'patrullero')),
  constraint mensajes_texto_ok check (char_length(btrim(texto)) between 1 and 500)
);
create index if not exists mensajes_novedad_idx on public.mensajes_novedad (novedad_id, created_at);
create index if not exists mensajes_created_idx on public.mensajes_novedad (created_at desc);

-- ¿Puede el usuario conectado ver esta novedad? (misma regla que la política
-- novedades_select: C2/Ejecutivo todo; patrullero las suyas o las de su unidad).
create or replace function public.puede_ver_novedad(p_id text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.novedades n
     where n.id = p_id and n.eliminado_at is null
       and (public.auth_rol() in ('c2', 'ejecutivo')
            or (public.auth_rol() = 'patrullero' and (
                  n.creado_por = auth.uid()
                  or n.unidad_id = public.auth_unidad()
                  or n.unidad_asignada = public.auth_unidad()))))
$$;

-- RLS: lectura según la novedad; escritura solo por RPC.
alter table public.mensajes_novedad enable row level security;
revoke all on table public.mensajes_novedad from anon, authenticated;
grant select on public.mensajes_novedad to authenticated;
grant select, insert, update, delete on public.mensajes_novedad to service_role;

drop policy if exists mensajes_select on public.mensajes_novedad;
create policy mensajes_select on public.mensajes_novedad for select to authenticated
  using (public.puede_ver_novedad(novedad_id));

-- p_id (opcional) hace el envío idempotente: la cola sin conexión del
-- patrullero puede reintentar sin duplicar el mensaje.
create or replace function public.enviar_mensaje_novedad(p_novedad text, p_texto text, p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_rol text := public.exigir_rol(array['c2', 'patrullero']);
  v_texto text := left(btrim(coalesce(p_texto, '')), 500);
  v_row public.mensajes_novedad;
begin
  if v_texto = '' then
    raise exception 'El mensaje está vacío';
  end if;
  if not public.puede_ver_novedad(p_novedad) then
    raise exception 'Novedad no encontrada o sin acceso' using errcode = '42501';
  end if;
  if p_id is not null then
    select * into v_row from public.mensajes_novedad where id = p_id;
    if found then
      if v_row.autor_id is distinct from auth.uid() then
        raise exception 'Identificador de mensaje en uso' using errcode = '42501';
      end if;
      return to_jsonb(v_row);
    end if;
  end if;
  insert into public.mensajes_novedad (id, novedad_id, autor_id, autor_rol, autor_nombre, texto)
  values (coalesce(p_id, gen_random_uuid()), p_novedad, auth.uid(), v_rol,
          coalesce((select left(nombre, 80) from public.perfiles where id = auth.uid()), ''), v_texto)
  returning * into v_row;
  return to_jsonb(v_row);
end $$;

-- Marca como leídos los mensajes de la otra parte (C2 ↔ patrulla).
create or replace function public.marcar_mensajes_leidos(p_novedad text)
returns void language plpgsql security definer set search_path = public as $$
declare v_rol text := public.exigir_rol(array['c2', 'patrullero']);
begin
  if not public.puede_ver_novedad(p_novedad) then
    raise exception 'Novedad no encontrada o sin acceso' using errcode = '42501';
  end if;
  update public.mensajes_novedad set leido_at = now()
   where novedad_id = p_novedad and leido_at is null and autor_rol <> v_rol;
end $$;

do $$
declare f text;
begin
  foreach f in array array['puede_ver_novedad(text)', 'enviar_mensaje_novedad(text,text,uuid)', 'marcar_mensajes_leidos(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Bitácora: queda registro de cada mensaje enviado.
drop trigger if exists mensajes_novedad_bitacora on public.mensajes_novedad;
create trigger mensajes_novedad_bitacora after insert or delete on public.mensajes_novedad
  for each row execute function public.registrar_bitacora();

-- Realtime
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'Publicación supabase_realtime no existe: se omite';
    return;
  end if;
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'mensajes_novedad') then
    alter publication supabase_realtime add table public.mensajes_novedad;
  end if;
end $$;
