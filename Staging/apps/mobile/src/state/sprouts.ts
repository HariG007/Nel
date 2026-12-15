import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { istDayKey } from '@nel/shared';
import { appStorage } from './storage';

/** Sprouts watched today (IST), so the strip on Watch can dim them. Resets with the IST day. */
interface SeenState {
  day: string;
  ids: string[];
  markSeen: (id: string, now: Date) => void;
}

export const useSeenSprouts = create<SeenState>()(
  persist(
    (set) => ({
      day: '',
      ids: [],
      markSeen: (id, now) => set((s) => {
        const day = istDayKey(now);
        const ids = s.day === day ? s.ids : [];
        return ids.includes(id) ? { day, ids } : { day, ids: [...ids, id] };
      }),
    }),
    { name: 'nel.sprouts.v1', storage: appStorage, partialize: (s) => ({ day: s.day, ids: s.ids }) },
  ),
);

/** Ids watched on the given IST day. */
export function seenToday(s: { day: string; ids: string[] }, now: Date): Set<string> {
  return new Set(s.day === istDayKey(now) ? s.ids : []);
}
