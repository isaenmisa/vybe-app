// Solo en desarrollo (/__sellos): galería de todos los diseños de sello y carteles
import { COLLECTIONS, type StampShape } from '@vybe/shared';
import { Poster, StampArt } from '../components/brand';

const SHAPES: StampShape[] = ['circle', 'oval', 'ticket', 'frame', 'hexagon', 'record', 'scallop'];
const LABELS = ['Directo: guitarras y ruido', 'Cineclub: noches de ciencia ficción', 'Exposición: tipografías de la ciudad', 'Ruta al amanecer', 'Sesión DJ: vinilo y nada más', 'Taller de cerámica'];

export function StampGallery() {
  return (
    <div style={{ height: '100%', overflow: 'auto', padding: 16 }}>
      <h1 className="t-display" style={{ fontSize: 30, marginBottom: 12 }}>Sellos</h1>
      {COLLECTIONS.map((c, ci) => (
        <section key={c.id} style={{ marginBottom: 18 }}>
          <h2 className="t-display" style={{ fontSize: 16 }}>{c.name}</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {[0, 1, 2].map((i) => (
              <StampArt key={i} stamp={{ id: `${c.id}-${i}-x`, collection_id: c.id, label: LABELS[ci], stamp_date: '2026-12-14', place_label: 'Sala Planta Baja', design: { seed: 1000 + i * 37 + ci, ...(i === 2 ? { shape: SHAPES[(ci + 3) % SHAPES.length] } : {}) } }} uid={`${c.id}${i}`} style={{ mixBlendMode: 'multiply' }} />
            ))}
          </div>
        </section>
      ))}
      <h1 className="t-display" style={{ fontSize: 30, margin: '12px 0' }}>Carteles</h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
        {['musica', 'arte', 'cine', 'naturaleza', 'talleres', 'musica'].map((c, i) => (
          <Poster key={i} ev={{ id: `poster-${i}-abc`, title: 'x', category_id: c, venue_name: 'Centro Lorca' }} className="gallery-poster" />
        ))}
      </div>
    </div>
  );
}
