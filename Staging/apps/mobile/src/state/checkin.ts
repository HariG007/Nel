import { create } from 'zustand';
import type { CaptureIssue, CheckInOutcome, PlantId } from '@nel/shared';

/** The last check-in result, handed from the camera (S30) to the result screen (S31). Memory only. */
export interface CheckInResult {
  growId: string;
  plantId: PlantId;
  day: number;
  photoUri: string | null;
  outcome: CheckInOutcome;
  advice: CaptureIssue[]; // the phone's non-blocking tips
  next: { growId: string; plantId: PlantId } | null; // another plant still to snap today
  queueId: string | null; // set when the snap is waiting in the offline queue
}

interface CheckInState {
  last: CheckInResult | null;
  setLast: (r: CheckInResult | null) => void;
}

export const useCheckIn = create<CheckInState>()((set) => ({
  last: null,
  setLast: (last) => set({ last }),
}));
