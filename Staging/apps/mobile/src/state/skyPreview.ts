import { create } from 'zustand';
import type { DayPhase } from '@nel/shared';

/** Preview only: show My Garden's sky at another time of day (null follows the sun at your city). Not kept. */
export const useSkyPreview = create<{ phase: DayPhase | null; set: (phase: DayPhase | null) => void }>((set) => ({
  phase: null,
  set: (phase) => set({ phase }),
}));
