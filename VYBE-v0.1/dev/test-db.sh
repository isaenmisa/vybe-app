#!/usr/bin/env bash
# Pruebas de la base de datos sobre una copia limpia (migraciones + semilla).
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
DB=vybe_test "$HERE/dev/reset-db.sh" >/dev/null
psql -h /tmp -p ${PGPORT:-54329} -U postgres -d vybe_test -v ON_ERROR_STOP=1 -tA -f "$HERE/supabase/tests/db_test.sql" 2>&1 | grep -v -E "^$|already been granted|does not exist, skipping" | sed "s/^psql:[^ ]* NOTICE:  /  /"
