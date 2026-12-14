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

/** "7:30 pm" for an hour and minute on the phone's clock. */
export function clockText(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}
