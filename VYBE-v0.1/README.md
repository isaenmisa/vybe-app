# VYBE!

**Calendario cultural interactivo de Granada.** Descubre qué pasa en la ciudad, guarda planes, explóralos en el mapa y, cuando asistes, consigue un sello que estampas tú mismo en tu **Pasaporte VYBE!**, un libro que se hojea con el dedo.

Este repositorio contiene la primera versión completa:

| Carpeta | Qué es |
|---|---|
| `app/` | App móvil (React + TypeScript + **Capacitor** → iOS y Android). |
| `admin/` | Panel privado de administración (web): eventos, espacios, sellos, QR, asistencia, usuarios. |
| `shared/` | Código común: catálogo de categorías y colores, fechas, generador de sellos y carteles, recursos de marca. |
| `supabase/` | Backend: migraciones SQL (tablas, relaciones, RLS, funciones de servidor, almacenamiento), semilla de demostración y pruebas. |
| `dev/` | Herramientas locales: base de datos de pruebas y servidor compatible con Supabase **solo para pruebas automáticas**. |
| `assets/brand/` | Logotipo y marcas de agua originales y sus versiones vectorizadas. |
| `docs/` | Arquitectura, despliegue, desarrollo y **estado real de cada funcionalidad**. |

## Empezar

1. **Backend**: crea un proyecto en Supabase y aplica las migraciones → [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md#1-supabase).
2. **App** (`app/.env.local` a partir de `app/.env.example`):
   ```bash
   npm install
   npm run dev:app          # http://localhost:5173 (vista móvil en el navegador)
   ```
3. **Panel** (`admin/.env.local` a partir de `admin/.env.example`):
   ```bash
   npm run dev:admin        # http://localhost:5174
   ```
4. **iOS / Android**: [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md#4-apps-nativas-ios-y-android).

Para trabajar en local sin crear un proyecto en la nube, y para ejecutar las pruebas, consulta [docs/DESARROLLO.md](docs/DESARROLLO.md).

## Pruebas

```bash
npm run test:db     # 68 pruebas de base de datos: RLS, validación QR, Pasaporte, búsqueda, administración
npm run test:e2e    # 13 recorridos completos en un navegador móvil (gestos simulados)
```

## Documentación

- [Arquitectura y decisiones técnicas](docs/ARQUITECTURA.md)
- [Despliegue y servicios externos](docs/DESPLIEGUE.md)
- [Desarrollo local y pruebas](docs/DESARROLLO.md)
- [Estado real de las funcionalidades](docs/ESTADO.md)
