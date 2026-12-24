/**
 * Who you are on Nel (S46, redesigned with the founder, 24 Dec 2026): the mascot you appear as, and the green tick for a
 * verified phone and email. Pure functions; the server keeps the real record and checks every code.
 */
import { maskPhone, normalizeIndianMobile, OTP } from './onboarding.ts';

/**
 * The mascots a grower can appear as, instead of a photo: drawn characters from page-mascot (MIT,
 * github.com/nilbuild/page-mascot), each a 3 × 3 sheet of head directions and one of expressions. Three garden
 * animals, three men and three women (founder, 24 Dec 2026), picked in three groups.
 */
export const MASCOT_GROUPS = {
  animals: ['frog', 'bunny', 'hedgehog'],
  men: ['man-beard', 'man-turban', 'man-cap'],
  women: ['woman-glasses', 'woman-scarf', 'woman-curls'],
} as const;
export type MascotGroup = keyof typeof MASCOT_GROUPS;
export const MASCOTS = [...MASCOT_GROUPS.animals, ...MASCOT_GROUPS.men, ...MASCOT_GROUPS.women] as const;
export type MascotId = (typeof MASCOTS)[number];

/** The group a mascot belongs to (the picker opens on it). */
export function mascotGroup(id: MascotId): MascotGroup {
  return (Object.keys(MASCOT_GROUPS) as MascotGroup[]).find((g) => (MASCOT_GROUPS[g] as readonly string[]).includes(id)) ?? 'animals';
}

export function isMascot(v: unknown): v is MascotId {
  return typeof v === 'string' && (MASCOTS as readonly string[]).includes(v);
}

/**
 * A new account's mascot: always one of the animals (we never guess anyone's gender), the same every time for the
 * same account, spread evenly over the three.
 */
export function defaultMascot(accountId: string): MascotId {
  let h = 2166136261;
  for (let i = 0; i < accountId.length; i++) { h ^= accountId.charCodeAt(i); h = Math.imul(h, 16777619); }
  const animals = MASCOT_GROUPS.animals;
  return animals[(h >>> 0) % animals.length]!;
}

/** Your own contact details: only you ever see them, and only masked (PRD 15). Never on a public profile. */
export interface Contact {
  phone: string | null;          // E.164
  phoneVerified: boolean;
  email: string | null;
  emailVerified: boolean;
}

export type ContactKind = 'phone' | 'email';

/** The green tick: both the phone number and the email address confirmed with a code. */
export function isVerified(c: Contact | null | undefined): boolean {
  return !!c && c.phoneVerified && !!c.phone && c.emailVerified && !!c.email;
}

/** How many of the two are confirmed (0, 1 or 2). */
export function verifiedCount(c: Contact | null | undefined): number {
  return c ? Number(c.phoneVerified && !!c.phone) + Number(c.emailVerified && !!c.email) : 0;
}

/** What is still needed for the tick (the phone first), or null when verified. */
export function nextToVerify(c: Contact | null | undefined): ContactKind | null {
  if (!c || !c.phoneVerified || !c.phone) return 'phone';
  if (!c.emailVerified || !c.email) return 'email';
  return null;
}

/** A trimmed, lower-case email address, or null when it is not one (one @, a dot in the domain, no spaces). */
export function normalizeEmail(input: string): string | null {
  const e = input.trim().toLowerCase();
  if (e.length > 254) return null;
  return /^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(e) && !e.includes('..') ? e : null;
}

/** "h•••••u@gmail.com": the first and last letter of the name; short names keep only the first. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return email;
  const name = email.slice(0, at), domain = email.slice(at);
  if (name.length <= 2) return `${name[0]}•${domain}`;
  return `${name[0]}${'•'.repeat(Math.min(5, name.length - 2))}${name[name.length - 1]}${domain}`;
}

/** The contact as shown to its owner: masked, so a glance over the shoulder shows nothing useful. */
export function maskContact(kind: ContactKind, value: string): string {
  return kind === 'phone' ? maskPhone(value) : maskEmail(value);
}

/** Check and normalise what was typed for a kind; null when it is not a valid number or address. */
export function normalizeContact(kind: ContactKind, input: string): string | null {
  return kind === 'phone' ? normalizeIndianMobile(input) : normalizeEmail(input);
}

/**
 * Codes for adding a number or an email (the sign-in OTP rules, PRD 14.3): 6 digits, 5 minutes, a new one after
 * 30 seconds, 5 tries; at most 5 codes a day for one account, so nobody can flood someone else's inbox or phone.
 */
export const VERIFY = { ...OTP, perDay: 5 } as const;
