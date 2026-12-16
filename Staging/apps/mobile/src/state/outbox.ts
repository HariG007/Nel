import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { FeedbackContext, FeedbackInput } from '@nel/shared';
import { appStorage } from './storage';

/** At most this many messages wait on the phone; older ones drop first (they are notes, not snaps). */
export const OUTBOX_CAP = 10;

export interface OutboxItem { id: string; input: FeedbackInput; context: FeedbackContext; savedAt: number }

interface OutboxState {
  items: OutboxItem[];
  add: (input: FeedbackInput, context: FeedbackContext) => void;
  remove: (id: string) => void;
  reset: () => void;
}

/**
 * Feedback written while offline (PRD 28a): kept on the phone and sent by FeedbackSync when the app is back
 * online. Holds only what the person typed and the same context the message would carry anyway.
 */
export const useOutbox = create<OutboxState>()(
  persist(
    (set, get) => ({
      items: [],
      add: (input, context) => {
        const item = { id: `ob_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, input, context, savedAt: Date.now() };
        set({ items: [...get().items, item].slice(-OUTBOX_CAP) });
      },
      remove: (id) => set({ items: get().items.filter((i) => i.id !== id) }),
      reset: () => set({ items: [] }),
    }),
    { name: 'nel.outbox.v1', storage: appStorage },
  ),
);
