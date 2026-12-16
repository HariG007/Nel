import { create } from 'zustand';

/** Asks Watch to open one of its pages from elsewhere (the Following page's "Discover growers"). Memory only. */
interface WatchNavState {
  request: { tab: 'today' | 'nearby' | 'discover'; id: number } | null;
  open: (tab: 'today' | 'nearby' | 'discover') => void;
}

export const useWatchNav = create<WatchNavState>((set) => ({
  request: null,
  open: (tab) => set({ request: { tab, id: Date.now() } }),
}));
