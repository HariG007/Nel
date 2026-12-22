import { create } from 'zustand';
import type { UpdateGate } from '@nel/shared';

/**
 * What the console last said about this app (S54), shared with every screen: the update gate, the newest version
 * and any maintenance window. Set by the AppGate at the root; never saved, so an old answer cannot lock the app.
 */
interface AppStatusState {
  gate: UpdateGate;
  latest: string | null;
  maintenance: { on: boolean; until: string | null };
  set: (v: Pick<AppStatusState, 'gate' | 'latest' | 'maintenance'>) => void;
}

export const useAppStatusStore = create<AppStatusState>()((set) => ({
  gate: 'ok',
  latest: null,
  maintenance: { on: false, until: null },
  set: (v) => set(v),
}));
