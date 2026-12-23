import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { appStorage } from './storage';

/**
 * The IST day the streak splash last showed, so it shows once a day (the day's first counted snap). Kept on the
 * phone; a reinstall shows it once more, which is harmless.
 */
interface CelebrateState {
  celebratedOn: string | null;
  mark: (day: string) => void;
}

export const useCelebrate = create<CelebrateState>()(
  persist(
    (set) => ({
      celebratedOn: null,
      mark: (day) => set({ celebratedOn: day }),
    }),
    { name: 'nel.celebrate.v1', storage: appStorage, partialize: (s) => ({ celebratedOn: s.celebratedOn }) },
  ),
);
