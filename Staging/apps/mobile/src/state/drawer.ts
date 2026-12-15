import { Animated } from 'react-native';
import { create } from 'zustand';

/**
 * The side drawer opened from the menu button on the tab screens. `open` is what was asked for; `shown` stays
 * true until the closing animation has finished. Memory only.
 */
interface DrawerState {
  open: boolean;
  shown: boolean;
  show: () => void;
  hide: () => void;
  setShown: (shown: boolean) => void;
}

export const useDrawer = create<DrawerState>((set) => ({
  open: false,
  shown: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
  setShown: (shown) => set({ shown }),
}));

/**
 * 0 closed, 1 open: drives the panel's slide and, behind it, the app scene zooming out (native driver only, so
 * read it only through transforms and opacity).
 */
export const drawerProgress = new Animated.Value(0);
