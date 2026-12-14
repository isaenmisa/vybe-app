// Bienvenida · registro · inicio de sesión · recuperación de contraseña
import { useRef, useState, type FormEvent } from 'react';
import { supabase, humanError, RESET_REDIRECT } from '../lib/supabase';
import { squareJpeg } from '../lib/device';
import { PENDING_AVATAR_KEY, useApp } from '../state/session';
import { Blobs, LogoMark, Star } from '../components/brand';
import { IconBack } from '../components/icons';
import * as api from '../lib/api';

type Mode = 'register' | 'login' | 'forgot' | 'verify-phone' | 'check-email';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Normaliza teléfonos españoles (9 cifras → +34) */
export function normalizePhone(v: string) {
  const d = v.replace(/[\s().-]/g, '');
  if (/^[6789]\d{8}$/.test(d)) return `+34${d}`;
  if (/^00\d+$/.test(d)) return `+${d.slice(2)}`;
  return d;
}
const isPhone = (v: string) => /^\+\d{8,15}$/.test(normalizePhone(v));
export function passwordProblem(p: string) {
  if (p.length < 8) return 'Mínimo 8 caracteres';
  if (!/[A-Za-zÀ-ÿ]/.test(p) || !/\d/.test(p)) return 'Combina letras y números';
  return null;
}

export function Welcome() {
  const [mode, setMode] = useState<Mode>('register');
  const [pendingPhone, setPendingPhone] = useState('');
  const [phoneFlow, setPhoneFlow] = useState<'signup' | 'recovery'>('signup');
  const [notice, setNotice] = useState('');

  return (
    <div className="welcome">
      <header className="welcome__hero">
        <div className="welcome__halftone" aria-hidden="true" />
        <Blobs className="welcome__blobs" />
        <Star className="welcome__star" />
        <LogoMark className="welcome__wolf" />
        <h1 className="welcome__title">VYBE!</h1>
        <p className="welcome__tag">Calendario cultural · Granada</p>
      </header>

      <section className="welcome__panel">
        {(mode === 'register' || mode === 'login') && (
          <div className="seg" role="tablist" aria-label="Acceso">
            <button role="tab" aria-selected={mode === 'register'} onClick={() => setMode('register')}>Crear cuenta</button>
            <button role="tab" aria-selected={mode === 'login'} onClick={() => setMode('login')}>Entrar</button>
          </div>
        )}
        {mode === 'register' && <RegisterForm onPhoneOtp={(p) => { setPendingPhone(p); setPhoneFlow('signup'); setMode('verify-phone'); }} onCheckEmail={(m) => { setNotice(m); setMode('check-email'); }} />}
        {mode === 'login' && <LoginForm onForgot={() => setMode('forgot')} />}
        {mode === 'forgot' && <ForgotForm onBack={() => setMode('login')} onPhoneCode={(p) => { setPendingPhone(p); setPhoneFlow('recovery'); setMode('verify-phone'); }} />}
        {mode === 'verify-phone' && <VerifyPhone phone={pendingPhone} flow={phoneFlow} onBack={() => setMode(phoneFlow === 'signup' ? 'register' : 'forgot')} />}
        {mode === 'check-email' && (
          <div className="form">
            <h2 className="form__title">Revisa tu correo</h2>
            <p className="t-s">{notice}</p>
            <button className="btn btn--ghost btn--block" onClick={() => setMode('login')}>Ya lo he confirmado · Entrar</button>
          </div>
        )}
      </section>
    </div>
  );
}

function Field({ label, error, ...input }: { label: string; error?: string | null } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field" data-invalid={!!error}>
      <span>{label}</span>
      <input {...input} aria-invalid={!!error} />
      {error && <em className="field-error">{error}</em>}
    </label>
  );
}

function RegisterForm({ onPhoneOtp, onCheckEmail }: { onPhoneOtp: (phone: string) => void; onCheckEmail: (msg: string) => void }) {
  const { refreshProfile } = useApp();
  const [via, setVia] = useState<'email' | 'phone'>('email');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [home, setHome] = useState('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function pickPhoto(f?: File) {
    if (!f) return;
    if (!f.type.startsWith('image/')) return setErrors((e) => ({ ...e, photo: 'Elige una imagen' }));
    if (f.size > 15 * 1024 * 1024) return setErrors((e) => ({ ...e, photo: 'La imagen supera 15 MB' }));
    try {
      const jpeg = await squareJpeg(f);
      setPhoto(jpeg); setPreview(URL.createObjectURL(jpeg)); setErrors((e) => ({ ...e, photo: null }));
    } catch { setErrors((e) => ({ ...e, photo: 'No se pudo leer la imagen' })); }
  }

  function validate() {
    const e: Record<string, string | null> = {};
    if (!photo) e.photo = 'Añade tu fotografía de perfil';
    if (!name.trim()) e.name = 'Escribe un nombre de perfil'; else if (name.trim().length > 40) e.name = 'Máximo 40 caracteres';
    if (via === 'email' && !EMAIL_RE.test(contact.trim())) e.contact = 'Correo no válido';
    if (via === 'phone' && !isPhone(contact)) e.contact = 'Teléfono no válido (ej. 612 345 678)';
    e.pass = passwordProblem(pass);
    if (pass2 !== pass) e.pass2 = 'Las contraseñas no coinciden';
    setErrors(e);
    return !Object.values(e).some(Boolean);
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault(); setFormError('');
    if (!validate()) return;
    setBusy(true);
    try {
      const data = { display_name: name.trim(), home_location: home.trim() || undefined };
      const res = via === 'email'
        ? await supabase.auth.signUp({ email: contact.trim().toLowerCase(), password: pass, options: { data, emailRedirectTo: RESET_REDIRECT.replace('/reset', '/') } })
        : await supabase.auth.signUp({ phone: normalizePhone(contact), password: pass, options: { data } });
      if (res.error) throw res.error;
      if (res.data.session) {
        // sesión inmediata: subir la foto ya
        const url = await api.uploadAvatar(res.data.session.user.id, photo!);
        await api.updateProfile(res.data.session.user.id, { avatar_url: url });
        await refreshProfile();
      } else {
        // la cuenta requiere confirmación: guardamos la foto para subirla al entrar
        const reader = new FileReader();
        await new Promise((ok) => { reader.onload = ok; reader.readAsDataURL(photo!); });
        localStorage.setItem(PENDING_AVATAR_KEY, String(reader.result));
        if (via === 'phone') onPhoneOtp(normalizePhone(contact));
        else onCheckEmail(`Te hemos enviado un enlace a ${contact.trim()} para confirmar tu cuenta.`);
      }
    } catch (e) { setFormError(humanError(e)); } finally { setBusy(false); }
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="photo-pick">
        <button type="button" className={`photo-pick__btn ${errors.photo ? 'is-invalid' : ''}`} onClick={() => fileRef.current?.click()} aria-label="Elegir fotografía de perfil">
          {preview ? <img src={preview} alt="Tu fotografía" /> : <><Star className="photo-pick__star" /><span>+ Foto</span></>}
        </button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => pickPhoto(e.target.files?.[0])} data-testid="photo-input" />
        <div className="photo-pick__txt">
          <strong className="t-display">Tu foto de pasaporte</strong>
          <span className="t-xs t-stone">Aparecerá en tu documento VYBE!</span>
          {errors.photo && <em className="field-error">{errors.photo}</em>}
        </div>
      </div>
      <Field label="Nombre de perfil" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="nickname" maxLength={40} />
      <div className="seg seg--small" role="radiogroup" aria-label="Registrarse con">
        <button type="button" role="radio" aria-checked={via === 'email'} onClick={() => setVia('email')}>Correo</button>
        <button type="button" role="radio" aria-checked={via === 'phone'} onClick={() => setVia('phone')}>Teléfono</button>
      </div>
      <Field label={via === 'email' ? 'Correo electrónico' : 'Teléfono'} value={contact} onChange={(e) => setContact(e.target.value)} error={errors.contact}
        type={via === 'email' ? 'email' : 'tel'} inputMode={via === 'email' ? 'email' : 'tel'} autoComplete={via === 'email' ? 'email' : 'tel'} placeholder={via === 'email' ? 'tu@correo.com' : '612 345 678'} />
      <Field label="Contraseña" type="password" value={pass} onChange={(e) => setPass(e.target.value)} error={errors.pass} autoComplete="new-password" />
      <Field label="Repite la contraseña" type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} error={errors.pass2} autoComplete="new-password" />
      <Field label="Procedencia (opcional)" value={home} onChange={(e) => setHome(e.target.value)} maxLength={80} placeholder="Granada" />
      {formError && <p className="form__error" role="alert">{formError}</p>}
      <button className="btn btn--block" disabled={busy}>{busy ? 'Creando…' : 'Crear mi pasaporte'}</button>
    </form>
  );
}

function LoginForm({ onForgot }: { onForgot: () => void }) {
  const [id, setId] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [fieldErr, setFieldErr] = useState<Record<string, string | null>>({});

  async function submit(ev: FormEvent) {
    ev.preventDefault(); setErr('');
    const e = { id: EMAIL_RE.test(id.trim()) || isPhone(id) ? null : 'Escribe tu correo o teléfono', pass: pass ? null : 'Escribe tu contraseña' };
    setFieldErr(e); if (e.id || e.pass) return;
    setBusy(true);
    const res = EMAIL_RE.test(id.trim())
      ? await supabase.auth.signInWithPassword({ email: id.trim().toLowerCase(), password: pass })
      : await supabase.auth.signInWithPassword({ phone: normalizePhone(id), password: pass });
    setBusy(false);
    if (res.error) setErr(humanError(res.error));
  }
  return (
    <form className="form" onSubmit={submit} noValidate>
      <Field label="Correo o teléfono" value={id} onChange={(e) => setId(e.target.value)} error={fieldErr.id} autoComplete="username" inputMode="email" />
      <Field label="Contraseña" type="password" value={pass} onChange={(e) => setPass(e.target.value)} error={fieldErr.pass} autoComplete="current-password" />
      {err && <p className="form__error" role="alert">{err}</p>}
      <button className="btn btn--block" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      <button type="button" className="link-btn" onClick={onForgot}>¿Olvidaste tu contraseña?</button>
    </form>
  );
}

function ForgotForm({ onBack, onPhoneCode }: { onBack: () => void; onPhoneCode: (phone: string) => void }) {
  const [id, setId] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  async function submit(ev: FormEvent) {
    ev.preventDefault(); setErr('');
    const email = EMAIL_RE.test(id.trim());
    if (!email && !isPhone(id)) return setErr('Escribe el correo o teléfono de tu cuenta.');
    setBusy(true);
    try {
      if (email) {
        const r = await supabase.auth.resetPasswordForEmail(id.trim().toLowerCase(), { redirectTo: RESET_REDIRECT });
        if (r.error) throw r.error;
        setSent(true);
      } else {
        const r = await supabase.auth.signInWithOtp({ phone: normalizePhone(id), options: { shouldCreateUser: false } });
        if (r.error) throw r.error;
        onPhoneCode(normalizePhone(id));
      }
    } catch (e) { setErr(humanError(e)); } finally { setBusy(false); }
  }
  return (
    <form className="form" onSubmit={submit} noValidate>
      <button type="button" className="form__back" onClick={onBack}><IconBack /> Volver</button>
      <h2 className="form__title">Recuperar contraseña</h2>
      {sent
        ? <p className="t-s" role="status">Si existe una cuenta con ese correo, recibirás un enlace para crear una contraseña nueva.</p>
        : <>
            <p className="t-s t-stone">Te enviaremos un enlace por correo o un código por SMS.</p>
            <Field label="Correo o teléfono" value={id} onChange={(e) => setId(e.target.value)} autoComplete="username" />
            {err && <p className="form__error" role="alert">{err}</p>}
            <button className="btn btn--block" disabled={busy}>{busy ? 'Enviando…' : 'Enviar'}</button>
          </>}
    </form>
  );
}

function VerifyPhone({ phone, flow, onBack }: { phone: string; flow: 'signup' | 'recovery'; onBack: () => void }) {
  const { setRecovery } = useApp();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function submit(ev: FormEvent) {
    ev.preventDefault(); setErr('');
    if (!/^\d{6}$/.test(code.trim())) return setErr('El código tiene 6 cifras.');
    setBusy(true);
    const r = await supabase.auth.verifyOtp({ phone, token: code.trim(), type: 'sms' });
    setBusy(false);
    if (r.error) return setErr(humanError(r.error));
    if (flow === 'recovery') setRecovery(true);
  }
  return (
    <form className="form" onSubmit={submit} noValidate>
      <button type="button" className="form__back" onClick={onBack}><IconBack /> Volver</button>
      <h2 className="form__title">Código SMS</h2>
      <p className="t-s t-stone">Escribe el código que hemos enviado a {phone}.</p>
      <Field label="Código" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} />
      {err && <p className="form__error" role="alert">{err}</p>}
      <button className="btn btn--block" disabled={busy}>{busy ? 'Comprobando…' : 'Confirmar'}</button>
    </form>
  );
}
