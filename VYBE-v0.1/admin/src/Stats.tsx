// Estadísticas de asistencia (validaciones y sellos concedidos por evento)
import { useEffect, useState } from 'react';
import { categoryColor, formatRange } from '@vybe/shared';
import { errMsg, supabase } from './supabase';

interface Row { event_id: string; title: string; starts_at: string; status: string; category_id: string; stamps_granted: number; attempts: number; failed: number; favorites: number }

export function Stats() {
  const [rows, setRows] = useState<Row[]>([]);
  const [days, setDays] = useState(90);
  const [err, setErr] = useState('');
  useEffect(() => {
    supabase.rpc('admin_event_stats', { p_from: new Date(Date.now() - days * 864e5).toISOString() })
      .then(({ data, error }) => (error ? setErr(errMsg(error)) : setRows(data as Row[])));
  }, [days]);
  const tot = rows.reduce((a, r) => ({ s: a.s + r.stamps_granted, t: a.t + r.attempts, f: a.f + r.failed, fav: a.fav + r.favorites }), { s: 0, t: 0, f: 0, fav: 0 });
  const max = Math.max(1, ...rows.map((r) => r.stamps_granted));
  return (
    <section>
      <header className="a-head"><h1 className="a-h1">Asistencia</h1>
        <select className="a-input" value={days} onChange={(e) => setDays(+e.target.value)}>
          <option value={30}>Últimos 30 días</option><option value={90}>Últimos 90 días</option><option value={365}>Último año</option>
        </select>
      </header>
      {err && <p className="a-error">{err}</p>}
      <div className="a-kpis">
        <div><b>{tot.s}</b><span>sellos concedidos</span></div>
        <div><b>{tot.t}</b><span>intentos de validación</span></div>
        <div><b>{tot.f}</b><span>intentos rechazados</span></div>
        <div><b>{tot.fav}</b><span>guardados en favoritos</span></div>
      </div>
      <table className="a-table">
        <thead><tr><th>Evento</th><th>Fecha</th><th>Sellos</th><th>Intentos</th><th>Rechazados</th><th>Favoritos</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.event_id}>
            <td><i className="a-dot" style={{ background: categoryColor(r.category_id) }} /><strong>{r.title}</strong></td>
            <td>{formatRange(r.starts_at, null)}</td>
            <td><span className="a-bar"><i style={{ width: `${(r.stamps_granted / max) * 100}%` }} /></span>{r.stamps_granted}</td>
            <td>{r.attempts}</td><td>{r.failed}</td><td>{r.favorites}</td>
          </tr>
        ))}</tbody>
      </table>
    </section>
  );
}
