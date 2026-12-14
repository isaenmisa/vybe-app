// Cartel tipográfico generado para eventos sin fotografía.
// Composición editorial: semitono, forma de la identidad y título en
// Archivo Black. Determinista: el mismo evento siempre produce el mismo cartel.
import { BLOBS, STAR } from './brand';
import { PALETTE, categoryColor } from './catalog';
import { hashString, prng } from './stamps';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Arte de cartel (sin texto de título: la tarjeta y la ficha ya lo muestran) */
export function posterSvg(e: { id: string; title: string; category_id: string; venue_name?: string | null }): string {
  const r = prng(hashString(e.id));
  const col = categoryColor(e.category_id);
  const { paper, ink, stone } = PALETTE;
  const uid = e.id.slice(0, 8);
  const variant = Math.floor(r() * 3);
  const initials = (e.venue_name || 'GRANADA').toUpperCase().slice(0, 30);
  const [, , bw] = BLOBS.viewBox.split(' ').map(Number);
  const [, , sw, sh] = STAR.viewBox.split(' ').map(Number);

  let art = '';
  if (variant === 0) {
    const cx = 120 + r() * 180, cy = 110 + r() * 80;
    art += `<circle cx="${cx}" cy="${cy}" r="${120 + r() * 40}" fill="${col}"/>`;
    art += `<circle cx="${cx}" cy="${cy}" r="${170 + r() * 30}" fill="url(#ht-${uid})" opacity=".55"/>`;
  } else if (variant === 1) {
    const k = 1.05 + r() * 0.3;
    art += `<g transform="translate(${-40 + r() * 60} ${-30 + r() * 40}) scale(${k * 400 / bw})"><path d="${BLOBS.d}" fill="${col}" fill-rule="evenodd"/></g>`;
  } else {
    for (let i = 0; i < 7; i++) art += `<rect x="${-20 + i * 66}" y="0" width="${26 + r() * 20}" height="300" fill="${i % 2 ? col : 'url(#ht-' + uid + ')'}" transform="skewX(-12)"/>`;
  }
  const starK = (90 + r() * 50) / Math.max(sw, sh);
  art += `<g transform="translate(${260 + r() * 80} ${40 + r() * 60}) rotate(${r() * 40}) scale(${starK})"><path d="${STAR.d}" fill="${ink}"/></g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice">
<defs><pattern id="ht-${uid}" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="2.1" fill="${ink}"/></pattern></defs>
<rect width="400" height="500" fill="${paper}"/>
${art}
<text x="22" y="40" font-family="'Silkscreen', monospace" font-size="13" fill="${stone}">${esc(initials)}</text>
</svg>`;
}
