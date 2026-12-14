// Espacios culturales (establecimientos). Sus coordenadas alimentan el mapa y la geovalidación.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { errMsg, supabase } from './supabase';

interface Venue { id: string; name: string; address: string | null; neighborhood: string | null; lat: number; lng: number; url: string | null }
const EMPTY = { name: '', address: '', neighborhood: '', lat: '', lng: '', url: '' };

export function Venues() {
  const [rows, setRows] = useState<Venue[]>([]);
  const [edit, setEdit] = useState<Venue | 'new' | null>(null);
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const r = await supabase.from('venues').select('*').order('name');
    if (r.error) setErr(errMsg(r.error)); else setRows(r.data as Venue[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  function open(v: Venue | 'new') {
    setEdit(v); setErr('');
    setF(v === 'new' ? EMPTY : { name: v.name, address: v.address ?? '', neighborhood: v.neighborhood ?? '', lat: String(v.lat), lng: String(v.lng), url: v.url ?? '' });
  }
  async function save(e: FormEvent) {
    e.preventDefault(); setErr('');
    const lat = +f.lat, lng = +f.lng;
    if (!f.name.trim()) return setErr('El nombre es obligatorio');
    if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return setErr('Coordenadas no válidas');
    const row = { city_id: 'granada', name: f.name.trim(), address: f.address.trim() || null, neighborhood: f.neighborhood.trim() || null, lat, lng, url: f.url.trim() || null };
    const r = edit === 'new' ? await supabase.from('venues').insert(row) : await supabase.from('venues').update(row).eq('id', (edit as Venue).id);
    if (r.error) return setErr(errMsg(r.error));
    setEdit(null); void load();
  }
  async function remove(v: Venue) {
    if (!confirm(`¿Eliminar «${v.name}»?`)) return;
    const r = await supabase.from('venues').delete().eq('id', v.id);
    if (r.error) setErr(r.error.code === '23503' ? 'Hay eventos en este espacio: reasígnalos antes de eliminarlo.' : errMsg(r.error)); else void load();
  }

  return (
    <section>
      <header className="a-head"><h1 className="a-h1">Espacios</h1><button className="a-btn" onClick={() => open('new')}>+ Nuevo espacio</button></header>
      {err && <p className="a-error">{err}</p>}
      {edit && (
        <form className="a-box a-grid3" onSubmit={save}>
          <label className="a-field a-span3"><span>Nombre *</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
          <label className="a-field"><span>Dirección</span><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
          <label className="a-field"><span>Barrio</span><input value={f.neighborhood} onChange={(e) => setF({ ...f, neighborhood: e.target.value })} /></label>
          <label className="a-field"><span>Web</span><input value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
          <label className="a-field"><span>Latitud *</span><input value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} inputMode="decimal" /></label>
          <label className="a-field"><span>Longitud *</span><input value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} inputMode="decimal" /></label>
          <div className="a-row">
            {f.lat && f.lng && <a className="a-link" href={`https://www.openstreetmap.org/?mlat=${f.lat}&mlon=${f.lng}#map=18/${f.lat}/${f.lng}`} target="_blank" rel="noreferrer">Ver en OpenStreetMap ↗</a>}
            <button type="button" className="a-btn a-btn--ghost" onClick={() => setEdit(null)}>Cancelar</button>
            <button className="a-btn">Guardar</button>
          </div>
        </form>
      )}
      <table className="a-table">
        <thead><tr><th>Espacio</th><th>Dirección</th><th>Barrio</th><th>Coordenadas</th><th /></tr></thead>
        <tbody>{rows.map((v) => (
          <tr key={v.id}><td><strong>{v.name}</strong></td><td>{v.address}</td><td>{v.neighborhood}</td><td className="a-mono">{v.lat.toFixed(5)}, {v.lng.toFixed(5)}</td>
            <td><button className="a-link" onClick={() => open(v)}>Editar</button> <button className="a-link" onClick={() => remove(v)}>Eliminar</button></td></tr>
        ))}</tbody>
      </table>
    </section>
  );
}
