# Despliegue y servicios externos

## Servicios y credenciales necesarios

| Servicio | Para qué | ¿Coste? | Credenciales / dónde se obtienen |
|---|---|---|---|
| **Supabase** | Base de datos, autenticación, almacenamiento | Plan gratuito suficiente para empezar | supabase.com → New project. En *Project Settings → API*: **Project URL** y **anon public key** (van en las apps). La **service_role key** no se usa en ninguna app: no la pongas nunca en un `.env` de cliente. |
| Proveedor SMS (Twilio, MessageBird, Vonage o Textlocal) | Registro y recuperación **por teléfono** | De pago por SMS | Cuenta en el proveedor → credenciales en Supabase *Authentication → Providers → Phone*. Sin él, el registro por teléfono no puede enviar códigos (el registro por correo funciona igual). |
| SMTP propio (Resend, Postmark, SES…) | Correos de confirmación y recuperación | Opcional | El SMTP integrado de Supabase está limitado a unos pocos correos por hora, solo vale para pruebas. Configúralo en *Authentication → Emails → SMTP Settings*. |
| OpenFreeMap | Teselas del mapa | Gratis, sin clave | Nada. Para cambiar de proveedor: `VITE_MAP_STYLE_URL`. |
| Nominatim (OpenStreetMap) | Buscar calles y barrios en el mapa | Gratis (máx. 1 petición/s) | Nada. Con mucho tráfico usa MapTiler o Photon (`VITE_GEOCODER_URL`). |
| Apple Developer / Google Play Console | Publicar las apps | 99 $/año · 25 $ una vez | Cuentas de desarrollador. |
| Dominio propio (opcional) | QR que abren la app desde la cámara del sistema (`https://tu-dominio/s/<token>`) | Variable | Cualquier registrador + hosting estático. |

## 1. Supabase

### 1.1 Crear el proyecto y aplicar las migraciones

Opción A, con el CLI (recomendada):
```bash
npx supabase login
npx supabase link --project-ref <REF_DEL_PROYECTO>     # está en la URL del panel
npx supabase db push                                    # aplica supabase/migrations/*.sql en orden
```
Opción B, sin CLI: en el panel, *SQL Editor*, ejecuta en orden el contenido de:
1. `supabase/migrations/20261214000100_schema.sql`
2. `…000200_functions.sql`
3. `…000300_security.sql`
4. `…000400_catalog.sql`
5. `…000500_account.sql`

Las migraciones crean las tablas, relaciones, políticas RLS, funciones del servidor, los buckets de Storage y el catálogo base (Granada, categorías con sus colores, colecciones).

**Datos de demostración (opcional):** ejecuta `supabase/seed.sql` en el *SQL Editor*. Crea los espacios culturales reales de Granada (con coordenadas aproximadas que conviene revisar) y unos 27 eventos de demostración (`is_demo`). Se eliminan desde el panel con **Purgar demo**.

### 1.2 Autenticación (*Authentication*)

- *Sign In / Providers → Email*: activado. **Confirm email** activado (recomendado). Longitud mínima de contraseña: **8**.
- *Sign In / Providers → Phone*: actívalo solo si configuras un proveedor SMS.
- *URL Configuration*:
  - **Site URL**: la URL donde publiques la versión web, o `es.vybe.app://` si solo hay app nativa.
  - **Redirect URLs**: `es.vybe.app://reset`, `es.vybe.app://`, y, si tienes versión web, `https://<tu-web>/reset`.
- *Emails → Templates*: personaliza los textos en español («Confirma tu cuenta VYBE!», «Recupera tu contraseña»).

### 1.3 Primer administrador

1. Crea tu cuenta desde la app (o en *Authentication → Users → Add user*).
2. Edita el correo en `supabase/bootstrap_admin.sql` y ejecútalo en el *SQL Editor*.
3. A partir de ahí, los administradores dan o quitan permisos desde el panel (*Usuarios y sellos*).

### 1.4 Mantenimiento

- **Copias de seguridad**: incluidas a diario en los planes de pago; en el gratuito, `npx supabase db dump -f backup.sql` periódicamente.
- **Cambios de esquema**: siempre como migración nueva en `supabase/migrations/` (nunca editando las ya aplicadas) y `npx supabase db push`.
- **Más ciudades**: inserta la ciudad en `cities` y sus espacios en `venues`. Los eventos llevan `city_id`. La interfaz de la v1 está fijada a Granada (ver `docs/ESTADO.md`).

## 2. Variables de entorno

`app/.env.local`
```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
VITE_APP_URL=https://<tu-web>                 # destino de los enlaces de recuperación en web
VITE_MAP_STYLE_URL=https://tiles.openfreemap.org/styles/positron
VITE_GEOCODER_URL=https://nominatim.openstreetmap.org/search
```
`admin/.env.local`
```
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
VITE_QR_BASE_URL=https://<tu-dominio>         # se imprime en los QR: https://<dominio>/s/<token>
```
La clave *anon* es pública por diseño: la seguridad la imponen las políticas RLS del servidor.

## 3. Panel de administración

```bash
npm --workspace admin run build      # genera admin/dist (estático)
```
Publica `admin/dist` en cualquier hosting estático (Netlify, Vercel, Cloudflare Pages, un bucket). El acceso real lo controla el servidor (solo usuarios en `admins` pueden leer QR, ver borradores o modificar el catálogo). Como capa extra, puedes protegerlo con acceso básico o restringirlo por IP en el hosting. No lo enlaces desde la app pública.

Flujo de un evento: **Nuevo evento** → datos, fecha (hora de Granada), espacio o coordenadas, categoría → **Guardar** (se crean su sello y su QR) → ajustar el sello (colección, forma, tinta o arte propio) → **Descargar cartel**: PNG A5 con QR, título y código manual, listo para enviar al establecimiento → **Publicado**.

## 4. Apps nativas (iOS y Android)

Requisitos: **Node 24 o superior** (lo exige el CLI de Capacitor 9), Android Studio y, para iOS, un Mac con Xcode.

```bash
cd app
npm install
npm run build                    # compila la web con tu .env.local de producción
npx cap add android              # una vez
npx cap add ios                  # una vez (en Mac)
npm run native:config -- vybe.app   # permisos (cámara, ubicación, notificaciones) y enlaces profundos
npx cap sync
npx cap open android             # o: npx cap open ios
```
Desde Android Studio / Xcode: iconos (base: `app/public/icon-512.png`), firma y publicación.

**QR que abren la app desde la cámara del sistema (opcional):**
1. Sirve en tu dominio `/.well-known/assetlinks.json` (Android) y `/.well-known/apple-app-site-association` (iOS). Tienes plantillas en `docs/well-known/`: completa la huella SHA-256 de tu certificado y tu Team ID.
2. En Xcode: *Signing & Capabilities → Associated Domains* → `applinks:<tu-dominio>`.
3. En tu dominio, la ruta `/s/<token>` puede mostrar una página que invite a instalar VYBE!.

Aunque no hagas esto, el lector QR integrado en la app funciona siempre, y el código impreso bajo el QR puede escribirse a mano.

## 5. Versión web (opcional)

`app/dist` también puede publicarse como web/PWA (mismo comportamiento, sin vibración ni notificaciones locales). Añade su URL a las *Redirect URLs* de Supabase.
