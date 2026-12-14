// Fechas en la zona horaria de la ciudad (Granada → Europe/Madrid).
// Los "días" del calendario son fechas locales 'YYYY-MM-DD'.

export const TZ = 'Europe/Madrid';
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MONTHS_SHORT = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
/** Semana que empieza en lunes (uso en España) */
export const WEEKDAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

const parts = (d: Date, tz = TZ) => {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const o = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  return { y: +o.year, m: +o.month, d: +o.day, hh: o.hour, mm: o.minute };
};

/** 'YYYY-MM-DD' local de un instante */
export function localDay(iso: string | Date, tz = TZ): string {
  const p = parts(typeof iso === 'string' ? new Date(iso) : iso, tz);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}
export const todayLocal = (tz = TZ) => localDay(new Date(), tz);
export function localTime(iso: string, tz = TZ) { const p = parts(new Date(iso), tz); return `${p.hh}:${p.mm}`; }

/** Aritmética de fechas sobre 'YYYY-MM-DD' (sin zona: mediodía UTC evita saltos de horario) */
export const dayToDate = (day: string) => new Date(`${day}T12:00:00Z`);
export const dateToDay = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => { const d = dayToDate(day); d.setUTCDate(d.getUTCDate() + n); return dateToDay(d); };
/** 0 = lunes … 6 = domingo */
export const weekdayIndex = (day: string) => (dayToDate(day).getUTCDay() + 6) % 7;
export const startOfWeek = (day: string) => addDays(day, -weekdayIndex(day));
export const startOfMonth = (day: string) => day.slice(0, 8) + '01';
export function addMonths(day: string, n: number) {
  const d = dayToDate(startOfMonth(day)); d.setUTCMonth(d.getUTCMonth() + n); return dateToDay(d);
}
export function daysInMonth(day: string) { const d = dayToDate(startOfMonth(day)); d.setUTCMonth(d.getUTCMonth() + 1, 0); return d.getUTCDate(); }
/** Rejilla mensual (semanas de lunes a domingo), con null en huecos */
export function monthGrid(day: string): (string | null)[][] {
  const first = startOfMonth(day); const lead = weekdayIndex(first); const n = daysInMonth(day);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
/** Instante UTC del inicio de un día local (para consultas) */
export function dayStartUtc(day: string, tz = TZ): string {
  // busca el desfase de la zona para ese día
  const guess = new Date(`${day}T00:00:00Z`);
  const p = parts(guess, tz);
  const shownAsUtc = Date.UTC(p.y, p.m - 1, p.d, +p.hh, +p.mm);
  return new Date(guess.getTime() - (shownAsUtc - guess.getTime())).toISOString();
}

export function formatDayLong(day: string) {
  day = String(day).slice(0, 10);
  const d = dayToDate(day);
  return `${WEEKDAYS[weekdayIndex(day)]} ${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
}
export function formatStampDate(day: string) {
  const d = dayToDate(String(day).slice(0, 10));
  return `${String(d.getUTCDate()).padStart(2, '0')}·${MONTHS_SHORT[d.getUTCMonth()]}·${String(d.getUTCFullYear()).slice(2)}`;
}
export function formatRange(startIso: string, endIso: string | null, tz = TZ) {
  const sd = localDay(startIso, tz), ed = endIso ? localDay(endIso, tz) : sd;
  if (sd === ed) return `${formatDayLong(sd)} · ${localTime(startIso, tz)}${endIso ? `–${localTime(endIso, tz)}` : ''}`;
  return `Del ${formatDayLong(sd)} al ${formatDayLong(ed)}`;
}

/** Zona → UTC: '2026-12-14T21:00' (hora local de la ciudad) → ISO UTC */
export function zonedToUtc(local: string, tz = TZ): string {
  const [d, t = '00:00'] = local.split('T');
  const [y, m, day] = d.split('-').map(Number); const [hh, mm] = t.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, day, hh, mm);
  const offsetAt = (ms: number) => { const p = parts(new Date(ms), tz); return Date.UTC(p.y, p.m - 1, p.d, +p.hh, +p.mm) - ms; };
  let ts = guess - offsetAt(guess);
  ts = guess - offsetAt(ts);
  return new Date(ts).toISOString();
}
/** ISO UTC → valor para <input type="datetime-local"> en la zona de la ciudad */
export function utcToZonedInput(iso: string, tz = TZ): string {
  const p = parts(new Date(iso), tz);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}T${p.hh}:${p.mm}`;
}
