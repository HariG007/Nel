import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createMockService, type AreaInput, type OnboardingInput, type PrivacyMode, type Result, type Settings, type StartPlantInput, type ServiceErrorKind } from '@nel/shared';
import { usePrefs } from '../state/prefs';

/** One service for the whole app. Phase 6 replaces this line with the Supabase service. */
export const service = createMockService({ latencyMs: 450 });

export class ServiceFailure extends Error {
  kind: ServiceErrorKind;
  retryable: boolean;
  /** Machine-readable reason ("otp_wrong", "slots_full"…) so screens can show their own translated words. */
  code: string | undefined;
  constructor(kind: ServiceErrorKind, message: string, retryable: boolean, code?: string) {
    super(message);
    this.kind = kind;
    this.retryable = retryable;
    this.code = code;
  }
}

async function unwrap<T>(p: Promise<Result<T>>): Promise<T> {
  const r = await p;
  if (r.ok) return r.data;
  throw new ServiceFailure(r.error.kind, r.error.message, r.error.retryable, r.error.code);
}

/** The preview scenario is part of every query key, so switching it in the dev panel refetches. */
function useScenario() {
  return usePrefs((s) => s.scenario);
}

/** Point the sample-data service at the chosen scenario right before each call. */
function call<T>(scenario: ReturnType<typeof useScenario>, run: () => Promise<Result<T>>): Promise<T> {
  service.options.scenario = scenario;
  return unwrap(run());
}

export function useMe() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['me', scenario], queryFn: () => call(scenario, () => service.getMe()) });
}

export function useGarden() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['garden', scenario], queryFn: () => call(scenario, () => service.getGarden()) });
}

export function useFeed(tab: 'today' | 'following' | 'nearby' | 'discover') {
  const scenario = useScenario();
  return useQuery({ queryKey: ['feed', tab, scenario], queryFn: () => call(scenario, () => service.getFeed(tab)) });
}

// ── Sign-in (S02) ───────────────────────────────────────────────────────────

export function useRequestOtp() {
  const scenario = useScenario();
  return useMutation({ mutationFn: (phone: string) => call(scenario, () => service.requestOtp(phone)) });
}

export function useVerifyOtp() {
  const scenario = useScenario();
  return useMutation({ mutationFn: (v: { requestId: string; code: string }) => call(scenario, () => service.verifyOtp(v.requestId, v.code)) });
}

/** Finishes first launch: area, answers, photo sharing, then the picked plants; then refreshes everything. */
export function useCompleteOnboarding() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { input: OnboardingInput; privacy: PrivacyMode; area: AreaInput; picks: StartPlantInput[]; settings: Partial<Settings> }) => {
      await call(scenario, () => service.setArea(v.area));
      const me = await call(scenario, () => service.completeOnboarding(v.input));
      await call(scenario, () => service.setPrivacy(v.privacy));
      await call(scenario, () => service.updateSettings(v.settings));
      // One key per plant, so a retried finish never starts a plant twice.
      for (const p of v.picks) await call(scenario, () => service.startPlant(p, `onb:${p.plantId}`));
      return me;
    },
    onSuccess: () => qc.invalidateQueries(),
  });
}

/** Follow or unfollow a grower; followers-only growers get a request (PRD 6.2). */
export function useSetFollow() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; on: boolean }) => call(scenario, () => service.setFollow(v.id, v.on)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

export function failureOf(e: unknown): ServiceFailure {
  return e instanceof ServiceFailure ? e : new ServiceFailure('server', 'Something went wrong.', true);
}
