import { AppState } from 'react-native';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isNewSession, rememberSkip } from '@nel/shared';
import { appStorage } from './storage';

/**
 * Growers to follow, one at a time (founder, 1 Jan 2027). The session's five picks and how far the grower got are
 * memory only, so opening the app, signing in or coming back after 30 minutes brings five fresh ones. Skips are
 * saved on the phone so a skipped grower is not suggested again.
 */
interface SuggestState {
  /** Bumped on every new session; the Watch page picks again when it changes. */
  session: number;
  /** Who the session's picks are for, so signing in as someone else starts over. */
  owner: string | null;
  picks: string[] | null;
  /** How many of the picks are done (followed or skipped). */
  done: number;
  skipped: string[];
  setPicks: (owner: string, picks: string[]) => void;
  /** Done with this grower (followed): the next pick after them. */
  next: (growerId: string) => void;
  skip: (growerId: string) => void;
  newSession: () => void;
  reset: () => void;
}

/** The place after this grower in the picks (never backwards, so a late tap cannot bring someone back). */
function after(picks: string[] | null, done: number, growerId: string): number {
  const at = (picks ?? []).indexOf(growerId);
  return Math.max(done, at >= 0 ? at + 1 : done);
}

export const useSuggest = create<SuggestState>()(
  persist(
    (set, get) => ({
      session: 1,
      owner: null,
      picks: null,
      done: 0,
      skipped: [],
      setPicks: (owner, picks) => set({ owner, picks, done: 0 }),
      next: (growerId) => set({ done: after(get().picks, get().done, growerId) }),
      skip: (growerId) => set({ skipped: rememberSkip(get().skipped, growerId), done: after(get().picks, get().done, growerId) }),
      newSession: () => set({ session: get().session + 1, picks: null, done: 0 }),
      reset: () => set({ session: get().session + 1, owner: null, picks: null, done: 0, skipped: [] }),
    }),
    { name: 'nel.suggest.v1', storage: appStorage, partialize: (s) => ({ skipped: s.skipped }) },
  ),
);

// A new session when the app comes back after the gap (PRD: five picks per opening).
let lastActive: number | null = Date.now();
AppState.addEventListener('change', (st) => {
  const now = Date.now();
  if (st === 'active') {
    if (isNewSession(lastActive, now)) useSuggest.getState().newSession();
    lastActive = now;
  } else {
    lastActive = now;
  }
});
