// Paleta y catálogo fijos de VYBE!
// La correspondencia categoría ↔ color es fija y se usa idéntica en
// calendario, filtros, etiquetas, mapa y sellos.

export const PALETTE = {
  paper: '#FBF6F3', // blanco cálido
  ink: '#191919',   // negro carbón
  stone: '#8C8582', // gris piedra
} as const;

export type CategoryId = 'musica' | 'arte' | 'naturaleza' | 'talleres' | 'cine';
export type CollectionId = 'musica' | 'cine' | 'arte' | 'naturaleza' | 'dj' | 'talleres';

export const CATEGORIES: { id: CategoryId; name: string; color: string }[] = [
  { id: 'musica', name: 'Música', color: '#245BFF' },
  { id: 'arte', name: 'Arte', color: '#FFE000' },
  { id: 'naturaleza', name: 'Naturaleza', color: '#39E75F' },
  { id: 'talleres', name: 'Talleres', color: '#FF6900' },
  { id: 'cine', name: 'Cine', color: '#FF2DAA' },
];
export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, (typeof CATEGORIES)[number]>;
export const categoryColor = (id?: string | null) => (id && CATEGORY_BY_ID[id as CategoryId]?.color) || PALETTE.stone;

/** Orden de la barra de la pantalla principal. «Destacados» es un filtro, no una categoría. */
export const HOME_FILTERS: { id: 'destacados' | CategoryId; name: string }[] = [
  { id: 'destacados', name: 'Destacados' },
  ...CATEGORIES.map((c) => ({ id: c.id, name: c.name })),
];

export const COLLECTIONS: { id: CollectionId; name: string; short: string; category: CategoryId }[] = [
  { id: 'musica', name: 'Música y conciertos', short: 'Música', category: 'musica' },
  { id: 'cine', name: 'Cine', short: 'Cine', category: 'cine' },
  { id: 'arte', name: 'Arte y exposiciones', short: 'Arte', category: 'arte' },
  { id: 'naturaleza', name: 'Rutas y naturaleza', short: 'Rutas', category: 'naturaleza' },
  { id: 'dj', name: 'Sesiones DJ', short: 'DJ', category: 'musica' },
  { id: 'talleres', name: 'Talleres', short: 'Talleres', category: 'talleres' },
];
export const COLLECTION_BY_ID = Object.fromEntries(COLLECTIONS.map((c) => [c.id, c])) as Record<CollectionId, (typeof COLLECTIONS)[number]>;
export const collectionColor = (id: string) => categoryColor(COLLECTION_BY_ID[id as CollectionId]?.category);
