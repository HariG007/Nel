import { create } from 'zustand';
import type { PlantId } from '@nel/shared';

/**
 * The unlock celebration (founder's pick 17, 31 Dec 2026): set after the server confirms an unlock, shown once by
 * the overlay in the root layout, whichever screen the unlock came from. A new `id` each time, so the same plant
 * can never replay a celebration that was already closed. Memory only.
 */
interface CelebrateState {
  req: { plantId: PlantId; id: number } | null;
  show: (plantId: PlantId) => void;
  clear: () => void;
}

let seq = 0;
export const useCelebrate = create<CelebrateState>((set) => ({
  req: null,
  show: (plantId) => set({ req: { plantId, id: ++seq } }),
  clear: () => set({ req: null }),
}));
