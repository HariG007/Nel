/**
 * Feedback and leaving the app (PRD 28a, 15.4, 16.1). Pure rules; the server applies the same ones.
 */
import { addDays, type DayKey } from './time.ts';

// ── Feedback: suggest a feature or report a problem ─────────────────────────────────────────────────────────

export type FeedbackKind = 'idea' | 'problem';
export const FEEDBACK_TOPICS = {
  idea: ['growing', 'watching', 'ranks', 'new'] as const,
  problem: ['broke', 'snap', 'info', 'rules', 'other'] as const,
};
export type FeedbackTopic = (typeof FEEDBACK_TOPICS)['idea'][number] | (typeof FEEDBACK_TOPICS)['problem'][number];
/** Where a problem happened (optional). */
export const FEEDBACK_PLACES = ['garden', 'camera', 'watch', 'ranks', 'play', 'profile', 'elsewhere'] as const;
export type FeedbackPlace = (typeof FEEDBACK_PLACES)[number];

export const FEEDBACK_MAX = 1000;
export const FEEDBACK_PER_DAY = 5;

export interface FeedbackInput {
  kind: FeedbackKind;
  topic: FeedbackTopic | null;
  place: FeedbackPlace | null;
  comment: string;
  /** A screenshot with a problem report (S52). Only its size travels in this preview; the image uploads with the live app. */
  screenshot?: FeedbackShot | null;
}

export interface FeedbackShot { uri: string; width: number; height: number }

/** A screenshot goes only with a problem report, and only a real picture of sensible size. */
export function keepScreenshot(kind: FeedbackKind, shot: FeedbackShot | null | undefined): FeedbackShot | null {
  if (kind !== 'problem' || !shot || !shot.uri) return null;
  const ok = (n: number) => Number.isFinite(n) && n >= 64 && n <= 8192;
  return ok(shot.width) && ok(shot.height) ? shot : null;
}

export type FeedbackCheck = { ok: true; comment: string } | { ok: false; reason: 'no_topic' | 'wrong_topic' | 'too_long' };

/** A topic is required and must belong to the kind; the comment is optional, trimmed and at most 1,000 characters. */
export function checkFeedback(f: FeedbackInput): FeedbackCheck {
  if (!f.topic) return { ok: false, reason: 'no_topic' };
  if (!(FEEDBACK_TOPICS[f.kind] as readonly string[]).includes(f.topic)) return { ok: false, reason: 'wrong_topic' };
  const comment = f.comment.replace(/\s+\n/g, '\n').trim();
  if ([...comment].length > FEEDBACK_MAX) return { ok: false, reason: 'too_long' };
  return { ok: true, comment };
}

/** What a feedback message carries to the admin inbox besides the person's words (never a precise location). */
export interface FeedbackContext {
  userId: string;
  nickname: string;
  city: string | null;
  role: 'grower' | 'watcher';
  appVersion: string;
  platform: string;
  locale: string;
  /** The screen it was opened from. */
  from: string;
}

// ── Leaving: log out and delete account ─────────────────────────────────────────────────────────────────────

/** The account pauses at once and is erased after this many days; signing in before then restores it (PRD 16.1). */
export const DELETE_GRACE_DAYS = 7;
export const DELETE_WORD = 'DELETE';

/** The confirm word: "DELETE", any case, spaces around it ignored. */
export function deleteWordOk(typed: string): boolean {
  return typed.trim().toUpperCase() === DELETE_WORD;
}

export function eraseOn(today: DayKey): DayKey {
  return addDays(today, DELETE_GRACE_DAYS);
}

export const LEAVE_REASONS = ['break', 'notifications', 'privacy', 'not_growing', 'other'] as const;
export type LeaveReason = (typeof LEAVE_REASONS)[number];

/** A gentler way to get what each reason wants, offered once (never pushed twice). */
export type LeaveAlternative = 'pause' | 'quiet' | 'private' | 'watch' | null;
export function alternativeFor(reason: LeaveReason | null): LeaveAlternative {
  switch (reason) {
    case 'break': return 'pause';
    case 'notifications': return 'quiet';
    case 'privacy': return 'private';
    case 'not_growing': return 'watch';
    default: return null;
  }
}
