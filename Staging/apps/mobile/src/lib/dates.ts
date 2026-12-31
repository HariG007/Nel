import type { Locale, MessageKey } from '@nel/shared';

const TAG: Record<Locale, string> = { en: 'en-IN', ta: 'ta-IN', kn: 'kn-IN' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "16 Dec" for an IST day key, in the app language where the phone supports it. */
export function shortDay(day: string, locale: Locale): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  try {
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(TAG[locale], { day: 'numeric', month: 'short', timeZone: 'UTC' });
  } catch {
    return `${d} ${MONTHS[m - 1] ?? ''}`;
  }
}

const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "December 2026" for a "2026-12" month key, in the app language where the phone supports it. */
/** "Dec" for "2026-12" (short month, in the app language); the raw value if it is not a month. */
export function shortMonth(month: string, locale: Locale): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return month;
  try {
    return new Date(Date.UTC(y, m - 1, 15, 12)).toLocaleDateString(TAG[locale], { month: 'short', timeZone: 'UTC' });
  } catch {
    return MONTHS[m - 1] ?? month;
  }
}

export function monthLabel(month: string, locale: Locale): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  try {
    return new Date(Date.UTC(y, m - 1, 15, 12)).toLocaleDateString(TAG[locale], { month: 'long', year: 'numeric', timeZone: 'UTC' });
  } catch {
    return `${MONTHS_LONG[m - 1] ?? ''} ${y}`;
  }
}

/** "7:30 pm" for an hour and minute on the phone's clock. */
export function clockText(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

/** "7–8 am" for an hour of the day; "11 am–12 pm" when it crosses noon. */
export function hourSpan(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const next = (h + 1) % 24;
  const twelve = (n: number) => (n % 12 === 0 ? 12 : n % 12);
  const half = (n: number) => (n < 12 ? 'am' : 'pm');
  return half(h) === half(next) ? `${twelve(h)}–${twelve(next)} ${half(h)}` : `${twelve(h)} ${half(h)}–${twelve(next)} ${half(next)}`;
}

/** "Dec" for a "2026-12" month key, in the app language where the phone supports it. */
export function monthShort(month: string, locale: Locale): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  try {
    return new Date(Date.UTC(y, m - 1, 15, 12)).toLocaleDateString(TAG[locale], { month: 'short', timeZone: 'UTC' });
  } catch {
    return MONTHS[m - 1] ?? month;
  }
}

/** "Just now", "12 min ago", "5 h ago", "2 days ago": for things a few days old at most (an SOS, a tip). */
export function relativeTime(iso: string, t: (key: MessageKey, vars?: Record<string, string | number>) => string, now: Date = new Date()): string {
  const min = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return t('time.now');
  if (min < 60) return t('time.mins', { n: min });
  if (min < 24 * 60) return t('time.hours', { n: Math.floor(min / 60) });
  const days = Math.floor(min / (24 * 60));
  return days === 1 ? t('time.dayOne') : t('time.days', { n: days });
}

const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** "W" (or the app language's short weekday) for an IST day key, for the week strip. */
export function weekdayShort(day: string, locale: Locale): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return '';
  const at = new Date(Date.UTC(y, m - 1, d, 12));
  try {
    const s = at.toLocaleDateString(TAG[locale], { weekday: locale === 'en' ? 'narrow' : 'short', timeZone: 'UTC' });
    if (s && s.length <= 5) return s;
  } catch { /* fall back below */ }
  return WD[at.getUTCDay()] ?? '';
}

/** "23" for an IST day key. */
export function dateNum(day: string): string {
  return String(Number(day.slice(8, 10)) || '');
}

const MO_FIRST = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
/** The week's day names, Monday first, short enough for a seven-column grid ("Mo", "Tu"… in English). */
export function weekdayHeader(locale: Locale): string[] {
  if (locale === 'en') return MO_FIRST;
  // 21 Dec 2026 is a Monday.
  return MO_FIRST.map((fallback, i) => {
    try {
      const s = new Date(Date.UTC(2026, 11, 21 + i, 12)).toLocaleDateString(TAG[locale], { weekday: 'short', timeZone: 'UTC' });
      return s && s.length <= 5 ? s : fallback;
    } catch {
      return fallback;
    }
  });
}

/** "Dec 2026" for a "2026-12" month key, in the app language where the phone supports it. */
export function monthShortYear(month: string, locale: Locale): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m) return month;
  try {
    return new Date(Date.UTC(y, m - 1, 15, 12)).toLocaleDateString(TAG[locale], { month: 'short', year: 'numeric', timeZone: 'UTC' });
  } catch {
    return `${MONTHS[m - 1] ?? ''} ${y}`;
  }
}

const WD3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "Thu" for an IST day key (a short weekday that still reads on its own), in the app language where the phone supports it. */
export function weekdayMid(day: string, locale: Locale): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return '';
  const at = new Date(Date.UTC(y, m - 1, d, 12));
  try {
    const s = at.toLocaleDateString(TAG[locale], { weekday: 'short', timeZone: 'UTC' });
    if (s && s.length <= 8) return s.replace(/\.$/, '');
  } catch { /* fall back below */ }
  return WD3[at.getUTCDay()] ?? '';
}

/** "Thursday, 31 December" for screen readers. */
export function dayLong(day: string, locale: Locale): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  try {
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(TAG[locale], { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  } catch {
    return `${weekdayMid(day, locale)} ${d} ${MONTHS_LONG[m - 1] ?? ''}`;
  }
}

const WD_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** "Thursday" for an IST day key, in the app language where the phone supports it. */
export function weekdayLong(day: string, locale: Locale): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return '';
  const at = new Date(Date.UTC(y, m - 1, d, 12));
  try {
    const s = at.toLocaleDateString(TAG[locale], { weekday: 'long', timeZone: 'UTC' });
    if (s) return s;
  } catch { /* fall back below */ }
  return WD_LONG[at.getUTCDay()] ?? '';
}
