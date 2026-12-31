/**
 * What reaches the community feed (founder, 29 Dec 2026). Daily snaps stay in the grower's journal on their phone.
 * On a snap day followers see a photo-free "Snapped today · Day N" card they can cheer. Photos reach the feed
 * only as a post the grower chooses: at a milestone (7, 14, 30, 50 or 100 days of a plant's streak, a harvest, a
 * level-up), or once a week with the free weekly share. A post is one collage card: 1 to 7 journal photos, each
 * shrunk on the phone to a small picture (SHARE_PHOTO_PX), laid out in a fixed grid, together never more than
 * SHARE_MAX_BYTES. Pure rules on IST server time; the server applies the same.
 */
import { addDays, type DayKey } from './time.ts';
import { weekStart } from './wallet.ts';
import { COLLAGE_MAX } from './journal.ts';
import { checkPublicText } from './profile.ts';

export const MILESTONE_DAYS = [7, 14, 30, 50, 100] as const;
export type MilestoneKind = 'streak' | 'harvest' | 'level';
export type ShareKind = 'milestone' | 'weekly';

/** One free share each IST week (Monday to Sunday), not saved up. */
export const WEEKLY_SHARES = 1;
/** A milestone can be posted within this many days of reaching it. */
export const MILESTONE_POST_DAYS = 3;
/** Each collage photo is shrunk to this long edge before it leaves the phone. */
export const SHARE_PHOTO_PX = 480;
/** A whole collage is at most this big (about 60 to 120 KB in practice). */
export const SHARE_MAX_BYTES = 200 * 1024;
export const SHARE_PHOTO_MAX_BYTES = 60 * 1024;
/** A post's line: up to 200 characters on up to 4 lines (founder, 31 Dec 2026: room for a short passage). */
export const SHARE_CAPTION_MAX = 200;
export const SHARE_CAPTION_LINES = 4;
/** Posts leave the public feed after this many days (they stay in the grower's own journal). */
export const FEED_POST_DAYS = 90;

export interface Milestone {
  /** `${growId}:${kind}:${value}`: posted at most once. */
  id: string;
  growId: string;
  kind: MilestoneKind;
  /** Days for a streak, the level for a level-up, the grow's day for a harvest. */
  value: number;
  reachedOn: DayKey;
}

/** The streak milestone a snap day reached, if any. */
export function streakMilestoneFor(growId: string, streakDays: number, on: DayKey): Milestone | null {
  return (MILESTONE_DAYS as readonly number[]).includes(streakDays) ? { id: `${growId}:streak:${streakDays}`, growId, kind: 'streak', value: streakDays, reachedOn: on } : null;
}

/** The next streak milestone after `streakDays`, or null past the last. */
export function nextMilestone(streakDays: number): number | null {
  return MILESTONE_DAYS.find((d) => d > streakDays) ?? null;
}

export interface ShareState {
  weeklyLeft: number;
  /** Monday the next weekly share arrives, when this week's is used. */
  nextWeeklyOn: DayKey | null;
  /** Milestones reached in the last MILESTONE_POST_DAYS days and not yet posted. */
  milestones: Milestone[];
}

export function shareState(o: { today: DayKey; weeklyUsedOn: readonly DayKey[]; reached: readonly Milestone[]; posted: readonly string[] }): ShareState {
  const week = weekStart(o.today);
  const used = o.weeklyUsedOn.filter((d) => weekStart(d) === week).length;
  const weeklyLeft = Math.max(0, WEEKLY_SHARES - used);
  const milestones = o.reached
    .filter((m) => !o.posted.includes(m.id) && m.reachedOn <= o.today && m.reachedOn >= addDays(o.today, -MILESTONE_POST_DAYS))
    .sort((a, b) => (a.reachedOn < b.reachedOn ? 1 : -1));
  return { weeklyLeft, nextWeeklyOn: weeklyLeft > 0 ? null : addDays(week, 7), milestones };
}

export interface ShareInput {
  growId: string;
  kind: ShareKind;
  /** For a milestone post: which one. */
  milestoneId?: string | null;
  /** The collage photos, oldest first: each one's size after shrinking. */
  photos: Array<{ day: DayKey; bytes: number; width: number; height: number }>;
  caption: string;
}

export type ShareCheck =
  | { ok: true }
  | { ok: false; reason: 'no_weekly' | 'milestone_gone' | 'not_yours' | 'too_big' | 'bad_collage' | 'caption' | 'caption_link' | 'caption_contact' | 'caption_markup' };

/** A post's line as it will be shown: cleaned, 4 lines at most, no link, contact or markup (it is public). */
export function checkShareCaption(raw: unknown) {
  return checkPublicText(raw, SHARE_CAPTION_MAX, SHARE_CAPTION_LINES);
}

const CAPTION_REASON = { too_long: 'caption', link: 'caption_link', contact: 'caption_contact', markup: 'caption_markup' } as const;

/** Whether a post may go to the feed. */
export function canShare(input: ShareInput, s: ShareState, myGrows: readonly string[]): ShareCheck {
  if (!myGrows.includes(input.growId)) return { ok: false, reason: 'not_yours' };
  const ph = Array.isArray(input.photos) ? input.photos : [];
  if (ph.length < 1 || ph.length > COLLAGE_MAX) return { ok: false, reason: 'bad_collage' };
  if (new Set(ph.map((p) => p.day)).size !== ph.length) return { ok: false, reason: 'bad_collage' };
  for (const p of ph) {
    if (!(p.width >= 100 && p.width <= SHARE_PHOTO_PX && p.height >= 100 && p.height <= SHARE_PHOTO_PX)) return { ok: false, reason: 'bad_collage' };
    if (!(p.bytes > 0 && p.bytes <= SHARE_PHOTO_MAX_BYTES)) return { ok: false, reason: 'too_big' };
  }
  if (ph.reduce((s, p) => s + p.bytes, 0) > SHARE_MAX_BYTES) return { ok: false, reason: 'too_big' };
  if (typeof input.caption !== 'string') return { ok: false, reason: 'caption' };
  const line = checkShareCaption(input.caption);
  if (!line.ok) return { ok: false, reason: CAPTION_REASON[line.reason] };
  if (input.kind === 'milestone') {
    const m = s.milestones.find((x) => x.id === input.milestoneId);
    return m && m.growId === input.growId ? { ok: true } : { ok: false, reason: 'milestone_gone' };
  }
  return s.weeklyLeft > 0 ? { ok: true } : { ok: false, reason: 'no_weekly' };
}
