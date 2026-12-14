// Buscador: nombre, categoría, fecha, localización y espacio cultural (búsqueda en servidor)
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATEGORIES, addDays, categoryColor, formatDayLong, localDay, localTime, todayLocal, weekdayIndex, type EventFeed } from '@vybe/shared';
import { Poster, Star } from '../components/brand';
import { IconBack, IconClose, IconSearch } from '../components/icons';
import * as api from '../lib/api';
import { humanError } from '../lib/supabase';

type When = 'all' | 'today' | 'tomorrow' | 'weekend' | 'week' | 'date';

function range(when: When, date: string): { from: string | null; to: string | null } {
  const t = todayLocal();
  switch (when) {
    case 'today': return { from: t, to: addDays(t, 1) };
    case 'tomorrow': return { from: addDays(t, 1), to: addDays(t, 2) };
    case 'weekend': { const wd = weekdayIndex(t); const sat = wd >= 5 ? t : addDays(t, 5 - wd); return { from: wd === 6 ? t : sat, to: addDays(sat, 2) }; }
    case 'week': return { from: t, to: addDays(t, 7) };
    case 'date': return date ? { from: date, to: addDays(date, 1) } : { from: null, to: null };
    default: return { from: null, to: null };
  }
}

export function Search({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [when, setWhen] = useState<When>('all');
  const [date, setDate] = useState('');
  const [res, setRes] = useState<EventFeed[] | null>(null);
  const [err, setErr] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 250); }, []);
  useEffect(() => {
    const id = ++seq.current;
    const t = setTimeout(async () => {
      setErr('');
      try {
        const r = range(when, date);
        const data = await api.searchEvents(q, { category: cat, from: r.from, to: r.to });
        if (id === seq.current) setRes(data);
      } catch (e) { if (id === seq.current) setErr(humanError(e)); }
    }, 260);
    return () => clearTimeout(t);
  }, [q, cat, when, date]);

  return (
    <div className="overlay search" role="dialog" aria-label="Buscador de eventos">
      <header className="search__bar">
        <button className="icon-btn icon-btn--bare" onClick={onClose} aria-label="Cerrar buscador"><IconBack /></button>
        <label className="search__input">
          <IconSearch />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Evento, espacio, barrio…" enterKeyHint="search" aria-label="Buscar" />
          {q && <button onClick={() => setQ('')} aria-label="Borrar"><IconClose /></button>}
        </label>
      </header>

      <div className="search__filters">
        <div className="hscroll" role="group" aria-label="Categoría">
          {CATEGORIES.map((c) => (
            <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>
              <i className="dot" style={{ background: c.color }} />{c.name}
            </button>
          ))}
        </div>
        <div className="hscroll" role="group" aria-label="Fecha">
          {([['all', 'Próximos'], ['today', 'Hoy'], ['tomorrow', 'Mañana'], ['weekend', 'Finde'], ['week', '7 días']] as [When, string][]).map(([k, l]) => (
            <button key={k} className="chip chip--plain" aria-pressed={when === k} onClick={() => setWhen(k)}>{l}</button>
          ))}
          <label className="chip chip--plain chip--date" aria-pressed={when === 'date'}>
            {when === 'date' && date ? formatDayLong(date).split(' ').slice(1).join(' ') : 'Elegir día'}
            <input type="date" value={date} min={todayLocal()} onChange={(e) => { setDate(e.target.value); setWhen(e.target.value ? 'date' : 'all'); }} aria-label="Elegir día" />
          </label>
        </div>
      </div>

      <div className="search__results">
        {err && <div className="empty"><h3>Sin conexión</h3><p>{err}</p></div>}
        {!res && !err && <div className="center-fill"><Star className="spinner" /></div>}
        {res && res.length === 0 && (
          <div className="empty"><Star className="empty__star" /><h3>Sin resultados</h3><p>Prueba con otro nombre, un barrio («Albaicín») o un espacio («Planta Baja»).</p></div>
        )}
        <ul className="rlist">
          {res?.map((ev) => (
            <li key={ev.id}>
              <button className="ritem" onClick={() => navigate(`/evento/${ev.id}`)}>
                <Poster ev={ev} className="ritem__img" />
                <span className="ritem__txt">
                  <span className="ritem__title t-display">{ev.title}</span>
                  <span className="t-xs t-caps">{formatDayLong(localDay(ev.starts_at, ev.timezone))} · {localTime(ev.starts_at, ev.timezone)}</span>
                  <span className="t-xs t-stone">{ev.venue_name || ev.address}</span>
                </span>
                <i className="dot ritem__dot" style={{ background: categoryColor(ev.category_id) }} aria-label={ev.category_name} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
