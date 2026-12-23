import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { appStorage } from './storage';

/**
 * Which accordions the person left open, by id ("plant.ask", "plant.days"). Shared by every plant, so a section
 * opened once stays open on the next plant too. Kept on the phone only.
 */
interface AccordionState {
  open: Record<string, boolean>;
  toggle: (id: string) => void;
}

export const useAccordions = create<AccordionState>()(
  persist(
    (set) => ({
      open: {},
      toggle: (id) => set((s) => ({ open: { ...s.open, [id]: !s.open[id] } })),
    }),
    { name: 'nel.accordions.v1', storage: appStorage, partialize: (s) => ({ open: s.open }) },
  ),
);
