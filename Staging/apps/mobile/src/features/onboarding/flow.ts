import { router } from 'expo-router';
import { useSession, type OnboardingDraft } from '../../state/session';

/**
 * First-launch flow F1 (PRD 3.1). The progress bar always shows all seven steps so people know how long it
 * takes, even while later steps are still being built (Parts 6 and 7 slot in here).
 *
 *   1 Language · 2 Sign in · 3 About you and permissions · 4 Area · 5 What will you grow? · 6 Plant guide · 7 Reminders
 */
export const TOTAL_STEPS = 7;

export type OnboardingStep = 'language' | 'phone' | 'otp' | 'about' | 'permissions' | 'area' | 'plants';

export const STEP_NUMBER: Record<OnboardingStep, number> = { language: 1, phone: 2, otp: 2, about: 3, permissions: 3, area: 4, plants: 5 };

type Route = '/onboarding/language' | '/onboarding/phone' | '/onboarding/about' | '/onboarding/permissions' | '/onboarding/area' | '/onboarding/plants' | '/onboarding/finish';

/** The first unanswered step after sign-in, so a reopened app resumes in the right place. */
export function resumeRoute(d: OnboardingDraft): Route {
  if (!d.dob || !d.nickname || !d.termsAccepted) return '/onboarding/about';
  if (!d.consents) return '/onboarding/permissions';
  if (!d.area) return '/onboarding/area';
  if (!d.picks) return '/onboarding/plants';
  return '/onboarding/finish';
}

export function afterSignIn(): void {
  router.replace('/onboarding/about');
}

export function afterAbout(): void {
  router.push('/onboarding/permissions');
}

export function afterPermissions(): void {
  router.push('/onboarding/area');
}

export function afterArea(): void {
  router.push('/onboarding/plants');
}

/** Part 6 puts the plant guide here (growers only). */
export function afterPlants(): void {
  router.push('/onboarding/finish');
}

/** Leaves the flow for the app. Growers land on Garden; watchers on Watch (PRD 3.3, 3.4). */
export function finishOnboarding(home: '/garden' | '/watch' = '/garden'): void {
  useSession.getState().finishOnboarding();
  router.replace(home);
}

/** Back that works even when the app was reopened in the middle of the flow (empty history). */
export function backTo(path: Route): void {
  if (router.canGoBack()) router.back();
  else router.replace(path);
}
