#!/usr/bin/env bash
# LOCAL: crea (o reutiliza) un usuario y le da permisos de administración.
# Uso: ./dev/make-admin.sh correo@ejemplo.com contraseña
set -euo pipefail
EMAIL=${1:?correo}; PASS=${2:?contraseña}; API=${API:-http://localhost:54321}
KEY=$(curl -s "$API/__anon_key" | python3 -c "import sys,json;print(json.load(sys.stdin)['anon_key'])")
curl -s -X POST "$API/auth/v1/signup" -H "apikey: $KEY" -H "content-type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASS\",\"data\":{\"display_name\":\"Administración\"}}" > /dev/null || true
psql -h /tmp -p ${PGPORT:-54329} -U postgres -d ${DB:-vybe} -v ON_ERROR_STOP=1 -q -c \
  "insert into public.admins (user_id, note) select id, 'local' from auth.users where email = lower('$EMAIL') on conflict do nothing"
echo "✔ $EMAIL es administrador"
