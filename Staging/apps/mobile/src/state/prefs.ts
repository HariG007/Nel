import { create } from 'zustand';
import type { Locale, Scenario } from '@nel/shared';

/**
 * App-wide preferences. Phase 0 keeps them in memory; Phase 1 saves them on the phone.
 * `scenario` drives the sample-data service so every screen state can be previewed.
 */
interface PrefsState {
  locale: Locale;
  largeText: boolean;
  lite: boolean;
  scenario: Scenario;
  setLocale: (l: Locale) => void;
  setLargeText: (v: boolean) => void;
  setLite: (v: boolean) => void;
  setScenario: (s: Scenario) => void;
}

export const usePrefs = create<PrefsState>((set) => ({
  locale: 'en',
  largeText: false,
  lite: false,
  scenario: 'normal',
  setLocale: (locale) => set({ locale }),
  setLargeText: (largeText) => set({ largeText }),
  setLite: (lite) => set({ lite }),
  setScenario: (scenario) => set({ scenario }),
}));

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
