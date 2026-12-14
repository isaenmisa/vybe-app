import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HOME_FILTERS, categoryColor, formatDayLong, localDay, todayLocal, type EventFeed } from '@vybe/shared';
import { Avatar, Star, Wordmark } from '../../components/brand';
import { ContinuityArrow, IconSearch } from '../../components/icons';
import { useApp } from '../../state/session';
import * as api from '../../lib/api';
import { humanError } from '../../lib/supabase';
import { Calendar, type Markers } from './Calendar';
import { EventCard } from './EventCard';

type Filter = (typeof HOME_FILTERS)[number]['id'] | null;

export function Home() {
  const navigate = useNavigate();
  const { profile } = useApp();
  const [day, setDay] = useState(todayLocal);
  const [filter, setFilter] = useState<Filter>(null);
  const [events, setEvents] = useState<EventFeed[] | null>(null);
  const [error, setError] = useState('');
  const [markers, setMarkers] = useState<Markers>(new Map());
  const [next, setNext] = useState<EventFeed | null>(null);
  const req = useRef(0);

  const load = useCallback(async (d: string) => {
    const id = ++req.current;
    setEvents(null); setError(''); setNext(null);
    try {
      const evs = await api.eventsForDay(d);
      if (id !== req.current) return;
      setEvents(evs);
      api.nextDayWithEvents(d).then((n) => id === req.current && setNext(n)).catch(() => {});
    } catch (e) { if (id === req.current) setError(humanError(e)); }
  }, []);
  useEffect(() => { void load(day); }, [day, load]);

  const onRange = useCallback((from: string, to: string) => {
    api.calendarMarkers(from, to).then((m) => setMarkers((prev) => new Map([...prev, ...m]))).catch(() => {});
  }, []);

  const shown = useMemo(() => {
    if (!events) return null;
    if (!filter) return events;
    if (filter === 'destacados') return events.filter((e) => e.is_featured);
    return events.filter((e) => e.category_id === filter);
  }, [events, filter]);

  return (
    <div className="home">
      <header className="topbar">
        <button className="icon-btn" aria-label="Buscar eventos" onClick={() => navigate('/buscar')}><IconSearch /></button>
        <Wordmark />
        <button className="topbar__me" aria-label="Mi pasaporte" onClick={() => navigate('/pasaporte')}>
          <Avatar url={profile?.avatar_url} name={profile?.display_name} />
        </button>
      </header>

      <Calendar selected={day} onSelect={setDay} markers={markers} onRange={onRange} />

      <nav className="cats" aria-label="Categorías">
        {HOME_FILTERS.map((f) => (
          <button key={f.id} className="chip" aria-pressed={filter === f.id} onClick={() => setFilter((cur) => (cur === f.id ? null : f.id))}>
            {f.id === 'destacados' ? <Star className="chip__star" /> : <i className="dot" style={{ background: categoryColor(f.id) }} />}
            {f.name}
          </button>
        ))}
      </nav>

      <section className="list" aria-live="polite" aria-busy={!shown}>
        <h2 className="list__head">
          <span className="t-display">{day === todayLocal() ? 'Hoy' : formatDayLong(day).split(' ')[0]}</span>
          <span className="t-s t-stone">{formatDayLong(day)}{shown ? ` · ${shown.length} ${shown.length === 1 ? 'plan' : 'planes'}` : ''}</span>
        </h2>

        {error && (
          <div className="empty">
            <Star className="empty__star" />
            <h3>Sin conexión</h3>
            <p>{error}</p>
            <button className="btn btn--small" onClick={() => load(day)}>Reintentar</button>
          </div>
        )}
        {!shown && !error && [0, 1].map((i) => <div key={i} className="ecard ecard--skeleton"><span /><div className="skeleton" /><span /></div>)}
        {shown?.map((ev) => <EventCard key={ev.id} ev={ev} day={day} />)}

        {shown && shown.length === 0 && !error && (
          <div className="empty">
            <Star className="empty__star" />
            <h3>{filter ? 'Nada de esta categoría' : 'Día tranquilo'}</h3>
            <p>{filter ? 'Prueba con otra categoría o quita el filtro.' : 'No hay planes publicados para este día.'}</p>
            {filter && <button className="btn btn--small btn--ghost" onClick={() => setFilter(null)}>Ver todo</button>}
          </div>
        )}

        {shown && next && (
          <div className="continue">
            <ContinuityArrow className="continue__arrow" />
            <button className="btn btn--ghost btn--small" onClick={() => { setDay(localDay(next.starts_at, next.timezone)); document.querySelector('.screen')?.scrollTo({ top: 0, behavior: 'smooth' }); }}>
              Siguiente: {formatDayLong(localDay(next.starts_at, next.timezone))}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
