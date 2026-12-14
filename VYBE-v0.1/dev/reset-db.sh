#!/usr/bin/env bash
# Recrea la base de datos local de pruebas aplicando el shim + las migraciones reales (+ semilla opcional).
set -euo pipefail
DB=${DB:-vybe}
PSQL="psql -h /tmp -p ${PGPORT:-54329} -U postgres -v ON_ERROR_STOP=1 -q"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
$PSQL -d postgres -c "drop database if exists $DB with (force)" -c "select 1" -c "create database $DB"
$PSQL -d $DB -f "$HERE/dev/supabase-shim.sql"
for f in "$HERE"/supabase/migrations/*.sql; do echo "→ $(basename "$f")"; $PSQL -d $DB -f "$f"; done
if [ "${SEED:-1}" = "1" ]; then echo "→ seed.sql"; $PSQL -d $DB -f "$HERE/supabase/seed.sql"; fi
