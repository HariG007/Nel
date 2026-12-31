import { create } from 'zustand';
import { cleanSeen, SEEN_CAP } from '@nel/shared';

/**
 * Posts this phone has shown on Watch (founder, 31 Dec 2026), so a refresh asks the server for what is new: the ids
 * on screen are noted as the page renders, and become "seen" only when you pull to refresh (what you scrolled past
 * then, you saw). In memory for this session, capped; nothing personal leaves the phone but post ids.
 */
interface SeenPosts {
  shown: string[];
  seen: string[];
  note: (ids: readonly string[]) => void;
  commit: () => void;
}

export const useSeenPosts = create<SeenPosts>((set, get) => ({
  shown: [],
  seen: [],
  note: (ids) => {
    if (!ids.length) return;
    const now = get().shown;
    const add = ids.filter((id) => !now.includes(id));
    if (add.length) set({ shown: cleanSeen([...now, ...add], SEEN_CAP) });
  },
  commit: () => set((s) => ({ seen: cleanSeen([...s.seen, ...s.shown], SEEN_CAP), shown: [] })),
}));
