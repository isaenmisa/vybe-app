// =====================================================================
// Generador de sellos de VYBE!
// Cada sello es un SVG con identidad propia: forma según colección,
// glifo cultural, nombre y fecha del evento, tinta del color de su
// categoría e imperfecciones de impresión (deformación, moteado y
// presión irregular) derivadas de una semilla estable.
// =====================================================================
import { STAR } from './brand';
import { COLLECTION_BY_ID, PALETTE, collectionColor, type CollectionId } from './catalog';
import { formatStampDate } from './dates';
import type { StampDesign, StampGlyph, StampShape } from './types';

export interface StampInput {
  id: string;
  collection_id: string;
  label: string;
  stamp_date: string;
  place_label?: string | null;
  design?: StampDesign | null;
}

export function prng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const SHAPES: Record<string, StampShape[]> = {
  musica: ['circle', 'oval'], cine: ['ticket'], arte: ['frame', 'oval'],
  naturaleza: ['hexagon', 'circle'], dj: ['record'], talleres: ['scallop', 'frame'],
};
const GLYPHS: Record<string, StampGlyph> = {
  musica: 'waves', cine: 'film', arte: 'brush', naturaleza: 'mountain', dj: 'vinyl', talleres: 'needle',
};

/** Resuelve el diseño final (forma, glifo, modo) a partir de la semilla y la colección */
export function resolveDesign(s: StampInput) {
  const seed = s.design?.seed ?? hashString(s.id);
  const r = prng(seed);
  const shapes = SHAPES[s.collection_id] ?? ['circle'];
  const shape = s.design?.shape ?? shapes[Math.floor(r() * shapes.length)];
  const glyph = s.design?.glyph ?? GLYPHS[s.collection_id] ?? 'star';
  const color = collectionColor(s.collection_id);
  // el amarillo ácido necesita sobreimpresión en negro para leerse sobre papel
  const mode = s.design?.mode ?? (color === '#FFE000' ? 'solid' : r() < 0.25 && shape !== 'record' ? 'solid' : 'line');
  return { seed, shape, glyph, color, mode, r };
}

/** Dimensiones relativas (ancho/alto) por forma, para maquetar en página */
export function stampAspect(shape: StampShape) {
  return shape === 'ticket' ? 1.45 : shape === 'frame' ? 0.88 : shape === 'oval' ? 1.3 : 1;
}

// ------------------------------------------------------------------ glifos (caja 100×100)
function glyphSvg(g: StampGlyph, ink: string, paper: string, r: () => number) {
  const sw = 'stroke-linecap="round" stroke-linejoin="round"';
  switch (g) {
    case 'waves': {
      const hs = [30, 52, 74, 92, 70, 48, 28].map((h) => h * (0.85 + r() * 0.3));
      return hs.map((h, i) => `<rect x="${8 + i * 13}" y="${50 - h / 2}" width="7" height="${h}" rx="3.5" fill="${ink}"/>`).join('');
    }
    case 'film':
      return `<rect x="10" y="18" width="80" height="64" rx="6" fill="none" stroke="${ink}" stroke-width="7"/>` +
        [0, 1, 2, 3, 4].map((i) => `<rect x="${18 + i * 15}" y="24" width="7" height="7" fill="${ink}"/><rect x="${18 + i * 15}" y="69" width="7" height="7" fill="${ink}"/>`).join('') +
        `<path d="M42 38 L62 50 L42 62 Z" fill="${ink}"/>`;
    case 'brush':
      return `<rect x="12" y="12" width="76" height="76" fill="none" stroke="${ink}" stroke-width="6"/>` +
        `<path d="M24 70 C34 40, 52 70, 62 42 S 78 30, 80 26" fill="none" stroke="${ink}" stroke-width="11" ${sw}/>`;
    case 'mountain':
      return `<circle cx="70" cy="28" r="11" fill="${ink}"/>` +
        `<path d="M6 84 L36 36 L52 60 L64 46 L94 84 Z" fill="${ink}"/>` +
        `<path d="M30 46 L36 36 L42 46" fill="none" stroke="${paper}" stroke-width="4" ${sw}/>`;
    case 'vinyl':
      return `<circle cx="46" cy="54" r="38" fill="${ink}"/>` +
        [30, 23, 16].map((rr) => `<circle cx="46" cy="54" r="${rr}" fill="none" stroke="${paper}" stroke-width="1.6"/>`).join('') +
        `<circle cx="46" cy="54" r="8" fill="${paper}"/><path d="M88 8 L78 52 L62 62" fill="none" stroke="${ink}" stroke-width="6" ${sw}/>`;
    case 'needle':
      return `<path d="M20 86 L76 14" stroke="${ink}" stroke-width="8" ${sw}/>` +
        `<ellipse cx="74" cy="18" rx="3" ry="7" transform="rotate(38 74 18)" fill="${paper}"/>` +
        `<path d="M74 22 C 96 40, 40 60, 70 84 S 92 92, 96 70" fill="none" stroke="${ink}" stroke-width="4" ${sw}/>`;
    default:
      return starAt(50, 50, 80, ink);
  }
}
function starAt(cx: number, cy: number, size: number, fill: string, rot = 0) {
  const [, , w, h] = STAR.viewBox.split(' ').map(Number);
  const k = size / Math.max(w, h);
  return `<path d="${STAR.d}" fill="${fill}" transform="translate(${cx} ${cy}) rotate(${rot}) scale(${k}) translate(${-w / 2} ${-h / 2})"/>`;
}
const glyphAt = (g: StampGlyph, x: number, y: number, size: number, ink: string, paper: string, r: () => number) =>
  `<g transform="translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})">${glyphSvg(g, ink, paper, r)}</g>`;

function scallopPath(cx: number, cy: number, R: number, bumps: number, amp: number) {
  let d = '';
  for (let i = 0; i <= 360; i += 2) {
    const a = (i * Math.PI) / 180; const rr = R + amp * Math.cos(a * bumps);
    d += `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
  }
  return d + 'Z';
}
function hexPath(cx: number, cy: number, R: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${i ? 'L' : 'M'}${(cx + R * Math.cos(a)).toFixed(1)} ${(cy + R * Math.sin(a)).toFixed(1)}`;
  }).join('') + 'Z';
}
function ticketPath() {
  // rectángulo con muescas semicirculares laterales
  return 'M14 40 H186 V88 A12 12 0 0 0 186 112 V160 H14 V112 A12 12 0 0 0 14 88 Z';
}
function splitLines(label: string, max: number) {
  const words = label.split(/\s+/); const lines: string[] = []; let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > 2) return [lines[0], (lines.slice(1).join(' ')).slice(0, max - 1) + '…'];
  return lines;
}

export interface StampSvgOptions {
  /** sufijo único para ids internos (varias copias en la misma página) */
  uid?: string;
  /** silueta discreta de un sello no conseguido */
  silhouette?: boolean;
}

/** Devuelve el SVG del sello (viewBox 0 0 200 200) */
export function stampSvg(s: StampInput, opt: StampSvgOptions = {}): string {
  const { seed, shape, glyph, color, mode, r } = resolveDesign(s);
  const uid = (opt.uid ?? s.id.slice(0, 8)).replace(/[^a-zA-Z0-9_-]/g, '');
  const paper = PALETTE.paper, carbon = PALETTE.ink;
  const ink = color;
  const label = esc((s.label || '').toUpperCase());
  const date = esc(formatStampDate(s.stamp_date));
  const place = esc((s.place_label || 'GRANADA').toUpperCase().slice(0, 34));
  const font = `font-family="'Archivo Black', 'Arial Black', sans-serif"`;
  const pix = `font-family="'Silkscreen', monospace"`;

  if (opt.silhouette) {
    const o = shapeOutline(shape);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" aria-hidden="true">` +
      `<path d="${o}" fill="none" stroke="${PALETTE.stone}" stroke-width="3" stroke-dasharray="6 7" opacity=".55"/>` +
      starAt(100, 100, 26, PALETTE.stone, r() * 40) + `</svg>`;
  }

  const angle = Math.floor(r() * 180);
  const pressure = 0.55 + r() * 0.25;
  const defs = `<defs>
<filter id="ink-${uid}" x="-8%" y="-8%" width="116%" height="116%">
<feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="${seed % 997}" result="warp"/>
<feDisplacementMap in="SourceGraphic" in2="warp" scale="3.4" xChannelSelector="R" yChannelSelector="G" result="wob"/>
<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="${(seed >> 3) % 997}" result="grain"/>
<feColorMatrix in="grain" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -4.2 0 0 0 3.05" result="speck"/>
<feComposite in="wob" in2="speck" operator="in"/>
</filter>
<linearGradient id="pr-${uid}" gradientTransform="rotate(${angle} .5 .5)"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="${pressure.toFixed(2)}"/></linearGradient>
<mask id="m-${uid}"><rect width="200" height="200" fill="url(#pr-${uid})"/></mask>
<path id="tp-${uid}" d="M 34 100 A 66 66 0 0 1 166 100"/>
<path id="bp-${uid}" d="M 40 104 A 60 60 0 0 0 160 104"/>
</defs>`;

  const fit = (len: number, base: number, room: number) => Math.min(base, room / Math.max(len * 0.68, 1));
  let body = '';
  const solid = mode === 'solid';
  const fg = solid ? (ink === '#FFE000' ? carbon : paper) : ink; // color de trazo interior
  const line = solid && ink === '#FFE000' ? carbon : ink;        // contorno exterior

  switch (shape) {
    case 'circle':
    case 'scallop':
    case 'oval': {
      const outer = shape === 'scallop' ? scallopPath(100, 100, 88, 18, 4) : shape === 'oval' ? 'M8 100 A92 72 0 1 0 192 100 A92 72 0 1 0 8 100 Z' : 'M8 100 A92 92 0 1 0 192 100 A92 92 0 1 0 8 100 Z';
      const ry = shape === 'oval' ? 60 : 78;
      body += solid ? `<path d="${outer}" fill="${ink}"/>` : `<path d="${outer}" fill="none" stroke="${ink}" stroke-width="6"/>`;
      body += `<ellipse cx="100" cy="100" rx="78" ry="${ry}" fill="none" stroke="${line}" stroke-width="2.2"/>`;
      if (shape === 'oval') {
        const lines = splitLines(label, 16);
        const fs = fit(Math.max(...lines.map((l) => l.length)), 19, 140);
        body += lines.map((l, i) => `<text x="100" y="${86 + i * (fs + 3) - (lines.length - 1) * 8}" text-anchor="middle" ${font} font-size="${fs.toFixed(1)}" fill="${fg}">${l}</text>`).join('');
        body += glyphAt(glyph, 100, 52, 26, fg, solid ? ink : paper, r);
        body += `<text x="100" y="134" text-anchor="middle" ${pix} font-size="11" fill="${fg}">${date}</text>`;
        body += `<text x="100" y="148" text-anchor="middle" ${pix} font-size="7" fill="${fg}">${place.slice(0, 26)}</text>`;
      } else {
        const fs = fit(label.length, 15, 190);
        body += `<text ${font} font-size="${fs.toFixed(1)}" fill="${fg}" letter-spacing=".5"><textPath href="#tp-${uid}" startOffset="50%" text-anchor="middle">${label.slice(0, 34)}</textPath></text>`;
        body += `<text ${pix} font-size="9" fill="${fg}" dy="8"><textPath href="#bp-${uid}" startOffset="50%" text-anchor="middle">${place.slice(0, 24)}</textPath></text>`;
        body += glyphAt(glyph, 100, 96, 50, fg, solid ? ink : paper, r);
        body += `<text x="100" y="140" text-anchor="middle" ${pix} font-size="11" fill="${fg}">${date}</text>`;
        body += starAt(30, 100, 12, fg, r() * 60) + starAt(170, 100, 12, fg, r() * 60);
      }
      break;
    }
    case 'record': {
      body += `<circle cx="100" cy="100" r="92" fill="${ink}"/>`;
      body += [84, 78, 72, 66].map((rr) => `<circle cx="100" cy="100" r="${rr}" fill="none" stroke="${paper}" stroke-width="${(0.8 + r()).toFixed(1)}" opacity=".85"/>`).join('');
      body += `<circle cx="100" cy="100" r="44" fill="${paper}"/><circle cx="100" cy="100" r="4" fill="${ink}"/>`;
      const fs = fit(label.length, 12, 150);
      body += `<text ${font} font-size="${fs.toFixed(1)}" fill="${paper}"><textPath href="#tp-${uid}" startOffset="50%" text-anchor="middle">${label.slice(0, 30)}</textPath></text>`;
      body += `<text x="100" y="92" text-anchor="middle" ${font} font-size="11" fill="${ink}">${s.collection_id === 'dj' ? 'DJ SET' : esc((COLLECTION_BY_ID[s.collection_id as CollectionId]?.short || 'VYBE!').toUpperCase())}</text>`;
      body += `<text x="100" y="116" text-anchor="middle" ${pix} font-size="9" fill="${ink}">${date}</text>`;
      body += starAt(100, 166, 16, paper, r() * 60);
      break;
    }
    case 'ticket': {
      body += solid ? `<path d="${ticketPath()}" fill="${ink}"/>` : `<path d="${ticketPath()}" fill="none" stroke="${ink}" stroke-width="5.5"/>`;
      body += `<path d="M24 50 H176 M24 150 H176" stroke="${fg}" stroke-width="2" stroke-dasharray="7 5"/>`;
      body += [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${28 + i * 19}" y="56" width="8" height="6" fill="${fg}"/><rect x="${28 + i * 19}" y="138" width="8" height="6" fill="${fg}"/>`).join('');
      const lines = splitLines(label, 14);
      const fs = fit(Math.max(...lines.map((l) => l.length)), 17, 112);
      body += lines.map((l, i) => `<text x="76" y="${92 + i * (fs + 2) - (lines.length - 1) * 6}" ${font} font-size="${fs.toFixed(1)}" fill="${fg}">${l}</text>`).join('');
      body += `<text x="76" y="126" ${pix} font-size="10" fill="${fg}">${date} · PASE</text>`;
      body += glyphAt(glyph, 46, 100, 40, fg, solid ? ink : paper, r);
      body += `<text x="170" y="100" ${pix} font-size="7" fill="${fg}" transform="rotate(90 170 100)" text-anchor="middle">Nº ${String(seed % 10000).padStart(4, '0')}</text>`;
      break;
    }
    case 'frame': {
      body += solid ? `<rect x="16" y="10" width="168" height="180" fill="${ink}"/>` : `<rect x="16" y="10" width="168" height="180" fill="none" stroke="${ink}" stroke-width="5.5"/>`;
      body += `<rect x="28" y="22" width="144" height="156" fill="none" stroke="${line}" stroke-width="2"/>`;
      body += [[28, 22], [160, 22], [28, 166], [160, 166]].map(([x, y]) => `<rect x="${x}" y="${y}" width="12" height="12" fill="${line}"/>`).join('');
      body += glyphAt(glyph, 100, 66, 54, fg, solid ? ink : paper, r);
      const lines = splitLines(label, 13);
      const fs = fit(Math.max(...lines.map((l) => l.length)), 16, 120);
      body += lines.map((l, i) => `<text x="100" y="${122 + i * (fs + 2)}" text-anchor="middle" ${font} font-size="${fs.toFixed(1)}" fill="${fg}">${l}</text>`).join('');
      body += `<text x="100" y="166" text-anchor="middle" ${pix} font-size="10" fill="${fg}">${date}</text>`;
      break;
    }
    case 'hexagon': {
      body += solid ? `<path d="${hexPath(100, 100, 94)}" fill="${ink}"/>` : `<path d="${hexPath(100, 100, 94)}" fill="none" stroke="${ink}" stroke-width="6"/>`;
      body += `<path d="${hexPath(100, 100, 82)}" fill="none" stroke="${line}" stroke-width="2" stroke-dasharray="2 5"/>`;
      body += glyphAt(glyph, 100, 64, 50, fg, solid ? ink : paper, r);
      const lines = splitLines(label, 13);
      const fs = fit(Math.max(...lines.map((l) => l.length)), 15, 116);
      body += lines.map((l, i) => `<text x="100" y="${112 + i * (fs + 2)}" text-anchor="middle" ${font} font-size="${fs.toFixed(1)}" fill="${fg}">${l}</text>`).join('');
      body += `<text x="100" y="150" text-anchor="middle" ${pix} font-size="10" fill="${fg}">${date}</text>`;
      body += starAt(100, 168, 11, fg, r() * 60);
      break;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img" aria-label="${label}">${defs}` +
    `<g filter="url(#ink-${uid})" mask="url(#m-${uid})">${body}</g></svg>`;
}

function shapeOutline(shape: StampShape) {
  switch (shape) {
    case 'ticket': return ticketPath();
    case 'frame': return 'M16 10 H184 V190 H16 Z';
    case 'hexagon': return hexPath(100, 100, 92);
    case 'scallop': return scallopPath(100, 100, 88, 18, 4);
    case 'oval': return 'M8 100 A92 72 0 1 0 192 100 A92 72 0 1 0 8 100 Z';
    default: return 'M8 100 A92 92 0 1 0 192 100 A92 92 0 1 0 8 100 Z';
  }
}
