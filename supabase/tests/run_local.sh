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
$PSQL -d varan -f "$DIR/../migrations/20261214000000_varan_v10_seguridad.sql"
echo "Migración aplicada (2ª vez, idempotente)"
$PSQL -d varan -f "$DIR/01_pruebas_rls.sql"

# Variante de esquema parcial (sin "timestamp", con created_at)
$PSQL -c 'create database varan_parcial' >/dev/null
$PSQL -d varan_parcial -f "$DIR/00b_stub_esquema_parcial.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261214000000_varan_v10_seguridad.sql"
$PSQL -d varan_parcial -f "$DIR/../migrations/20261214000000_varan_v10_seguridad.sql"
$PSQL -d varan_parcial -c "do \$\$ begin
  assert (select creado_at from novedades where id = 'NOV-1') = '2026-12-01T22:30:00Z'::timestamptz, 'backfill desde created_at';
  assert (select creado_at from novedades where id = 'NOV-2') is not null, 'backfill sin fecha';
  assert (select count(*) from information_schema.columns where table_name = 'unidades' and column_name in ('tipo','dotacion','tarea_tipo')) = 3, 'columnas de unidades';
end \$\$;"
echo "Variante de esquema parcial: OK"
