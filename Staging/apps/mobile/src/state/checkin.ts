import { create } from 'zustand';
import type { CaptureContext, CaptureIssue, CheckInOutcome, PlantId } from '@nel/shared';

/** The last check-in result, handed from the camera (S30) to the result screen (S31). Memory only. */
export interface CheckInResult {
  growId: string;
  plantId: PlantId;
  day: number;
  photoUri: string | null;
  outcome: CheckInOutcome;
  advice: CaptureIssue[]; // the phone's non-blocking tips
  next: { growId: string; plantId: PlantId } | null; // another plant still to snap today
}

interface CheckInState {
  last: CheckInResult | null;
  /** Last capture context from the server, so the camera still opens offline the same IST day (PRD 13.2). */
  context: CaptureContext | null;
  setLast: (r: CheckInResult | null) => void;
  keepContext: (c: CaptureContext) => void;
}

export const useCheckIn = create<CheckInState>()((set) => ({
  last: null,
  context: null,
  setLast: (last) => set({ last }),
  keepContext: (context) => set({ context }),
}));
