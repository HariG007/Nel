import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { create } from 'zustand';

/** Content has scrolled this far under a bar before the bar turns to glass. */
export const GLASS_EDGE = 4;

export type GlassTargetRef = RefObject<ComponentRef<typeof View> | null>;

/**
 * Glass bars, per screen, keyed by the screen's path ("/garden", "/plant/g_1"): whether its content is
 * scrolled under its bars, and (Android) the view the bars blur. Screens report on scroll; `under` only
 * changes when a screen crosses the edge, never per frame. Memory only.
 */
interface ChromeState {
  under: Record<string, boolean>;
  targets: Record<string, GlassTargetRef>;
  report: (path: string, y: number) => void;
  setTarget: (path: string, ref: GlassTargetRef) => void;
  dropTarget: (path: string, ref: GlassTargetRef) => void;
}

/** The last scroll offset each screen reported, for the smoke test's report; never rendered. */
const lastY: Record<string, number> = {};

export const useChrome = create<ChromeState>((set, get) => ({
  under: {},
  targets: {},
  report: (path, y) => {
    lastY[path] = y;
    const v = y > GLASS_EDGE;
    if ((get().under[path] ?? false) !== v) set({ under: { ...get().under, [path]: v } });
  },
  setTarget: (path, ref) => {
    if (get().targets[path] !== ref) set({ targets: { ...get().targets, [path]: ref } });
  },
  // Only the view that registered can remove itself, so a screen swapping its content never loses the glass.
  dropTarget: (path, ref) => {
    if (get().targets[path] !== ref) return;
    const targets = { ...get().targets };
    delete targets[path];
    set({ targets });
  },
}));

// The web preview exposes the bar state so the smoke test can explain a wrong bar (read only by scripts/smoke.mjs).
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  (window as unknown as { __nelChrome?: () => object }).__nelChrome = () => {
    const s = useChrome.getState();
    return { under: s.under, lastY };
  };
}
