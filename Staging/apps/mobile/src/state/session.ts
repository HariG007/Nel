import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ConsentKey, FertiliserChoice, MascotId, MidCycleStage, PlantId, QuietHours } from '@nel/shared';
import { appStorage } from './storage';
import { usePrefs } from './prefs';
import { useQueue } from './queue';

/**
 * Where this person is in first launch (PRD 3.1). Saved on the phone so a closed app resumes where it left
 * off. The phone number and the code request live in memory only and are never saved.
 */
export type SessionStage = 'new' | 'signed_in' | 'onboarded';

export interface OtpDraft { phone: string; requestId: string; maskedPhone: string; sentAt: number; resendInSec: number }

export type ConsentChoice = Record<ConsentKey, boolean>;

/** Answers collected during first launch, sent together when it finishes. */
export interface OnboardingDraft {
  dob: string | null; // IST day key, memory only (never saved on the phone)
  nickname: string;
  /** About you: the character picked; null keeps the one the account was given. */
  mascot: MascotId | null;
  termsAccepted: boolean;
  consents: ConsentChoice | null; // null until the permissions step is answered
  sharePhotos: boolean;
  /** S04. The hub label only; a typed pincode is kept in memory until first launch is sent. */
  area: { source: 'gps' | 'pincode' | 'city' | 'skip'; city: string | null; pincode?: string } | null;
  /** S05. null until answered; an empty list means "Just watching for now". */
  picks: PlantId[] | null;
  /** S06, one per pick: start today or already growing, and the feeding choice where one is offered. */
  plans: Partial<Record<PlantId, PlantPlan>>;
  /** S07. */
  reminders: ReminderPlan | null;
  /** Say hello: what was tapped (null = skipped); the words are written in the app language when it is sent. */
  story: StoryPick | null;
}

export const STORY_WHO = ['student', 'working', 'home', 'retired', 'teacher', 'curious'] as const;
export const STORY_WHY = ['fresh', 'calm', 'kids', 'learn', 'save'] as const;
export interface StoryPick { who: (typeof STORY_WHO)[number] | null; why: (typeof STORY_WHY)[number] | null }

export interface ReminderPlan { time: string; quiet: QuietHours; care: boolean; digest: boolean; evening: boolean }

export interface PlantPlan { mode: 'today' | 'already'; since?: { daysAgo: number } | { stage: MidCycleStage }; fertiliser?: FertiliserChoice }

const EMPTY_DRAFT: OnboardingDraft = { dob: null, nickname: '', mascot: null, story: null, termsAccepted: false, consents: null, sharePhotos: false, area: null, picks: null, plans: {}, reminders: null };

interface SessionState {
  stage: SessionStage;
  userId: string | null;
  languageChosen: boolean;
  otp: OtpDraft | null; // memory only
  draft: OnboardingDraft;
  setDraft: (patch: Partial<OnboardingDraft>) => void;
  chooseLanguage: () => void;
  setOtp: (o: OtpDraft | null) => void;
  signIn: (userId: string) => void;
  finishOnboarding: () => void;
  reset: () => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      stage: 'new',
      userId: null,
      languageChosen: false,
      otp: null,
      draft: EMPTY_DRAFT,
      setDraft: (patch) => set((st) => ({ draft: { ...st.draft, ...patch } })),
      chooseLanguage: () => set({ languageChosen: true }),
      setOtp: (otp) => set({ otp }),
      signIn: (userId) => set({ stage: 'signed_in', userId }),
      finishOnboarding: () => set({ stage: 'onboarded', otp: null, draft: EMPTY_DRAFT }),
      reset: () => set({ stage: 'new', userId: null, languageChosen: false, otp: null, draft: EMPTY_DRAFT }),
    }),
    {
      name: 'nel.session.v1',
      storage: appStorage,
      // Date of birth and phone number stay in memory only.
      partialize: (s) => ({ stage: s.stage, userId: s.userId, languageChosen: s.languageChosen, draft: { ...s.draft, dob: null, area: s.draft.area ? { source: s.draft.area.source, city: s.draft.area.city } : null } }),
    },
  ),
);

/** True once saved preferences and the session are read back from the phone. */
export function useHydrated(): boolean {
  const done = () => useSession.persist.hasHydrated() && usePrefs.persist.hasHydrated() && useQueue.persist.hasHydrated();
  const [ok, setOk] = useState(done);
  useEffect(() => {
    if (done()) {
      setOk(true);
      return;
    }
    const a = useSession.persist.onFinishHydration(() => setOk(done()));
    const b = usePrefs.persist.onFinishHydration(() => setOk(done()));
    const c = useQueue.persist.onFinishHydration(() => setOk(done()));
    return () => { a(); b(); c(); };
  }, []);
  return ok;
}
