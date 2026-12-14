// Recursos de identidad: logotipo (lobo), estrella, marca de agua de formas,
// ondas de sonido, código de barras. Proceden de los archivos originales.
import { useMemo, type CSSProperties } from 'react';
import { BLOBS, LOGO, STAR, hashString, posterSvg, prng, stampSvg, type StampInput } from '@vybe/shared';

type P = { className?: string; style?: CSSProperties; title?: string };

export function LogoMark({ className, style, title = 'VYBE!' }: P) {
  return (
    <svg viewBox={LOGO.viewBox} className={className} style={style} role="img" aria-label={title}>
      <path d={LOGO.d} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}
export function Star({ className, style }: P) {
  return <svg viewBox={STAR.viewBox} className={className} style={style} aria-hidden="true"><path d={STAR.d} fill="currentColor" /></svg>;
}
export function Blobs({ className, style }: P) {
  return <svg viewBox={BLOBS.viewBox} className={className} style={style} aria-hidden="true"><path d={BLOBS.d} fill="currentColor" fillRule="evenodd" /></svg>;
}

/** Logotipo de cabecera: lobo + VYBE! + ondas de sonido */
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="wordmark" aria-label="VYBE!">
      <LogoMark className="wordmark__wolf" title="" />
      <span className="wordmark__text" aria-hidden="true">VYBE!</span>
      {!compact && <SoundWaves />}
    </span>
  );
}
export function SoundWaves({ bars = 5 }: { bars?: number }) {
  return (
    <span className="waves" aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.13}s` }} />)}
    </span>
  );
}

/** Código de barras decorativo derivado del ID VYBE! (estilo Code 39 simplificado) */
export function Barcode({ value, className }: { value: string; className?: string }) {
  const bars = useMemo(() => {
    const r = prng(hashString(value));
    const out: { x: number; w: number }[] = []; let x = 0;
    for (let i = 0; i < 46; i++) { const w = 1 + Math.floor(r() * 3.2); if (i % 2 === 0) out.push({ x, w }); x += w + (i % 2 ? 0 : 1); }
    return { out, width: x };
  }, [value]);
  return (
    <svg className={className} viewBox={`0 0 ${bars.width} 40`} preserveAspectRatio="none" aria-hidden="true">
      {bars.out.map((b, i) => <rect key={i} x={b.x} y="0" width={b.w} height="40" fill="currentColor" />)}
    </svg>
  );
}

/** Sello (SVG con tinta). `silhouette` para huecos de sellos no conseguidos. */
export function StampArt({ stamp, uid, silhouette, className, style }: { stamp: StampInput & { image_url?: string | null }; uid?: string; silhouette?: boolean } & P) {
  const html = useMemo(() => (stamp.image_url && !silhouette ? null : stampSvg(stamp, { uid, silhouette })), [stamp, uid, silhouette]);
  if (!html) return <img src={stamp.image_url!} alt={stamp.label} className={className} style={{ ...style, objectFit: 'contain', mixBlendMode: 'multiply' }} draggable={false} />;
  return <div className={className} style={style} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Cartel: fotografía real si existe; si no, composición tipográfica generada */
export function Poster({ ev, className }: { ev: { id: string; title: string; category_id: string; venue_name?: string | null; cover_url?: string | null }; className?: string }) {
  const svg = useMemo(() => (ev.cover_url ? null : posterSvg(ev)), [ev]);
  if (ev.cover_url) return <img className={className} src={ev.cover_url} alt="" loading="lazy" draggable={false} />;
  return <div className={className} role="img" aria-label={`Cartel de ${ev.title}`} dangerouslySetInnerHTML={{ __html: svg! }} />;
}

export function Avatar({ url, name, size = 42, className }: { url?: string | null; name?: string; size?: number; className?: string }) {
  return (
    <span className={`avatar ${className ?? ''}`} style={{ width: size, height: size }}>
      {url ? <img src={url} alt={name ? `Foto de ${name}` : ''} draggable={false} /> : <LogoMark title="" />}
    </span>
  );
}
