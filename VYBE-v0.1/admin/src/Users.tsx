// Usuarios y sellos: búsqueda, sellos de cada usuario, concesión manual
// (incidencias) y retirada, y permisos de administración.
import { useCallback, useEffect, useState } from 'react';
import { COLLECTION_BY_ID, formatStampDate, type CollectionId } from '@vybe/shared';
import { errMsg, supabase } from './supabase';

interface U { id: string; public_id: string; display_name: string; contact: string; created_at: string; stamps: number; is_admin: boolean }
interface S { stamp_id: string; unlocked_at: string; placed: boolean; label?: string; collection_id?: string; stamp_date?: string }

export function Users() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<U[]>([]);
  const [sel, setSel] = useState<U | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const r = await supabase.rpc('admin_list_users', { q, p_limit: 200 });
    if (r.error) setErr(errMsg(r.error)); else setRows(r.data as U[]);
  }, [q]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <section>
      <header className="a-head"><h1 className="a-h1">Usuarios y sellos</h1>
        <input className="a-input" placeholder="Nombre, ID VYBE!, correo o teléfono…" value={q} onChange={(e) => setQ(e.target.value)} /></header>
      {err && <p className="a-error">{err}</p>}
      <div className="a-split">
        <table className="a-table">
          <thead><tr><th>Usuario</th><th>ID</th><th>Contacto</th><th>Sellos</th></tr></thead>
          <tbody>{rows.map((u) => (
            <tr key={u.id} className={sel?.id === u.id ? 'is-sel' : ''} onClick={() => setSel(u)} style={{ cursor: 'pointer' }}>
              <td><strong>{u.display_name}</strong>{u.is_admin && <span className="a-badge">ADMIN</span>}</td><td className="a-mono">{u.public_id}</td><td>{u.contact}</td><td>{u.stamps}</td>
            </tr>
          ))}</tbody>
        </table>
        {sel && <UserDetail u={sel} onChanged={load} />}
      </div>
    </section>
  );
}

function UserDetail({ u, onChanged }: { u: U; onChanged: () => void }) {
  const [stamps, setStamps] = useState<S[]>([]);
  const [events, setEvents] = useState<{ id: string; title: string }[]>([]);
  const [grant, setGrant] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const r = await supabase.from('user_stamps').select('stamp_id,unlocked_at,placed').eq('user_id', u.id);
    const list = (r.data as S[]) ?? [];
    if (list.length) {
      const st = await supabase.from('stamps').select('id,label,collection_id,stamp_date').in('id', list.map((x) => x.stamp_id));
      const m = new Map(((st.data as { id: string; label: string; collection_id: string; stamp_date: string }[]) ?? []).map((s) => [s.id, s]));
      list.forEach((x) => Object.assign(x, m.get(x.stamp_id)));
    }
    setStamps(list);
  }, [u.id]);
  useEffect(() => { void load(); supabase.from('events').select('id,title').order('starts_at', { ascending: false }).limit(300).then(({ data }) => setEvents(data ?? [])); }, [load]);

  async function doGrant() {
    if (!grant) return;
    const r = await supabase.rpc('admin_grant_stamp', { p_user: u.id, p_event: grant });
    if (r.error) return setErr(errMsg(r.error));
    setErr(r.data.granted ? '' : 'El usuario ya tenía ese sello.'); void load(); onChanged();
  }
  async function revoke(s: S) {
    if (!confirm(`¿Retirar el sello «${s.label}» a ${u.display_name}? Se quitará también de su Pasaporte.`)) return;
    const r = await supabase.rpc('admin_revoke_stamp', { p_user: u.id, p_stamp: s.stamp_id });
    if (r.error) setErr(errMsg(r.error)); else { void load(); onChanged(); }
  }
  async function toggleAdmin() {
    if (!confirm(u.is_admin ? `¿Quitar permisos de administración a ${u.display_name}?` : `¿Dar permisos de administración a ${u.display_name}?`)) return;
    const r = u.is_admin ? await supabase.from('admins').delete().eq('user_id', u.id) : await supabase.from('admins').insert({ user_id: u.id, note: 'panel' });
    if (r.error) setErr(errMsg(r.error)); else onChanged();
  }

  return (
    <aside className="a-box a-detail">
      <h2 className="a-h2">{u.display_name}</h2>
      <p className="a-mono">{u.public_id} · {u.contact}</p>
      {err && <p className="a-error">{err}</p>}
      <h3 className="a-h3">Sellos ({stamps.length})</h3>
      <ul className="a-list">{stamps.map((s) => (
        <li key={s.stamp_id}><span><strong>{s.label}</strong><br /><small>{COLLECTION_BY_ID[s.collection_id as CollectionId]?.name} · {s.stamp_date ? formatStampDate(s.stamp_date) : ''} · {s.placed ? 'estampado' : 'en bandeja'}</small></span>
          <button className="a-link" onClick={() => revoke(s)}>Retirar</button></li>
      ))}</ul>
      <h3 className="a-h3">Conceder sello (incidencia)</h3>
      <div className="a-row">
        <select className="a-input" value={grant} onChange={(e) => setGrant(e.target.value)}>
          <option value="">Elige un evento…</option>{events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
        <button className="a-btn" onClick={doGrant} disabled={!grant}>Conceder</button>
      </div>
      <p className="a-muted">La concesión manual queda registrada en el historial de validaciones.</p>
      <button className="a-btn a-btn--ghost" onClick={toggleAdmin}>{u.is_admin ? 'Quitar administración' : 'Hacer administrador'}</button>
    </aside>
  );
}
