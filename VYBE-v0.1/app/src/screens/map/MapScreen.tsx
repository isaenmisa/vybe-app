// Mapa interactivo de eventos (MapLibre GL + teselas vectoriales libres).
// Mismos datos que la pantalla principal (search_events). La ubicación del
// usuario solo se pide al pulsar «Cerca de mí» y nunca se envía al servidor:
// la distancia se calcula en el dispositivo.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as maplibregl from 'maplibre-gl';
type MLMap = maplibregl.Map; type Marker = maplibregl.Marker;
import { CATEGORIES, addDays, categoryColor, formatDayLong, localDay, localTime, todayLocal, type EventFeed } from '@vybe/shared';
import { Poster, Star } from '../../components/brand';
import { IconClose, IconLocate, IconSearch } from '../../components/icons';
import * as api from '../../lib/api';
import { distanceM, formatDistance, getLocation, type Position } from '../../lib/device';
import { humanError } from '../../lib/supabase';
import { useApp } from '../../state/session';
import './map.css';

const GRANADA = { lng: -3.5986, lat: 37.1773, zoom: 13.6 };
const STYLE_URL = (import.meta.env.VITE_MAP_STYLE_URL as string) || 'https://tiles.openfreemap.org/styles/positron';
const GEOCODER = (import.meta.env.VITE_GEOCODER_URL as string) || 'https://nominatim.openstreetmap.org/search';
/** Estilo mínimo si el proveedor de teselas no responde (sin conexión): el mapa sigue funcionando con marcadores */
const FALLBACK_STYLE: maplibregl.StyleSpecification = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#EEE7E2' } }] };

type Range = 'today' | 'week' | 'month';
type Group = { key: string; lat: number; lng: number; events: EventFeed[] };
type Hit = { kind: 'event' | 'venue' | 'place'; id: string; label: string; sub: string; lat: number; lng: number };

export default function MapScreen({ active }: { active: boolean }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { toast } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const markers = useRef<Map<string, Marker>>(new Map());
  const meMarker = useRef<Marker | null>(null);
  const [offline, setOffline] = useState(false);
  const [range, setRange] = useState<Range>('week');
  const [cat, setCat] = useState<string | null>(null);
  const [events, setEvents] = useState<EventFeed[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [selected, setSelected] = useState<Group | null>(null);
  const [me, setMe] = useState<Position | null>(null);
  const [nearOpen, setNearOpen] = useState(false);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  // altura real de la tarjeta para elevar el botón de ubicación sobre ella
  const [cardH, setCardH] = useState(0);
  const cardRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) { setCardH(0); return; }
    const ro = new ResizeObserver(() => setCardH(el.offsetHeight)); ro.observe(el); setCardH(el.offsetHeight);
  }, []);

  // ---------------------------------------------------------------- mapa
  useEffect(() => {
    if (!box.current || map.current) return;
    const m = new maplibregl.Map({
      container: box.current, style: STYLE_URL, center: [GRANADA.lng, GRANADA.lat], zoom: GRANADA.zoom,
      attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, maxZoom: 18, minZoom: 5,
    });
    m.touchZoomRotate.disableRotation();
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    let loaded = false;
    m.on('load', () => { loaded = true; });
    const fail = () => { if (!loaded) { loaded = true; setOffline(true); m.setStyle(FALLBACK_STYLE); } };
    m.on('error', (e: { error?: { message?: string } }) => { if (!loaded && String(e.error?.message || '').match(/fetch|style|network|Failed/i)) fail(); });
    const t = setTimeout(fail, 8000);
    m.on('click', () => setSelected(null));
    map.current = m;
    return () => { clearTimeout(t); m.remove(); map.current = null; };
  }, []);
  useEffect(() => { if (active) setTimeout(() => map.current?.resize(), 30); }, [active]);

  // ---------------------------------------------------------------- datos
  const load = useCallback(async () => {
    setLoading(true); setErr('');
    const from = todayLocal();
    const to = range === 'today' ? addDays(from, 1) : range === 'week' ? addDays(from, 7) : addDays(from, 31);
    try { setEvents(await api.eventsInRange(from, to, cat)); } catch (e) { setErr(humanError(e)); } finally { setLoading(false); }
  }, [range, cat]);
  useEffect(() => { void load(); }, [load]);

  // agrupar por ubicación (un espacio con varios eventos = un marcador)
  const groups = useMemo(() => {
    const g = new Map<string, Group>();
    for (const e of events) {
      if (e.lat == null || e.lng == null) continue;
      const key = `${e.lat.toFixed(4)},${e.lng.toFixed(4)}`;
      if (!g.has(key)) g.set(key, { key, lat: e.lat, lng: e.lng, events: [] });
      g.get(key)!.events.push(e);
    }
    return [...g.values()];
  }, [events]);

  // agrupación en pantalla: los marcadores que se solapan forman un racimo
  const [zoomTick, setZoomTick] = useState(0);
  useEffect(() => {
    const m = map.current; if (!m) return;
    const f = () => setZoomTick((n) => n + 1);
    m.on('zoomend', f); m.on('load', f);
    return () => { m.off('zoomend', f); m.off('load', f); };
  }, []);
  const clusters = useMemo(() => {
    const m = map.current; if (!m) return groups.map((g) => [g]);
    const out: { pt: { x: number; y: number }; members: Group[] }[] = [];
    for (const g of groups) {
      const pt = m.project([g.lng, g.lat]);
      const near = out.find((c) => Math.hypot(c.pt.x - pt.x, c.pt.y - pt.y) < 38);
      if (near) near.members.push(g); else out.push({ pt, members: [g] });
    }
    return out.map((c) => c.members);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, zoomTick]);

  // pintar marcadores
  useEffect(() => {
    const m = map.current; if (!m) return;
    const wanted = new Map<string, Group[]>();
    for (const members of clusters) wanted.set(members.length === 1 ? members[0].key : 'c:' + members.map((g) => g.key).sort().join('|'), members);
    for (const [k, mk] of markers.current) if (!wanted.has(k)) { mk.remove(); markers.current.delete(k); }
    for (const [key, members] of wanted) {
      const evs = members.flatMap((g) => g.events);
      const lat = members.reduce((s, g) => s + g.lat, 0) / members.length, lng = members.reduce((s, g) => s + g.lng, 0) / members.length;
      let mk: Marker | undefined = markers.current.get(key);
      if (!mk) {
        const el = document.createElement('button');
        el.className = members.length > 1 ? 'pin pin--cluster' : 'pin';
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (members.length > 1 && m.getZoom() < 16.5) {
            const b = new maplibregl.LngLatBounds();
            members.forEach((g) => b.extend([g.lng, g.lat]));
            m.fitBounds(b, { padding: 90, maxZoom: 17.2, duration: 700 });
          } else {
            setSelected({ key, lat, lng, events: evs });
          }
        });
        const created = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([lng, lat]).addTo(m);
        markers.current.set(key, created);
        mk = created;
      }
      const el = mk!.getElement();
      const cats = [...new Set(evs.map((e) => e.category_id))];
      el.style.setProperty('--cat', categoryColor(cats[0]));
      const place = members.length > 1 ? `${members.length} lugares cercanos` : (evs[0].venue_name || evs[0].address || '');
      el.setAttribute('aria-label', `${evs.length} ${evs.length === 1 ? 'evento' : 'eventos'} en ${place}`);
      el.innerHTML = `<span class="pin__head">${cats.slice(1, 3).map((c) => `<i style="background:${categoryColor(c)}"></i>`).join('')}${evs.length > 1 ? `<b>${evs.length}</b>` : ''}</span><span class="pin__tail"></span>`;
    }
  }, [clusters]);
  const groupsRef = useRef<Group[]>([]); groupsRef.current = groups;
  useEffect(() => {
    for (const [k, mk] of markers.current) mk.getElement().classList.toggle('is-selected', k === selected?.key);
  }, [selected, groups]);

  // ?evento=<id> desde la ficha
  useEffect(() => {
    const id = params.get('evento'); if (!id || !map.current) return;
    (async () => {
      const ev = await api.eventById(id).catch(() => null);
      if (!ev) return;
      map.current!.flyTo({ center: [ev.lng, ev.lat], zoom: 16, duration: 900 });
      const key = `${ev.lat.toFixed(4)},${ev.lng.toFixed(4)}`;
      const g = groupsRef.current.find((x) => x.key === key) ?? { key, lat: ev.lat, lng: ev.lng, events: [ev] };
      setSelected(g);
      params.delete('evento'); setParams(params, { replace: true });
    })();
  }, [params, setParams, groups.length]);

  // ---------------------------------------------------------------- cerca de mí
  async function locate() {
    const r = await getLocation();
    if (!r.ok) { toast(r.reason === 'denied' ? 'Sin permiso de ubicación. Puedes activarlo en los ajustes.' : 'No se pudo obtener tu ubicación', 'error'); return; }
    setMe(r.pos); setNearOpen(true); setSelected(null);
    const m = map.current!;
    if (!meMarker.current) {
      const el = document.createElement('span'); el.className = 'me-dot'; el.setAttribute('aria-label', 'Tu posición');
      meMarker.current = new maplibregl.Marker({ element: el }).setLngLat([r.pos.lng, r.pos.lat]).addTo(m);
    } else meMarker.current.setLngLat([r.pos.lng, r.pos.lat]);
    m.flyTo({ center: [r.pos.lng, r.pos.lat], zoom: 14.5, duration: 900 });
  }
  const nearby = useMemo(() => (me ? events.map((e) => ({ e, d: distanceM(me, e) })).filter((x) => x.d < 8000).sort((a, b) => a.d - b.d).slice(0, 30) : []), [me, events]);

  // ---------------------------------------------------------------- búsqueda geográfica
  useEffect(() => {
    if (!q.trim()) { setHits(null); return; }
    const t = setTimeout(async () => {
      const out: Hit[] = [];
      const [evs, ven] = await Promise.all([api.searchEvents(q, {}).catch(() => []), api.venuesSearch(q).catch(() => [])]);
      ven.forEach((v) => out.push({ kind: 'venue', id: v.id, label: v.name, sub: [v.address, v.neighborhood].filter(Boolean).join(' · '), lat: v.lat, lng: v.lng }));
      evs.slice(0, 5).forEach((e) => out.push({ kind: 'event', id: e.id, label: e.title, sub: e.venue_name || e.address || '', lat: e.lat, lng: e.lng }));
      try {
        // calles y barrios (OpenStreetMap), limitado al área de Granada
        const u = `${GEOCODER}?format=jsonv2&limit=5&accept-language=es&countrycodes=es&viewbox=-3.70,37.24,-3.50,37.11&bounded=1&q=${encodeURIComponent(q)}`;
        const r = await fetch(u, { headers: { Accept: 'application/json' } });
        if (r.ok) (await r.json() as { place_id: number; display_name: string; lat: string; lon: string; name?: string }[])
          .forEach((p) => out.push({ kind: 'place', id: String(p.place_id), label: p.name || p.display_name.split(',')[0], sub: p.display_name.split(',').slice(1, 3).join(','), lat: +p.lat, lng: +p.lon }));
      } catch { /* geocodificador no disponible: quedan espacios y eventos */ }
      setHits(out);
    }, 550);
    return () => clearTimeout(t);
  }, [q]);
  function goTo(h: Hit) {
    setHits(null); setQ(h.label);
    map.current?.flyTo({ center: [h.lng, h.lat], zoom: h.kind === 'place' ? 15.5 : 16.5, duration: 900 });
    const key = `${h.lat.toFixed(4)},${h.lng.toFixed(4)}`;
    const g = groupsRef.current.find((x) => x.key === key);
    if (g) setSelected(g);
  }

  return (
    <div className="mapscreen">
      <div ref={box} className="mapbox" aria-label="Mapa de eventos de Granada" />

      <div className="map-top">
        <label className="map-search">
          <IconSearch />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Barrio, calle, espacio…" aria-label="Buscar en el mapa" />
          {q && <button onClick={() => { setQ(''); setHits(null); }} aria-label="Borrar"><IconClose /></button>}
        </label>
        {hits && (
          <ul className="map-hits" role="listbox">
            {hits.length === 0 && <li className="map-hits__empty">Sin resultados en Granada</li>}
            {hits.map((h) => (
              <li key={h.kind + h.id}><button role="option" onClick={() => goTo(h)}>
                <span className="map-hits__k">{h.kind === 'event' ? 'Evento' : h.kind === 'venue' ? 'Espacio' : 'Lugar'}</span>
                <strong>{h.label}</strong><span className="t-xs t-stone">{h.sub}</span>
              </button></li>
            ))}
          </ul>
        )}
        <div className="map-filters hscroll">
          {([['today', 'Hoy'], ['week', '7 días'], ['month', '30 días']] as [Range, string][]).map(([k, l]) => (
            <button key={k} className="chip chip--plain chip--map" aria-pressed={range === k} onClick={() => setRange(k)}>{l}</button>
          ))}
          <span className="map-filters__sep" />
          {CATEGORIES.map((c) => (
            <button key={c.id} className="chip chip--map" aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>
              <i className="dot" style={{ background: c.color }} />{c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="map-status" aria-live="polite" hidden={!!selected}>
        {loading ? <span className="map-pill"><Star className="spinner" /> Cargando</span>
          : err ? <button className="map-pill" onClick={load}>{err} · Reintentar</button>
          : <span className="map-pill">{events.length} {events.length === 1 ? 'evento' : 'eventos'}{offline ? ' · mapa sin conexión' : ''}</span>}
      </div>

      <button className="icon-btn map-locate" style={selected && cardH ? { bottom: cardH + 14 } : undefined} onClick={locate} aria-label="Eventos cerca de mí"><IconLocate /></button>

      {selected && (
        <div ref={cardRef} className="map-card" role="dialog" aria-label="Eventos en este lugar">
          <button className="map-card__close icon-btn icon-btn--bare" onClick={() => setSelected(null)} aria-label="Cerrar"><IconClose /></button>
          <div className="map-card__track">
            {selected.events.map((ev) => (
              <article key={ev.id} className="mcard">
                <Poster ev={ev} className="mcard__img" />
                <div className="mcard__txt">
                  <span className="tag"><i className="dot" style={{ background: categoryColor(ev.category_id) }} />{ev.category_name}</span>
                  <h3 className="mcard__title">{ev.title}</h3>
                  <p className="t-xs t-caps">{formatDayLong(localDay(ev.starts_at, ev.timezone))} · {localTime(ev.starts_at, ev.timezone)}</p>
                  <p className="t-xs t-stone">{ev.venue_name || ev.address}</p>
                  <button className="btn btn--small" onClick={() => navigate(`/evento/${ev.id}`)}>Ver ficha</button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {nearOpen && (
        <div className="near" role="dialog" aria-label="Eventos cerca de ti">
          <header className="near__head">
            <h3 className="t-display">Cerca de ti</h3>
            <button className="icon-btn icon-btn--bare" onClick={() => setNearOpen(false)} aria-label="Cerrar"><IconClose /></button>
          </header>
          {nearby.length === 0 && <p className="t-s t-stone">No hay eventos a menos de 8 km en este periodo.</p>}
          <ul className="rlist">
            {nearby.map(({ e, d }) => (
              <li key={e.id}><button className="ritem" onClick={() => navigate(`/evento/${e.id}`)}>
                <Poster ev={e} className="ritem__img" />
                <span className="ritem__txt">
                  <span className="ritem__title t-display">{e.title}</span>
                  <span className="t-xs t-caps">{formatDistance(d)} · {formatDayLong(localDay(e.starts_at, e.timezone))}</span>
                  <span className="t-xs t-stone">{e.venue_name || e.address}</span>
                </span>
                <i className="dot" style={{ background: categoryColor(e.category_id) }} />
              </button></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
