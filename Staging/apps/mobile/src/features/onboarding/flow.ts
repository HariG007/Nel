import { router } from 'expo-router';
import { useSession } from '../../state/session';

/**
 * First-launch flow F1 (PRD 3.1). The progress bar always shows all seven steps so people know how long it
 * takes, even while later steps are still being built (Parts 3 to 7 slot in here).
 *
 *   1 Language · 2 Sign in · 3 Age and consent · 4 Area · 5 What will you grow? · 6 Plant guide · 7 Reminders
 */
export const TOTAL_STEPS = 7;

export type OnboardingStep = 'language' | 'phone' | 'otp';

export const STEP_NUMBER: Record<OnboardingStep, number> = { language: 1, phone: 2, otp: 2 };

/** Where to go after signing in. Later parts return their first screen here. */
export function afterSignIn(): void {
  finishOnboarding();
}

/** Leaves the flow for the app. Growers land on Garden; watchers on Watch (PRD 3.3, 3.4). */
export function finishOnboarding(home: '/garden' | '/watch' = '/garden'): void {
  useSession.getState().finishOnboarding();
  router.replace(home);
}

/** Back that works even when the app was reopened in the middle of the flow (empty history). */
export function backTo(path: '/onboarding/language' | '/onboarding/phone'): void {
  if (router.canGoBack()) router.back();
  else router.replace(path);
}
