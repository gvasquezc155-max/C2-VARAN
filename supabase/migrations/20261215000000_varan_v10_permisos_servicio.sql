-- VARAN C2 v10 · Permisos del rol service_role
-- Los proyectos nuevos de Supabase pueden no conceder privilegios automáticos
-- sobre las tablas creadas por SQL. La Edge Function admin-usuarios usa la
-- llave secreta (rol service_role) para leer y escribir perfiles y unidades;
-- sin estos permisos responde "permission denied for table perfiles".
-- service_role solo existe en el servidor (nunca en el navegador) y ya omite RLS.
-- Idempotente: se puede ejecutar más de una vez.
do $$
declare t text;
begin
  foreach t in array array['perfiles','unidades','novedades','areas_patrulla','ordenes','novedades_ocultas','bitacora'] loop
    if to_regclass('public.' || t) is not null then
      execute format('grant select, insert, update, delete on table public.%I to service_role', t);
    end if;
  end loop;
end $$;

grant usage on schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
