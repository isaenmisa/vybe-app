import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Session } from '@supabase/supabase-js';
import '@fontsource/archivo-black/400.css';
import '@fontsource/silkscreen/400.css';
import './admin.css';
import { supabase } from './supabase';
import { LOGO } from '@vybe/shared';
import { Events } from './Events';
import { Venues } from './Venues';
import { Stats } from './Stats';
import { Users } from './Users';

type Tab = 'events' | 'venues' | 'stats' | 'users';

function Logo({ className }: { className?: string }) {
  return <svg viewBox={LOGO.viewBox} className={className} aria-label="VYBE!"><path d={LOGO.d} fill="currentColor" fillRule="evenodd" /></svg>;
}

function Admin() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('events');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!session) { setIsAdmin(null); return; }
    supabase.from('admins').select('user_id').eq('user_id', session.user.id).maybeSingle().then(({ data }) => setIsAdmin(!!data));
  }, [session]);

  if (session === undefined) return <div className="a-center">Cargando…</div>;
  if (!session) return <Login />;
  if (isAdmin === null) return <div className="a-center">Comprobando permisos…</div>;
  if (!isAdmin) return (
    <div className="a-center a-stack">
      <Logo className="a-logo-big" />
      <h1 className="a-h1">Acceso restringido</h1>
      <p>Esta cuenta no tiene permisos de administración.</p>
      <button className="a-btn" onClick={() => supabase.auth.signOut()}>Salir</button>
    </div>
  );

  return (
    <div className="a-shell">
      <aside className="a-side">
        <div className="a-brand"><Logo className="a-logo" /><span>VYBE!<small>Administración</small></span></div>
        <nav>
          {([['events', 'Eventos'], ['venues', 'Espacios'], ['stats', 'Asistencia'], ['users', 'Usuarios y sellos']] as [Tab, string][]).map(([k, l]) => (
            <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}>{l}</button>
          ))}
        </nav>
        <div className="a-side__foot">
          <span>{session.user.email}</span>
          <button className="a-link" onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
        </div>
      </aside>
      <main className="a-main">
        {tab === 'events' && <Events />}
        {tab === 'venues' && <Venues />}
        {tab === 'stats' && <Stats />}
        {tab === 'users' && <Users />}
      </main>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState(''); const [pass, setPass] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return (
    <div className="a-center">
      <form className="a-login" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr('');
        const r = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pass });
        setBusy(false); if (r.error) setErr('Credenciales incorrectas');
      }}>
        <Logo className="a-logo-big" />
        <h1 className="a-h1">Administración</h1>
        <label className="a-field"><span>Correo</span><input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="username" required /></label>
        <label className="a-field"><span>Contraseña</span><input value={pass} onChange={(e) => setPass(e.target.value)} type="password" autoComplete="current-password" required /></label>
        {err && <p className="a-error">{err}</p>}
        <button className="a-btn" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Admin /></StrictMode>);
