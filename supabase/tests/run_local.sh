#!/usr/bin/env bash
# Prueba la migración en un PostgreSQL 16 desechable. Uso: bash supabase/tests/run_local.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
PGBIN=/usr/lib/postgresql/16/bin
DATA=$(mktemp -d)
chown postgres "$DATA" 2>/dev/null || true
run() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
run "$PGBIN/initdb -D $DATA -U postgres >/dev/null"
run "$PGBIN/pg_ctl -D $DATA -o '-p 54329 -k /tmp' -l $DATA/log start >/dev/null"
trap 'run "$PGBIN/pg_ctl -D $DATA stop -m fast >/dev/null"; rm -rf "$DATA"' EXIT
sleep 1
PSQL="psql -h /tmp -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
$PSQL -c 'create database varan' >/dev/null
$PSQL -d varan -f "$DIR/00_stub_supabase.sql"
$PSQL -d varan -f "$DIR/../migrations/20261214000000_varan_v10_seguridad.sql"
echo "Migración aplicada (1ª vez)"
$PSQL -d varan -f "$DIR/../migrations/20261215000000_varan_v10_permisos_servicio.sql"
$PSQL -d varan -f "$DIR/../migrations/20261214000000_varan_v10_seguridad.sql"
echo "Migración aplicada (2ª vez, idempotente)"
$PSQL -d varan -f "$DIR/../migrations/20261215000000_varan_v10_permisos_servicio.sql"
$PSQL -d varan -f "$DIR/../migrations/20261215010000_varan_v10_columnas_heredadas.sql"
$PSQL -d varan -f "$DIR/../migrations/20261215020000_varan_v10_mensajes_novedad.sql"
$PSQL -d varan -f "$DIR/../migrations/20261215020000_varan_v10_mensajes_novedad.sql"
$PSQL -d varan -f "$DIR/../migrations/20261215030000_varan_v10_areas_asignacion.sql"
$PSQL -d varan -f "$DIR/../migrations/20261215030000_varan_v10_areas_asignacion.sql"
$PSQL -d varan -f "$DIR/../migrations/20261215040000_varan_v10_puesto_mando.sql"
$PSQL -d varan -f "$DIR/../migrations/20261215040000_varan_v10_puesto_mando.sql"
$PSQL -d varan -f "$DIR/../migrations/20261215050000_varan_v10_perfil_cargo.sql"
$PSQL -d varan -f "$DIR/../migrations/20261215050000_varan_v10_perfil_cargo.sql"
$PSQL -d varan -c "do \$\$ begin
  assert has_table_privilege('service_role', 'public.perfiles', 'SELECT,INSERT,UPDATE'), 'service_role sobre perfiles';
  assert has_table_privilege('service_role', 'public.unidades', 'UPDATE'), 'service_role sobre unidades';
  assert not has_table_privilege('anon', 'public.perfiles', 'SELECT'), 'anon sin acceso a perfiles';
end \$\$;"
echo "Permisos de service_role: OK"
$PSQL -d varan -f "$DIR/01_pruebas_rls.sql"

# Variante de esquema parcial (sin "timestamp", con created_at)
$PSQL -c 'create database varan_parcial' >/dev/null
$PSQL -d varan_parcial -f "$DIR/00b_stub_esquema_parcial.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261214000000_varan_v10_seguridad.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261214000000_varan_v10_seguridad.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261215000000_varan_v10_permisos_servicio.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261215010000_varan_v10_columnas_heredadas.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261215010000_varan_v10_columnas_heredadas.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261215020000_varan_v10_mensajes_novedad.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261215030000_varan_v10_areas_asignacion.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261215040000_varan_v10_puesto_mando.sql"
# Cuentas creadas antes de la migración de cargos (sin columna cargo).
$PSQL -d varan_parcial -c "insert into auth.users values ('a0000000-0000-0000-0000-000000000001', 'a@varan.local'),
  ('a0000000-0000-0000-0000-000000000002', 'e@varan.local'), ('a0000000-0000-0000-0000-000000000003', 'p@varan.local');
  insert into perfiles (id, username, nombre, rol, activo) values
  ('a0000000-0000-0000-0000-000000000001', 'jefe', 'Jefe', 'c2', true),
  ('a0000000-0000-0000-0000-000000000002', 'dir', 'Director', 'ejecutivo', true),
  ('a0000000-0000-0000-0000-000000000003', 'insp', 'Inspector', 'patrullero', true);" >/dev/null
$PSQL -d varan_parcial -f "$DIR/../migrations/20261215050000_varan_v10_perfil_cargo.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261215050000_varan_v10_perfil_cargo.sql"
$PSQL -d varan_parcial -c "do \$\$ begin
  assert (select cargo from perfiles where username = 'jefe') = 'administrador', 'C2 existente queda administrador';
  assert (select cargo from perfiles where username = 'dir') = 'director', 'ejecutivo existente queda director';
  assert (select cargo from perfiles where username = 'insp') = 'patrullero', 'patrullero existente';
end \$\$;"
echo "Respaldo de cargos: OK"
$PSQL -d varan_parcial -c "do \$\$ begin
  assert (select creado_at from novedades where id = 'NOV-1') = '2026-12-01T22:30:00Z'::timestamptz, 'backfill desde created_at';
  assert (select creado_at from novedades where id = 'NOV-2') is not null, 'backfill sin fecha';
  assert (select count(*) from information_schema.columns where table_name = 'unidades' and column_name in ('tipo','dotacion','tarea_tipo')) = 3, 'columnas de unidades';
  assert (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'unidades'
          and column_name in ('lat','lng','campo_v9') and is_nullable = 'YES') = 3, 'NOT NULL heredado quitado';
  assert (select is_nullable from information_schema.columns where table_name = 'novedades' and column_name = 'creado_at') = 'NO', 'creado_at sigue NOT NULL';
  insert into unidades (id, operador) values ('MOVIL-09', 'Prueba sin GPS');
end \$\$;"
echo "Variante de esquema parcial: OK"
