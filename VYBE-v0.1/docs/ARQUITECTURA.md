# Arquitectura

## 1. Tecnologías elegidas y por qué

| Necesidad | Elección | Motivo |
|---|---|---|
| App iOS + Android | **React 19 + TypeScript + Vite**, empaquetada con **Capacitor 9** | Un único código para iOS, Android (y web como vista previa). El Pasaporte necesita una curvatura de página real, composición libre de sellos y tipografía editorial; la web lo resuelve con soluciones maduras (StPageFlip, Pointer Events, SVG con filtros de tinta). Capacitor da acceso nativo a cámara, ubicación, notificaciones, vibración y almacenamiento seguro. Además, toda la app se puede probar de forma automática en un navegador móvil. |
| Backend | **Supabase** (PostgreSQL + Auth + Storage + API REST) | Base de datos relacional real (las relaciones entre usuarios, sellos, colocaciones y validaciones lo piden), seguridad por filas (RLS) declarada en SQL, autenticación con correo o teléfono y contraseña, almacenamiento de imágenes, y funciones de servidor en SQL para la lógica crítica (validación QR). Escala y se mantiene sin servidores propios. Frente a Firebase: SQL, claves foráneas y restricciones de unicidad que impiden sellos duplicados por diseño. |
| Mapa | **MapLibre GL** + teselas vectoriales **OpenFreeMap** (estilo Positron) | Servicio cartográfico real y libre, sin clave ni coste. El proveedor se cambia con `VITE_MAP_STYLE_URL` (p. ej. MapTiler). |
| Búsqueda de calles y barrios | **Nominatim (OpenStreetMap)**, limitado a Granada | Sin clave. Para mucho tráfico, sustituir por MapTiler Geocoding o Photon (`VITE_GEOCODER_URL`). |
| Paso de página | **StPageFlip** (`page-flip`) en modo HTML | Curvatura y sombras reales, gestos táctiles; el contenido de cada página sigue siendo React (portales). |
| Lector QR | **qr-scanner** (cámara vía WebView) + código manual | Funciona en iOS y Android dentro de Capacitor; el código manual cubre cámaras dañadas o sin permiso. |
| Tipografías | Archivo Black + **Silkscreen** (licencia OFL, empaquetadas en la app) | Pixeart no está publicada; Silkscreen fue la alternativa elegida. Se cambia en un único punto (`--font-pixel`). |

## 2. Estructura

```
                 ┌──────────────── app/ (Capacitor: iOS · Android) ─────────────────┐
                 │  Inicio (calendario, categorías, tarjetas) · Mapa · Pasaporte      │
                 │  Buscador · Ficha · Lector QR · Perfil                             │
                 └──────────────┬──────────────────────────────────┬────────────────┘
                                │ supabase-js (JWT del usuario)    │ teselas / geocodificador
                 ┌──────────────▼──────────────┐          ┌────────▼─────────┐
 admin/ (web) ──►│ Supabase                     │          │ OpenFreeMap /    │
                 │  Auth · REST · Storage       │          │ Nominatim        │
                 │  PostgreSQL + RLS + RPC      │          └──────────────────┘
                 └──────────────────────────────┘
```

- **Navegación**: barra inferior fija (Inicio · Mapa · Pasaporte). Las tres secciones se mantienen montadas, así cada una conserva su estado (día y filtro, posición del mapa, página del libro). Buscador, ficha y lector QR se abren como capas superpuestas con su propia URL (`/buscar`, `/evento/:id`, `/escanear`).
- **Separación de lógica**: `app/src/lib/api.ts` es la única capa de datos; `state/session.tsx` gestiona sesión, perfil, favoritos y sellos; los componentes de pantalla solo pintan e interactúan.
- **Código compartido** (`shared/`): colores de categoría, colecciones, fechas en hora de Granada, generador de sellos y carteles. La app y el panel usan exactamente el mismo dibujo de sello.

## 3. Modelo de datos

```
cities 1─* venues 1─* events *─1 categories
                      events 1─1 stamps *─1 collections *─1 categories
                      events 1─1 event_qr_codes        (solo administración)
                      events 1─* event_images
auth.users 1─1 profiles 1─* favorites *─1 events
               profiles 1─* validations *─1 events
               profiles 1─* user_stamps *─1 stamps      PK (usuario, sello) → sin duplicados
               user_stamps 1─0..1 passport_placements   (página, x, y, tamaño, giro, z)
               profiles 1─* passport_pages              (nº de páginas por colección)
admins (usuarios con permisos de administración)
```

| Entidad pedida | Tabla | Notas |
|---|---|---|
| Usuarios | `auth.users` + `profiles` | Correo/teléfono y contraseña (hash bcrypt) los gestiona Supabase Auth; `profiles` guarda el ID VYBE! (`VYB-XXXX-XXXX`), nombre, foto, fecha de alta, procedencia y preferencias. |
| Eventos | `events` (+ `event_images`) | Fecha/hora con zona horaria, estado (`draft`, `published`, `cancelled`, `archived`), destacado, ventana y radio de validación. Las coordenadas viven en `venues`; un evento solo las lleva si no tiene espacio (rutas). |
| Sellos | `stamps` | Uno por evento (se crea automáticamente). Colección, diseño (forma, glifo, tinta, semilla) o arte propio, texto y fecha impresos. |
| Sellos de usuarios | `user_stamps` | Fecha de obtención, validación que lo concedió y estado de estampación (`placed`). |
| Composición del Pasaporte | `passport_placements` + `passport_pages` | Página, posición (0–1 relativa al papel), tamaño (0,55–1,8), giro, orden. |
| Favoritos | `favorites` | Usuario, evento, fecha. |
| Validaciones | `validations` | Usuario, evento, código usado, fecha, resultado, distancia (y posición redondeada a ~100 m si el usuario la compartió). |

Decisiones para no duplicar ni perder información:
- Un evento con sellos concedidos **no se puede borrar**: se archiva (restricción de clave foránea). Los sellos conservan el texto y la fecha impresos aunque el evento cambie después.
- Retirar un sello de una página borra solo su colocación; el sello sigue en `user_stamps` y vuelve a la bandeja.
- La colección de una colocación la impone el servidor (disparador), no el cliente.

## 4. Seguridad

- **RLS en todas las tablas.** Cada usuario solo lee y modifica sus datos y su Pasaporte. Los perfiles no son públicos (VYBE! no es una red social).
- **Privilegios por columna**: el cliente solo puede editar nombre, foto, procedencia y preferencias; nunca su ID VYBE! ni su fecha de alta.
- **Sellos concedidos solo desde el servidor**: el cliente no tiene permiso de escritura en `user_stamps`. `redeem_stamp()` (SECURITY DEFINER) comprueba en este orden:
  1. sesión iniciada,
  2. límite de intentos fallidos (12 en 10 minutos),
  3. que el código existe y a qué evento pertenece,
  4. que el usuario no tiene ya el sello,
  5. que el evento está publicado,
  6. que la validación está dentro de su ventana temporal,
  7. la proximidad (si el usuario comparte su posición, o si el evento la exige).

  Registra el intento y concede el sello en la misma transacción.
- **Códigos QR**: token aleatorio de 22 caracteres por evento, legible solo por administración; se puede regenerar (invalida el anterior). Un QR estático puede compartirse: la ventana temporal y la proximidad son medidas complementarias, no una garantía absoluta.
- **Administración**: permisos independientes (`admins`) comprobados en el servidor (`is_admin()`), no en la interfaz. Los organizadores no tienen cuentas.
- **Almacenamiento**: `avatars/<uid>/…` solo lo escribe su dueño; `event-media` y `stamp-art` solo administración. Tipos y tamaños limitados.
- **Ubicación**: solo se pide tras una acción explícita (Cerca de mí, eventos que la exigen, procedencia). Los eventos cercanos se calculan en el dispositivo, sin enviar la posición al servidor.

## 5. Sistema de diseño

- **Color base**: `#FBF6F3` papel · `#191919` tinta · `#8C8582` piedra (y mezclas de estos tres).
- **Colores de categoría**, fijos y solo para representar categorías (calendario, chips, etiquetas, mapa, sellos): Música `#245BFF`, Arte `#FFE000`, Naturaleza `#39E75F`, Talleres `#FF6900`, Cine `#FF2DAA`. «Destacados» no tiene color propio. La flecha decorativa naranja de continuidad usa `#FF6900`, tal como pedía el encargo.
- **Tipografía**: Archivo Black para titulares, cifras del calendario y cabeceras; Silkscreen para texto funcional, en mayúsculas espaciadas y a tamaños de 10, 12, 14 y 16 px.
- **Identidad gráfica**: lobo (logotipo definitivo), estrella, formas orgánicas y semitono, todos vectorizados desde los originales (`assets/brand`). La iconografía es propia, con el trazo del logotipo; no se usa ninguna librería de iconos.
- **Movimiento**: curvas `--ease` / `--ease-out`, duraciones de 160/280/460 ms y `prefers-reduced-motion` respetado.
- **Tokens**: `app/src/styles/tokens.css`. El panel replica la misma paleta y tipografía en formato de escritorio.
