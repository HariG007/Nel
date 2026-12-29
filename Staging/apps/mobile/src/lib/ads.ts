import { create } from 'zustand';
import { service } from '../services';

/**
 * Rewarded videos (founder, 29 Dec 2026): the only ads in Nel, and only when a grower chooses to watch them to repair
 * a broken streak. Never shown on their own, never banners or interstitials.
 *
 * The app asks for one video tagged with the repair session; the outcome says whether it was watched to the end. The
 * reward itself is never trusted from the phone: the ad network calls the server (server-side verification, with the
 * session as custom data and a unique transaction id), and the repair counts only what the server verified.
 *
 * Build: the Play build swaps `stagingAds` for Google AdMob's rewarded ad (react-native-google-mobile-ads, with
 * `serverSideVerificationOptions: { userId, customData: sessionId }`); Expo Go cannot load that native module, so
 * staging shows a stand-in video and plays the server's callback itself.
 */
export type AdOutcome = 'rewarded' | 'closed' | 'unavailable' | 'error';

export interface RewardedAds {
  show(o: { sessionId: string }): Promise<AdOutcome>;
}

/** How long the stand-in video runs before its reward is earned. */
export const STAGING_AD_SECONDS = 5;

type Pending = { id: number; sessionId: string; resolve: (o: AdOutcome) => void };
let seq = 0;

/** The open stand-in video, if any (one at a time). */
export const useStagingAd = create<{ pending: Pending | null; open: (p: Omit<Pending, 'id'>) => void; finish: (o: AdOutcome) => void }>((set, get) => ({
  pending: null,
  open: (p) => {
    // A second request while one is showing ends the first as closed: two can never run at once.
    get().pending?.resolve('closed');
    seq += 1;
    set({ pending: { ...p, id: seq } });
  },
  finish: (o) => {
    const p = get().pending;
    if (!p) return;
    set({ pending: null });
    if (o === 'rewarded') {
      // Stands in for the ad network's callback to the server: a fresh transaction id per completed video.
      const tx = `stg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      try { service.devAdRewarded(p.sessionId, tx); } catch { /* the server simply sees no reward */ }
    }
    p.resolve(o);
  },
}));

export const stagingAds: RewardedAds = {
  show: ({ sessionId }) => new Promise<AdOutcome>((resolve) => {
    if (typeof sessionId !== 'string' || !sessionId) { resolve('error'); return; }
    useStagingAd.getState().open({ sessionId, resolve });
  }),
};

/** The ads the app uses. */
export const rewardedAds: RewardedAds = stagingAds;
