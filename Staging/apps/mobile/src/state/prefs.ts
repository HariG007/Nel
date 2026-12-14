import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale, Scenario } from '@nel/shared';
import { appStorage } from './storage';

/**
 * App-wide preferences, saved on the phone (language, Large text, Lite mode).
 * `scenario` drives the sample-data service so every screen state can be previewed; it is not saved.
 */
interface PrefsState {
  locale: Locale;
  largeText: boolean;
  lite: boolean;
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
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      locale: 'en',
      largeText: false,
      lite: false,
      scenario: 'normal',
      notif: { state: 'unasked', day: null },
      clock: 'now',
      setClock: (clock) => set({ clock }),
      setNotif: (notif) => set({ notif }),
      setLocale: (locale) => set({ locale }),
      setLargeText: (largeText) => set({ largeText }),
      setLite: (lite) => set({ lite }),
      setScenario: (scenario) => set({ scenario }),
    }),
    {
      name: 'nel.prefs.v1',
      storage: appStorage,
      partialize: (s) => ({ locale: s.locale, largeText: s.largeText, lite: s.lite, notif: s.notif }),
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
