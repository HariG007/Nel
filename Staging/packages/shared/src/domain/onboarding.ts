/**
 * Onboarding and account rules (PRD 2.4, 3.1, 3.2, 14.3, 15.3, 16.1). Pure functions on IST day keys.
 */
import type { DayKey } from './time.ts';

/** OTP rules (PRD 14.3, 16.1): 6 digits, 5-minute expiry, resend after 30 s, 5 attempts. */
export const OTP = { length: 6, expirySec: 300, resendSec: 30, maxAttempts: 5 } as const;

/** Minimum age at launch (PRD 2.4). Under-18 sign-up is blocked. */
export const MIN_AGE = 18;

/**
 * Indian mobile number to E.164 (+91XXXXXXXXXX), or null if it is not one.
 * Accepts spaces, dashes, a leading 0, 91 or +91. Mobile numbers start with 6, 7, 8 or 9.
 */
export function normalizeIndianMobile(input: string): string | null {
  let d = input.replace(/[\s\-()]/g, '');
  if (d.startsWith('+91')) d = d.slice(3);
  else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

/** "+91 98••• ••210": what the OTP screen shows, so the full number never sits on screen. */
export function maskPhone(e164: string): string {
  const d = e164.replace(/^\+91/, '');
  if (d.length !== 10) return e164;
  return `+91 ${d.slice(0, 2)}••• ••${d.slice(7)}`;
}

export function isOtpCode(v: string): boolean {
  return new RegExp(`^\\d{${OTP.length}}$`).test(v);
}

/** Whole years between a date of birth and today (both IST day keys). */
export function ageOn(dob: DayKey, today: DayKey): number {
  const [by, bm, bd] = dob.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = today.split('-').map(Number) as [number, number, number];
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

export type AgeCheck = { ok: true } | { ok: false; reason: 'under_18' | 'invalid' | 'future' };

/** Date-of-birth gate. A 29 February birthday turns a year older on 1 March in non-leap years. */
export function checkAge(dob: DayKey, today: DayKey): AgeCheck {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return { ok: false, reason: 'invalid' };
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const real = new Date(Date.UTC(y, mo - 1, d));
  if (real.getUTCFullYear() !== y || real.getUTCMonth() !== mo - 1 || real.getUTCDate() !== d || y < 1900) return { ok: false, reason: 'invalid' };
  if (dob > today) return { ok: false, reason: 'future' };
  return ageOn(dob, today) >= MIN_AGE ? { ok: true } : { ok: false, reason: 'under_18' };
}

/** Six-digit Indian pincode, first digit 1 to 9. */
export function isPincode(v: string): boolean {
  return /^[1-9]\d{5}$/.test(v.trim());
}

/**
 * Pincode prefix to the city hub label shown to others (PRD 13, 15.7). Only the hub label leaves the phone.
 * Pilot cities only; anything else maps to the state name until the hub list grows.
 */
const HUBS: ReadonlyArray<[prefix: string, city: string]> = [
  ['560', 'Bengaluru'], ['562', 'Bengaluru'], ['570', 'Mysuru'], ['575', 'Mangaluru'], ['580', 'Hubballi'],
  ['600', 'Chennai'], ['601', 'Chennai'], ['602', 'Chennai'], ['603', 'Chennai'], ['641', 'Coimbatore'],
  ['625', 'Madurai'], ['620', 'Tiruchirappalli'], ['636', 'Salem'], ['627', 'Tirunelveli'],
];

export function cityForPincode(pincode: string): { city: string; state: 'Karnataka' | 'Tamil Nadu' | 'Other' } | null {
  const p = pincode.trim();
  if (!isPincode(p)) return null;
  const hub = HUBS.find(([prefix]) => p.startsWith(prefix));
  if (hub) return { city: hub[1], state: /^5/.test(p) ? 'Karnataka' : 'Tamil Nadu' };
  if (/^5[6-9]/.test(p)) return { city: 'Karnataka', state: 'Karnataka' };
  if (/^6[0-4]/.test(p)) return { city: 'Tamil Nadu', state: 'Tamil Nadu' };
  return { city: 'Other', state: 'Other' };
}

export type NicknameCheck = { ok: true; value: string } | { ok: false; reason: 'too_short' | 'too_long' | 'characters' | 'looks_like_phone' };

/**
 * Public nickname (no real name needed, PRD 6.2). 3 to 20 characters: letters in any script, digits, space,
 * dot, underscore. Never something that looks like a phone number (PRD 15.7).
 */
export function checkNickname(input: string): NicknameCheck {
  const v = input.trim().replace(/\s+/g, ' ');
  if ([...v].length < 3) return { ok: false, reason: 'too_short' };
  if ([...v].length > 20) return { ok: false, reason: 'too_long' };
  if (/\d{6,}/.test(v.replace(/[\s.]/g, ''))) return { ok: false, reason: 'looks_like_phone' };
  if (!/^[\p{L}\p{M}\p{N} ._]+$/u.test(v)) return { ok: false, reason: 'characters' };
  return { ok: true, value: v };
}

/** Consent purposes (PRD 15.3). No pre-ticked boxes; camera is required only to grow. */
export type ConsentKey = 'camera' | 'location' | 'notifications' | 'storage';
export const CONSENT_VERSION = '2026-12-v1';

export function canGrow(consents: Partial<Record<ConsentKey, boolean>>): boolean {
  return consents.camera === true;
}

/** Visual stages for "Already growing" (PRD 3.2) and the cycle share each one starts at. */
export const MID_CYCLE_STAGES = ['sprout', 'baby', 'lush', 'ready'] as const;
export type MidCycleStage = (typeof MID_CYCLE_STAGES)[number];
const STAGE_SHARE: Record<MidCycleStage, number> = { sprout: 0.15, baby: 0.4, lush: 0.7, ready: 0.9 };

/**
 * Day N of the plant for a mid-cycle join, from "planted X days ago" or a visual stage.
 * Never past the last day; the streak still starts at Day 1 with the first snap.
 */
export function midCycleDay(cycleMax: number, from: { daysAgo: number } | { stage: MidCycleStage }): number {
  const raw = 'daysAgo' in from ? Math.floor(from.daysAgo) + 1 : Math.round(cycleMax * STAGE_SHARE[from.stage]);
  return Math.max(1, Math.min(cycleMax, raw));
}

/** Quiet hours as "HH:MM" start and end in IST; the span may cross midnight (PRD 9.1). Default 22:00 to 06:00. */
export interface QuietHours { start: string; end: string }
export const DEFAULT_QUIET: QuietHours = { start: '22:00', end: '06:00' };

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** True when a time of day falls inside quiet hours (start inclusive, end exclusive). */
export function inQuietHours(hhmm: string, q: QuietHours = DEFAULT_QUIET): boolean {
  const t = toMin(hhmm);
  const s = toMin(q.start);
  const e = toMin(q.end);
  if (s === e) return false;
  return s < e ? t >= s && t < e : t >= s || t < e;
}

/** One daily reminder time, "HH:MM" 24-hour, never inside quiet hours (PRD 9.1). */
export function checkReminderTime(hhmm: string, q: QuietHours = DEFAULT_QUIET): { ok: true } | { ok: false; reason: 'invalid' | 'quiet_hours' } {
  if (!HHMM.test(hhmm) || !HHMM.test(q.start) || !HHMM.test(q.end)) return { ok: false, reason: 'invalid' };
  return inQuietHours(hhmm, q) ? { ok: false, reason: 'quiet_hours' } : { ok: true };
}

/** Morning Window (PRD 5.2): snaps from 7:00 to 9:59 am IST earn double XP. */
export function inMorningWindow(hhmm: string): boolean {
  return HHMM.test(hhmm) && toMin(hhmm) >= 7 * 60 && toMin(hhmm) < 10 * 60;
}

/** "07:30" as "7:30 am" for chips and settings. */
export function formatClock(hhmm: string): string {
  const m = toMin(hhmm);
  const h24 = Math.floor(m / 60);
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m % 60).padStart(2, '0')} ${h24 < 12 ? 'am' : 'pm'}`;
}

/** Date-of-birth typing: keeps up to 8 digits and shows them as "DD / MM / YYYY". */
export function maskDob(input: string): string {
  const d = input.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)} / ${d.slice(2)}`;
  return `${d.slice(0, 2)} / ${d.slice(2, 4)} / ${d.slice(4)}`;
}

/** "DD / MM / YYYY" (or 8 digits) to an IST day key "YYYY-MM-DD", or null while incomplete. */
export function dobToDayKey(input: string): string | null {
  const d = input.replace(/\D/g, '');
  if (d.length !== 8) return null;
  return `${d.slice(4, 8)}-${d.slice(2, 4)}-${d.slice(0, 2)}`;
}
