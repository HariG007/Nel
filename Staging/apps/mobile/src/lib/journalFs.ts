import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { isJournalFile, JOURNAL_PHOTO_PX, JOURNAL_THUMB_PX, SHARE_PHOTO_PX } from '@nel/shared';

/**
 * The streak journal's files on the phone (founder, 29 Dec 2026). Everything sits in the app's private documents
 * folder (Android filesDir), which an app update and "Clear cache" both keep:
 *
 *   journal/index.json   the list of photos (day, plant, file names), written to a temp file and swapped in
 *   journal/thumbs/      400 px thumbnails: Android Auto Backup copies these (see plugins/withJournalBackup.js)
 *   journal/photos/      1080 px photos: left out of the backup, which stops for an app past 25 MB
 *
 * Never the cache folder or the camera's temporary file. Every call catches its own failure; a journal problem
 * never stops a snap from counting. The web build uses journalFs.web.ts.
 */

export interface SavedFiles { file: string; thumb: string; bytes: number; thumbBytes: number }
export interface SharePhoto { uri: string; bytes: number; width: number; height: number }

const root = () => new Directory(Paths.document, 'journal');
const dirOf = (kind: 'photos' | 'thumbs') => new Directory(root(), kind);

function ensure(): void {
  for (const d of [root(), dirOf('photos'), dirOf('thumbs')]) {
    if (!d.exists) d.create({ intermediates: true, idempotent: true });
  }
}

export const journalAvailable = true;

/** The stored index, or the half-written one left by a crash mid-swap, or null. */
export async function readIndex(): Promise<string | null> {
  try {
    for (const name of ['index.json', 'index.tmp.json']) {
      const f = new File(root(), name);
      if (f.exists) return await f.text();
    }
  } catch { /* unreadable: the journal starts clean, the photos stay */ }
  return null;
}

/** Writes the index to a temp file first, then swaps it in, so a crash never leaves half a file behind. */
export async function writeIndex(raw: string): Promise<boolean> {
  try {
    ensure();
    const tmp = new File(root(), 'index.tmp.json');
    if (tmp.exists) tmp.delete();
    tmp.create({ overwrite: true });
    tmp.write(raw);
    const idx = new File(root(), 'index.json');
    if (idx.exists) idx.delete();
    tmp.move(idx);
    return true;
  } catch {
    return false;
  }
}

async function shrinkTo(src: string, px: number, compress: number): Promise<{ uri: string; width: number; height: number }> {
  const ctx = ImageManipulator.manipulate(src);
  ctx.resize({ width: px });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ format: SaveFormat.JPEG, compress });
  return { uri: out.uri, width: out.width, height: out.height };
}

function keep(fromUri: string, kind: 'photos' | 'thumbs', name: string): number {
  const dest = new File(dirOf(kind), name);
  if (dest.exists) dest.delete();
  const src = new File(fromUri);
  src.copy(dest);
  try { src.delete(); } catch { /* the cache copy goes on its own */ }
  return dest.size ?? 0;
}

/** Saves a snap as a 1080 px photo and a 400 px thumbnail; null if the phone could not. */
export async function savePhoto(sourceUri: string, names: { file: string; thumb: string }): Promise<SavedFiles | null> {
  if (!isJournalFile(names.file) || !isJournalFile(names.thumb)) return null;
  try {
    ensure();
    const full = await shrinkTo(sourceUri, JOURNAL_PHOTO_PX, 0.72);
    const small = await shrinkTo(sourceUri, JOURNAL_THUMB_PX, 0.62);
    const bytes = keep(full.uri, 'photos', names.file);
    const thumbBytes = keep(small.uri, 'thumbs', names.thumb);
    return { file: names.file, thumb: names.thumb, bytes, thumbBytes };
  } catch {
    return null;
  }
}

/** Where a journal file is; the full photo falls back to its thumbnail (after a restore from backup). */
export function photoUri(file: string, thumb: string): string | null {
  try {
    if (isJournalFile(file)) {
      const f = new File(dirOf('photos'), file);
      if (f.exists) return f.uri;
    }
    return thumbUri(thumb);
  } catch {
    return null;
  }
}

export function thumbUri(thumb: string): string | null {
  try {
    if (!isJournalFile(thumb)) return null;
    const f = new File(dirOf('thumbs'), thumb);
    return f.exists ? f.uri : null;
  } catch {
    return null;
  }
}

export function deleteFiles(names: readonly string[]): void {
  for (const n of names) {
    if (!isJournalFile(n)) continue;
    for (const kind of ['photos', 'thumbs'] as const) {
      try {
        const f = new File(dirOf(kind), n);
        if (f.exists) f.delete();
      } catch { /* already gone */ }
    }
  }
}

/** A collage photo: the journal photo shrunk to 480 px in the cache, ready to upload. */
export async function sharePhoto(uri: string): Promise<SharePhoto | null> {
  try {
    const out = await shrinkTo(uri, SHARE_PHOTO_PX, 0.6);
    return { uri: out.uri, width: out.width, height: out.height, bytes: new File(out.uri).size ?? 0 };
  } catch {
    return null;
  }
}
