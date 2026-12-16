import type { Locale } from '@nel/shared';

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
