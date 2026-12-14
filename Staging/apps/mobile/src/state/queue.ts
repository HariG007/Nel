import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { istDayKey, QUEUE_CAP, type CaptureContext, type CaptureMeta, type PlantId, type Stage } from '@nel/shared';
import { appStorage } from './storage';

/**
 * Snaps taken offline, waiting to send (PRD 13.2, 16.3; S55). Kept in the app's private storage so they survive
 * a restart. On web a photo is a large data URL, so only its metadata is saved there.
 */
export type QueueState = 'waiting' | 'sending' | 'failed' | 'expired';

export interface QueuedSnap {
  id: string;
  key: string; // idempotency key: resending never counts twice
  growId: string;
  plantId: PlantId;
  day: number; // plant Day N when taken
  takenAt: number; // device time, for display and the local 12-hour check only; the server dates it itself
  capture: CaptureMeta; // offline: true, with elapsedMs from the monotonic clock
  state: QueueState;
  note: string | null; // why it failed or expired
}

/** Identifies this run of the app, so a monotonic time from an earlier run is never mixed in. */
const RUN = Math.random().toString(36).slice(2);
const mono = () => (globalThis as { performance?: { now(): number } }).performance?.now?.() ?? Date.now();

/** The last capture session from the server, kept so the camera still opens offline the same IST day. */
export interface KeptContext { ctx: CaptureContext; receivedAt: number; mono: number; run: string }

interface QueueStore {
  items: QueuedSnap[];
  kept: KeptContext | null;
  keepContext: (ctx: CaptureContext) => void;
  markDone: (growId: string) => void;
  /** The kept session if it is from today (IST), else null. */
  todayContext: () => CaptureContext | null;
  /** Milliseconds since the kept session arrived: monotonic within this run, wall clock across restarts. */
  elapsedSinceSession: () => number;
  add: (s: Omit<QueuedSnap, 'state' | 'note'>) => boolean;
  update: (id: string, patch: Partial<Pick<QueuedSnap, 'state' | 'note'>>) => void;
  setStage: (id: string, stage: Stage) => void;
  remove: (id: string) => void;
  clearExpired: () => void;
  reset: () => void;
}

const isLarge = (uri: string | undefined) => !!uri && uri.startsWith('data:');

export const useQueue = create<QueueStore>()(
  persist(
    (set, get) => ({
      items: [],
      kept: null,
      keepContext: (ctx) => set({ kept: { ctx, receivedAt: Date.now(), mono: mono(), run: RUN } }),
      markDone: (growId) => {
        const k = get().kept;
        if (!k) return;
        const targets = k.ctx.targets.filter((g) => g.growId !== growId);
        set({ kept: { ...k, ctx: { ...k.ctx, targets, doneToday: k.ctx.doneToday + (targets.length < k.ctx.targets.length ? 1 : 0) } } });
      },
      todayContext: () => {
        const k = get().kept;
        return k && istDayKey(new Date(k.ctx.serverTime)) === istDayKey(new Date()) ? k.ctx : null;
      },
      elapsedSinceSession: () => {
        const k = get().kept;
        if (!k) return 0;
        return Math.max(0, Math.round(k.run === RUN ? mono() - k.mono : Date.now() - k.receivedAt));
      },
      add: (s) => {
        if (get().items.length >= QUEUE_CAP) return false;
        set({ items: [...get().items, { ...s, state: 'waiting', note: null }] });
        return true;
      },
      update: (id, patch) => set({ items: get().items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }),
      setStage: (id, stage) => set({ items: get().items.map((i) => (i.id === id ? { ...i, capture: { ...i.capture, stage } } : i)) }),
      remove: (id) => set({ items: get().items.filter((i) => i.id !== id) }),
      clearExpired: () => set({ items: get().items.filter((i) => i.state !== 'expired') }),
      reset: () => set({ items: [], kept: null }),
    }),
    {
      name: 'nel.queue.v1',
      storage: appStorage,
      // A send in progress when the app closed goes back to waiting; big web photos stay in memory only.
      partialize: (s) => ({
        kept: s.kept,
        items: s.items.map((i) => ({
          ...i,
          state: i.state === 'sending' ? 'waiting' : i.state,
          capture: isLarge(i.capture.photoUri) ? { ...i.capture, photoUri: undefined } : i.capture,
        })),
      }),
    },
  ),
);
