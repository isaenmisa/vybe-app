// Iconografía propia de VYBE!: trazo grueso, terminaciones redondas,
// misma familia que las formas del logotipo. Sin librerías genéricas.
import { STAR } from '@vybe/shared';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
type I = { className?: string; filled?: boolean };

export const IconSearch = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" {...S} /><path d="M15.5 15.5 21 21" {...S} strokeWidth={3} /></svg>
);
export const IconHome = ({ className, filled }: I) => (
  <svg viewBox={STAR.viewBox} className={className} aria-hidden="true">
    <path d={STAR.d} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={filled ? 0 : 34} strokeLinejoin="round" />
  </svg>
);
export const IconMap = ({ className, filled }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path d="M12 22s7-6.4 7-12a7 7 0 1 0-14 0c0 5.6 7 12 7 12Z" {...S} fill={filled ? 'currentColor' : 'none'} />
    <circle cx="12" cy="10" r="2.6" fill={filled ? 'var(--paper)' : 'currentColor'} />
  </svg>
);
export const IconPassport = ({ className, filled }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="4.5" y="2.8" width="15" height="18.4" rx="2" {...S} fill={filled ? 'currentColor' : 'none'} />
    <circle cx="12" cy="10.5" r="3.6" {...S} stroke={filled ? 'var(--paper)' : 'currentColor'} strokeWidth={2} strokeDasharray="2.2 1.8" />
    <path d="M8.5 17h7" {...S} stroke={filled ? 'var(--paper)' : 'currentColor'} strokeWidth={2} />
  </svg>
);
export const IconBookmark = ({ className, filled }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    {filled
      ? <path d={'M12 3.2l2 5.3 5.6.3-4.4 3.5 1.5 5.4L12 14.6l-4.7 3.1 1.5-5.4-4.4-3.5 5.6-.3Z'} fill="currentColor" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" />
      : <><path d="M12 5v14M5 12h14" {...S} strokeWidth={2.8} /></>}
  </svg>
);
export const IconClose = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" {...S} strokeWidth={2.8} /></svg>
);
export const IconBack = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M15 5l-7 7 7 7" {...S} strokeWidth={2.8} /></svg>
);
export const IconQr = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1" {...S} /><rect x="14" y="3.5" width="6.5" height="6.5" rx="1" {...S} />
    <rect x="3.5" y="14" width="6.5" height="6.5" rx="1" {...S} />
    <path d="M14 14h2.5v2.5M20.5 14v.01M14 20.5h.01M18 18h2.5v2.5" {...S} />
  </svg>
);
export const IconLocate = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><circle cx="12" cy="12" r="6.5" {...S} /><circle cx="12" cy="12" r="2.2" fill="currentColor" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" {...S} /></svg>
);
export const IconPin = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M12 21s6-5.6 6-10.4a6 6 0 1 0-12 0C6 15.4 12 21 12 21Z" {...S} /><circle cx="12" cy="10.5" r="2" fill="currentColor" /></svg>
);
export const IconClock = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><circle cx="12" cy="12" r="8.5" {...S} /><path d="M12 7.5V12l3 2" {...S} /></svg>
);
export const IconTicket = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M3.5 7.5h17v3a1.8 1.8 0 0 0 0 3v3h-17v-3a1.8 1.8 0 0 0 0-3Z" {...S} /><path d="M14 8v8" {...S} strokeDasharray="1.6 2" /></svg>
);
export const IconEdit = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M4 20l1-4.5L15.5 5l3.5 3.5L8.5 19Z" {...S} /><path d="M13.5 7l3.5 3.5" {...S} /></svg>
);
export const IconTray = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M3.5 13.5l2.5-8h12l2.5 8v5h-17Z" {...S} /><path d="M3.5 13.5h5l1 2.5h5l1-2.5h5" {...S} /></svg>
);
export const IconRotate = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4" {...S} /></svg>
);
export const IconPlus = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M12 5v14M5 12h14" {...S} strokeWidth={2.8} /></svg>
);
export const IconArrowDown = ({ className }: I) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true"><path d="M12 4v15M6 13l6 6 6-6" {...S} strokeWidth={2.6} /></svg>
);
/** Flecha decorativa naranja de continuidad (no es un botón) */
export const ContinuityArrow = ({ className }: I) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <path d="M8 10c4 18 14 30 34 34" fill="none" stroke="#FF6900" strokeWidth="6" strokeLinecap="round" />
    <path d="M34 34l10 10-13 5" fill="none" stroke="#FF6900" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
