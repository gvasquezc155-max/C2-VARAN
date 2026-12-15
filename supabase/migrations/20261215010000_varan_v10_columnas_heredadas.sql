-- VARAN C2 v10 · Columnas heredadas de la v9
-- Las tablas creadas a mano en la v9 pueden tener NOT NULL en columnas que la
-- v10 deja vacías a propósito (por ejemplo lat/lng de una unidad que inicia
-- turno antes de tener señal GPS). Eso provoca:
--   null value in column "lat" of relation "unidades" violates not-null constraint
-- Se quita NOT NULL de toda columna que no sea clave primaria, salvo las que la
-- v10 siempre completa. Las reglas de validez siguen en los CHECK de la v10.
-- Idempotente.
do $$
declare r record;
begin
  for r in
    select c.relname as tabla, a.attname as columna
      from pg_attribute a
      join pg_class c on c.oid = a.attrelid
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname in ('unidades', 'novedades', 'areas_patrulla')
       and a.attnum > 0 and not a.attisdropped and a.attnotnull
       and a.attidentity = ''
       and not exists (select 1 from pg_index i
                        where i.indrelid = c.oid and i.indisprimary and a.attnum = any (i.indkey))
       and not (c.relname = 'novedades' and a.attname = 'creado_at')
  loop
    execute format('alter table public.%I alter column %I drop not null', r.tabla, r.columna);
    raise notice 'NOT NULL quitado de %.%', r.tabla, r.columna;
  end loop;
end $$;
