// Libro con efecto real de paso de página (StPageFlip, modo HTML).
// Cada página es un elemento DOM estable en el que React pinta mediante
// portales; así el contenido sigue siendo interactivo y reactivo mientras
// la librería se encarga de la curvatura, las sombras y los gestos.
import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PageFlip } from 'page-flip';

export interface BookHandle {
  flipTo: (index: number) => void;
  next: () => void;
  prev: () => void;
  current: () => number;
}
export interface BookPage { key: string; hard?: boolean; className?: string; render: () => ReactNode }

interface Props {
  pages: BookPage[];
  onFlip: (index: number) => void;
  /** tamaño de una página (px) calculado por el contenedor */
  pageWidth: number;
  pageHeight: number;
}

export const Book = forwardRef<BookHandle, Props>(function Book({ pages, onFlip, pageWidth, pageHeight }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const flip = useRef<PageFlip | null>(null);
  const els = useRef(new Map<string, HTMLDivElement>());
  const [, force] = useState(0);
  const onFlipRef = useRef(onFlip); onFlipRef.current = onFlip;

  // elementos DOM estables por clave de página
  const elFor = (p: BookPage) => {
    let el = els.current.get(p.key);
    if (!el) {
      el = document.createElement('div');
      // solo se fijan en la creación: page-flip añade y gestiona sus propias clases (stf__item, --soft…)
      el.classList.add('page', ...(p.className ? p.className.split(' ') : []));
      el.dataset.pkey = p.key;
      if (p.hard) el.dataset.density = 'hard';
      els.current.set(p.key, el);
    }
    return el;
  };
  const ordered = pages.map(elFor);
  const signature = pages.map((p) => p.key).join('|');

  // Crear el libro. Se reconstruye si cambia el tamaño o la lista de páginas
  // (updateFromHtml de page-flip deja estados inconsistentes); se conserva
  // la página en la que estaba el lector por su clave, no por su posición.
  const keys = pages.map((p) => p.key);
  const keysRef = useRef(keys); keysRef.current = keys;
  const currentKey = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!host.current || pageWidth < 50) return;
    // PageFlip.destroy() elimina su contenedor: se crea uno nuevo en cada montaje
    const hostEl = document.createElement('div');
    hostEl.className = 'book__host';
    host.current.appendChild(hostEl);
    const startPage = Math.max(0, currentKey.current ? keysRef.current.indexOf(currentKey.current) : 0);
    const pf = new PageFlip(hostEl, {
      width: Math.round(pageWidth), height: Math.round(pageHeight), size: 'fixed',
      usePortrait: true, showCover: false, drawShadow: true, maxShadowOpacity: 0.55,
      flippingTime: 820, mobileScrollSupport: false, swipeDistance: 26,
      showPageCorners: false, disableFlipByClick: true, clickEventForward: true, startPage, autoSize: true,
    });
    pf.loadFromHTML(ordered);
    pf.on('flip', (e) => { const i = Number(e.data); currentKey.current = keysRef.current[i] ?? null; onFlipRef.current(i); });
    flip.current = pf;
    if (import.meta.env.DEV) (window as unknown as { __book: PageFlip }).__book = pf;
    currentKey.current = keysRef.current[startPage] ?? null;
    onFlipRef.current(startPage);
    force((n) => n + 1);
    return () => {
      try { pf.destroy(); } catch { /* ya destruido */ }
      flip.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageWidth, pageHeight, signature]);

  /** Los giros programáticos pasan por la misma comprobación que un toque; se habilitan solo durante la llamada */
  const programmatic = (fn: (pf: PageFlip) => void) => {
    const pf = flip.current; if (!pf) return;
    const st = pf.getSettings();
    st.disableFlipByClick = false;
    try { fn(pf); } finally { st.disableFlipByClick = true; }
  };

  /** Esperar a que termine un giro en curso antes de saltar (evita desincronizar el libro con toques rápidos) */
  const whenIdle = (fn: () => void, tries = 25) => {
    const pf = flip.current; if (!pf) return;
    if (pf.getState() === 'read' || tries <= 0) fn(); else setTimeout(() => whenIdle(fn, tries - 1), 60);
  };

  useImperativeHandle(ref, () => ({
    flipTo: (i) => whenIdle(() => {
      const pf = flip.current; if (!pf || i < 0) return;
      const cur = pf.getCurrentPageIndex();
      if (cur === i) return;
      if (Math.abs(cur - i) <= 2) programmatic((p) => p.flip(i)); else pf.turnToPage(i);
      currentKey.current = keysRef.current[i] ?? null;
      onFlipRef.current(i);
    }),
    next: () => programmatic((p) => p.flipNext()),
    prev: () => programmatic((p) => p.flipPrev()),
    current: () => flip.current?.getCurrentPageIndex() ?? 0,
  }));

  return (
    <div className="book" style={{ width: pageWidth, height: pageHeight }}>
      <div ref={host} className="book__mount" />
      {pages.map((p) => createPortal(<div className="page__inner">{p.render()}</div>, els.current.get(p.key)!, p.key))}
    </div>
  );
});
