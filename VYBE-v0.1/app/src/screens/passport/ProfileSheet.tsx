// Perfil dentro del Pasaporte: datos personales, foto, avisos, guardados,
// historial de sellos, contraseña y cierre de sesión.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { COLLECTION_BY_ID, formatDayLong, localDay, localTime, type EventFeed, type Stamp } from '@vybe/shared';
import { useApp } from '../../state/session';
import { supabase, humanError } from '../../lib/supabase';
import { getLocation, isNative } from '../../lib/device';
import { Avatar, Poster, StampArt } from '../../components/brand';
import * as api from '../../lib/api';
import { IconBack, IconClose } from '../../components/icons';
import { passwordProblem } from '../Welcome';

type View = 'menu' | 'saved' | 'history' | 'password' | 'delete';

export function ProfileSheet({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<View>('menu');
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet profile-sheet" role="dialog" aria-label="Perfil">
        <button className="icon-btn icon-btn--bare ps__close" onClick={onClose} aria-label="Cerrar"><IconClose /></button>
        {view !== 'menu' && <button className="form__back" onClick={() => setView('menu')}><IconBack /> Perfil</button>}
        {view === 'menu' && <Menu go={setView} onClose={onClose} />}
        {view === 'saved' && <Saved onClose={onClose} />}
        {view === 'history' && <History />}
        {view === 'password' && <Password done={() => setView('menu')} />}
        {view === 'delete' && <DeleteAccount />}
      </div>
    </>
  );
}

function Menu({ go, onClose }: { go: (v: View) => void; onClose: () => void }) {
  const { profile, saveProfile, changeAvatar, signOut, toast } = useApp();
  const [name, setName] = useState(profile!.display_name);
  const [home, setHome] = useState(profile!.home_location ?? '');
  const [busy, setBusy] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const prefs = profile!.preferences;

  async function save(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (!name.trim()) return setErr('El nombre no puede quedar vacío');
    setBusy(true);
    try { await saveProfile({ display_name: name.trim().slice(0, 40), home_location: home.trim().slice(0, 80) || null }); toast('Datos guardados'); }
    catch (e2) { setErr(humanError(e2)); } finally { setBusy(false); }
  }
  async function useLocation() {
    setLocBusy(true);
    const r = await getLocation();
    if (!r.ok) { setLocBusy(false); toast(r.reason === 'denied' ? 'Sin permiso de ubicación' : 'No se pudo obtener tu ubicación', 'error'); return; }
    // se guarda solo la localidad y coordenadas redondeadas (~1 km)
    const lat = Math.round(r.pos.lat * 100) / 100, lng = Math.round(r.pos.lng * 100) / 100;
    let place = '';
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=es&lat=${lat}&lon=${lng}`);
      const j = await res.json(); place = j.address?.city || j.address?.town || j.address?.village || j.address?.county || '';
    } catch { /* sin geocodificador */ }
    try {
      await saveProfile({ home_lat: lat, home_lng: lng, ...(place ? { home_location: place } : {}) });
      if (place) setHome(place);
      toast(place ? `Procedencia: ${place}` : 'Ubicación guardada; escribe el nombre de tu localidad');
    } catch (e) { toast(humanError(e), 'error'); }
    setLocBusy(false);
  }
  async function photo(f?: File) {
    if (!f) return;
    setPhotoBusy(true);
    try { await changeAvatar(f); toast('Foto actualizada'); } catch (e) { toast(humanError(e), 'error'); } finally { setPhotoBusy(false); }
  }
  async function setPref(patch: Partial<typeof prefs>) {
    try { await saveProfile({ preferences: { ...prefs, ...patch } }); } catch (e) { toast(humanError(e), 'error'); }
  }

  return (
    <div className="form">
      <div className="ps__me">
        <button className="ps__photo" onClick={() => fileRef.current?.click()} aria-label="Cambiar fotografía de perfil" disabled={photoBusy}>
          <Avatar url={profile!.avatar_url} name={profile!.display_name} size={78} />
          <span>{photoBusy ? '…' : 'Cambiar'}</span>
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => photo(e.target.files?.[0])} data-testid="avatar-change" />
        <div>
          <h2 className="t-display ps__name">{profile!.display_name}</h2>
          <span className="t-xs t-stone">{profile!.public_id}</span>
        </div>
      </div>

      <form className="form" onSubmit={save}>
        <label className="field"><span>Nombre de perfil</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></label>
        <label className="field"><span>Procedencia</span><input value={home} onChange={(e) => setHome(e.target.value)} maxLength={80} placeholder="Escribe tu localidad" /></label>
        <button type="button" className="link-btn" onClick={useLocation} disabled={locBusy}>{locBusy ? 'Localizando…' : 'Usar mi ubicación (con permiso)'}</button>
        {err && <p className="form__error">{err}</p>}
        <button className="btn btn--block" disabled={busy}>{busy ? 'Guardando…' : 'Guardar datos'}</button>
      </form>

      <hr className="dash" />
      <h3 className="ps__h">Avisos</h3>
      <label className="switch"><span className="t-s">Celebración al conseguir un sello</span>
        <input type="checkbox" checked={prefs.notify_stamps} onChange={(e) => setPref({ notify_stamps: e.target.checked })} /></label>
      <label className="switch"><span className="t-s">Recordatorio de eventos guardados{!isNative() ? ' (en la app instalada)' : ''}</span>
        <input type="checkbox" checked={prefs.notify_favorites} onChange={(e) => setPref({ notify_favorites: e.target.checked })} /></label>
      {prefs.notify_favorites && (
        <label className="field"><span>Avisarme</span>
          <select value={prefs.reminder_minutes} onChange={(e) => setPref({ reminder_minutes: Number(e.target.value) })}>
            <option value={60}>1 hora antes</option><option value={120}>2 horas antes</option><option value={1440}>El día anterior</option>
          </select>
        </label>
      )}

      <hr className="dash" />
      <div className="ps__links">
        <button className="ps__link" onClick={() => go('saved')}>Eventos guardados</button>
        <button className="ps__link" onClick={() => go('history')}>Historial de sellos</button>
        <button className="ps__link" onClick={() => go('password')}>Cambiar contraseña</button>
      </div>
      <button className="btn btn--ghost btn--block" onClick={async () => { onClose(); await signOut(); }}>Cerrar sesión</button>
      <button className="link-btn ps__danger" onClick={() => go('delete')}>Eliminar mi cuenta</button>
    </div>
  );
}

function Saved({ onClose }: { onClose: () => void }) {
  const { favorites } = useApp();
  const navigate = useNavigate();
  // (los favoritos ya vienen filtrados por usuario desde la sesión)
  const [list, setList] = useState<EventFeed[] | null>(null);
  useEffect(() => {
    const ids = [...favorites];
    if (!ids.length) { setList([]); return; }
    supabase.from('event_feed').select('*').in('id', ids).order('starts_at').then(({ data }) => setList((data as EventFeed[]) ?? []));
  }, [favorites]);
  return (
    <div className="form">
      <h2 className="form__title">Guardados</h2>
      {list?.length === 0 && <p className="t-s t-stone">Aún no has guardado eventos. Pulsa el círculo de una tarjeta para guardarla.</p>}
      <ul className="rlist rlist--flush">
        {list?.map((ev) => (
          <li key={ev.id}><button className="ritem" onClick={() => { onClose(); navigate(`/evento/${ev.id}`); }}>
            <Poster ev={ev} className="ritem__img" />
            <span className="ritem__txt"><span className="ritem__title t-display">{ev.title}</span>
              <span className="t-xs t-caps">{formatDayLong(localDay(ev.starts_at, ev.timezone))} · {localTime(ev.starts_at, ev.timezone)}</span></span>
            <span />
          </button></li>
        ))}
      </ul>
    </div>
  );
}

function History() {
  const { userStamps, stamps } = useApp();
  const rows = [...userStamps.values()].sort((a, b) => b.unlocked_at.localeCompare(a.unlocked_at))
    .map((us) => ({ us, st: stamps.get(us.stamp_id) })).filter((r): r is { us: typeof r.us; st: Stamp } => !!r.st);
  return (
    <div className="form">
      <h2 className="form__title">Historial de sellos</h2>
      {rows.length === 0 && <p className="t-s t-stone">Todavía no tienes sellos. Se consiguen al asistir a un evento y escanear su QR.</p>}
      <ul className="hist">
        {rows.map(({ us, st }) => (
          <li key={st.id}>
            <StampArt stamp={st} uid={`h-${st.id.slice(0, 8)}`} className="hist__art" />
            <div>
              <strong className="t-display">{st.label}</strong>
              <span className="t-xs t-caps">{COLLECTION_BY_ID[st.collection_id]?.name} · {formatDayLong(localDay(us.unlocked_at))}</span>
              <span className="t-xs t-stone">{us.placed ? 'Estampado en el Pasaporte' : 'En la bandeja, por estampar'}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DeleteAccount() {
  const { profile, toast } = useApp();
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    if (text.trim().toUpperCase() !== 'ELIMINAR') return setErr('Escribe ELIMINAR para confirmar');
    setBusy(true);
    try { await api.deleteMyAccount(profile?.avatar_url ?? null); toast('Cuenta eliminada'); window.location.replace('/'); }
    catch (e2) { setErr(humanError(e2)); setBusy(false); }
  }
  return (
    <form className="form" onSubmit={submit}>
      <h2 className="form__title">Eliminar cuenta</h2>
      <p className="t-s">Se borrarán de forma permanente tu perfil, tu foto, tus favoritos, todos tus sellos y la composición de tu Pasaporte. No se puede deshacer.</p>
      <label className="field"><span>Escribe ELIMINAR para confirmar</span><input value={text} onChange={(e) => setText(e.target.value)} autoCapitalize="characters" /></label>
      {err && <p className="form__error">{err}</p>}
      <button className="btn btn--block" disabled={busy}>{busy ? 'Eliminando…' : 'Eliminar definitivamente'}</button>
    </form>
  );
}

function Password({ done }: { done: () => void }) {
  const { toast } = useApp();
  const [p1, setP1] = useState(''); const [p2, setP2] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('');
    const pb = passwordProblem(p1); if (pb) return setErr(pb);
    if (p1 !== p2) return setErr('Las contraseñas no coinciden');
    setBusy(true);
    const r = await supabase.auth.updateUser({ password: p1 });
    setBusy(false);
    if (r.error) return setErr(humanError(r.error));
    toast('Contraseña actualizada'); done();
  }
  return (
    <form className="form" onSubmit={submit}>
      <h2 className="form__title">Cambiar contraseña</h2>
      <label className="field"><span>Contraseña nueva</span><input type="password" value={p1} onChange={(e) => setP1(e.target.value)} autoComplete="new-password" /></label>
      <label className="field"><span>Repítela</span><input type="password" value={p2} onChange={(e) => setP2(e.target.value)} autoComplete="new-password" /></label>
      {err && <p className="form__error">{err}</p>}
      <button className="btn btn--block" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
    </form>
  );
}
