import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isSingleEmoji, type Locale, type Scenario } from '@nel/shared';
import { appStorage } from './storage';

/**
 * App-wide preferences, saved on the phone (language, Large text, Lite mode, data saver).
 * `scenario` drives the sample-data service so every screen state can be previewed; it is not saved.
 */
interface PrefsState {
  locale: Locale;
  largeText: boolean;
  lite: boolean;
  /** Data saver (PRD 6.1, 17): stills instead of loops, autoplay only on wifi, photos load when tapped. */
  dataSaver: boolean;
  setDataSaver: (v: boolean) => void;
  /** Preview only: pretend the phone is on mobile data, to see data saver without wifi. Not saved. */
  pretendCellular: boolean;
  setPretendCellular: (v: boolean) => void;
  scenario: Scenario;
  /** Preview only: pretend it is 7:30 am or 9:30 pm IST today, to see the Morning Window and streak-at-risk states. Not saved. */
  clock: 'now' | 'morning' | 'evening';
  setClock: (c: PrefsState['clock']) => void;
  /** Notification permission ask after the first counted snap (PRD 9.3). `later` remembers the IST day. */
  notif: { state: 'unasked' | 'granted' | 'denied' | 'later'; day: string | null };
  setNotif: (n: PrefsState['notif']) => void;
  setLocale: (l: Locale) => void;
  setLargeText: (v: boolean) => void;
  setLite: (v: boolean) => void;
  setScenario: (s: Scenario) => void;
  /** One-time tips the person closed (the Nearby privacy banner, ...). Saved, so a closed tip stays closed. */
  tips: Record<string, true>;
  dismissTip: (id: string) => void;
  resetTips: () => void;
  /** Badges whose sticker has already "landed" on Profile; a newly earned one plays its landing once. */
  seenBadges: Record<string, true>;
  markBadgesSeen: (ids: readonly string[]) => void;
  /** Short sound cues (the rank reveal). On by default, always quiet, never in Lite mode. Saved. */
  sound: boolean;
  setSound: (v: boolean) => void;
  /** The newest version whose update nudge was closed: it stays closed until a newer one comes out. Saved. */
  updateDismissed: string | null;
  dismissUpdate: (v: string) => void;
  /**
   * Hall of Fame certificates by number: 'nudged' once its "You made the top 3" sheet has shown (it shows once),
   * 'saved' once it was saved, shared or printed (its New mark goes). Saved never goes back to nudged.
   */
  certs: Record<string, 'nudged' | 'saved'>;
  markCert: (id: string, state: 'nudged' | 'saved') => void;
  /** Android: the folder picked last time for certificates, so the next save goes there without asking. */
  certDir: string | null;
  /**
   * The streak the Garden's pill last showed (founder, 27 Dec 2026): the glow moment plays only when the streak has
   * gone up since. Null until the pill first shows, so an existing streak never replays from zero.
   */
  streakSeen: number | null;
  setStreakSeen: (n: number) => void;
  /** The emojis last cheered with through "+", newest first (at most 8, each one real emoji). */
  recentEmoji: string[];
  addRecentEmoji: (e: string) => void;
  setCertDir: (uri: string | null) => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      locale: 'en',
      largeText: false,
      lite: false,
      dataSaver: false,
      setDataSaver: (dataSaver) => set({ dataSaver }),
      pretendCellular: false,
      setPretendCellular: (pretendCellular) => set({ pretendCellular }),
      scenario: 'normal',
      notif: { state: 'unasked', day: null },
      clock: 'now',
      setClock: (clock) => set({ clock }),
      setNotif: (notif) => set({ notif }),
      setLocale: (locale) => set({ locale }),
      setLargeText: (largeText) => set({ largeText }),
      setLite: (lite) => set({ lite }),
      setScenario: (scenario) => set({ scenario }),
      tips: {},
      dismissTip: (id) => set((st) => ({ tips: { ...st.tips, [id]: true } })),
      resetTips: () => set({ tips: {}, seenBadges: {}, certs: {} }),
      seenBadges: {},
      markBadgesSeen: (ids) => set((st) => ({ seenBadges: { ...st.seenBadges, ...Object.fromEntries(ids.map((i) => [i, true as const])) } })),
      sound: true,
      setSound: (sound) => set({ sound }),
      updateDismissed: null,
      dismissUpdate: (updateDismissed) => set({ updateDismissed }),
      certs: {},
      markCert: (id, state) => set((st) => (st.certs[id] === 'saved' || st.certs[id] === state ? st : { certs: { ...st.certs, [id]: state } })),
      certDir: null,
      setCertDir: (certDir) => set({ certDir }),
      streakSeen: null,
      setStreakSeen: (n) => set({ streakSeen: Number.isFinite(n) && n >= 0 ? Math.floor(n) : null }),
      recentEmoji: [],
      addRecentEmoji: (e) => set((st) => (isSingleEmoji(e) ? { recentEmoji: [e, ...st.recentEmoji.filter((x) => x !== e && isSingleEmoji(x))].slice(0, 8) } : {})),
    }),
    {
      name: 'nel.prefs.v1',
      storage: appStorage,
      partialize: (s) => ({ locale: s.locale, largeText: s.largeText, lite: s.lite, dataSaver: s.dataSaver, notif: s.notif, tips: s.tips, seenBadges: s.seenBadges, sound: s.sound, updateDismissed: s.updateDismissed, certs: s.certs, certDir: s.certDir, streakSeen: s.streakSeen, recentEmoji: s.recentEmoji }),
    },
  ),
);

/** Toast messages, shown at the bottom above the tab bar. */
interface ToastState {
  message: string | null;
  show: (m: string) => void;
  clear: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useToast = create<ToastState>((set) => ({
  message: null,
  show: (message) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ message });
    toastTimer = setTimeout(() => set({ message: null }), 2600);
  },
  clear: () => set({ message: null }),
}));
