import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, humanError } from '../lib/supabase';
import { useApp } from '../state/session';
import { LogoMark } from '../components/brand';
import { passwordProblem } from './Welcome';

export function ResetPassword() {
  const { session, setRecovery, toast } = useApp();
  const navigate = useNavigate();
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(ev: FormEvent) {
    ev.preventDefault(); setErr('');
    const p = passwordProblem(pass); if (p) return setErr(p);
    if (pass !== pass2) return setErr('Las contraseñas no coinciden');
    setBusy(true);
    const r = await supabase.auth.updateUser({ password: pass });
    setBusy(false);
    if (r.error) return setErr(humanError(r.error));
    setRecovery(false);
    toast('Contraseña actualizada');
    navigate('/', { replace: true });
  }

  return (
    <div className="welcome welcome--plain">
      <section className="welcome__panel">
        <LogoMark className="reset__wolf" />
        {!session ? (
          <div className="form">
            <h2 className="form__title">Enlace no válido</h2>
            <p className="t-s t-stone">El enlace ha caducado o ya se ha usado. Pide uno nuevo desde «¿Olvidaste tu contraseña?».</p>
            <button className="btn btn--block" onClick={() => { setRecovery(false); navigate('/', { replace: true }); }}>Volver</button>
          </div>
        ) : (
          <form className="form" onSubmit={submit} noValidate>
            <h2 className="form__title">Nueva contraseña</h2>
            <label className="field"><span>Contraseña nueva</span><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" /></label>
            <label className="field"><span>Repítela</span><input type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" /></label>
            {err && <p className="form__error" role="alert">{err}</p>}
            <button className="btn btn--block" disabled={busy}>{busy ? 'Guardando…' : 'Guardar contraseña'}</button>
          </form>
        )}
      </section>
    </div>
  );
}
