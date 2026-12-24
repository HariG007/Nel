import { takePendingLink } from '../app/SignInGate';
import { router, type Href } from 'expo-router';
import { useSession, type OnboardingDraft } from '../../state/session';

/**
 * First-launch flow F1 (PRD 3.1; founder's pick C, 25 Dec 2026). Welcome (three slides, the language on it) comes
 * first and is not counted; the progress bar always shows all seven steps so people know how long it takes.
 *
 *   1 Sign in · 2 About you and permissions · 3 Area · 4 What will you grow? · 5 Say hello · 6 Plant guide · 7 Reminders
 *
 * Say hello is two taps and can be skipped; watchers (no plants) skip it.
 */
export const TOTAL_STEPS = 7;

export type OnboardingStep = 'phone' | 'otp' | 'about' | 'permissions' | 'area' | 'plants' | 'story' | 'guide' | 'reminders';

export const STEP_NUMBER: Record<OnboardingStep, number> = { phone: 1, otp: 1, about: 2, permissions: 2, area: 3, plants: 4, story: 5, guide: 6, reminders: 7 };

type Route = '/onboarding/welcome' | '/onboarding/phone' | '/onboarding/about' | '/onboarding/permissions' | '/onboarding/area' | '/onboarding/plants' | '/onboarding/story' | '/onboarding/guide' | '/onboarding/reminders' | '/onboarding/finish';

/** The first unanswered step after sign-in, so a reopened app resumes in the right place. */
export function resumeRoute(d: OnboardingDraft): Route {
  if (!d.dob || !d.nickname || !d.termsAccepted) return '/onboarding/about';
  if (!d.consents) return '/onboarding/permissions';
  if (!d.area) return '/onboarding/area';
  if (!d.picks) return '/onboarding/plants';
  if (d.picks.length && !d.story) return '/onboarding/story';
  if (d.picks.some((id) => !d.plans?.[id])) return '/onboarding/guide';
  if (!d.reminders) return '/onboarding/reminders';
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

/** Growers say hello, then read one guide per picked plant; watchers go straight on. */
export function afterPlants(picks: readonly string[]): void {
  router.push(picks.length ? '/onboarding/story' : '/onboarding/reminders');
}

export function afterStory(): void {
  router.push({ pathname: '/onboarding/guide', params: { i: '0' } });
}

/** Next plant's guide, or reminders after the last one. */
export function afterGuide(index: number, total: number): void {
  if (index + 1 < total) router.push({ pathname: '/onboarding/guide', params: { i: String(index + 1) } });
  else router.push('/onboarding/reminders');
}

export function afterReminders(): void {
  router.push('/onboarding/finish');
}

/** Leaves the flow for the app: growers see the first-snap intro (S08); watchers land on Watch (PRD 3.3). */
export function finishOnboarding(home: '/first-snap' | '/garden' | '/watch' = '/garden'): void {
  useSession.getState().finishOnboarding();
  router.replace(home);
  // A link opened while signed out opens now, on top, so Back returns to where setup ended (PRD 16.7).
  const link = takePendingLink();
  if (link) router.push(link as Href);
}

/** Back that works even when the app was reopened in the middle of the flow (empty history). */
export function backTo(path: Route): void {
  if (router.canGoBack()) router.back();
  else router.replace(path);
}
