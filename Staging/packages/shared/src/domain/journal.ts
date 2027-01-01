/**
 * The streak journal (founder, 29 Dec 2026): every daily snap is kept on the grower's own phone, not in the cloud.
 * Files live in the app's private documents folder (kept across app updates and cache clears; never the cache
 * folder or the camera's temporary file), and a small index lists each photo's day, plant and file names.
 *
 * Backup: Android Auto Backup copies the index and the thumbnails to the grower's own Google account. It stops
 * backing up an app past 25 MB, so the full-size photos are left out of it (a restore brings back every day as a
 * thumbnail, about 30 KB each, so a few years of snaps fit).
 *
 * The server never receives a daily photo. It gets the capture checks and a 64-bit picture fingerprint, enough to
 * spot the same photo sent on two days. A photo leaves the phone only when the grower shares it: a milestone or
 * weekly post (as one collage), or Send to friends.
 *
 * Pure functions: the phone's store (apps/mobile/src/lib/journal*.ts) calls them, and tests cover them.
 */
import type { Pixels } from './capture.ts';
import type { PlantId } from './plants.ts';
import { isDayKey, type DayKey } from './time.ts';

export const JOURNAL_VERSION = 1;
/** Photos are saved this wide (long edge), with a small thumbnail for grids. */
export const JOURNAL_PHOTO_PX = 1080;
export const JOURNAL_THUMB_PX = 400;
/** A guard so a broken index can never grow without end: 20 plants a year for 5 years. */
export const JOURNAL_MAX_ENTRIES = 5000;
/** Android Auto Backup keeps up to 25 MB for an app and skips the app entirely past it; warn well before. */
export const BACKUP_LIMIT_BYTES = 25 * 1024 * 1024;
export const BACKUP_WARN_BYTES = 20 * 1024 * 1024;
export const COLLAGE_MIN = 4;
export const COLLAGE_MAX = 7;

export interface JournalEntry {
  /** `${growId}:${day}`: one photo a plant a day (a retake on the same day replaces it). */
  id: string;
  growId: string;
  plantId: PlantId;
  /** The IST day the snap counts for. */
  day: DayKey;
  /** Day N of the grow. */
  growDay: number;
  takenAt: string;
  /** File names inside the journal folder, never full paths. */
  file: string;
  thumb: string;
  /** Sizes on the phone: the full photo and its thumbnail. */
  bytes: number;
  thumbBytes: number;
  /** 16 hex digits: the picture fingerprint (difference hash). */
  print: string | null;
  /** Whether the snap counted: true, false (turned down) or null (waiting, offline). */
  counted: boolean | null;
}

export interface JournalIndex {
  v: number;
  entries: JournalEntry[];
}

export const emptyJournal = (): JournalIndex => ({ v: JOURNAL_VERSION, entries: [] });

const FILE = /^[a-z0-9_-]{1,80}\.(jpg|webp)$/;
const PRINT = /^[0-9a-f]{16}$/;

/** A journal file name: letters, digits, _ and - only, so a name can never climb out of the folder. */
export function isJournalFile(name: string): boolean {
  return typeof name === 'string' && FILE.test(name);
}

export function journalFileNames(growId: string, day: DayKey, takenAt: string): { file: string; thumb: string } {
  const safe = growId.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40) || 'grow';
  const stamp = String(Date.parse(takenAt) || 0);
  return { file: `${safe}_${day.replace(/-/g, '')}_${stamp}.jpg`, thumb: `${safe}_${day.replace(/-/g, '')}_${stamp}_t.jpg` };
}

function validEntry(e: unknown): e is JournalEntry {
  const x = e as JournalEntry;
  return !!x && typeof x.id === 'string' && typeof x.growId === 'string' && typeof x.plantId === 'string'
    && typeof x.day === 'string' && isDayKey(x.day) && Number.isFinite(x.growDay) && typeof x.takenAt === 'string'
    && isJournalFile(x.file) && isJournalFile(x.thumb) && Number.isFinite(x.bytes) && x.bytes >= 0 && Number.isFinite(x.thumbBytes) && x.thumbBytes >= 0
    && (x.print === null || (typeof x.print === 'string' && PRINT.test(x.print)))
    && (x.counted === null || typeof x.counted === 'boolean');
}

/**
 * Reads a stored index. Anything unreadable gives an empty journal rather than a crash; bad rows are dropped one
 * by one, duplicates keep the newest, and the list comes back newest first.
 */
export function parseJournal(raw: string | null | undefined): JournalIndex {
  if (!raw) return emptyJournal();
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return emptyJournal(); }
  const list = (data as JournalIndex | null)?.entries;
  if (!Array.isArray(list)) return emptyJournal();
  const byId = new Map<string, JournalEntry>();
  for (const e of list.slice(0, JOURNAL_MAX_ENTRIES * 2)) {
    if (!validEntry(e)) continue;
    const had = byId.get(e.id);
    if (!had || had.takenAt < e.takenAt) byId.set(e.id, e);
  }
  return { v: JOURNAL_VERSION, entries: sortNewest([...byId.values()]).slice(0, JOURNAL_MAX_ENTRIES) };
}

const sortNewest = (list: JournalEntry[]) => list.sort((a, b) => (a.day === b.day ? (a.takenAt < b.takenAt ? 1 : -1) : a.day < b.day ? 1 : -1));

/**
 * Adds a photo. A second photo of the same plant on the same day replaces the first, and the old files are
 * returned so the store can delete them. Past the cap the oldest go, with their files.
 */
export function journalAdd(index: JournalIndex, e: JournalEntry): { index: JournalIndex; drop: string[] } {
  if (!validEntry(e)) return { index, drop: [] };
  const drop: string[] = [];
  const rest = index.entries.filter((x) => {
    if (x.id !== e.id) return true;
    drop.push(x.file, x.thumb);
    return false;
  });
  const all = sortNewest([e, ...rest]);
  for (const x of all.slice(JOURNAL_MAX_ENTRIES)) drop.push(x.file, x.thumb);
  return { index: { v: JOURNAL_VERSION, entries: all.slice(0, JOURNAL_MAX_ENTRIES) }, drop };
}

/** Sets whether a waiting (offline) snap counted once the server has said. */
export function journalMark(index: JournalIndex, id: string, counted: boolean): JournalIndex {
  return { ...index, entries: index.entries.map((x) => (x.id === id ? { ...x, counted } : x)) };
}

/** Removes one plant's photos (the grower deleted them), returning the files to delete. */
export function journalRemoveGrow(index: JournalIndex, growId: string): { index: JournalIndex; drop: string[] } {
  const drop: string[] = [];
  const entries = index.entries.filter((x) => (x.growId === growId ? (drop.push(x.file, x.thumb), false) : true));
  return { index: { ...index, entries }, drop };
}

/** A plant's photos, oldest first: what the plant's timeline, the glow-up and collages use. */
export function journalFor(index: JournalIndex, growId: string): JournalEntry[] {
  return index.entries.filter((x) => x.growId === growId).reverse();
}

/** The newest photo of a plant before today: the camera's outline guide (no server photo needed). */
export function journalLatest(index: JournalIndex, growId: string, before?: DayKey): JournalEntry | null {
  return index.entries.find((x) => x.growId === growId && (!before || x.day < before)) ?? null;
}

export interface JournalUse { photos: number; plants: number; bytes: number; backupBytes: number; backup: 'ok' | 'near' | 'full' }
/** What the journal takes on the phone, and what the backup holds (thumbnails and the index). */
export function journalUse(index: JournalIndex): JournalUse {
  const bytes = index.entries.reduce((s, x) => s + x.bytes + x.thumbBytes, 0);
  const backupBytes = index.entries.reduce((s, x) => s + x.thumbBytes, 0) + index.entries.length * 400;
  const backup = backupBytes > BACKUP_LIMIT_BYTES ? 'full' : backupBytes > BACKUP_WARN_BYTES ? 'near' : 'ok';
  return { photos: index.entries.length, plants: new Set(index.entries.map((x) => x.growId)).size, bytes, backupBytes, backup };
}

/** Grouped by IST month, newest first, for the Journal screen. */
export function journalMonths(entries: readonly JournalEntry[]): Array<{ month: string; entries: JournalEntry[] }> {
  const out: Array<{ month: string; entries: JournalEntry[] }> = [];
  for (const e of entries) {
    const m = e.day.slice(0, 7);
    const last = out[out.length - 1];
    if (last?.month === m) last.entries.push(e);
    else out.push({ month: m, entries: [e] });
  }
  return out;
}

/**
 * The photos a collage starts with: the first and the latest, and the rest spread evenly between, oldest first
 * (so the card reads as growth). Counted snaps only; fewer photos than asked gives them all.
 */
export function pickCollage(entries: readonly JournalEntry[], want = COLLAGE_MAX): JournalEntry[] {
  const list = entries.filter((x) => x.counted !== false).slice().sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const n = Math.max(0, Math.min(Math.round(want), COLLAGE_MAX, list.length));
  if (n === 0) return [];
  if (n === 1) return [list[list.length - 1]!];
  const out: JournalEntry[] = [];
  for (let i = 0; i < n; i++) out.push(list[Math.round((i * (list.length - 1)) / (n - 1))]!);
  return out.filter((x, i) => out.indexOf(x) === i);
}

/**
 * Ready sets for a collage (founder, 31 Dec 2026): the first and the latest; highlights (the first, the latest and
 * one between); every day (all of them, or seven spread over the grow when there are more). Always oldest first.
 */
export type CollagePreset = 'ends' | 'highlights' | 'every';
export const COLLAGE_PRESETS: readonly CollagePreset[] = ['ends', 'highlights', 'every'];
const PRESET_SIZE: Record<CollagePreset, number> = { ends: 2, highlights: 3, every: COLLAGE_MAX };

export function presetCollage(entries: readonly JournalEntry[], preset: CollagePreset): JournalEntry[] {
  return pickCollage(entries, PRESET_SIZE[preset] ?? COLLAGE_MAX);
}

const sameIds = (a: readonly JournalEntry[], b: readonly JournalEntry[]) => a.length === b.length && a.every((x, i) => x.id === b[i]!.id);

/**
 * The ready sets worth offering for these entries: a set that would pick the same photos as an earlier one is left
 * out (with two snaps, "highlights" and "every day" are just "first and latest"). None with fewer than two snaps.
 */
export function collagePresets(entries: readonly JournalEntry[]): CollagePreset[] {
  const out: Array<{ k: CollagePreset; list: JournalEntry[] }> = [];
  for (const k of COLLAGE_PRESETS) {
    const list = presetCollage(entries, k);
    if (list.length >= 2 && !out.some((o) => sameIds(o.list, list))) out.push({ k, list });
  }
  return out.map((o) => o.k);
}

/** Which offered set these photos are, or null for the grower's own pick. */
export function presetOf(picked: readonly JournalEntry[], entries: readonly JournalEntry[]): CollagePreset | null {
  const mine = sortByDay(picked);
  return collagePresets(entries).find((k) => sameIds(presetCollage(entries, k), mine)) ?? null;
}

const sortByDay = (list: readonly JournalEntry[]) => list.slice().sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));

export type CollageToggle = { ok: true; picked: JournalEntry[] } | { ok: false; reason: 'max' | 'min'; picked: JournalEntry[] };

/**
 * Ticks or unticks one photo: the collage stays oldest first, between 1 and COLLAGE_MAX photos, one a day, and only
 * from these entries (a stale id is dropped).
 */
export function toggleCollage(picked: readonly JournalEntry[], entry: JournalEntry, entries: readonly JournalEntry[]): CollageToggle {
  const known = new Set(entries.map((e) => e.id));
  const now = sortByDay(picked.filter((p, i) => known.has(p.id) && picked.findIndex((q) => q.id === p.id) === i));
  if (!known.has(entry.id)) return { ok: true, picked: now };
  if (now.some((p) => p.id === entry.id)) {
    if (now.length <= 1) return { ok: false, reason: 'min', picked: now };
    return { ok: true, picked: now.filter((p) => p.id !== entry.id) };
  }
  if (now.length >= COLLAGE_MAX) return { ok: false, reason: 'max', picked: now };
  const sameDay = now.find((p) => p.day === entry.day);
  return { ok: true, picked: sortByDay([...now.filter((p) => p !== sameDay), entry]) };
}

/** Swaps one collage photo for another of the same plant, keeping the order by day and no repeats. */
export function swapCollage(picked: readonly JournalEntry[], slot: number, next: JournalEntry): JournalEntry[] {
  if (slot < 0 || slot >= picked.length || picked.some((x, i) => i !== slot && x.id === next.id)) return [...picked];
  const out = picked.slice();
  out[slot] = next;
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** Collage layout: rows of columns that fill a square card, for 1 to 7 photos. */
export function collageRows(n: number): number[] {
  return ({ 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 7: [3, 4] } as Record<number, number[]>)[Math.max(1, Math.min(COLLAGE_MAX, n))]!;
}

/**
 * The picture fingerprint (difference hash): 9 by 8 cells of brightness, one bit for each cell brighter than the
 * next. Small changes (light, a leaf) move a few bits; the same photo sent twice matches. Any size of pixels works.
 */
export function pictureFingerprint(px: Pixels): string | null {
  const { width: w, height: h, data } = px;
  if (!(w >= 2 && h >= 2) || data.length < w * h * 4) return null;
  const cell = (cx: number, cy: number) => {
    const x0 = Math.floor((cx * w) / 9), x1 = Math.max(x0 + 1, Math.floor(((cx + 1) * w) / 9));
    const y0 = Math.floor((cy * h) / 8), y1 = Math.max(y0 + 1, Math.floor(((cy + 1) * h) / 8));
    let sum = 0, n = 0;
    for (let y = y0; y < y1 && y < h; y++) for (let x = x0; x < x1 && x < w; x++) {
      const i = (y * w + x) * 4;
      sum += 0.299 * data[i]! + 0.587 * data[i + 1]! + 0.114 * data[i + 2]!;
      n++;
    }
    return n ? sum / n : 0;
  };
  let hex = '';
  for (let y = 0; y < 8; y++) {
    let byte = 0;
    for (let x = 0; x < 8; x++) byte = (byte << 1) | (cell(x, y) > cell(x + 1, y) ? 1 : 0);
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

/** Bits that differ between two fingerprints; 64 when either is missing or malformed. */
export function fingerprintDistance(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b || !PRINT.test(a) || !PRINT.test(b)) return 64;
  let d = 0;
  for (let i = 0; i < 16; i += 2) {
    let x = parseInt(a.slice(i, i + 2), 16) ^ parseInt(b.slice(i, i + 2), 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}

/**
 * The same photo again: an identical fingerprint from another day. Kept at 0 on purpose: snaps lined up with the
 * Day 1 outline look alike from day to day, and a looser match would send honest growers to review. Camera-only
 * capture and the capture session already stop old photos; this catches the very same image sent twice.
 */
export const SAME_PICTURE_BITS = 0;
export function isReusedPicture(print: string | null, earlier: readonly (string | null)[]): boolean {
  return !!print && earlier.some((p) => fingerprintDistance(print, p) <= SAME_PICTURE_BITS);
}


// ── My snaps: the calendar (founder, 1 Jan 2027) ──────────────────────────────────────────────────────────────────

export interface SnapDay {
  day: DayKey;
  /** Day of the month, 1 to 31. */
  date: number;
  /** The snaps of that day (one a plant), newest plant first as the journal keeps them. */
  entries: JournalEntry[];
  today: boolean;
  /** After today: drawn faint, never a snap. */
  future: boolean;
}

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** "2026-12" one month on (or back). Garbage in gives the month back unchanged. */
export function shiftMonth(month: string, by: number): string {
  const m = MONTH_RE.exec(month);
  if (!m || !Number.isFinite(by)) return month;
  const t = Number(m[1]) * 12 + (Number(m[2]) - 1) + Math.trunc(by);
  const y = Math.floor(t / 12);
  return `${String(y).padStart(4, '0')}-${String((t % 12) + 1).padStart(2, '0')}`;
}

/**
 * The months the calendar can show: from the month of the oldest snap to this month (IST), never the future. With no
 * snaps, only this month. Months are "YYYY-MM"; entries with a broken day are ignored.
 */
export function snapMonths(entries: readonly JournalEntry[], today: DayKey): { first: string; last: string } {
  const last = MONTH_RE.test(today.slice(0, 7)) ? today.slice(0, 7) : '1970-01';
  let first = last;
  for (const e of entries) {
    const m = typeof e?.day === 'string' ? e.day.slice(0, 7) : '';
    if (MONTH_RE.test(m) && m < first) first = m;
  }
  return { first, last };
}

/** A month clamped into the range the calendar can show. */
export function clampMonth(month: string, range: { first: string; last: string }): string {
  if (!MONTH_RE.test(month)) return range.last;
  return month < range.first ? range.first : month > range.last ? range.last : month;
}

/**
 * One month as calendar weeks, Monday first: each week is 7 slots, null before the 1st and after the last day.
 * Each day carries its snaps (all plants, or one grow's), and whether it is today or still to come.
 */
export function snapCalendar(entries: readonly JournalEntry[], month: string, today: DayKey, growId: string | null = null): Array<Array<SnapDay | null>> {
  const m = MONTH_RE.exec(month);
  if (!m) return [];
  const y = Number(m[1]); const mo = Number(m[2]);
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const byDay = new Map<string, JournalEntry[]>();
  for (const e of entries) {
    if (!e || typeof e.day !== 'string' || !e.day.startsWith(month) || (growId && e.growId !== growId)) continue;
    const list = byDay.get(e.day);
    if (list) list.push(e); else byDay.set(e.day, [e]);
  }
  const slots: Array<SnapDay | null> = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) {
    const day = `${month}-${String(d).padStart(2, '0')}` as DayKey;
    slots.push({ day, date: d, entries: byDay.get(day) ?? [], today: day === today, future: day > today });
  }
  while (slots.length % 7) slots.push(null);
  const weeks: Array<Array<SnapDay | null>> = [];
  for (let i = 0; i < slots.length; i += 7) weeks.push(slots.slice(i, i + 7));
  return weeks;
}

/** Every snap the viewer can swipe through, oldest first (one grow's, or every plant's). */
export function snapReel(entries: readonly JournalEntry[], growId: string | null = null): JournalEntry[] {
  return entries.filter((e) => !growId || e.growId === growId).slice().sort((a, b) => (a.day === b.day ? a.growId.localeCompare(b.growId) : a.day < b.day ? -1 : 1));
}
