import { create } from 'zustand';

/** The side drawer opened from the menu button on the tab screens. Memory only. */
interface DrawerState {
  open: boolean;
  show: () => void;
  hide: () => void;
}

export const useDrawer = create<DrawerState>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));
