// Gestión del catálogo de eventos: crear, editar, publicar, archivar,
// eliminar, imágenes, diseño del sello y código QR.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  CATEGORIES, COLLECTIONS, LOGO, categoryColor, formatRange, stampSvg, utcToZonedInput, zonedToUtc,
  type StampDesign, type StampGlyph, type StampShape,
} from '@vybe/shared';
import { QR_BASE, errMsg, supabase, uploadImage } from './supabase';

type Status = 'draft' | 'published' | 'cancelled' | 'archived';
interface EventRow {
  id: string; city_id: string; venue_id: string | null; category_id: string; title: string; summary: string | null; description: string | null;
  cover_url: string | null; starts_at: string; ends_at: string | null; price_info: string | null; ticket_url: string | null; extra_info: string | null;
  address: string | null; lat: number | null; lng: number | null; status: Status; is_featured: boolean; is_demo: boolean;
  validation_opens_before: string; validation_closes_after: string; require_location: boolean; geofence_radius_m: number;
}
interface StampRow { id: string; event_id: string; collection_id: string; label: string; stamp_date: string; place_label: string | null; design: StampDesign; image_url: string | null }
interface Venue { id: string; name: string; address: string | null; lat: number; lng: number }
interface ImageRow { id: string; url: string; caption: string | null; sort: number }

const STATUS_LABEL: Record<Status, string> = { draft: 'Borrador', published: 'Publicado', cancelled: 'Cancelado', archived: 'Archivado' };
const minutes = (iv: string) => { const m = String(iv).match(/(\d+):(\d+):(\d+)/); const d = String(iv).match(/(\d+) day/); return (d ? +d[1] * 1440 : 0) + (m ? +m[1] * 60 + +m[2] : 0); };

export function Events() {
  const [rows, setRows] = useState<EventRow[]>([]);
  const [granted, setGranted] = useState<Record<string, number>>({});
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status | 'all'>('all');
  const [editing, setEditing] = useState<EventRow | 'new' | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setErr('');
    const r = await supabase.from('events').select('*').order('starts_at', { ascending: false }).limit(500);
    if (r.error) return setErr(errMsg(r.error));
    setRows(r.data as EventRow[]);
    const st = await supabase.rpc('admin_event_stats', { p_from: '2000-01-01' });
    if (!st.error) setGranted(Object.fromEntries((st.data as { event_id: string; stamps_granted: number }[]).map((x) => [x.event_id, x.stamps_granted])));
  }, []);
  useEffect(() => { void load(); }, [load]);

  const shown = rows.filter((r) => (status === 'all' || r.status === status) && (!q || r.title.toLowerCase().includes(q.toLowerCase())));

  async function purgeDemo() {
    if (!confirm('¿Eliminar todos los eventos de demostración? Los que ya tienen sellos concedidos se archivarán.')) return;
    const r = await supabase.rpc('admin_purge_demo');
    if (r.error) return setErr(errMsg(r.error));
    setMsg(`Demo: ${r.data.deleted} eliminados, ${r.data.archived} archivados.`); void load();
  }

  if (editing) return <Editor initial={editing === 'new' ? null : editing} onDone={(m) => { setEditing(null); if (m) setMsg(m); void load(); }} />;

  return (
    <section>
      <header className="a-head">
        <h1 className="a-h1">Eventos</h1>
        <div className="a-row">
          {rows.some((r) => r.is_demo) && <button className="a-btn a-btn--ghost" onClick={purgeDemo}>Purgar demo</button>}
          <button className="a-btn" onClick={() => setEditing('new')}>+ Nuevo evento</button>
        </div>
      </header>
      {msg && <p className="a-ok" onClick={() => setMsg('')}>{msg}</p>}
      {err && <p className="a-error">{err}</p>}
      <div className="a-row a-filters">
        <input className="a-input" placeholder="Buscar por título…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="a-input" value={status} onChange={(e) => setStatus(e.target.value as Status | 'all')}>
          <option value="all">Todos los estados</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <table className="a-table">
        <thead><tr><th>Evento</th><th>Fecha</th><th>Categoría</th><th>Estado</th><th>Sellos</th><th /></tr></thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id}>
              <td><strong>{r.title}</strong>{r.is_featured && <span className="a-badge">★ Destacado</span>}{r.is_demo && <span className="a-badge a-badge--stone">DEMO</span>}</td>
              <td>{formatRange(r.starts_at, r.ends_at)}</td>
              <td><i className="a-dot" style={{ background: categoryColor(r.category_id) }} />{CATEGORIES.find((c) => c.id === r.category_id)?.name}</td>
              <td><span className={`a-status a-status--${r.status}`}>{STATUS_LABEL[r.status]}</span></td>
              <td>{granted[r.id] ?? 0}</td>
              <td><button className="a-link" onClick={() => setEditing(r)}>Editar</button></td>
            </tr>
          ))}
          {shown.length === 0 && <tr><td colSpan={6} className="a-muted">Sin eventos.</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

// ------------------------------------------------------------------ editor
function Editor({ initial, onDone }: { initial: EventRow | null; onDone: (msg?: string) => void }) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [f, setF] = useState(() => ({
    title: initial?.title ?? '', summary: initial?.summary ?? '', description: initial?.description ?? '',
    category_id: initial?.category_id ?? 'musica', venue_id: initial?.venue_id ?? '',
    address: initial?.address ?? '', lat: initial?.lat?.toString() ?? '', lng: initial?.lng?.toString() ?? '',
    starts: initial ? utcToZonedInput(initial.starts_at) : '', ends: initial?.ends_at ? utcToZonedInput(initial.ends_at) : '',
    price_info: initial?.price_info ?? '', ticket_url: initial?.ticket_url ?? '', extra_info: initial?.extra_info ?? '',
    status: initial?.status ?? ('draft' as Status), is_featured: initial?.is_featured ?? false,
    opens: initial ? minutes(initial.validation_opens_before) : 60, closes: initial ? minutes(initial.validation_closes_after) : 180,
    require_location: initial?.require_location ?? false, radius: initial?.geofence_radius_m ?? 350, cover_url: initial?.cover_url ?? '',
  }));
  const [stamp, setStamp] = useState<StampRow | null>(null);
  const [design, setDesign] = useState<StampDesign>({});
  const [collection, setCollection] = useState<string>('');
  const [stampLabel, setStampLabel] = useState('');
  const [stampImage, setStampImage] = useState<string | null>(null);
  const [images, setImages] = useState<ImageRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    supabase.from('venues').select('id,name,address,lat,lng').order('name').then(({ data }) => setVenues((data as Venue[]) ?? []));
    if (initial) {
      supabase.from('stamps').select('*').eq('event_id', initial.id).single().then(({ data }) => {
        if (!data) return; const s = data as StampRow;
        setStamp(s); setDesign(s.design || {}); setCollection(s.collection_id); setStampLabel(s.label); setStampImage(s.image_url);
      });
      supabase.from('event_images').select('id,url,caption,sort').eq('event_id', initial.id).order('sort').then(({ data }) => setImages((data as ImageRow[]) ?? []));
    }
  }, [initial]);

  const effCollection = collection || (f.category_id === 'musica' ? 'musica' : f.category_id);
  const preview = useMemo(() => stampSvg({
    id: stamp?.id ?? 'preview-0000', collection_id: effCollection, label: stampLabel || f.title.toUpperCase() || 'NOMBRE DEL EVENTO',
    stamp_date: (f.starts || '2026-01-01').slice(0, 10), place_label: venues.find((v) => v.id === f.venue_id)?.name ?? f.address, design,
  }, { uid: 'admprev' }), [stamp, effCollection, stampLabel, f.title, f.starts, f.venue_id, f.address, venues, design]);

  function validate() {
    if (f.title.trim().length < 2) return 'El título es obligatorio.';
    if (!f.starts) return 'Indica la fecha y hora de inicio.';
    if (f.ends && f.ends < f.starts) return 'El final no puede ser anterior al inicio.';
    if (!f.venue_id && (!f.lat || !f.lng || isNaN(+f.lat) || isNaN(+f.lng))) return 'Elige un espacio o introduce coordenadas.';
    if (f.ticket_url && !/^https?:\/\//.test(f.ticket_url)) return 'La URL de entradas debe empezar por https://';
    return '';
  }

  async function save(e: FormEvent) {
    e.preventDefault(); setErr('');
    const v = validate(); if (v) return setErr(v);
    setBusy(true);
    try {
      const row = {
        city_id: 'granada', title: f.title.trim(), summary: f.summary.trim() || null, description: f.description.trim() || null,
        category_id: f.category_id, venue_id: f.venue_id || null,
        address: f.venue_id ? null : f.address.trim() || null, lat: f.venue_id ? null : +f.lat, lng: f.venue_id ? null : +f.lng,
        starts_at: zonedToUtc(f.starts), ends_at: f.ends ? zonedToUtc(f.ends) : null,
        price_info: f.price_info.trim() || null, ticket_url: f.ticket_url.trim() || null, extra_info: f.extra_info.trim() || null,
        status: f.status, is_featured: f.is_featured, cover_url: f.cover_url || null,
        validation_opens_before: `${f.opens} minutes`, validation_closes_after: `${f.closes} minutes`,
        require_location: f.require_location, geofence_radius_m: Math.max(50, Math.min(20000, Math.round(f.radius))),
      };
      let id = initial?.id;
      if (initial) { const r = await supabase.from('events').update(row).eq('id', initial.id); if (r.error) throw r.error; }
      else { const r = await supabase.from('events').insert(row).select('id').single(); if (r.error) throw r.error; id = r.data.id; }
      // sello asociado (creado por el servidor al crear el evento)
      const patch: Partial<StampRow> = { collection_id: effCollection, design, image_url: stampImage };
      if (stampLabel.trim()) patch.label = stampLabel.trim().toUpperCase().slice(0, 60);
      const s = await supabase.from('stamps').update(patch).eq('event_id', id!); if (s.error) throw s.error;
      onDone(initial ? 'Evento actualizado.' : 'Evento creado con su sello y su código QR.');
    } catch (e2) { setErr(errMsg(e2)); } finally { setBusy(false); }
  }

  async function remove() {
    if (!initial || !confirm(`¿Eliminar «${initial.title}»? Esta acción no se puede deshacer.`)) return;
    const r = await supabase.from('events').delete().eq('id', initial.id);
    if (r.error) {
      if (confirm(`${errMsg(r.error)}\n\n¿Archivar el evento ahora?`)) {
        const a = await supabase.from('events').update({ status: 'archived' }).eq('id', initial.id);
        if (a.error) return setErr(errMsg(a.error));
        return onDone('Evento archivado (conserva los sellos concedidos).');
      }
      return;
    }
    onDone('Evento eliminado.');
  }

  async function onCover(file?: File) { if (!file) return; try { set('cover_url', await uploadImage('event-media', file)); } catch (e) { setErr(errMsg(e)); } }
  async function onGallery(file?: File) {
    if (!file || !initial) return;
    try {
      const url = await uploadImage('event-media', file);
      const r = await supabase.from('event_images').insert({ event_id: initial.id, url, sort: images.length }).select('id,url,caption,sort').single();
      if (r.error) throw r.error; setImages((x) => [...x, r.data as ImageRow]);
    } catch (e) { setErr(errMsg(e)); }
  }
  async function removeImage(id: string) { const r = await supabase.from('event_images').delete().eq('id', id); if (!r.error) setImages((x) => x.filter((i) => i.id !== id)); }
  async function onStampArt(file?: File) { if (!file) return; try { setStampImage(await uploadImage('stamp-art', file)); } catch (e) { setErr(errMsg(e)); } }

  return (
    <section>
      <header className="a-head">
        <button className="a-link" onClick={() => onDone()}>← Eventos</button>
        <h1 className="a-h1">{initial ? 'Editar evento' : 'Nuevo evento'}</h1>
      </header>
      <form className="a-editor" onSubmit={save}>
        <div className="a-col">
          <fieldset className="a-box"><legend>Información</legend>
            <label className="a-field"><span>Título *</span><input value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={140} required /></label>
            <label className="a-field"><span>Información breve (tarjeta)</span><input value={f.summary} onChange={(e) => set('summary', e.target.value)} maxLength={280} /></label>
            <label className="a-field"><span>Descripción</span><textarea rows={5} value={f.description} onChange={(e) => set('description', e.target.value)} /></label>
            <label className="a-field"><span>Información adicional</span><textarea rows={2} value={f.extra_info} onChange={(e) => set('extra_info', e.target.value)} /></label>
            <div className="a-grid2">
              <label className="a-field"><span>Categoría *</span>
                <select value={f.category_id} onChange={(e) => set('category_id', e.target.value)}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="a-field"><span>Estado</span>
                <select value={f.status} onChange={(e) => set('status', e.target.value as Status)}>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="a-field"><span>Precio</span><input value={f.price_info} onChange={(e) => set('price_info', e.target.value)} placeholder="Gratis · 12 €" /></label>
              <label className="a-field"><span>URL de entradas</span><input value={f.ticket_url} onChange={(e) => set('ticket_url', e.target.value)} placeholder="https://" /></label>
            </div>
            <label className="a-check"><input type="checkbox" checked={f.is_featured} onChange={(e) => set('is_featured', e.target.checked)} /> Destacado</label>
          </fieldset>

          <fieldset className="a-box"><legend>Fecha y hora (hora de Granada)</legend>
            <div className="a-grid2">
              <label className="a-field"><span>Inicio *</span><input type="datetime-local" value={f.starts} onChange={(e) => set('starts', e.target.value)} required /></label>
              <label className="a-field"><span>Final</span><input type="datetime-local" value={f.ends} onChange={(e) => set('ends', e.target.value)} /></label>
            </div>
          </fieldset>

          <fieldset className="a-box"><legend>Lugar</legend>
            <label className="a-field"><span>Espacio cultural</span>
              <select value={f.venue_id} onChange={(e) => set('venue_id', e.target.value)}>
                <option value="">— Sin espacio (dirección y coordenadas propias) —</option>
                {venues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select></label>
            {!f.venue_id && (
              <div className="a-grid3">
                <label className="a-field a-span3"><span>Dirección / punto de encuentro</span><input value={f.address} onChange={(e) => set('address', e.target.value)} /></label>
                <label className="a-field"><span>Latitud *</span><input value={f.lat} onChange={(e) => set('lat', e.target.value)} placeholder="37.1773" inputMode="decimal" /></label>
                <label className="a-field"><span>Longitud *</span><input value={f.lng} onChange={(e) => set('lng', e.target.value)} placeholder="-3.5986" inputMode="decimal" /></label>
                {f.lat && f.lng && <a className="a-link" href={`https://www.openstreetmap.org/?mlat=${f.lat}&mlon=${f.lng}#map=17/${f.lat}/${f.lng}`} target="_blank" rel="noreferrer">Comprobar en el mapa ↗</a>}
              </div>
            )}
          </fieldset>

          <fieldset className="a-box"><legend>Validación de asistencia</legend>
            <div className="a-grid2">
              <label className="a-field"><span>Se abre (min antes del inicio)</span><input type="number" min={0} value={f.opens} onChange={(e) => set('opens', +e.target.value)} /></label>
              <label className="a-field"><span>Se cierra (min después del final)</span><input type="number" min={0} value={f.closes} onChange={(e) => set('closes', +e.target.value)} /></label>
            </div>
            <label className="a-check"><input type="checkbox" checked={f.require_location} onChange={(e) => set('require_location', e.target.checked)} /> Exigir ubicación del dispositivo (con permiso del usuario)</label>
            <label className="a-field"><span>Radio de proximidad (m)</span><input type="number" min={50} max={20000} value={f.radius} onChange={(e) => set('radius', +e.target.value)} /></label>
            <p className="a-muted">Un QR estático puede compartirse: la ventana temporal y la proximidad son medidas complementarias, no una garantía absoluta.</p>
          </fieldset>
        </div>

        <div className="a-col">
          <fieldset className="a-box"><legend>Cartel e imágenes</legend>
            {f.cover_url ? <img className="a-cover" src={f.cover_url} alt="Cartel" /> : <p className="a-muted">Sin cartel: la app genera uno tipográfico.</p>}
            <div className="a-row">
              <label className="a-btn a-btn--ghost a-file">Subir cartel<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onCover(e.target.files?.[0])} /></label>
              {f.cover_url && <button type="button" className="a-link" onClick={() => set('cover_url', '')}>Quitar</button>}
            </div>
            {initial ? (
              <>
                <div className="a-thumbs">{images.map((im) => <figure key={im.id}><img src={im.url} alt="" /><button type="button" className="a-link" onClick={() => removeImage(im.id)}>Quitar</button></figure>)}</div>
                <label className="a-btn a-btn--ghost a-file">Añadir fotografía<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onGallery(e.target.files?.[0])} /></label>
              </>
            ) : <p className="a-muted">Guarda el evento para añadir más fotografías.</p>}
          </fieldset>

          <fieldset className="a-box"><legend>Sello</legend>
            <div className="a-stamp-prev">{stampImage ? <img src={stampImage} alt="Arte del sello" /> : <div dangerouslySetInnerHTML={{ __html: preview }} />}</div>
            <div className="a-grid2">
              <label className="a-field"><span>Colección</span>
                <select value={effCollection} onChange={(e) => setCollection(e.target.value)}>{COLLECTIONS.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className="a-field"><span>Texto del sello</span><input value={stampLabel} onChange={(e) => setStampLabel(e.target.value)} placeholder="(título del evento)" maxLength={60} /></label>
              <label className="a-field"><span>Forma</span>
                <select value={design.shape ?? ''} onChange={(e) => setDesign((d) => ({ ...d, shape: (e.target.value || undefined) as StampShape | undefined }))}>
                  <option value="">Automática</option>{(['circle', 'oval', 'ticket', 'frame', 'hexagon', 'record', 'scallop'] as StampShape[]).map((s) => <option key={s} value={s}>{s}</option>)}
                </select></label>
              <label className="a-field"><span>Glifo</span>
                <select value={design.glyph ?? ''} onChange={(e) => setDesign((d) => ({ ...d, glyph: (e.target.value || undefined) as StampGlyph | undefined }))}>
                  <option value="">Automático</option>{(['waves', 'film', 'brush', 'mountain', 'vinyl', 'needle', 'star'] as StampGlyph[]).map((s) => <option key={s} value={s}>{s}</option>)}
                </select></label>
              <label className="a-field"><span>Tinta</span>
                <select value={design.mode ?? ''} onChange={(e) => setDesign((d) => ({ ...d, mode: (e.target.value || undefined) as 'line' | 'solid' | undefined }))}>
                  <option value="">Automática</option><option value="line">Línea</option><option value="solid">Sólida</option>
                </select></label>
              <div className="a-field"><span>Variación</span><button type="button" className="a-btn a-btn--ghost" onClick={() => setDesign((d) => ({ ...d, seed: Math.floor(Math.random() * 65535) }))}>Otra impresión</button></div>
            </div>
            <div className="a-row">
              <label className="a-btn a-btn--ghost a-file">Arte propio (PNG/SVG)<input type="file" accept="image/png,image/svg+xml,image/webp" onChange={(e) => onStampArt(e.target.files?.[0])} /></label>
              {stampImage && <button type="button" className="a-link" onClick={() => setStampImage(null)}>Usar diseño generado</button>}
            </div>
            {stamp && stamp.label !== (stampLabel || stamp.label) && <p className="a-muted">Los usuarios que ya tienen el sello conservan el que consiguieron.</p>}
          </fieldset>

          {initial && <QrPanel eventId={initial.id} title={initial.title} />}
        </div>

        <div className="a-actions">
          {err && <p className="a-error">{err}</p>}
          {initial && <button type="button" className="a-btn a-btn--danger" onClick={remove}>Eliminar</button>}
          <button type="button" className="a-btn a-btn--ghost" onClick={() => onDone()}>Cancelar</button>
          <button className="a-btn" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </section>
  );
}

// ------------------------------------------------------------------ QR
function QrPanel({ eventId, title }: { eventId: string; title: string }) {
  const [token, setToken] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const url = token ? `${QR_BASE}/s/${token}` : '';

  useEffect(() => { supabase.from('event_qr_codes').select('token').eq('event_id', eventId).single().then(({ data }) => setToken(data?.token ?? null)); }, [eventId]);
  useEffect(() => { if (url && canvas.current) void QRCode.toCanvas(canvas.current, url, { width: 220, margin: 1, color: { dark: '#191919', light: '#FBF6F3' }, errorCorrectionLevel: 'M' }); }, [url]);

  async function rotate() {
    if (!confirm('Se generará un QR nuevo y el anterior dejará de funcionar. ¿Continuar?')) return;
    const r = await supabase.rpc('admin_rotate_qr', { p_event: eventId });
    if (!r.error) setToken(r.data as string);
  }

  /** Cartel imprimible A5 con el QR, el título y el código manual */
  async function downloadPoster() {
    if (!token) return;
    const W = 1240, H = 1748; // A5 a 300 ppp
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    await document.fonts.load('80px "Archivo Black"'); await document.fonts.load('30px "Silkscreen"');
    g.fillStyle = '#FBF6F3'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#191919'; g.fillRect(0, 0, W, 300);
    const logo = new Path2D(LOGO.d); const [, , lw, lh] = LOGO.viewBox.split(' ').map(Number);
    g.save(); g.translate(80, 50); g.scale(200 / lw, 200 / lw); g.fillStyle = '#FBF6F3'; g.fill(logo, 'evenodd'); g.restore();
    g.fillStyle = '#FBF6F3'; g.font = '150px "Archivo Black"'; g.fillText('VYBE!', 320, 215);
    g.fillStyle = '#191919'; g.font = '62px "Archivo Black"';
    wrapText(g, title, 80, 420, W - 160, 70);
    const qr = document.createElement('canvas');
    await QRCode.toCanvas(qr, url, { width: 820, margin: 2, color: { dark: '#191919', light: '#FBF6F3' }, errorCorrectionLevel: 'M' });
    g.drawImage(qr, (W - 820) / 2, 600);
    g.font = '34px "Silkscreen"'; g.textAlign = 'center';
    g.fillText('ESCANEA CON VYBE! Y CONSIGUE TU SELLO', W / 2, 1500);
    g.fillStyle = '#8C8582'; g.font = '28px "Silkscreen"'; g.fillText(`CÓDIGO: ${token}`, W / 2, 1560);
    g.setLineDash([14, 10]); g.strokeStyle = '#8C8582'; g.lineWidth = 3; g.strokeRect(40, 40 + 300, W - 80, H - 380);
    void lh;
    const a = document.createElement('a'); a.download = `qr-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.png`; a.href = c.toDataURL('image/png'); a.click();
  }

  return (
    <fieldset className="a-box"><legend>Código QR</legend>
      {token ? (
        <div className="a-qr">
          <canvas ref={canvas} aria-label="Código QR del evento" />
          <div>
            <p className="a-mono">{url}</p>
            <p className="a-muted">Código manual: <strong className="a-mono">{token}</strong></p>
            <div className="a-row">
              <button type="button" className="a-btn" onClick={downloadPoster}>Descargar cartel</button>
              <button type="button" className="a-btn a-btn--ghost" onClick={rotate}>Generar QR nuevo</button>
            </div>
          </div>
        </div>
      ) : <p className="a-muted">Cargando…</p>}
    </fieldset>
  );
}

function wrapText(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.toUpperCase().split(/\s+/); let line = ''; let yy = y;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > max && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = t;
  }
  if (line) g.fillText(line, x, yy);
}
