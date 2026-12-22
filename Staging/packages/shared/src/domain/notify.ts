/**
 * Notifications, calm by design (PRD 9): one social push a day at most (the digest), care reminders on the phone,
 * quiet hours, per-category opt-out, at most 2 instant alerts a week, and an inbox for everything. Pure, on IST.
 */
import { inQuietHours, type QuietHours } from './onboarding.ts';
import { addDays, istDayKey, type DayKey } from './time.ts';

export type NotifyCategory = 'care' | 'harvest' | 'sos' | 'social' | 'polls';
export const NOTIFY_CATEGORIES: readonly NotifyCategory[] = ['care', 'harvest', 'sos', 'social', 'polls'];

export type InboxKindName = 'care' | 'harvest_reveal' | 'streak' | 'social' | 'poll' | 'system' | 'partner' | 'snap';

/** Which switch governs an inbox item. System notes (account, recap) and partner offers have no push of their own. */
export function categoryOf(kind: InboxKindName): NotifyCategory | null {
  switch (kind) {
    case 'care': return 'care';
    case 'harvest_reveal': return 'harvest';
    case 'streak': return 'sos';
    case 'social':
    case 'snap': return 'social'; // snaps sent to you are Highlights in the digest (PRD 7.14)
    case 'poll': return 'polls';
    default: return null;
  }
}

/** The digest's order (PRD 9.2): your care today first, then harvests, requests for help, nudges, highlights, polls. */
export const DIGEST_ORDER: readonly InboxKindName[] = ['care', 'harvest_reveal', 'streak', 'snap', 'social', 'system', 'poll'];

export interface DigestCandidate { id: string; kind: InboxKindName; title: string; at: string; read: boolean }

export interface DigestPlan {
  /** Null when nothing matters today: no notification is sent (PRD 9.1 skip logic). */
  lead: DigestCandidate | null;
  count: number;
  /** The care line is dropped when the grower already checked in today. */
  skippedCare: boolean;
}

/**
 * What today's digest would say: unread items from today in priority order, without categories the person turned
 * off, and without the check-in reminder once they have checked in.
 */
export function planDigest(items: readonly DigestCandidate[], o: { now: Date; enabled: Record<NotifyCategory, boolean>; checkedInToday: boolean }): DigestPlan {
  const today = istDayKey(o.now);
  let skippedCare = false;
  const picked = items.filter((it) => {
    if (it.read || istDayKey(new Date(it.at)) !== today) return false;
    const cat = categoryOf(it.kind);
    if (cat && !o.enabled[cat]) return false;
    if (it.kind === 'care' && o.checkedInToday) { skippedCare = true; return false; }
    return true;
  });
  picked.sort((a, b) => DIGEST_ORDER.indexOf(a.kind) - DIGEST_ORDER.indexOf(b.kind) || (a.at < b.at ? 1 : -1));
  return { lead: picked[0] ?? null, count: picked.length, skippedCare };
}

/** A digest time must sit outside quiet hours (PRD 9.1). */
export function digestTimeOk(hhmm: string, quiet: QuietHours): boolean {
  return /^\d{2}:\d{2}$/.test(hhmm) && !inQuietHours(hhmm, quiet);
}

/** The next moment the digest goes out, as an IST day and time: today if the time is still ahead, else tomorrow. */
export function nextDigest(now: Date, hhmm: string, changedOn: DayKey | null = null): { day: DayKey; time: string; today: boolean } {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const nowMin = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const day = istDayKey(now);
  // A time changed today applies from tomorrow, so nobody gets two digests or none on the day of the change (PRD 16.7).
  const today = changedOn !== day && h * 60 + m > nowMin;
  return { day: today ? day : addDays(day, 1), time: hhmm, today };
}

/** Instant alerts (streak at risk, Plant SOS) skip the digest, at most 2 a week (PRD 9.2). */
export const INSTANT_PER_WEEK = 2;
export function canSendInstant(sentInLast7Days: number): boolean {
  return sentInLast7Days < INSTANT_PER_WEEK;
}

export type InboxFilter = 'all' | 'unread';
export const INBOX_FILTERS: readonly InboxFilter[] = ['all', 'unread'];

export function unreadCount(items: readonly { read: boolean }[]): number {
  return items.reduce((n, i) => n + (i.read ? 0 : 1), 0);
}

/** Newest first; unread only when asked. */
export function inboxView<T extends { read: boolean; at: string; id: string }>(items: readonly T[], filter: InboxFilter): T[] {
  return [...items].filter((i) => filter === 'all' || !i.read).sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1));
}

/** Quiet-hour choices offered in settings, and digest times. */
export const QUIET_CHOICES: readonly QuietHours[] = [
  { start: '22:00', end: '06:00' }, { start: '21:00', end: '07:00' }, { start: '23:00', end: '06:00' }, { start: '22:00', end: '08:00' },
];
export const DIGEST_TIMES = ['07:00', '08:00', '09:00', '12:30', '18:00', '20:00'] as const;

/** Care-reminder times offered in settings (the same as onboarding). */
export const REMINDER_TIMES = ['06:30', '07:00', '07:30', '08:00', '09:00', '12:30', '18:00', '20:00'] as const;

/**
 * New quiet hours can swallow the chosen reminder or digest time: move each to the nearest offered time after it that
 * is outside the new quiet hours (wrapping round the day), so one tap never leaves settings the server would refuse.
 */
export function timesForQuiet(q: QuietHours, current: { reminderTime: string; digestTime: string }): { quietHours: QuietHours; reminderTime: string; digestTime: string } {
  const fit = (time: string, choices: readonly string[]): string => {
    if (!inQuietHours(time, q)) return time;
    const after = [...choices.filter((c) => c > time), ...choices.filter((c) => c <= time)];
    return after.find((c) => !inQuietHours(c, q)) ?? time;
  };
  return { quietHours: q, reminderTime: fit(current.reminderTime, REMINDER_TIMES), digestTime: fit(current.digestTime, DIGEST_TIMES) };
}

/** The IST clock time ("HH:MM") of an instant, for the time printed on an inbox row. */
export function istHhmm(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 330 * 60_000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** Only links inside the app open from an inbox row. */
export function safeInboxLink(link: string | null): string | null {
  return link && /^\/[a-z0-9_\-/]*$/i.test(link) && !link.startsWith('//') ? link : null;
}
