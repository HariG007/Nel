import { create } from 'zustand';

/** Content has scrolled this far under the tab bar before it turns to glass. */
export const GLASS_EDGE = 4;

/**
 * Whether each tab's content is scrolled under the floating tab bar, keyed by the tab's path ("/garden").
 * Screens report on scroll; the store only changes when a tab crosses the edge, never per frame. Memory only.
 */
interface TabBarState {
  under: Record<string, boolean>;
  report: (path: string, y: number) => void;
}

export const useTabBarState = create<TabBarState>((set, get) => ({
  under: {},
  report: (path, y) => {
    const v = y > GLASS_EDGE;
    if ((get().under[path] ?? false) !== v) set({ under: { ...get().under, [path]: v } });
  },
}));
