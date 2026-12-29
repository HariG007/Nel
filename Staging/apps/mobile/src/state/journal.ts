import { create } from 'zustand';
import {
  emptyJournal, journalAdd, journalFileNames, journalMark, journalRemoveGrow, parseJournal,
  type DayKey, type JournalEntry, type JournalIndex, type PlantId,
} from '@nel/shared';
import { deleteFiles, readIndex, savePhoto, writeIndex } from '../lib/journalFs';

/**
 * The streak journal in memory (founder, 29 Dec 2026): read once from the phone, then every change is written
 * back in order (one write at a time, so two quick snaps never overwrite each other). A failure keeps the
 * snap's streak (that lives on the server) and only leaves this photo out of the journal.
 */
interface JournalState {
  ready: boolean;
  index: JournalIndex;
  load(): Promise<void>;
  save(input: { growId: string; plantId: PlantId; day: DayKey; growDay: number; takenAt: string; sourceUri: string; print: string | null; counted: boolean | null }): Promise<JournalEntry | null>;
  mark(id: string, counted: boolean): void;
  removeGrow(growId: string): void;
}

let chain: Promise<unknown> = Promise.resolve();
const serial = <T,>(job: () => Promise<T>): Promise<T> => {
  const next = chain.then(job, job);
  chain = next.catch(() => undefined);
  return next;
};
let loading: Promise<void> | null = null;

export const useJournal = create<JournalState>((set, get) => {
  const persist = (index: JournalIndex) => serial(() => writeIndex(JSON.stringify(index)));
  return {
    ready: false,
    index: emptyJournal(),
    load() {
      if (get().ready) return Promise.resolve();
      loading ??= serial(async () => {
        const raw = await readIndex().catch(() => null);
        set({ index: parseJournal(raw), ready: true });
      }).finally(() => { loading = null; });
      return loading;
    },
    async save(input) {
      try {
        await get().load();
        const names = journalFileNames(input.growId, input.day, input.takenAt);
        const files = await savePhoto(input.sourceUri, names);
        if (!files) return null;
        const entry: JournalEntry = {
          id: `${input.growId}:${input.day}`, growId: input.growId, plantId: input.plantId, day: input.day, growDay: input.growDay,
          takenAt: input.takenAt, file: files.file, thumb: files.thumb, bytes: files.bytes, thumbBytes: files.thumbBytes,
          print: input.print, counted: input.counted,
        };
        const r = journalAdd(get().index, entry);
        set({ index: r.index });
        deleteFiles(r.drop.filter((n) => n !== files.file && n !== files.thumb));
        await persist(r.index);
        return entry;
      } catch {
        return null;
      }
    },
    mark(id, counted) {
      const index = journalMark(get().index, id, counted);
      set({ index });
      void persist(index);
    },
    removeGrow(growId) {
      const r = journalRemoveGrow(get().index, growId);
      set({ index: r.index });
      deleteFiles(r.drop);
      void persist(r.index);
    },
  };
});
