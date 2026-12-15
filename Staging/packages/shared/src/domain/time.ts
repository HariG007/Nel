/**
 * Server time in India Standard Time (UTC+05:30, no daylight saving).
 * Device clocks are never trusted (PRD 5.2): every function takes the server's `now`.
 * A "day key" is the IST calendar date as YYYY-MM-DD.
 */

export const IST_OFFSET_MIN = 330;
const MS_MIN = 60_000;
const MS_DAY = 86_400_000;

export type DayKey = string; // YYYY-MM-DD in IST

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isDayKey(v: string): v is DayKey {
  if (!DAY_KEY.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

function assertDayKey(v: string): void {
  if (!isDayKey(v)) throw new Error(`Invalid day key: ${v}`);
}

function assertDate(d: Date): void {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) throw new Error('Invalid date');
}

/** IST calendar day of an instant. */
export function istDayKey(at: Date): DayKey {
  assertDate(at);
  return new Date(at.getTime() + IST_OFFSET_MIN * MS_MIN).toISOString().slice(0, 10);
}

/** Minutes since IST midnight (0 to 1439). */
export function istMinuteOfDay(at: Date): number {
  assertDate(at);
  const shifted = new Date(at.getTime() + IST_OFFSET_MIN * MS_MIN);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

/** The instant of IST midnight that starts a day key. */
export function istStartOfDay(day: DayKey): Date {
  assertDayKey(day);
  return new Date(Date.parse(`${day}T00:00:00Z`) - IST_OFFSET_MIN * MS_MIN);
}

export function addDays(day: DayKey, n: number): DayKey {
  assertDayKey(day);
  if (!Number.isInteger(n)) throw new Error('Days must be a whole number');
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * MS_DAY).toISOString().slice(0, 10);
}

/** Whole days from a to b (b minus a). */
export function daysBetween(a: DayKey, b: DayKey): number {
  assertDayKey(a);
  assertDayKey(b);
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / MS_DAY);
}

/** Inclusive list of day keys from `from` to `to`. Empty when to < from. */
export function dayRange(from: DayKey, to: DayKey): DayKey[] {
  const n = daysBetween(from, to);
  const out: DayKey[] = [];
  for (let i = 0; i <= n; i++) out.push(addDays(from, i));
  return out;
}

/** Morning Window: 7:00 to 9:59 IST earns double XP (PRD 5.2, 10.1). */
export function isMorningWindow(at: Date): boolean {
  const m = istMinuteOfDay(at);
  return m >= 7 * 60 && m < 10 * 60;
}

/** "HH:MM" 24-hour to minutes. */
export function parseClock(hhmm: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m || !m[1] || !m[2]) throw new Error(`Invalid time: ${hhmm}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Quiet hours, default 22:00 to 06:00 (PRD 9.1). Handles windows that cross midnight.
 * Start is inclusive, end exclusive. Equal start and end means no quiet hours.
 */
export function isQuietHours(at: Date, start = '22:00', end = '06:00'): boolean {
  const s = parseClock(start);
  const e = parseClock(end);
  if (s === e) return false;
  const m = istMinuteOfDay(at);
  return s < e ? m >= s && m < e : m >= s || m < e;
}

/** Hours between two instants (b minus a). */
export function hoursBetween(a: Date, b: Date): number {
  assertDate(a);
  assertDate(b);
  return (b.getTime() - a.getTime()) / 3_600_000;
}

/**
 * A daily IST clock time ("07:30") as the phone's local hour and minute, for reminders scheduled on the phone.
 * `tzOffsetMin` is Date#getTimezoneOffset() (minutes behind UTC; -330 in India). Travellers keep IST days (PRD 16.4).
 */
export function istToLocalClock(hhmm: string, tzOffsetMin: number): { hour: number; minute: number } {
  const [h = 0, m = 0] = hhmm.split(':').map((x) => Number.parseInt(x, 10));
  const utc = h * 60 + m - 330;
  const local = (((utc - tzOffsetMin) % 1440) + 1440) % 1440;
  return { hour: Math.floor(local / 60), minute: local % 60 };
}

/** Short month names for labels like "harvests in Dec" (Tamil and Kannada drafts, reviewed with the rest). */
const MONTHS_SHORT: Record<'en' | 'ta' | 'kn', readonly string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ta: ['ஜன', 'பிப்', 'மார்', 'ஏப்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆக', 'செப்', 'அக்', 'நவ', 'டிச'],
  kn: ['ಜನ', 'ಫೆಬ್ರ', 'ಮಾರ್ಚ್', 'ಏಪ್ರಿ', 'ಮೇ', 'ಜೂನ್', 'ಜುಲೈ', 'ಆಗ', 'ಸೆಪ್ಟೆಂ', 'ಅಕ್ಟೋ', 'ನವೆಂ', 'ಡಿಸೆಂ'],
};

/** The IST calendar month of `at`, as a short name ("Dec"): monthly counts reset on IST month boundaries. */
export function istMonthShort(at: Date, locale: 'en' | 'ta' | 'kn'): string {
  const month = Number(istDayKey(at).slice(5, 7)) - 1;
  return MONTHS_SHORT[locale][month] ?? '';
}
