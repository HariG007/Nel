import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createMockService, type AreaInput, type CaptureContext, type CaptureMeta, type CheckInOutcome, type Stage, type OnboardingInput, type PrivacyMode, type Result, type Settings, type StartPlantInput, type ServiceErrorKind } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useQueue, type QueuedSnap } from '../state/queue';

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

// ── Camera and check-in (S30, S31) ──────────────────────────────────────────

export type CameraContext = CaptureContext & { offline: boolean };

/**
 * Opens a capture session each time the camera opens (never cached). Offline, the last session from the same
 * IST day is reused and the snap is marked offline, so it can still be taken and queued (PRD 13.2, 16.3).
 */
export function useCaptureContext() {
  const scenario = useScenario();
  return useQuery({
    queryKey: ['capture', scenario],
    staleTime: 0,
    gcTime: 0,
    retry: false,
    queryFn: async (): Promise<CameraContext> => {
      try {
        const ctx = await call(scenario, () => service.getCaptureContext());
        if (ctx.serverTime) useQueue.getState().keepContext(ctx);
        return { ...ctx, offline: false };
      } catch (e) {
        const kept = useQueue.getState().todayContext();
        if (e instanceof ServiceFailure && e.kind === 'offline' && kept) {
          // Plants already waiting in the queue are not offered again.
          const waiting = new Set(useQueue.getState().items.map((i) => i.growId));
          return { ...kept, targets: kept.targets.filter((g) => !waiting.has(g.growId)), offline: true };
        }
        throw e;
      }
    },
  });
}

export function useCheckInMutation() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { growId: string; capture: CaptureMeta; key: string }) => call(scenario, () => service.checkIn(v.growId, v.capture, v.key)),
    onSuccess: (out) => {
      if (out.kind === 'queued') return;
      qc.invalidateQueries({ queryKey: ['garden'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

/**
 * Sends one queued snap (S55). Returns what happened so the queue can update: counted (with the outcome),
 * still offline, too late, or failed for another reason.
 */
export type SendResult =
  | { kind: 'sent'; outcome: CheckInOutcome }
  | { kind: 'offline' }
  | { kind: 'expired'; message: string }
  | { kind: 'failed'; message: string };

export async function sendQueued(item: QueuedSnap): Promise<SendResult> {
  service.options.scenario = usePrefs.getState().scenario;
  const r = await service.checkIn(item.growId, item.capture, item.key);
  if (r.ok) return { kind: 'sent', outcome: r.data };
  if (r.error.kind === 'offline') return { kind: 'offline' };
  if (r.error.code === 'queue_expired' || r.error.code === 'time_invalid' || r.error.code === 'session_expired') return { kind: 'expired', message: r.error.message };
  return { kind: 'failed', message: r.error.message };
}

export function useConsents() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['consents', scenario], queryFn: () => call(scenario, () => service.getConsents()) });
}

export function useSettings() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['settings', scenario], queryFn: () => call(scenario, () => service.getSettings()) });
}

/** The optional Stage tap after a snap (PRD 5.1). */
export function useSetStage() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { growId: string; stage: Stage }) => call(scenario, () => service.setStage(v.growId, v.stage)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['garden'] }),
  });
}

export function failureOf(e: unknown): ServiceFailure {
  return e instanceof ServiceFailure ? e : new ServiceFailure('server', 'Something went wrong.', true);
}
