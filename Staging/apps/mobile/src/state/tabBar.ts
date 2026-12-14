import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { create } from 'zustand';

export type GlassTargetRef = RefObject<ComponentRef<typeof View> | null>;

/** Content has scrolled this far under the tab bar before it turns to glass. */
export const GLASS_EDGE = 4;

/**
 * Per tab, keyed by the tab's path ("/garden"): whether its content is scrolled under the floating tab bar,
 * and (Android) the view the glass blurs. Screens report on scroll; `under` only changes when a tab crosses
 * the edge, never per frame. Memory only.
 */
interface TabBarState {
  under: Record<string, boolean>;
  targets: Record<string, GlassTargetRef>;
  report: (path: string, y: number) => void;
  setTarget: (path: string, ref: GlassTargetRef | null) => void;
}

export const useTabBarState = create<TabBarState>((set, get) => ({
  under: {},
  targets: {},
  report: (path, y) => {
    const v = y > GLASS_EDGE;
    if ((get().under[path] ?? false) !== v) set({ under: { ...get().under, [path]: v } });
  },
  setTarget: (path, ref) => {
    const targets = { ...get().targets };
    if (ref) targets[path] = ref;
    else delete targets[path];
    set({ targets });
  },
}));
