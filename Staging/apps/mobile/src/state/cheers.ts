import { create } from 'zustand';
import type { Cheer, CheerReaction } from '@nel/shared';

/**
 * Cheers sent this session, shared by the Watch feed and the Today's Sprouts player so the watcher streak and the
 * chosen sticker agree everywhere. Part 21 moves this onto the cheer service.
 */
interface CheersState {
  log: Cheer[];
  picks: Record<string, CheerReaction>;
  add: (growerId: string, reaction: CheerReaction, at: Date) => void;
}

export const useCheers = create<CheersState>((set) => ({
  log: [],
  picks: {},
  add: (growerId, reaction, at) => set((s) => ({ log: [...s.log, { growerId, at }], picks: { ...s.picks, [growerId]: reaction } })),
}));
