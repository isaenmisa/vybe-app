// PASAPORTE VYBE!: perfil personal + libro de sellos con estampación manual.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { COLLECTIONS, COLLECTION_BY_ID, collectionColor, type CollectionId, type Placement, type Stamp } from '@vybe/shared';
import { useApp } from '../../state/session';
import * as api from '../../lib/api';
import { tap } from '../../lib/device';
import { humanError } from '../../lib/supabase';
import { StampArt, Star } from '../../components/brand';
import { IconBack, IconEdit, IconPlus, IconQr, IconTray } from '../../components/icons';
import { Book, type BookHandle, type BookPage } from './Book';
import { EndPage, IdPage, IndexPage, StampPage } from './pages';
import { ProfileSheet } from './ProfileSheet';
import './passport.css';

type Drag = { stamp: Stamp; x: number; y: number } | null;

export default function Passport({ active }: { active: boolean }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { profile, session, userStamps, stamps, toast, refreshStamps } = useApp();
  const uid = session!.user.id;
  const [placements, setPlacements] = useState<Map<string, Placement>>(new Map());
  const [pages, setPages] = useState<Record<string, number>>({});
  const [catalog, setCatalog] = useState<Stamp[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  const [current, setCurrent] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [stamping, setStamping] = useState<string | null>(null);
  const [trayOpen, setTrayOpen] = useState(false);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag>(null);
  const [sheet, setSheet] = useState(false);
  const [saving, setSaving] = useState(0);
  const book = useRef<BookHandle>(null);

  // ---------------------------------------------------------------- datos
  const load = useCallback(async () => {
    setLoadErr('');
    try {
      const [pl, pg, cat] = await Promise.all([api.myPlacements(uid), api.myPages(uid), api.recentStampsCatalog(), refreshStamps()]);
      setPlacements(new Map(pl.map((p) => [p.stamp_id, p]))); setPages(pg); setCatalog(cat); setLoaded(true);
    } catch (e) { setLoadErr(humanError(e)); }
  }, [refreshStamps, uid]);
  useEffect(() => { void load(); }, [load]);
  // al volver a la pestaña, sincronizar (otro dispositivo pudo cambiar la composición)
  const wasActive = useRef(active);
  useEffect(() => { if (active && !wasActive.current) void load(); wasActive.current = active; }, [active, load]);

  // ---------------------------------------------------------------- estructura del libro
  const pageCount = (c: string) => Math.max(pages[c] ?? 2, 1);
  const structure = useMemo(() => {
    const keys: { key: string; kind: 'id' | 'index' | 'stamps' | 'end'; collection?: CollectionId; page?: number }[] = [{ key: 'id', kind: 'id' }];
    for (const c of COLLECTIONS) {
      keys.push({ key: `${c.id}:index`, kind: 'index', collection: c.id });
      for (let i = 0; i < pageCount(c.id); i++) keys.push({ key: `${c.id}:${i}`, kind: 'stamps', collection: c.id, page: i });
    }
    keys.push({ key: 'end', kind: 'end' });
    return keys;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages]);
  const indexOf = (key: string) => structure.findIndex((k) => k.key === key);
  // pasar a una página que aún no existe (p. ej. recién añadida) cuando el libro se actualice
  const pendingFlip = useRef<string | null>(null);
  useEffect(() => {
    const key = pendingFlip.current; if (!key) return;
    const i = structure.findIndex((k) => k.key === key);
    if (i >= 0) { pendingFlip.current = null; setTimeout(() => book.current?.flipTo(i), 60); }
  }, [structure]);
  const here = structure[current] ?? structure[0];
  const hereCollection = here.collection ?? null;

  const ownedStamps = useMemo(() => [...userStamps.values()].map((us) => ({ us, stamp: stamps.get(us.stamp_id) })).filter((x): x is { us: typeof x.us; stamp: Stamp } => !!x.stamp), [userStamps, stamps]);
  const tray = useMemo(() => ownedStamps.filter((o) => !placements.has(o.stamp.id)).map((o) => o.stamp), [ownedStamps, placements]);

  // ---------------------------------------------------------------- tamaño del libro
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = stage.current; if (!el) return;
    const fit = () => {
      const W = el.clientWidth - 28, H = el.clientHeight - 8;
      if (W <= 0 || H <= 0) return;
      const ratio = 1.42; // proporción de pasaporte
      const pw = Math.floor(Math.min(W, H / ratio, 460));
      setSize((s) => (Math.abs(s.w - pw) > 4 ? { w: pw, h: Math.floor(pw * ratio) } : s));
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    return () => ro.disconnect();
  }, [loaded, active]);

  // ---------------------------------------------------------------- guardado
  const timers = useRef(new Map<string, number>());
  const persist = useCallback((p: Placement) => {
    const t = timers.current.get(p.stamp_id); if (t) clearTimeout(t);
    setSaving((n) => n + 1);
    timers.current.set(p.stamp_id, window.setTimeout(async () => {
      try { await api.savePlacement(uid, p); } catch (e) { toast(humanError(e), 'error'); void load(); } finally { setSaving((n) => Math.max(0, n - 1)); }
    }, 350));
  }, [uid, toast, load]);

  const change = useCallback((id: string, patch: Partial<Placement>, commit: boolean) => {
    setPlacements((m) => {
      const cur = m.get(id); if (!cur) return m;
      const next = { ...cur, ...patch };
      const n = new Map(m); n.set(id, next);
      if (commit) persist(next);
      return n;
    });
  }, [persist]);

  const select = (id: string | null) => {
    setSelected(id);
    if (id) setPlacements((m) => { // traer al frente
      const cur = m.get(id); if (!cur) return m;
      const top = Math.max(0, ...[...m.values()].filter((x) => x.collection_id === cur.collection_id && x.page === cur.page).map((x) => x.z));
      if (cur.z === top) return m;
      const n = new Map(m); const next = { ...cur, z: top + 1 }; n.set(id, next); persist(next); return n;
    });
  };

  async function returnToTray(id: string) {
    const prev = placements.get(id); if (!prev) return;
    setPlacements((m) => { const n = new Map(m); n.delete(id); return n; });
    setSelected(null);
    try { await api.removePlacement(uid, id); toast('Sello devuelto a la bandeja'); }
    catch (e) { toast(humanError(e), 'error'); setPlacements((m) => new Map(m).set(id, prev)); }
  }

  /** Estampar: el usuario decide la página y la posición */
  function stampAt(stamp: Stamp, pageKey: string, x: number, y: number) {
    const target = structure.find((k) => k.key === pageKey);
    if (!target || target.kind !== 'stamps') { toast('Suelta el sello sobre una página de sellos', 'error'); return; }
    if (target.collection !== stamp.collection_id) {
      toast(`Este sello va en «${COLLECTION_BY_ID[stamp.collection_id].name}»`, 'error');
      book.current?.flipTo(indexOf(`${stamp.collection_id}:0`));
      return;
    }
    const onPage = [...placements.values()].filter((p) => p.collection_id === target.collection && p.page === target.page);
    const p: Placement = {
      stamp_id: stamp.id, collection_id: stamp.collection_id, page: target.page!,
      x: Math.min(0.92, Math.max(0.08, x)), y: Math.min(0.92, Math.max(0.1, y)),
      scale: 1, rotation: Math.round((Math.random() * 24 - 12) * 10) / 10, z: Math.max(0, ...onPage.map((q) => q.z)) + 1,
    };
    setPlacements((m) => new Map(m).set(stamp.id, p));
    setStamping(stamp.id); setSelected(null); setHighlight(null);
    setTimeout(() => void tap('heavy'), 420);
    setTimeout(() => setStamping(null), 1300);
    persist(p);
  }

  // ---------------------------------------------------------------- arrastre desde la bandeja
  const dragRef = useRef<{ stamp: Stamp; sx: number; sy: number; started: boolean; id: number } | null>(null);
  function trayDown(e: React.PointerEvent, stamp: Stamp) {
    dragRef.current = { stamp, sx: e.clientX, sy: e.clientY, started: false, id: e.pointerId };
  }
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = dragRef.current; if (!d || d.id !== e.pointerId) return;
      if (!d.started) {
        const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
        if (dy < -12 && Math.abs(dy) > Math.abs(dx)) { d.started = true; setTrayOpen(false); }
        else if (Math.abs(dx) > 14) { dragRef.current = null; return; } // desplazamiento horizontal de la bandeja
        else return;
      }
      e.preventDefault();
      setDrag({ stamp: d.stamp, x: e.clientX, y: e.clientY });
    };
    const up = (e: PointerEvent) => {
      const d = dragRef.current; if (!d || d.id !== e.pointerId) return;
      dragRef.current = null;
      if (!d.started) return;
      setDrag(null);
      const target = document.elementsFromPoint(e.clientX, e.clientY).find((n) => (n as HTMLElement).dataset?.pkey) as HTMLElement | undefined;
      if (!target) { toast('Suelta el sello sobre una página', 'error'); setTrayOpen(true); return; }
      const r = target.getBoundingClientRect();
      stampAt(d.stamp, target.dataset.pkey!, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  });

  /** Alternativa sin arrastre: estampar en el centro de la página visible */
  function stampHere(stamp: Stamp) {
    if (here.kind !== 'stamps' || here.collection !== stamp.collection_id) {
      book.current?.flipTo(indexOf(`${stamp.collection_id}:0`));
      setHighlight(stamp.id);
      toast(`Abre una página de «${COLLECTION_BY_ID[stamp.collection_id].short}» y suelta el sello`);
      return;
    }
    setTrayOpen(false);
    stampAt(stamp, here.key, 0.5 + (Math.random() - 0.5) * 0.2, 0.48 + (Math.random() - 0.5) * 0.2);
  }

  // ?estampar=<id>: viene de «Sello conseguido»
  useEffect(() => {
    const id = params.get('estampar'); if (!id || !loaded) return;
    const st = stamps.get(id);
    if (st) {
      setHighlight(id); setTrayOpen(true);
      setTimeout(() => book.current?.flipTo(indexOf(`${st.collection_id}:0`)), 400);
    }
    params.delete('estampar'); setParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, loaded, stamps]);

  // ---------------------------------------------------------------- páginas
  async function addPage() {
    if (!hereCollection) return;
    const n = pageCount(hereCollection) + 1;
    setPages((p) => ({ ...p, [hereCollection]: n }));
    pendingFlip.current = `${hereCollection}:${n - 1}`;
    try { await api.setPages(uid, hereCollection, n); }
    catch (e) { toast(humanError(e), 'error'); void load(); }
  }
  const lastEmpty = hereCollection && pageCount(hereCollection) > 1 &&
    ![...placements.values()].some((p) => p.collection_id === hereCollection && p.page === pageCount(hereCollection) - 1);
  async function removeLastPage() {
    if (!hereCollection || !lastEmpty) return;
    const n = pageCount(hereCollection) - 1;
    try { await api.setPages(uid, hereCollection, n); setPages((p) => ({ ...p, [hereCollection]: n })); }
    catch (e) { toast(humanError(e), 'error'); }
  }

  const bookPages: BookPage[] = useMemo(() => structure.map((k) => ({
    key: k.key,
    hard: k.kind === 'id' || k.kind === 'end',
    className: `page--${k.kind}`,
    render: () => {
      if (k.kind === 'id') return profile ? <IdPage profile={profile} count={userStamps.size} /> : null;
      if (k.kind === 'end') return <EndPage publicId={profile?.public_id ?? ''} />;
      if (k.kind === 'index') {
        const owned = ownedStamps.filter((o) => o.stamp.collection_id === k.collection).sort((a, b) => a.stamp.stamp_date.localeCompare(b.stamp.stamp_date));
        const sil = catalog.filter((s) => s.collection_id === k.collection && !userStamps.has(s.id));
        return <IndexPage collection={k.collection!} owned={owned} silhouettes={sil} />;
      }
      return (
        <StampPage collection={k.collection!} page={k.page!} total={pageCount(k.collection!)}
          placements={[...placements.values()].filter((p) => p.collection_id === k.collection && p.page === k.page)}
          stamps={stamps} selected={selected} stamping={stamping}
          trayHasMatching={tray.some((t) => t.collection_id === k.collection)}
          onSelect={select} onChange={change} onReturn={returnToTray} />
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [structure, profile, userStamps, ownedStamps, catalog, placements, stamps, selected, stamping, tray]);

  if (!profile) return null;

  return (
    <div className="passport" onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('.pstamp')) setSelected(null); }}>
      <header className="pp-top">
        <div>
          <h1 className="pp-top__title">Pasaporte</h1>
          <span className="pp-top__sub">{profile.public_id}{saving ? ' · guardando…' : ''}</span>
        </div>
        <div className="pp-top__actions">
          <button className="icon-btn icon-btn--ink" onClick={() => navigate('/escanear')} aria-label="Escanear QR de un evento"><IconQr /></button>
          <button className="icon-btn icon-btn--ink" onClick={() => setSheet(true)} aria-label="Mi perfil y ajustes"><IconEdit /></button>
        </div>
      </header>

      <nav className="pp-tabs" aria-label="Colecciones">
        <button className={here.kind === 'id' ? 'is-on' : ''} onClick={() => book.current?.flipTo(0)}>ID</button>
        {COLLECTIONS.map((c) => (
          <button key={c.id} className={hereCollection === c.id ? 'is-on' : ''} style={{ ['--cat' as string]: collectionColor(c.id) }}
            onClick={() => book.current?.flipTo(indexOf(`${c.id}:index`))}>
            <i />{c.short}
          </button>
        ))}
      </nav>

      <div ref={stage} className="pp-stage">
        {loadErr && <div className="empty pp-empty"><h3>Sin conexión</h3><p>{loadErr}</p><button className="btn btn--paper btn--small" onClick={load}>Reintentar</button></div>}
        {!loaded && !loadErr && <Star className="spinner pp-spinner" />}
        {loaded && size.w > 0 && (
          <Book ref={book} pages={bookPages} pageWidth={size.w} pageHeight={size.h} onFlip={(i) => { setCurrent(i); setSelected(null); }} />
        )}
      </div>

      <div className="pp-controls">
        <button className="icon-btn" onClick={() => book.current?.prev()} aria-label="Página anterior" disabled={current === 0}><IconBack /></button>
        {here.kind === 'stamps' ? (
          <span className="pp-controls__mid">
            <button className="chip chip--dark" onClick={addPage}><IconPlus /> Página</button>
            {lastEmpty && here.page === pageCount(hereCollection!) - 1 && <button className="chip chip--dark" onClick={removeLastPage}>Quitar</button>}
          </span>
        ) : <span className="pp-controls__mid pp-controls__hint">Desliza para pasar página</span>}
        <button className="icon-btn flip-x" onClick={() => book.current?.next()} aria-label="Página siguiente" disabled={current >= structure.length - 1}><IconBack /></button>
        <button className={`tray-btn ${tray.length ? 'has-items' : ''}`} onClick={() => setTrayOpen((v) => !v)} aria-expanded={trayOpen} aria-label={`Bandeja de sellos por estampar: ${tray.length}`}>
          <IconTray /><b>{tray.length}</b>
        </button>
      </div>

      {trayOpen && (
        <div className="tray" role="dialog" aria-label="Sellos por estampar">
          <header className="tray__head">
            <h2 className="t-display">Por estampar</h2>
            <span className="t-xs">{tray.length ? 'Arrastra un sello hacia arriba, hasta la página' : ''}</span>
          </header>
          {tray.length === 0 ? (
            <p className="tray__empty">Tu bandeja está vacía. Asiste a un evento y escanea su QR para conseguir sellos nuevos.</p>
          ) : (
            <ul className="tray__list">
              {tray.map((s) => (
                <li key={s.id} className={highlight === s.id ? 'is-new' : ''}>
                  <div className="tray__item" onPointerDown={(e) => trayDown(e, s)} data-tray={s.id}>
                    <StampArt stamp={s} uid={`t-${s.id.slice(0, 8)}`} className="tray__art" />
                  </div>
                  <span className="tray__label">{s.label}</span>
                  <button className="tray__place" onClick={() => stampHere(s)}>Estampar aquí</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {drag && (
        <div className="drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <StampArt stamp={drag.stamp} uid={`g-${drag.stamp.id.slice(0, 8)}`} />
        </div>
      )}

      {sheet && <ProfileSheet onClose={() => setSheet(false)} />}
    </div>
  );
}
