# Desarrollo local y pruebas

## Opción recomendada: Supabase local (requiere Docker)

```bash
npx supabase start           # levanta Postgres, Auth, Storage y aplica migraciones + seed.sql
# copia la "API URL" y la "anon key" que muestra en app/.env.local y admin/.env.local
npm run dev:app              # http://localhost:5173
npm run dev:admin            # http://localhost:5174
```
Correos de prueba: Inbucket/Mailpit en la URL que indica `supabase start`.
Primer administrador: `supabase/bootstrap_admin.sql` desde Studio (`http://localhost:54323`).

## Opción sin Docker: base de datos de pruebas + servidor compatible

Es lo que usan las pruebas automáticas de este repositorio:

- `dev/supabase-shim.sql` reproduce lo mínimo de Supabase (roles `anon`/`authenticated`, esquemas `auth` y `storage`) sobre un **PostgreSQL 15+ normal**, para aplicar **las mismas migraciones** que en producción.
- `dev/local-supabase.mjs` implementa el subconjunto de las APIs de Supabase (Auth, REST y Storage) que usan la app y el panel. Cada consulta se ejecuta en Postgres **con el rol y el JWT del usuario**, así que las políticas RLS y las funciones del servidor que se prueban son las reales. Los correos y SMS se escriben en `dev/.local-data/outbox` (visible en `http://localhost:54321/__outbox`).

> **No es un sustituto de Supabase en producción**: no implementa todo PostgREST (por ejemplo, las relaciones anidadas en `select`), y la app está escrita para no necesitarlas.

```bash
# PostgreSQL escuchando en 127.0.0.1:54329 (ajusta PGPORT/DATABASE_URL si usas otro)
./dev/reset-db.sh                         # crea la BD «vybe»: shim + migraciones + semilla
npm run dev:backend                       # http://localhost:54321 (muestra la anon key)
./dev/make-admin.sh admin@vybe.local 'una-contraseña'   # usuario administrador local
# app/.env.local y admin/.env.local → VITE_SUPABASE_URL=http://localhost:54321 y la anon key mostrada
npm run dev:app
npm run dev:admin
```

## Pruebas

```bash
npm run test:db     # crea una BD de prueba limpia y ejecuta supabase/tests/db_test.sql (68 comprobaciones)
npm run test:e2e    # Playwright, perfil iPhone 13, contra el servidor local y la app en marcha
                    # (CHROMIUM_PATH=/ruta/a/chrome si usas un Chromium propio)
```

Recorridos E2E cubiertos:
1. Registro con validación de formulario, foto de perfil (se sube y se sirve), ID VYBE!.
2. Sesión recordada al recargar; cierre de sesión.
3. Credenciales incorrectas; recuperación de contraseña con el enlace real del correo; acceso con la contraseña nueva.
4. Calendario: seleccionar día, desplegar con gesto hacia abajo, plegar hacia arriba, colores oficiales en los indicadores, leyenda.
5. Filtros por categoría y Destacados.
6. Buscador (barrio, espacio), ficha completa, favorito persistente tras recargar y visible en «Guardados».
7. QR: código inválido, sello conseguido, segundo escaneo sin duplicar, evento futuro rechazado.
8. Pasaporte: arrastrar desde la bandeja, animación de estampación, giro y escala con el asa, persistencia en la BD, **misma composición en otro dispositivo**, devolver a la bandeja sin perder el sello.
9. Pasar páginas adelante y atrás, saltar entre colecciones, añadir página (persistente).
10. Mapa: marcadores desde la BD, agrupación, tarjeta informativa, ficha, eventos cercanos con permiso de ubicación.
11. Evento creado por administración visible en la app con su sello.
12. Un administrador que usa la app solo ve sus propios datos.
13. Eliminar la cuenta borra todos sus datos y cierra la sesión.

## Galería de sellos

En desarrollo, `http://localhost:5173/__sellos` muestra todos los diseños de sello y de cartel generados.

## Dónde tocar

| Quiero cambiar… | Archivo |
|---|---|
| Colores, tipografías, espaciados, animaciones | `app/src/styles/tokens.css` |
| Fuente funcional (p. ej. si llega Pixeart) | `--font-pixel` en `tokens.css` + import en `app/src/main.tsx` |
| Categorías / colecciones | `shared/src/catalog.ts` + migración con `insert … on conflict` |
| Diseño de sellos | `shared/src/stamps.ts` |
| Reglas de validación QR | `public.redeem_stamp` en una **nueva** migración |
