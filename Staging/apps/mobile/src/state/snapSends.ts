import { create } from 'zustand';

/**
 * How many people each snap went to in this session (growId + IST day → count), so the result card can say
 * "Sent to 3" after coming back from S61. The server stays the record; this only labels the button.
 */
interface SnapSendsState {
  sent: Record<string, number>;
  add: (growId: string, takenOn: string, n: number) => void;
}

export const snapKey = (growId: string, takenOn: string) => `${growId}:${takenOn}`;

export const useSnapSends = create<SnapSendsState>()((set) => ({
  sent: {},
  add: (growId, takenOn, n) => set((s) => ({ sent: { ...s.sent, [snapKey(growId, takenOn)]: (s.sent[snapKey(growId, takenOn)] ?? 0) + n } })),
}));
