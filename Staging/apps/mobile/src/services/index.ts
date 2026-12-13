import { useQuery } from '@tanstack/react-query';
import { createMockService, type Result, type ServiceErrorKind } from '@nel/shared';
import { usePrefs } from '../state/prefs';

/** One service for the whole app. Phase 6 replaces this line with the Supabase service. */
export const service = createMockService({ latencyMs: 450 });

export class ServiceFailure extends Error {
  kind: ServiceErrorKind;
  retryable: boolean;
  constructor(kind: ServiceErrorKind, message: string, retryable: boolean) {
    super(message);
    this.kind = kind;
    this.retryable = retryable;
  }
}

async function unwrap<T>(p: Promise<Result<T>>): Promise<T> {
  const r = await p;
  if (r.ok) return r.data;
  throw new ServiceFailure(r.error.kind, r.error.message, r.error.retryable);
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

export function failureOf(e: unknown): ServiceFailure {
  return e instanceof ServiceFailure ? e : new ServiceFailure('server', 'Something went wrong.', true);
}
