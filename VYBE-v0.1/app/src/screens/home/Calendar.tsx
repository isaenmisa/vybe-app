// Calendario desplegable.
// · Compacto: semana actual (lunes–domingo).
// · Desplegado: vista mensual editorial (referencia «CALENDARIO»).
// Gestos: deslizar hacia abajo despliega, hacia arriba pliega,
// lateralmente cambia de semana / mes. Indicadores de color por categoría.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import {
  CATEGORIES, MONTHS_SHORT, WEEKDAYS_SHORT, addDays, addMonths, categoryColor, dayToDate, formatDayLong,
  monthGrid, startOfMonth, startOfWeek, todayLocal,
} from '@vybe/shared';
import { IconBack, IconArrowDown } from '../../components/icons';
import { Star } from '../../components/brand';

export type Markers = Map<string, { categories: string[]; featured: boolean }>;

interface Props {
  selected: string;
  onSelect: (day: string) => void;
  markers: Markers;
  /** rango visible para pedir los indicadores */
  onRange: (from: string, to: string) => void;
}

export function Calendar({ selected, onSelect, markers, onRange }: Props) {
  const today = todayLocal();
  const [expanded, setExpanded] = useState(false);
  const [weekStart, setWeekStart] = useState(() => startOfWeek(selected));
  const [month, setMonth] = useState(() => startOfMonth(selected));
  const [slide, setSlide] = useState<'' | 'next' | 'prev'>('');

  // mantener la semana / mes visibles alineados con el día elegido
  useEffect(() => { setWeekStart(startOfWeek(selected)); setMonth(startOfMonth(selected)); }, [selected]);

  // rango visible (semana o rejilla mensual) → indicadores
  useEffect(() => {
    if (expanded) { const g = monthGrid(month).flat().filter(Boolean) as string[]; onRange(g[0], g[g.length - 1]); }
    else onRange(weekStart, addDays(weekStart, 6));
  }, [expanded, weekStart, month, onRange]);

  // altura animada entre estados
  const compactRef = useRef<HTMLDivElement>(null);
  const monthRef = useRef<HTMLDivElement>(null);
  const [h, setH] = useState<number | undefined>(undefined);
  useLayoutEffect(() => {
    const el = expanded ? monthRef.current : compactRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el); setH(el.offsetHeight);
    return () => ro.disconnect();
  }, [expanded]);

  const shift = (dir: 1 | -1) => {
    setSlide(dir > 0 ? 'next' : 'prev');
    if (expanded) setMonth((m) => addMonths(m, dir)); else setWeekStart((w) => addDays(w, 7 * dir));
    setTimeout(() => setSlide(''), 320);
  };

  // gestos
  const g = useRef<{ x: number; y: number; id: number; done: boolean } | null>(null);
  const down = (e: RPointerEvent) => { g.current = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false }; };
  const move = (e: RPointerEvent) => {
    const s = g.current; if (!s || s.done || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dy) > 36 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      s.done = true;
      if (dy > 0 && !expanded) setExpanded(true);
      if (dy < 0 && expanded) setExpanded(false);
    } else if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      s.done = true; shift(dx < 0 ? 1 : -1);
    }
  };
  const up = () => { g.current = null; };

  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const grid = useMemo(() => monthGrid(month), [month]);
  const monthDate = dayToDate(month);
  const weekMonth = dayToDate(addDays(weekStart, 3));

  const select = (d: string) => { onSelect(d); };

  return (
    <section className={`cal ${expanded ? 'is-expanded' : ''}`} aria-label="Calendario"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="cal__viewport" style={{ height: h }}>
        {/* ------------------------------------------------ compacto */}
        <div ref={compactRef} className="cal__compact" aria-hidden={expanded} inert={expanded}>
          <div className="cal__bar">
            <span className="cal__month t-display">{MONTHS_SHORT[weekMonth.getUTCMonth()]} <span>’{String(weekMonth.getUTCFullYear()).slice(2)}</span></span>
            <span className="cal__nav">
              {!week.includes(today) && <button className="chip chip--mini" onClick={() => select(today)}>Hoy</button>}
              <button className="icon-btn icon-btn--bare" aria-label="Semana anterior" onClick={() => shift(-1)}><IconBack /></button>
              <button className="icon-btn icon-btn--bare flip-x" aria-label="Semana siguiente" onClick={() => shift(1)}><IconBack /></button>
            </span>
          </div>
          <div className={`cal__week slide-${slide}`} role="grid">
            {week.map((d, i) => (
              <DayCell key={d} day={d} weekday={WEEKDAYS_SHORT[i]} selected={d === selected} today={d === today}
                cats={markers.get(d)?.categories ?? []} onSelect={select} />
            ))}
          </div>
        </div>

        {/* ------------------------------------------------ desplegado */}
        <div ref={monthRef} className="cal__month-view" aria-hidden={!expanded} inert={!expanded}>
          <div className="calm__top t-display">
            <span>{String(monthDate.getUTCMonth() + 1).padStart(2, '0')}</span>
            <span className="calm__nav">
              <button className="icon-btn icon-btn--bare" aria-label="Mes anterior" onClick={() => shift(-1)}><IconBack /></button>
              <button className="icon-btn icon-btn--bare flip-x" aria-label="Mes siguiente" onClick={() => shift(1)}><IconBack /></button>
            </span>
            <span>’{String(monthDate.getUTCFullYear()).slice(2)}</span>
          </div>
          <hr className="rule" />
          <h2 className={`calm__name slide-${slide}`}>{MONTHS_SHORT[monthDate.getUTCMonth()]}</h2>
          <div className="calm__grid" role="grid">
            {WEEKDAYS_SHORT.map((w) => <span key={w} className="calm__wd t-display">{w}</span>)}
            {grid.flat().map((d, i) => d
              ? <DayCell key={d} day={d} selected={d === selected} today={d === today} cats={markers.get(d)?.categories ?? []} onSelect={(x) => { select(x); }} big />
              : <span key={`x${i}`} />)}
          </div>
          <ul className="legend" aria-label="Leyenda de categorías">
            {CATEGORIES.map((c) => <li key={c.id}><i className="dot" style={{ background: c.color }} />{c.name}</li>)}
          </ul>
        </div>
      </div>

      <button className="cal__handle" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}
        aria-label={expanded ? 'Plegar calendario' : 'Desplegar calendario mensual'}>
        <span className="cal__pill" />
        <IconArrowDown className={`cal__chev ${expanded ? 'up' : ''}`} />
      </button>
      <p className="sr-only" aria-live="polite">Día seleccionado: {formatDayLong(selected)}</p>
    </section>
  );
}

function DayCell({ day, weekday, selected, today, cats, onSelect, big }: {
  day: string; weekday?: string; selected: boolean; today: boolean; cats: string[]; onSelect: (d: string) => void; big?: boolean;
}) {
  const n = dayToDate(day).getUTCDate();
  // un disco grande tras el número (primera categoría) y satélites para el resto
  const [main, ...rest] = cats;
  return (
    <button role="gridcell" className={`day ${big ? 'day--big' : ''}`} aria-selected={selected} data-day={day}
      aria-label={`${formatDayLong(day)}${cats.length ? `, eventos de ${cats.map((c) => CATEGORIES.find((x) => x.id === c)?.name).join(', ')}` : ', sin eventos'}`}
      onClick={() => onSelect(day)}>
      {weekday && <span className="day__wd">{weekday}</span>}
      <span className="day__num">
        {main && <i className="day__disc" style={{ background: categoryColor(main) }} />}
        {rest.length > 0 && (
          <span className="day__sats" aria-hidden="true">
            {rest.slice(0, 3).map((c) => <i key={c} style={{ background: categoryColor(c) }} />)}
          </span>
        )}
        <b>{n}</b>
        {today && <Star className="day__today" />}
      </span>
    </button>
  );
}
