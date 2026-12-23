import { create } from 'zustand';

/** Preview only: steps the streak splash's colour past today's, so every theme can be checked on one day. Not kept. */
export const useSplashPreview = create<{ offset: number; next: () => void }>((set) => ({
  offset: 0,
  next: () => set((s) => ({ offset: s.offset + 1 })),
}));
