import { useNavigate } from 'react-router-dom';
import { categoryColor, dayToDate, localDay, localTime, WEEKDAYS_SHORT, weekdayIndex, MONTHS_SHORT, type EventFeed } from '@vybe/shared';
import { Poster } from '../../components/brand';
import { IconBookmark } from '../../components/icons';
import { useApp } from '../../state/session';

/** Tarjeta editorial: fecha en columna izquierda, cartel redondeado, categoría vertical a la derecha */
export function EventCard({ ev, day }: { ev: EventFeed; day: string }) {
  const navigate = useNavigate();
  const { favorites, toggleFavorite } = useApp();
  const saved = favorites.has(ev.id);
  const startDay = localDay(ev.starts_at, ev.timezone);
  const multiDay = ev.ends_at && localDay(ev.ends_at, ev.timezone) !== startDay;
  const d = dayToDate(day);
  const color = categoryColor(ev.category_id);

  return (
    <article className="ecard" style={{ ['--cat' as string]: color }}>
      <div className="ecard__date" aria-hidden="true">
        <span className="ecard__wd">{WEEKDAYS_SHORT[weekdayIndex(day)]}</span>
        <span className="ecard__n t-display">{d.getUTCDate()}</span>
        <span className="ecard__mo">{MONTHS_SHORT[d.getUTCMonth()]}</span>
        <span className="ecard__time">{multiDay ? 'TODO EL DÍA' : localTime(ev.starts_at, ev.timezone)}</span>
      </div>

      <div className="ecard__main">
        <button className="ecard__media" onClick={() => navigate(`/evento/${ev.id}`)} aria-label={`Abrir ${ev.title}`}>
          <Poster ev={ev} className="ecard__img" />
          <span className="ecard__shade" />
          <span className="ecard__info">
            {ev.is_featured && <span className="ecard__flag">★ Destacado</span>}
            <span className="ecard__title t-display">{ev.title}</span>
            <span className="ecard__meta">{ev.venue_name || ev.address}{ev.neighborhood ? ` · ${ev.neighborhood}` : ''}</span>
            {ev.summary && <span className="ecard__sum">{ev.summary}</span>}
          </span>
        </button>
        <button className={`save-btn ${saved ? 'is-on' : ''}`} aria-pressed={saved} aria-label={saved ? 'Quitar de favoritos' : 'Guardar en favoritos'}
          onClick={() => toggleFavorite(ev)}>
          <IconBookmark filled={saved} />
        </button>
      </div>

      <div className="ecard__cat" aria-label={`Categoría ${ev.category_name}`}>
        <i className="dot" style={{ background: color }} />
        <span className="t-display">{ev.category_name}</span>
      </div>
    </article>
  );
}
