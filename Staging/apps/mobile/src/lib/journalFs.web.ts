import { isJournalFile, SHARE_PHOTO_PX } from '@nel/shared';

/**
 * Web stand-in for the journal's files (the CI preview and tests): the snap's own address stands for its files,
 * and the index lives in this tab's memory. The phone build (journalFs.ts) keeps real files in the app's private
 * documents folder.
 */

export interface SavedFiles { file: string; thumb: string; bytes: number; thumbBytes: number }
export interface SharePhoto { uri: string; bytes: number; width: number; height: number }

export const journalAvailable = true;

let index: string | null = null;
const files = new Map<string, string>();

export async function readIndex(): Promise<string | null> {
  return index;
}

export async function writeIndex(raw: string): Promise<boolean> {
  index = raw;
  return true;
}

export async function savePhoto(sourceUri: string, names: { file: string; thumb: string }): Promise<SavedFiles | null> {
  if (!isJournalFile(names.file) || !isJournalFile(names.thumb) || !sourceUri) return null;
  files.set(names.file, sourceUri);
  files.set(names.thumb, sourceUri);
  return { file: names.file, thumb: names.thumb, bytes: 150_000, thumbBytes: 28_000 };
}

export function photoUri(file: string, thumb: string): string | null {
  return files.get(file) ?? files.get(thumb) ?? null;
}

export function thumbUri(thumb: string): string | null {
  return files.get(thumb) ?? null;
}

export function deleteFiles(names: readonly string[]): void {
  for (const n of names) files.delete(n);
}

export async function sharePhoto(uri: string): Promise<SharePhoto | null> {
  return uri ? { uri, bytes: 24_000, width: SHARE_PHOTO_PX, height: SHARE_PHOTO_PX } : null;
}
