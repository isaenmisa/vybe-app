# Estado real de las funcionalidades (v0.1)

Leyenda:
- ✅ **Implementado y verificado automáticamente** (68 pruebas de base de datos + 13 recorridos E2E en navegador móvil).
- 🟡 **Implementado, pendiente de verificar en un dispositivo real o con un servicio externo** (motivo indicado).
- ⏳ **Pendiente**, con su motivo.

## Registro e inicio de sesión
| Funcionalidad | Estado |
|---|---|
| Registro con correo + contraseña + foto de perfil, validación de formularios | ✅ |
| Inicio y cierre de sesión, sesión recordada al reabrir | ✅ (en nativo, la sesión se guarda en el almacenamiento seguro de Capacitor 🟡) |
| Recuperar contraseña por correo (enlace → nueva contraseña) | ✅ con el servidor local · 🟡 en Supabase real: requiere configurar URLs de redirección y SMTP |
| Registro y recuperación por teléfono (código SMS) | 🟡 código implementado; necesita un proveedor SMS en Supabase (credencial externa) |
| Confirmación de correo obligatoria (si se activa en Supabase) | 🟡 la app la gestiona (aviso «Revisa tu correo» y la foto se sube al primer acceso) |
| Eliminar la cuenta desde la app (exigido por App Store / Google Play) | ✅ |

## Inicio, calendario, categorías y eventos
| Funcionalidad | Estado |
|---|---|
| Cabecera: buscador · logotipo con ondas · foto de perfil | ✅ |
| Calendario compacto (semana) y mensual, gesto hacia abajo/arriba, cambio de semana/mes lateral | ✅ (gestos verificados con eventos simulados; 🟡 sensación táctil en dispositivo) |
| Indicadores circulares con los colores oficiales; varias categorías por día; leyenda | ✅ Un evento marca su día de inicio; los de hasta 3 días marcan todos. Las exposiciones largas no colorean cada día (sí aparecen en el listado de cada día abierto) para no saturar el calendario. |
| Barra de categorías desplazable con Destacados | ✅ |
| Tarjetas editoriales (fecha en columna, cartel redondeado, categoría vertical, guardar) | ✅ |
| Cartel generado cuando el evento no tiene imagen | ✅ |
| Ficha completa (fechas, lugar, precio, entradas, galería, cómo llegar, ver en mapa, sello del evento) | ✅ |
| Flecha naranja decorativa de continuidad (no es un botón; acompaña a «Siguiente día con eventos») | ✅ |
| Buscador por nombre, categoría, fecha, barrio/dirección y espacio (sin tildes, tolerante a erratas) | ✅ |
| Favoritos persistentes y lista «Guardados» | ✅ |

## Mapa
| Funcionalidad | Estado |
|---|---|
| Mapa real (MapLibre + OpenFreeMap), zoom y desplazamiento, inicio en Granada | 🟡 las teselas no se pudieron cargar en el entorno de pruebas (red restringida); se verificaron el mapa, los marcadores y el modo «sin conexión» |
| Marcadores desde la misma BD, agrupación de marcadores cercanos, tarjeta informativa → ficha | ✅ |
| Filtros por categoría y por periodo (hoy / 7 / 30 días) | ✅ |
| Búsqueda de espacios y eventos (BD) | ✅ · calles y barrios con Nominatim 🟡 (no accesible desde el entorno de pruebas) |
| «Cerca de mí» con permiso de ubicación (cálculo en el dispositivo) | ✅ en navegador · 🟡 diálogo de permiso nativo |

## Pasaporte y sellos
| Funcionalidad | Estado |
|---|---|
| Documento de identidad: foto, ID VYBE!, nombre, fecha de alta, procedencia, contador, código de barras, MRZ | ✅ |
| Libro con paso de página real (curvatura y sombras), adelante/atrás, colecciones por pestañas | ✅ (🟡 fluidez en dispositivos de gama baja) |
| 6 colecciones; portadilla con historial y siluetas discretas «por descubrir» (sin totales ni rankings) | ✅ |
| Sellos generados con identidad propia por colección (forma, glifo, tinta, imperfecciones, fecha y nombre) | ✅ · arte propio subido desde el panel ✅ |
| Bandeja de sellos por estampar; arrastrar a la página; alternativa «Estampar aquí» sin arrastre | ✅ |
| Colocación libre: mover, girar y escalar (asa, pellizco con dos dedos, teclado, barra de herramientas) | ✅ (pellizco con dos dedos 🟡: los dedos reales no se pueden simular con fiabilidad) |
| Animación de estampación (elevado → presión → impacto → tinta → integrado) + vibración | ✅ animación · 🟡 vibración (nativa) |
| Guardado automático de posición, tamaño, giro, página y colección; sincronización entre dispositivos | ✅ |
| Añadir/quitar páginas; devolver sellos a la bandeja sin perderlos | ✅ |
| Historial de sellos | ✅ |

## Validación de asistencia
| Funcionalidad | Estado |
|---|---|
| Validación en servidor: código, evento publicado, ventana temporal, sin duplicados, proximidad opcional/obligatoria, límite de intentos | ✅ |
| Lector QR con la cámara | 🟡 implementado con `qr-scanner`; requiere cámara real (en las pruebas se usa el código manual, que pasa por la misma validación) |
| QR abierto desde la cámara del sistema (enlace `https://dominio/s/token`) | 🟡 requiere dominio y ficheros `.well-known` (plantillas incluidas) |

## Administración
| Funcionalidad | Estado |
|---|---|
| Acceso restringido (solo `admins`, comprobado en servidor) | ✅ |
| Crear / editar / eliminar (o archivar) eventos, fechas en hora de Granada, espacios y coordenadas | ✅ |
| Cartel y fotografías (Storage) | ✅ |
| Diseño del sello por evento, con vista previa | ✅ |
| QR único por evento, descarga de cartel A5 imprimible, regeneración | ✅ |
| Estadísticas de asistencia | ✅ |
| Usuarios: búsqueda, sellos, concesión manual registrada, retirada, permisos de administración | ✅ |
| Purga de eventos de demostración | ✅ |

## Notificaciones
| Funcionalidad | Estado |
|---|---|
| Confirmación al conseguir un sello (animación completa o aviso discreto, configurable) | ✅ |
| Recordatorio local de eventos guardados (1 h / 2 h / día antes, configurable) | 🟡 solo en la app instalada (notificaciones locales nativas) |
| Notificaciones push remotas | ⏳ no incluidas en v1 para mantenerlas no intrusivas; requerirían Firebase Cloud Messaging / APNs |

## Apps nativas
| Funcionalidad | Estado |
|---|---|
| Proyecto Capacitor configurado (`es.vybe.app`) | ✅ |
| Generación de `android/` e `ios/` | ⏳ no se pudieron generar aquí: el CLI de Capacitor 9 exige Node 24 y el entorno tenía Node 22. Pasos en `docs/DESPLIEGUE.md` §4 |
| Permisos y enlaces profundos nativos | ✅ script `npm run native:config` (probado sobre las plantillas oficiales de Capacitor) |
| Pruebas en iPhone / Android reales | ⏳ necesitan los proyectos nativos y dispositivos |

## Identidad visual: decisiones que conviene confirmar
- **Tipografía funcional**: Silkscreen en lugar de Pixeart (no está publicada), según tu elección. Se cambia en un único punto.
- **Logotipo**: el lobo (`logo_definitivo.png`) vectorizado fielmente. En la cabecera aparece junto a «VYBE!» compuesto en Archivo Black y unas ondas de sonido animadas. Si el logotipo debe ir sin texto, basta con un cambio en `Wordmark`.
- **Pantalla principal**: la imagen de referencia de su composición no llegó; se siguió la descripción escrita del encargo.
- **Flecha naranja**: usa `#FF6900`, que también es el color de Talleres; ten en cuenta esa coincidencia.

## Otros pendientes
| Pendiente | Motivo |
|---|---|
| Selector de ciudad en la interfaz | El esquema ya es multiciudad (`cities`, `city_id`); la v1 está centrada en Granada como pedía el encargo. |
| Eventos de demostración → programación real | La carga del catálogo es tarea de administración (panel listo). Las coordenadas de los espacios de la semilla son aproximadas. |
| Proyecto Supabase en la nube conectado | Requiere tu cuenta y credenciales; las migraciones se probaron en PostgreSQL 16 con un entorno compatible con Supabase, no contra un proyecto real. |
