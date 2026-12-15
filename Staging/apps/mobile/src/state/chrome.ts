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
  /**
   * Screens with a large title register the scroll offset at which it has slid under the top bar; past it the
   * bar shows the small title. A screen without one leaves no entry, and its bar shows the small title always.
   */
  titleEdge: Record<string, { edge: number; owner: object }>;
  collapsed: Record<string, boolean>;
  targets: Record<string, GlassTargetRef>;
  report: (path: string, y: number) => void;
  setTitleEdge: (path: string, edge: number, owner: object) => void;
  dropTitleEdge: (path: string, owner: object) => void;
  setTarget: (path: string, ref: GlassTargetRef) => void;
  dropTarget: (path: string, ref: GlassTargetRef) => void;
}

/** The last scroll offset each screen reported; read when a title registers, never rendered. */
const lastY: Record<string, number> = {};

export const useChrome = create<ChromeState>((set, get) => ({
  under: {},
  titleEdge: {},
  collapsed: {},
  targets: {},
  report: (path, y) => {
    lastY[path] = y;
    const v = y > GLASS_EDGE;
    if ((get().under[path] ?? false) !== v) set({ under: { ...get().under, [path]: v } });
    const t = get().titleEdge[path];
    const c = t ? y > t.edge : false;
    if ((get().collapsed[path] ?? false) !== c) set({ collapsed: { ...get().collapsed, [path]: c } });
  },
  setTitleEdge: (path, edge, owner) => {
    const now = get().titleEdge[path];
    if (now && now.owner === owner && now.edge === edge) return;
    set({ titleEdge: { ...get().titleEdge, [path]: { edge, owner } } });
    get().report(path, lastY[path] ?? 0);
  },
  dropTitleEdge: (path, owner) => {
    if (get().titleEdge[path]?.owner !== owner) return;
    const titleEdge = { ...get().titleEdge };
    delete titleEdge[path];
    set({ titleEdge, collapsed: { ...get().collapsed, [path]: false } });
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
    return { under: s.under, collapsed: s.collapsed, titleEdge: Object.fromEntries(Object.entries(s.titleEdge).map(([k, v]) => [k, v.edge])), lastY };
  };
}
