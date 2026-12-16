/**
 * Privacy and your data (PRD 15.4, 15.5, 16.1; S50, S51). Pure rules on IST: what each privacy mode means, whether
 * you show on public boards, and the life of a data export (prepared within 3 days, downloadable for 7, at most one
 * a day). Location is never shown finer than the city and a distance band, whatever the mode.
 */
import { addDays, type DayKey } from './time.ts';

export type PrivacyModeName = 'public' | 'followers' | 'private';
export const PRIVACY_MODES: readonly PrivacyModeName[] = ['public', 'followers', 'private'];

export interface PrivacyEffects {
  /** Who sees your plants, snaps and timeline. */
  audience: 'everyone' | 'followers' | 'only_you';
  /** New followers ask first and you approve them. */
  approveFollowers: boolean;
  /** You appear in Today's Sprouts, Nearby and Discover for people who do not follow you. */
  discoverable: boolean;
}

export function privacyEffects(mode: PrivacyModeName): PrivacyEffects {
  switch (mode) {
    case 'public': return { audience: 'everyone', approveFollowers: false, discoverable: true };
    case 'followers': return { audience: 'followers', approveFollowers: true, discoverable: false };
    case 'private': return { audience: 'only_you', approveFollowers: true, discoverable: false };
  }
}

/** Public leaderboards show you only when you allow it and you are not private (PRD 10.3, 15.4). */
export function onPublicBoards(mode: PrivacyModeName, publicBoards: boolean): boolean {
  return mode !== 'private' && publicBoards;
}

// ── Download my data ─────────────────────────────────────────────────────────

export const EXPORT_READY_DAYS = 3;
export const EXPORT_LINK_DAYS = 7;

/** What the export holds, in the order the file lists it. Location is the city only. */
export const EXPORT_PARTS = ['profile', 'plants', 'photos', 'social', 'credits', 'settings'] as const;
export type ExportPart = (typeof EXPORT_PARTS)[number];

export interface ExportRequest { id: string; requestedOn: DayKey; readyOn: DayKey | null; status: 'preparing' | 'ready' }

export type ExportView =
  | { state: 'none' }
  | { state: 'preparing'; byDay: DayKey }
  | { state: 'ready'; until: DayKey }
  | { state: 'expired' };

/** Where an export stands today: preparing (ready by), ready (link good until), or expired. */
export function exportView(req: ExportRequest | null, today: DayKey): ExportView {
  if (!req) return { state: 'none' };
  if (req.status === 'preparing') return { state: 'preparing', byDay: addDays(req.requestedOn, EXPORT_READY_DAYS) };
  const until = addDays(req.readyOn ?? req.requestedOn, EXPORT_LINK_DAYS);
  return today > until ? { state: 'expired' } : { state: 'ready', until };
}

/** A new export can be asked for when none is being prepared or waiting to download; an expired one can be redone. */
export function canRequestExport(req: ExportRequest | null, today: DayKey): { ok: true } | { ok: false; reason: 'preparing' | 'ready' } {
  const v = exportView(req, today);
  if (v.state === 'preparing') return { ok: false, reason: 'preparing' };
  if (v.state === 'ready') return { ok: false, reason: 'ready' };
  return { ok: true };
}
