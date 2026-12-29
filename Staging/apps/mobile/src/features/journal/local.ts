import { journalLatest, type DayKey } from '@nel/shared';
import { useJournal } from '../../state/journal';
import { photoUri, thumbUri } from '../../lib/journalFs';

/**
 * A grower's own photo from the journal on this phone (founder, 29 Dec 2026): the server never holds daily snaps,
 * so screens about my own plants read them here. `day` picks that day's snap, else the newest; null when the
 * journal has none (a new phone, or a snap from before the journal), and the caller shows the plant's art.
 */
export function useLocalPhoto(growId: string | null | undefined, opts: { day?: DayKey | null; small?: boolean } = {}): string | null {
  const index = useJournal((s) => s.index);
  if (!growId) return null;
  const e = opts.day ? index.entries.find((x) => x.growId === growId && x.day === opts.day) ?? null : journalLatest(index, growId);
  if (!e) return null;
  return opts.small ? thumbUri(e.thumb) : photoUri(e.file, e.thumb);
}
