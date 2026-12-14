import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { addDays, istDayKey, partnerSlotKey, type DayKey, type PlantId } from '@nel/shared';
import { appStorage } from './storage';

/**
 * What the grower told us about partner cards (PRD 22.7.2: choices are remembered) and how often one was shown.
 * `flag` stands in for the remote feature flag in the preview (off until the retention goals are met).
 * The one card shown this session is memory only, so a new session can show one again.
 */
interface PartnersState {
  flag: boolean;
  hidden: string[];
  notInterested: string[];
  shownDays: DayKey[];
  sessionCard: string | null;
  setFlag: (on: boolean) => void;
  hide: (partnerId: string) => void;
  notNow: (plantId: PlantId) => void;
  markShown: (card: string) => void;
  reset: () => void;
}

export const usePartners = create<PartnersState>()(
  persist(
    (set, get) => ({
      flag: false,
      hidden: [],
      notInterested: [],
      shownDays: [],
      sessionCard: null,
      setFlag: (flag) => set({ flag }),
      hide: (partnerId) => set({ hidden: [...new Set([...get().hidden, partnerId])] }),
      notNow: (plantId) => set({ notInterested: [...new Set([...get().notInterested, partnerSlotKey(plantId)])] }),
      markShown: (card) => {
        const today = istDayKey(new Date());
        const weekAgo = addDays(today, -7);
        const days = [...new Set([...get().shownDays.filter((d) => d > weekAgo), today])];
        set({ sessionCard: card, shownDays: days });
      },
      reset: () => set({ hidden: [], notInterested: [], shownDays: [], sessionCard: null }),
    }),
    { name: 'nel.partners.v1', storage: appStorage, partialize: (s) => ({ flag: s.flag, hidden: s.hidden, notInterested: s.notInterested, shownDays: s.shownDays }) },
  ),
);
