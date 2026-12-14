import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { App as CapApp } from '@capacitor/app';
import { useApp } from './state/session';
import { configError, supabase } from './lib/supabase';
import { isNative } from './lib/device';
import { LogoMark, Star } from './components/brand';
import { IconHome, IconMap, IconPassport } from './components/icons';
import { Welcome } from './screens/Welcome';
import { ResetPassword } from './screens/ResetPassword';
import { Home } from './screens/home/Home';
import { Search } from './screens/Search';
import { EventDetail } from './screens/EventDetail';
import { Scanner } from './screens/Scanner';
import { StampGallery } from './screens/StampGallery';

const MapScreen = lazy(() => import('./screens/map/MapScreen'));
const Passport = lazy(() => import('./screens/passport/Passport'));

const TABS = [
  { path: '/', label: 'Inicio', Icon: IconHome },
  { path: '/mapa', label: 'Mapa', Icon: IconMap },
  { path: '/pasaporte', label: 'Pasaporte', Icon: IconPassport },
] as const;

export function App() {
  const { ready, session, recovery, toasts } = useApp();
  const loc = useLocation();
  const navigate = useNavigate();

  // Enlaces profundos en la app nativa: recuperación de contraseña y QR escaneado con la cámara del sistema
  useEffect(() => {
    if (!isNative()) return;
    const sub = CapApp.addListener('appUrlOpen', async ({ url }) => {
      const hash = url.split('#')[1];
      if (hash) {
        const p = new URLSearchParams(hash);
        const at = p.get('access_token'), rt = p.get('refresh_token');
        if (at && rt) await supabase.auth.setSession({ access_token: at, refresh_token: rt });
        if (p.get('type') === 'recovery') navigate('/reset');
        return;
      }
      const m = url.match(/\/s\/([A-Za-z0-9]+)/);
      if (m) navigate(`/escanear?code=${m[1]}`);
    });
    return () => { void sub.then((s) => s.remove()); };
  }, [navigate]);

  let content;
  if (import.meta.env.DEV && loc.pathname === '/__sellos') content = <StampGallery />;
  else if (configError) content = <ConfigMissing />;
  else if (!ready) content = <Splash />;
  else if (recovery || loc.pathname === '/reset') content = <ResetPassword />;
  else if (!session) content = <Welcome />;
  else content = <Shell />;

  return (
    <div className="app-frame">
      {content}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.tone}`}><Star />{t.text}</div>
        ))}
      </div>
    </div>
  );
}

function Shell() {
  const loc = useLocation();
  const navigate = useNavigate();
  const lastTab = useRef('/');
  const isTab = TABS.some((t) => t.path === loc.pathname);
  if (isTab) lastTab.current = loc.pathname;
  const tab = lastTab.current;
  // las secciones pesadas se montan la primera vez que se visitan y se conservan
  const [visited, setVisited] = useState<Set<string>>(() => new Set([tab]));
  useEffect(() => { setVisited((v) => (v.has(tab) ? v : new Set(v).add(tab))); }, [tab]);

  const eventMatch = matchPath('/evento/:id', loc.pathname);
  const close = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(tab, { replace: true }));

  // Botón atrás de Android
  useEffect(() => {
    if (!isNative()) return;
    const sub = CapApp.addListener('backButton', () => {
      if (!isTab) close(); else if (tab !== '/') navigate('/'); else void CapApp.minimizeApp();
    });
    return () => { void sub.then((s) => s.remove()); };
  });

  return (
    <>
      <main className="screen" hidden={tab !== '/'} aria-label="Inicio"><Home /></main>
      {visited.has('/mapa') && (
        <main className="screen screen--fixed" hidden={tab !== '/mapa'} aria-label="Mapa">
          <Suspense fallback={<Loading />}><MapScreen active={tab === '/mapa' && isTab} /></Suspense>
        </main>
      )}
      {visited.has('/pasaporte') && (
        <main className="screen screen--fixed passport-screen" hidden={tab !== '/pasaporte'} aria-label="Pasaporte">
          <Suspense fallback={<Loading />}><Passport active={tab === '/pasaporte' && isTab} /></Suspense>
        </main>
      )}

      <nav className="tabbar" aria-label="Navegación principal">
        {TABS.map(({ path, label, Icon }) => (
          <button key={path} aria-current={tab === path ? 'page' : undefined} onClick={() => navigate(path)}>
            <span className="tab-ink"><Icon filled={tab === path} /></span>
            {label}
          </button>
        ))}
      </nav>

      {loc.pathname === '/buscar' && <Search onClose={close} />}
      {eventMatch && <EventDetail id={eventMatch.params.id!} onClose={close} />}
      {loc.pathname === '/escanear' && <Scanner onClose={close} />}
    </>
  );
}

function Splash() {
  return (
    <div className="splash">
      <LogoMark className="splash__wolf" />
      <span className="t-display splash__word">VYBE!</span>
    </div>
  );
}
function Loading() {
  return <div className="center-fill"><Star className="spinner" /></div>;
}
function ConfigMissing() {
  return (
    <div className="empty" style={{ height: '100%', alignContent: 'center' }}>
      <LogoMark className="splash__wolf" />
      <h3>Falta la configuración</h3>
      <p>{configError}</p>
    </div>
  );
}
