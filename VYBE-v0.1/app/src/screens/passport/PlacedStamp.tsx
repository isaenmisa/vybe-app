// Sello estampado en una página: arrastrar, pellizcar (escala + giro),
// asa de giro/escala, devolver a la bandeja. Bloquea el paso de página
// mientras se manipula.
import { useEffect, useRef, type CSSProperties } from 'react';
import type { Placement, Stamp } from '@vybe/shared';
import { StampArt } from '../../components/brand';
import { IconRotate } from '../../components/icons';

export const SCALE_MIN = 0.6;
export const SCALE_MAX = 1.7;
/** Ancho base del sello respecto al ancho de la página */
export const BASE_W = 0.44;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Props {
  stamp: Stamp;
  p: Placement;
  selected: boolean;
  stamping: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<Placement>, commit: boolean) => void;
  onReturn?: () => void;
}

export function PlacedStamp({ stamp, p, selected, stamping, onSelect, onChange }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const live = useRef(p); live.current = p;

  // impedir que los gestos sobre el sello pasen la página
  useEffect(() => {
    const node = el.current!;
    const stop = (e: Event) => e.stopPropagation();
    node.addEventListener('mousedown', stop);
    node.addEventListener('touchstart', stop, { passive: true });
    return () => { node.removeEventListener('mousedown', stop); node.removeEventListener('touchstart', stop); };
  }, []);

  // gestos con Pointer Events (1 dedo: mover · 2 dedos: escalar y girar)
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ p: Placement; cx: number; cy: number; dist: number; ang: number; pw: number; ph: number; moved: boolean } | null>(null);

  const pageRect = () => el.current!.closest('.page')!.getBoundingClientRect();
  const snapshot = () => {
    const pts = [...pointers.current.values()];
    const r = pageRect();
    const cx = pts.reduce((s, q) => s + q.x, 0) / pts.length, cy = pts.reduce((s, q) => s + q.y, 0) / pts.length;
    const dist = pts.length > 1 ? Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) : 0;
    const ang = pts.length > 1 ? Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) : 0;
    start.current = { p: { ...live.current }, cx, cy, dist, ang, pw: r.width, ph: r.height, moved: start.current?.moved ?? false };
  };

  function down(e: React.PointerEvent) {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!selected) onSelect();
    snapshot();
  }
  function move(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId) || !start.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = start.current; const pts = [...pointers.current.values()];
    const cx = pts.reduce((a, q) => a + q.x, 0) / pts.length, cy = pts.reduce((a, q) => a + q.y, 0) / pts.length;
    if (Math.abs(cx - s.cx) + Math.abs(cy - s.cy) > 3) s.moved = true;
    const patch: Partial<Placement> = {
      x: clamp(s.p.x + (cx - s.cx) / s.pw, 0.04, 0.96),
      y: clamp(s.p.y + (cy - s.cy) / s.ph, 0.04, 0.96),
    };
    if (pts.length > 1 && s.dist > 0) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      patch.scale = clamp(s.p.scale * (dist / s.dist), SCALE_MIN, SCALE_MAX);
      patch.rotation = normAngle(s.p.rotation + ((ang - s.ang) * 180) / Math.PI);
    }
    onChange(patch, false);
  }
  function up(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const moved = start.current?.moved;
    if (pointers.current.size) snapshot(); else { start.current = null; if (moved) onChange({}, true); }
  }

  // asa: girar y escalar desde la esquina
  const handle = useRef<{ cx: number; cy: number; d0: number; a0: number; p: Placement } | null>(null);
  function handleDown(e: React.PointerEvent) {
    e.stopPropagation(); e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const r = el.current!.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    handle.current = { cx, cy, d0: Math.hypot(e.clientX - cx, e.clientY - cy), a0: Math.atan2(e.clientY - cy, e.clientX - cx), p: { ...live.current } };
  }
  function handleMove(e: React.PointerEvent) {
    const h = handle.current; if (!h) return;
    e.stopPropagation();
    const d = Math.hypot(e.clientX - h.cx, e.clientY - h.cy), a = Math.atan2(e.clientY - h.cy, e.clientX - h.cx);
    onChange({ scale: clamp(h.p.scale * (d / h.d0), SCALE_MIN, SCALE_MAX), rotation: normAngle(h.p.rotation + ((a - h.a0) * 180) / Math.PI) }, false);
  }
  function handleUp(e: React.PointerEvent) { if (!handle.current) return; e.stopPropagation(); handle.current = null; onChange({}, true); }

  // teclado (accesibilidad): flechas mueven, +/- escalan, [ ] giran
  function key(e: React.KeyboardEvent) {
    const k = e.key; const P = live.current; let patch: Partial<Placement> | null = null;
    if (k === 'ArrowLeft') patch = { x: clamp(P.x - 0.02, 0.04, 0.96) };
    if (k === 'ArrowRight') patch = { x: clamp(P.x + 0.02, 0.04, 0.96) };
    if (k === 'ArrowUp') patch = { y: clamp(P.y - 0.02, 0.04, 0.96) };
    if (k === 'ArrowDown') patch = { y: clamp(P.y + 0.02, 0.04, 0.96) };
    if (k === '+' || k === '=') patch = { scale: clamp(P.scale + 0.08, SCALE_MIN, SCALE_MAX) };
    if (k === '-') patch = { scale: clamp(P.scale - 0.08, SCALE_MIN, SCALE_MAX) };
    if (k === '[') patch = { rotation: normAngle(P.rotation - 5) };
    if (k === ']') patch = { rotation: normAngle(P.rotation + 5) };
    if (patch) { e.preventDefault(); onChange(patch, true); }
  }

  const style: CSSProperties = {
    left: `${p.x * 100}%`, top: `${p.y * 100}%`,
    width: `${BASE_W * 100 * p.scale}%`, aspectRatio: '1',
    transform: `translate(-50%, -50%) rotate(${p.rotation}deg)`, zIndex: 10 + p.z,
  };

  return (
    <div ref={el} className={`pstamp ${selected ? 'is-selected' : ''} ${stamping ? 'is-stamping' : ''}`} style={style}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      tabIndex={0} role="button" aria-label={`Sello ${stamp.label}. Flechas para mover, más y menos para el tamaño, corchetes para girar.`} onKeyDown={key}
      onFocus={() => !selected && onSelect()} data-stamp={stamp.id}>
      <span className="pstamp__ink" aria-hidden="true" />
      <StampArt stamp={stamp} uid={`p-${stamp.id.slice(0, 8)}`} className="pstamp__art" />
      {selected && (
        <>
          <span className="pstamp__outline" aria-hidden="true" />
          <button className="pstamp__handle" aria-label="Girar y cambiar tamaño" onPointerDown={handleDown} onPointerMove={handleMove} onPointerUp={handleUp} onPointerCancel={handleUp}>
            <IconRotate />
          </button>
        </>
      )}
    </div>
  );
}

function normAngle(a: number) { let x = ((a + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return Math.round(x * 10) / 10; }
