import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PlantInsights } from '@nel/shared';
import { appStorage } from './storage';

/** At most this many plants' insights are kept on the phone. */
const KEEP = 20;

/**
 * The last insights that loaded, per plant (PRD 4.5.1: offline shows the last saved values with their date).
 * Kept in the app's private storage: city-level data only, nothing about the grower.
 */
interface SavedInsights {
  byGrow: Record<string, { data: PlantInsights; savedAt: string }>;
  save: (data: PlantInsights) => void;
  reset: () => void;
}

export const useSavedInsights = create<SavedInsights>()(
  persist(
    (set, get) => ({
      byGrow: {},
      save: (data) => {
        const next = { ...get().byGrow, [data.growId]: { data, savedAt: new Date().toISOString() } };
        const ids = Object.keys(next).sort((a, b) => (next[b]?.savedAt ?? '').localeCompare(next[a]?.savedAt ?? ''));
        for (const id of ids.slice(KEEP)) delete next[id];
        set({ byGrow: next });
      },
      reset: () => set({ byGrow: {} }),
    }),
    { name: 'nel.insights.v1', storage: appStorage, partialize: (s) => ({ byGrow: s.byGrow }) },
  ),
);
