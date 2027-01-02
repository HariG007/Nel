import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isSingleEmoji, keepAlertKeys, type Locale, type Scenario } from '@nel/shared';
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
  /** Weather banners closed today, as "day:kind" (care.ts); only today's are kept. Saved. */
  alertsClosed: string[];
  closeAlert: (key: string, today: string) => void;
  /** Plants whose "Is this normal?" line was closed, for good. Saved. */
  notesHidden: string[];
  hideNote: (growId: string) => void;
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
      alertsClosed: [],
      closeAlert: (key, today) => set((st) => ({ alertsClosed: keepAlertKeys([...(Array.isArray(st.alertsClosed) ? st.alertsClosed : []), key], today) })),
      notesHidden: [],
      hideNote: (id) => set((st) => { const had = Array.isArray(st.notesHidden) ? st.notesHidden.filter((x) => typeof x === 'string') : []; return typeof id === 'string' && id && !had.includes(id) ? { notesHidden: [...had, id].slice(-50) } : {}; }),
      recentEmoji: [],
      addRecentEmoji: (e) => set((st) => (isSingleEmoji(e) ? { recentEmoji: [e, ...st.recentEmoji.filter((x) => x !== e && isSingleEmoji(x))].slice(0, 8) } : {})),
    }),
    {
      name: 'nel.prefs.v1',
      storage: appStorage,
      partialize: (s) => ({ locale: s.locale, largeText: s.largeText, lite: s.lite, dataSaver: s.dataSaver, notif: s.notif, tips: s.tips, seenBadges: s.seenBadges, sound: s.sound, updateDismissed: s.updateDismissed, certs: s.certs, certDir: s.certDir, streakSeen: s.streakSeen, recentEmoji: s.recentEmoji, alertsClosed: s.alertsClosed, notesHidden: s.notesHidden }),
    },
  ),
);

/**
 * Toast messages (founder's pick "Title and line", 30 Dec 2026). A queue, newest first:
 *
 * - Each toast lives 5 s, or 6 s when it carries a second line, a button or a problem. Timers pause while the
 *   person holds a toast or has the stack open, and pick up where they left off.
 * - The same title again does not stack: it refreshes that toast and brings it to the front.
 * - At most MAX_TOASTS are kept; the oldest goes first. A toast leaves in two steps (`leaving`, then removed)
 *   so the host can play its exit.
 * - `kind` says what it is: done (green tick), problem (amber) or note (grey). Unmarked calls are notes, so a
 *   message never wears the wrong colour.
 */
export type ToastKind = 'done' | 'problem' | 'note';
export interface ToastAction { label: string; onPress: () => void }
export interface ToastItem { id: number; title: string; body?: string; kind: ToastKind; action?: ToastAction; leaving: boolean }
export interface ToastOptions { kind?: ToastKind; body?: string; action?: ToastAction }

interface ToastState {
  items: ToastItem[];
  paused: boolean;
  show: (title: string, opts?: ToastKind | ToastOptions) => void;
  dismiss: (id: number) => void;
  clear: () => void;
  pause: (on: boolean) => void;
}

export const MAX_TOASTS = 4;
export const TOAST_MS = 5000;
export const TOAST_LONG_MS = 6000;
const TOAST_EXIT_MS = 260;

let nextToast = 1;
/** Per toast: its timer, when that timer started and how long it still had to run. */
const toastClock = new Map<number, { timer?: ReturnType<typeof setTimeout>; started: number; left: number }>();

function stopClock(id: number) {
  const c = toastClock.get(id);
  if (c?.timer) clearTimeout(c.timer);
  toastClock.delete(id);
}

export const useToast = create<ToastState>((set, get) => {
  const run = (id: number) => {
    const c = toastClock.get(id);
    if (!c || get().paused) return;
    if (c.timer) clearTimeout(c.timer);
    c.started = Date.now();
    c.timer = setTimeout(() => get().dismiss(id), Math.max(0, c.left));
  };
  return {
    items: [],
    paused: false,
    show: (title, opts) => {
      const text = typeof title === 'string' ? title.trim() : '';
      if (!text) return;
      const o: ToastOptions = typeof opts === 'string' ? { kind: opts } : opts ?? {};
      const kind: ToastKind = o.kind === 'done' || o.kind === 'problem' ? o.kind : 'note';
      const body = typeof o.body === 'string' && o.body.trim() ? o.body.trim() : undefined;
      const life = body || o.action || kind === 'problem' ? TOAST_LONG_MS : TOAST_MS;
      const items = get().items.filter((x) => !x.leaving);
      const same = items.find((x) => x.title === text && x.body === body);
      const id = same?.id ?? nextToast++;
      const item: ToastItem = { id, title: text, body, kind, action: o.action, leaving: false };
      const rest = items.filter((x) => x.id !== id);
      const keep = [item, ...rest].slice(0, MAX_TOASTS);
      for (const x of rest.slice(MAX_TOASTS - 1)) stopClock(x.id);
      stopClock(id);
      toastClock.set(id, { started: Date.now(), left: life });
      set({ items: [...keep, ...get().items.filter((x) => x.leaving)] });
      run(id);
    },
    dismiss: (id) => {
      stopClock(id);
      const items = get().items;
      if (!items.some((x) => x.id === id && !x.leaving)) return;
      set({ items: items.map((x) => (x.id === id ? { ...x, leaving: true } : x)) });
      setTimeout(() => {
        const left = get().items.filter((x) => x.id !== id);
        set({ items: left, ...(left.some((x) => !x.leaving) ? {} : { paused: false }) });
      }, TOAST_EXIT_MS);
    },
    clear: () => {
      for (const id of [...toastClock.keys()]) stopClock(id);
      set({ items: [], paused: false });
    },
    pause: (on) => {
      if (on === get().paused) return;
      if (on) {
        const now = Date.now();
        for (const c of toastClock.values()) {
          if (c.timer) clearTimeout(c.timer);
          c.timer = undefined;
          c.left = Math.max(800, c.left - (now - c.started));
        }
        set({ paused: true });
      } else {
        set({ paused: false });
        for (const id of toastClock.keys()) run(id);
      }
    },
  };
});
