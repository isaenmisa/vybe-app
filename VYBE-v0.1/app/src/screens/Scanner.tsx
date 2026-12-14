// Lector QR → validación de asistencia en el servidor → sello desbloqueado.
// La ubicación solo se pide si el evento la exige, y siempre con permiso.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import QrScanner from 'qr-scanner';
import { COLLECTION_BY_ID, formatDayLong, localDay, type RedeemResult, type Stamp } from '@vybe/shared';
import { StampArt, Star } from '../components/brand';
import { IconBack, IconQr } from '../components/icons';
import { useApp } from '../state/session';
import * as api from '../lib/api';
import { getLocation, tap } from '../lib/device';
import { humanError } from '../lib/supabase';

type Phase = 'intro' | 'camera' | 'manual' | 'checking' | 'ask-location' | 'done' | 'error';

const MESSAGES: Record<string, (r: RedeemResult & { ok: false }) => string> = {
  invalid_code: () => 'Este código no pertenece a ningún evento VYBE!.',
  already: () => 'Ya tienes este sello en tu colección.',
  not_available: () => 'Este evento ya no está disponible.',
  too_early: (r) => `Aún es pronto: la validación se abre el ${r.opens_at ? `${formatDayLong(localDay(r.opens_at))} a las ${new Date(r.opens_at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })}` : 'día del evento'}.`,
  too_late: () => 'El plazo para validar este evento ha terminado.',
  too_far: (r) => `Parece que no estás en el lugar del evento${r.distance_m ? ` (a unos ${r.distance_m > 1000 ? `${(r.distance_m / 1000).toFixed(1)} km` : `${r.distance_m} m`})` : ''}.`,
  location_required: () => 'Este evento necesita confirmar que estás allí.',
  rate_limited: () => 'Demasiados intentos seguidos. Espera unos minutos.',
};

export function Scanner({ onClose }: { onClose: () => void }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refreshStamps, profile, toast } = useApp();
  const [phase, setPhase] = useState<Phase>('intro');
  const [message, setMessage] = useState('');
  const [code, setCode] = useState('');
  const [unlocked, setUnlocked] = useState<Stamp | null>(null);
  const [resultEvent, setResultEvent] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const scanner = useRef<QrScanner | null>(null);
  const pending = useRef('');

  const stopCamera = () => { scanner.current?.stop(); scanner.current?.destroy(); scanner.current = null; };
  useEffect(() => stopCamera, []);

  const redeem = useCallback(async (raw: string, withLocation = false) => {
    pending.current = raw; setPhase('checking'); stopCamera();
    try {
      let pos = null;
      if (withLocation) {
        const loc = await getLocation();
        if (!loc.ok) { setMessage(loc.reason === 'denied' ? 'Sin permiso de ubicación no podemos validar este evento. Puedes activarlo en los ajustes del teléfono.' : 'No hemos podido obtener tu ubicación. Inténtalo al aire libre o con el GPS activado.'); setPhase('error'); return; }
        pos = loc.pos;
      }
      const r = await api.redeemStamp(raw, pos);
      setResultEvent(r.event_id ?? null);
      if (r.ok) {
        await refreshStamps();
        const st: Stamp = { id: r.stamp_id, event_id: r.event_id, collection_id: r.collection_id, label: r.label, stamp_date: r.stamp_date, place_label: r.place, design: r.design, image_url: r.image_url };
        void tap('heavy');
        if (profile?.preferences.notify_stamps === false) { toast(`Sello conseguido: ${r.label}`); navigate(`/pasaporte?estampar=${r.stamp_id}`, { replace: true }); return; }
        setUnlocked(st); setPhase('done');
      } else if (r.result === 'location_required' && !withLocation) {
        setPhase('ask-location');
      } else {
        setMessage(MESSAGES[r.result]?.(r) ?? 'No se ha podido validar.'); setPhase('error');
      }
    } catch (e) { setMessage(humanError(e)); setPhase('error'); }
  }, [refreshStamps, profile, toast, navigate]);

  // QR abierto desde un enlace (cámara del sistema → app)
  useEffect(() => { const c = params.get('code'); if (c) void redeem(c); }, [params, redeem]);

  async function startCamera() {
    setPhase('camera'); setMessage('');
    await new Promise((r) => setTimeout(r, 50));
    try {
      if (!(await QrScanner.hasCamera())) throw new Error('nocam');
      const s = new QrScanner(videoRef.current!, (res) => { void redeem(res.data); }, { returnDetailedScanResult: true, preferredCamera: 'environment', maxScansPerSecond: 6 });
      scanner.current = s;
      await s.start();
    } catch (e) {
      stopCamera();
      const denied = String((e as Error)?.message || e).toLowerCase().includes('denied') || (e as Error)?.name === 'NotAllowedError';
      setMessage(denied ? 'Sin permiso de cámara. Actívalo en los ajustes o escribe el código.' : 'No encontramos una cámara disponible. Escribe el código impreso bajo el QR.');
      setPhase('manual');
    }
  }

  function submitManual(e: FormEvent) {
    e.preventDefault();
    if (code.trim().length < 6) return setMessage('El código impreso bajo el QR tiene más caracteres.');
    void redeem(code.trim());
  }

  if (phase === 'done' && unlocked) {
    return <StampUnlocked stamp={unlocked} onStamp={() => navigate(`/pasaporte?estampar=${unlocked.id}`, { replace: true })} onLater={onClose} />;
  }

  return (
    <div className="overlay scanner" role="dialog" aria-label="Validar asistencia">
      <header className="scanner__bar">
        <button className="icon-btn" onClick={() => { stopCamera(); onClose(); }} aria-label="Cerrar"><IconBack /></button>
        <span className="t-display">Validar asistencia</span>
        <span style={{ width: 42 }} />
      </header>

      <div className={`scanner__stage ${phase === 'camera' ? 'is-live' : ''}`}>
        <video ref={videoRef} className="scanner__video" playsInline muted />
        <div className="scanner__frame" aria-hidden="true"><i /><i /><i /><i /></div>
        {phase !== 'camera' && <div className="scanner__placeholder"><IconQr /><Star className="scanner__star" /></div>}
      </div>

      <div className="scanner__panel">
        {phase === 'intro' && <>
          <p className="t-s">Al llegar al evento, busca el cartel con el código QR de VYBE! y escanéalo para desbloquear su sello.</p>
          <button className="btn btn--block" onClick={startCamera}>Activar cámara</button>
          <button className="link-btn" onClick={() => setPhase('manual')}>Escribir el código</button>
        </>}
        {phase === 'camera' && <p className="t-s t-caps" role="status">Apunta al código QR…</p>}
        {phase === 'manual' && (
          <form className="form" onSubmit={submitManual}>
            {message && <p className="form__error" role="alert">{message}</p>}
            <label className="field"><span>Código del cartel</span><input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="Ej. Hk3n…" /></label>
            <button className="btn btn--block">Validar</button>
            <button type="button" className="link-btn" onClick={startCamera}>Usar la cámara</button>
          </form>
        )}
        {phase === 'checking' && <div className="center-row" role="status"><Star className="spinner" /> <span className="t-caps t-s">Comprobando…</span></div>}
        {phase === 'ask-location' && <>
          <p className="t-s">Para este evento necesitamos comprobar que estás en el lugar. Usaremos tu ubicación una sola vez; solo se guarda redondeada como prueba de la validación.</p>
          <button className="btn btn--block" onClick={() => redeem(pending.current, true)}>Usar mi ubicación</button>
          <button className="link-btn" onClick={onClose}>Ahora no</button>
        </>}
        {phase === 'error' && <>
          <p className="scanner__msg" role="alert">{message}</p>
          <button className="btn btn--block" onClick={() => { setCode(''); setMessage(''); setPhase('intro'); }}>Volver a intentarlo</button>
          {resultEvent && <button className="link-btn" onClick={() => navigate(`/evento/${resultEvent}`, { replace: true })}>Ver el evento</button>}
        </>}
      </div>
    </div>
  );
}

/** Confirmación de sello conseguido: el sello cae sobre el papel con tinta */
export function StampUnlocked({ stamp, onStamp, onLater }: { stamp: Stamp; onStamp: () => void; onLater: () => void }) {
  return (
    <div className="overlay unlocked" role="dialog" aria-label="Sello conseguido">
      <div className="unlocked__paper">
        <span className="unlocked__kicker t-caps t-xs">Nuevo recuerdo · {COLLECTION_BY_ID[stamp.collection_id]?.name}</span>
        <div className="unlocked__stage">
          <span className="ink-splash" aria-hidden="true" />
          <StampArt stamp={stamp} uid={`u-${stamp.id.slice(0, 6)}`} className="unlocked__stamp" />
        </div>
        <h1 className="unlocked__title">¡Sello conseguido!</h1>
        <p className="t-s t-stone">{stamp.label} · {formatDayLong(stamp.stamp_date)}</p>
        <hr className="dash" />
        <p className="t-xs t-stone">Ya está en tu bandeja. Tú decides dónde estamparlo en tu Pasaporte.</p>
        <button className="btn btn--block" onClick={onStamp}>Estampar en mi Pasaporte</button>
        <button className="link-btn" onClick={onLater}>Más tarde</button>
      </div>
    </div>
  );
}
