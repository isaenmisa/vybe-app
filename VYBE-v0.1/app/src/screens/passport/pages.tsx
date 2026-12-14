// Contenido de las páginas del Pasaporte
import type { Placement, Profile, Stamp, UserStamp } from '@vybe/shared';
import { COLLECTION_BY_ID, MONTHS_SHORT, collectionColor, dayToDate, formatStampDate, localDay, type CollectionId } from '@vybe/shared';
import { Avatar, Barcode, Blobs, LogoMark, StampArt, Star } from '../../components/brand';
import { PlacedStamp, SCALE_MAX, SCALE_MIN } from './PlacedStamp';
import { IconTray } from '../../components/icons';

/** Página de identidad: documento con foto, ID y datos */
export function IdPage({ profile, count }: { profile: Profile; count: number }) {
  const joined = dayToDate(localDay(profile.created_at));
  const mrzName = profile.display_name.normalize('NFD').replace(/[^\p{L}\s]/gu, '').toUpperCase().replace(/\s+/g, '<');
  const mrz1 = `P<VYB<${mrzName}`.padEnd(36, '<').slice(0, 36);
  const mrz2 = `${profile.public_id.replace(/-/g, '')}<<${String(count).padStart(3, '0')}<<GRANADA`.padEnd(36, '<').slice(0, 36);
  return (
    <div className="ppage ppage--id">
      <LogoMark className="ppage__wm-wolf" title="" />
      <header className="idp__head">
        <span className="t-display">Pasaporte cultural</span>
        <span className="idp__country">ES · GRA</span>
      </header>
      <hr className="rule" />
      <div className="idp__grid">
        <div className="idp__photo">
          <Avatar url={profile.avatar_url} name={profile.display_name} size={104} className="idp__avatar" />
          <Star className="idp__photo-star" />
        </div>
        <dl className="idp__data">
          <div><dt>Nombre / Name</dt><dd className="t-display">{profile.display_name}</dd></div>
          <div><dt>ID VYBE!</dt><dd data-testid="public-id">{profile.public_id}</dd></div>
          <div><dt>Miembro desde</dt><dd>{String(joined.getUTCDate()).padStart(2, '0')} {MONTHS_SHORT[joined.getUTCMonth()]} {joined.getUTCFullYear()}</dd></div>
          <div><dt>Procedencia</dt><dd>{profile.home_location || '—'}</dd></div>
        </dl>
      </div>
      <div className="idp__count">
        <span className="t-display" data-testid="stamp-count">{count}</span>
        <span>{count === 1 ? 'sello' : 'sellos'}<br />conseguidos</span>
      </div>
      <hr className="dash" />
      <Barcode value={profile.public_id} className="idp__barcode" />
      <p className="idp__mrz" aria-hidden="true">{mrz1}<br />{mrz2}</p>
    </div>
  );
}

/** Portadilla de colección: título, recuerdos (historial) y siluetas discretas */
export function IndexPage({ collection, owned, silhouettes }: { collection: CollectionId; owned: { stamp: Stamp; us: UserStamp }[]; silhouettes: Stamp[] }) {
  const c = COLLECTION_BY_ID[collection];
  const color = collectionColor(collection);
  return (
    <div className="ppage ppage--index" style={{ ['--cat' as string]: color }}>
      <Blobs className="ppage__wm-blobs" />
      <span className="ix__kicker">Colección</span>
      <h2 className="ix__title">{c.name}</h2>
      <span className="ix__band" />
      <p className="ix__count">{owned.length ? `${owned.length} ${owned.length === 1 ? 'recuerdo' : 'recuerdos'}` : 'Aún sin recuerdos'}</p>
      <ol className="ix__list">
        {owned.slice(-7).reverse().map(({ stamp }) => (
          <li key={stamp.id}><span>{formatStampDate(stamp.stamp_date)}</span><strong>{stamp.label}</strong></li>
        ))}
      </ol>
      {silhouettes.length > 0 && (
        <div className="ix__sil">
          <span className="ix__sil-label">Por descubrir</span>
          <div className="ix__sil-row">
            {silhouettes.slice(0, 3).map((s) => <StampArt key={s.id} stamp={s} silhouette className="ix__sil-art" />)}
          </div>
        </div>
      )}
    </div>
  );
}

/** Página de sellos */
export function StampPage(props: {
  collection: CollectionId; page: number; total: number;
  placements: Placement[]; stamps: Map<string, Stamp>;
  selected: string | null; stamping: string | null; trayHasMatching: boolean;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<Placement>, commit: boolean) => void;
  onReturn: (id: string) => void;
}) {
  const { collection, page, total, placements, stamps, selected, stamping } = props;
  const c = COLLECTION_BY_ID[collection];
  const sel = placements.find((p) => p.stamp_id === selected) ?? null;
  const rot = (a: number) => { let x = ((a + 180) % 360 + 360) % 360 - 180; if (x === -180) x = 180; return x; };
  return (
    <div className="ppage ppage--stamps" style={{ ['--cat' as string]: collectionColor(collection) }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) props.onSelect(null); }}>
      <header className="sp__head" aria-hidden="true">
        <span>{c.short}</span><span className="sp__dots" /><span>{page + 1}/{total}</span>
      </header>
      <Star className="ppage__wm-star" />
      {placements.length === 0 && (
        <p className="sp__hint">{props.trayHasMatching ? 'Arrastra aquí un sello desde la bandeja' : 'Página en blanco'}</p>
      )}
      {placements.map((pl) => {
        const st = stamps.get(pl.stamp_id); if (!st) return null;
        return (
          <PlacedStamp key={pl.stamp_id} stamp={st} p={pl} selected={selected === pl.stamp_id} stamping={stamping === pl.stamp_id}
            onSelect={() => props.onSelect(pl.stamp_id)}
            onChange={(patch, commit) => props.onChange(pl.stamp_id, patch, commit)}
            />
        );
      })}
      {sel && (
        // barra de herramientas dentro de la página: siempre alcanzable aunque el sello esté en un borde
        <div className="sp__tools" role="toolbar" aria-label="Editar sello" onPointerDown={(e) => e.stopPropagation()}
          ref={(n) => { if (n && !n.dataset.bound) { n.dataset.bound = '1'; n.addEventListener('mousedown', (e) => e.stopPropagation()); n.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true }); } }}>
          <button aria-label="Girar a la izquierda" onClick={() => props.onChange(sel.stamp_id, { rotation: rot(sel.rotation - 15) }, true)}>⟲</button>
          <button aria-label="Girar a la derecha" onClick={() => props.onChange(sel.stamp_id, { rotation: rot(sel.rotation + 15) }, true)}>⟳</button>
          <button aria-label="Más pequeño" onClick={() => props.onChange(sel.stamp_id, { scale: Math.max(SCALE_MIN, +(sel.scale - 0.12).toFixed(2)) }, true)}>−</button>
          <button aria-label="Más grande" onClick={() => props.onChange(sel.stamp_id, { scale: Math.min(SCALE_MAX, +(sel.scale + 0.12).toFixed(2)) }, true)}>+</button>
          <button className="sp__tray" aria-label="Devolver a la bandeja" onClick={() => props.onReturn(sel.stamp_id)}><IconTray /></button>
        </div>
      )}
      <footer className="sp__foot" aria-hidden="true">VYBE! · {String(page + 1).padStart(2, '0')}</footer>
    </div>
  );
}

export function EndPage({ publicId }: { publicId: string }) {
  return (
    <div className="ppage ppage--end">
      <LogoMark className="end__wolf" title="" />
      <p className="end__txt t-display">Cada sello,<br />una salida.</p>
      <Barcode value={publicId + '-end'} className="end__barcode" />
      <span className="end__id">{publicId}</span>
    </div>
  );
}
