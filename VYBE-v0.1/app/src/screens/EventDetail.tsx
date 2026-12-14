// Ficha completa del evento
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { categoryColor, formatRange, COLLECTION_BY_ID, type EventFeed } from '@vybe/shared';
import { Poster, Star, StampArt } from '../components/brand';
import { IconBack, IconBookmark, IconClock, IconPin, IconQr, IconTicket } from '../components/icons';
import { useApp } from '../state/session';
import * as api from '../lib/api';
import { humanError } from '../lib/supabase';

export function EventDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const navigate = useNavigate();
  const { favorites, toggleFavorite, userStamps } = useApp();
  const [ev, setEv] = useState<EventFeed | null | undefined>(undefined);
  const [err, setErr] = useState('');

  useEffect(() => {
    setEv(undefined); setErr('');
    api.eventById(id).then(setEv).catch((e) => setErr(humanError(e)));
  }, [id]);

  if (err || ev === null) {
    return (
      <div className="overlay" role="dialog">
        <div className="detail__nav"><button className="icon-btn" onClick={onClose} aria-label="Volver"><IconBack /></button></div>
        <div className="empty"><Star className="empty__star" /><h3>{err ? 'Sin conexión' : 'Evento no disponible'}</h3><p>{err || 'Puede que se haya retirado de la programación.'}</p></div>
      </div>
    );
  }
  if (!ev) return <div className="overlay"><div className="center-fill"><Star className="spinner" /></div></div>;

  const saved = favorites.has(ev.id);
  const color = categoryColor(ev.category_id);
  const owned = ev.stamp_id ? userStamps.has(ev.stamp_id) : false;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${ev.lat},${ev.lng}`;
  const stamp = ev.stamp_id && ev.collection_id ? {
    id: ev.stamp_id, collection_id: ev.collection_id, label: ev.stamp_label || ev.title, stamp_date: ev.stamp_date || ev.starts_at.slice(0, 10),
    place_label: ev.stamp_place, design: ev.stamp_design, image_url: ev.stamp_image_url,
  } : null;

  return (
    <div className="overlay detail" role="dialog" aria-label={ev.title} style={{ ['--cat' as string]: color }}>
      <div className="detail__scroll">
        <div className="detail__hero">
          <Poster ev={ev} className="detail__img" />
          <div className="detail__nav">
            <button className="icon-btn" onClick={onClose} aria-label="Volver"><IconBack /></button>
            <button className={`save-btn ${saved ? 'is-on' : ''}`} aria-pressed={saved} onClick={() => toggleFavorite(ev)} aria-label={saved ? 'Quitar de favoritos' : 'Guardar en favoritos'}>
              <IconBookmark filled={saved} />
            </button>
          </div>
        </div>

        <div className="detail__body">
          <div className="detail__tags">
            <span className="tag"><i className="dot" style={{ background: color }} />{ev.category_name}</span>
            {ev.is_featured && <span className="tag">★ Destacado</span>}
            {ev.status === 'cancelled' && <span className="tag tag--ink">Cancelado</span>}
          </div>
          <h1 className="detail__title">{ev.title}</h1>
          {ev.summary && <p className="detail__lead">{ev.summary}</p>}

          <dl className="detail__facts">
            <div><dt><IconClock /></dt><dd>{formatRange(ev.starts_at, ev.ends_at, ev.timezone)}</dd></div>
            <div><dt><IconPin /></dt><dd><strong>{ev.venue_name || 'Punto de encuentro'}</strong><br />{ev.address}{ev.neighborhood ? ` · ${ev.neighborhood}` : ''}</dd></div>
            {ev.price_info && <div><dt><IconTicket /></dt><dd>{ev.price_info}</dd></div>}
          </dl>

          <div className="detail__actions">
            <button className="btn btn--ghost btn--small" onClick={() => navigate(`/mapa?evento=${ev.id}`)}>Ver en el mapa</button>
            <a className="btn btn--ghost btn--small" href={mapsUrl} target="_blank" rel="noreferrer">Cómo llegar</a>
            {ev.ticket_url && <a className="btn btn--small" href={ev.ticket_url} target="_blank" rel="noreferrer">Entradas</a>}
          </div>

          {ev.description && <><hr className="dash" /><p className="detail__desc">{ev.description}</p></>}
          {ev.extra_info && <><hr className="dash" /><p className="detail__desc t-s">{ev.extra_info}</p></>}
          {ev.images.length > 0 && (
            <div className="detail__gallery hscroll">
              {ev.images.map((im) => <img key={im.url} src={im.url} alt={im.caption || ''} loading="lazy" />)}
            </div>
          )}

          {stamp && (
            <section className="detail__stamp">
              <StampArt stamp={stamp} uid={`d-${stamp.id.slice(0, 6)}`} silhouette={!owned} className="detail__stamp-art" />
              <div>
                <h2 className="t-display">{owned ? 'Ya tienes este sello' : 'Sello de este evento'}</h2>
                <p className="t-s t-stone">
                  {owned
                    ? `Está en tu colección «${COLLECTION_BY_ID[stamp.collection_id]?.name}».`
                    : 'Se desbloquea al asistir: escanea el código QR VYBE! en el lugar del evento.'}
                </p>
                {!owned && <button className="btn btn--small" onClick={() => navigate('/escanear')}><IconQr /> Escanear QR</button>}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
