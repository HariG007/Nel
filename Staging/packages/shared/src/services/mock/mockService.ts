/**
 * Sample-data service with switchable scenarios, so every screen state can be
 * reached on the phone: normal, slow (loading), empty, error, offline, suspended.
 * The in-app dev panel flips `scenario`; release builds never include it.
 */

import type { FertiliserChoice } from '../../domain/plants.ts';
import { getPlant, fertiliserOptions } from '../../domain/plants.ts';
import type { BoardRow, FeedItem, Grow, Me, NelService, Result, ServiceErrorKind } from '../types.ts';
import { sampleBoard, sampleFeed, sampleGarden, sampleMe } from './data.ts';

export type Scenario = 'normal' | 'slow' | 'empty' | 'error' | 'offline' | 'suspended';

export interface MockOptions { scenario: Scenario; latencyMs: number }

const ERR: Record<'error' | 'offline' | 'suspended', { kind: ServiceErrorKind; message: string; retryable: boolean }> = {
  error: { kind: 'server', message: 'We could not load this. Your streak is safe.', retryable: true },
  offline: { kind: 'offline', message: 'You are offline.', retryable: true },
  suspended: { kind: 'suspended', message: 'Your account is paused while we review a report.', retryable: false },
};

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
declare function setTimeout(cb: () => void, ms: number): unknown; // provided by React Native and Node
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function createMockService(initial: Partial<MockOptions> = {}): NelService & { options: MockOptions; reset(): void } {
  const options: MockOptions = { scenario: 'normal', latencyMs: 250, ...initial };
  let me = clone(sampleMe);
  let garden = clone(sampleGarden);

  async function run<T>(make: () => T, empty: T): Promise<Result<T>> {
    await sleep(options.scenario === 'slow' ? Math.max(options.latencyMs, 2500) : options.latencyMs);
    const s = options.scenario;
    if (s === 'error' || s === 'offline' || s === 'suspended') return { ok: false, error: ERR[s] };
    return { ok: true, data: s === 'empty' ? empty : clone(make()) };
  }

  return {
    options,
    reset() { me = clone(sampleMe); garden = clone(sampleGarden); },
    getMe: () => run<Me>(() => me, me),
    getGarden: () => run<Grow[]>(() => garden, []),
    getFeed: (tab) => run<FeedItem[]>(() => (tab === 'nearby' ? sampleFeed.filter((f) => f.city === me.city) : sampleFeed), []),
    getBoard: (_scope, who) => run<BoardRow[]>(() => (who === 'watcher' ? sampleBoard.map((r) => ({ ...r, score: Math.round(r.score / 3) })) : sampleBoard), []),
    async setFertiliser(growId: string, choice: FertiliserChoice) {
      const res = await run(() => null, null);
      if (!res.ok) return res;
      const grow = garden.find((x) => x.id === growId);
      if (!grow) return { ok: false, error: { kind: 'not_found', message: 'This plant was not found.', retryable: false } };
      if (!fertiliserOptions(getPlant(grow.plantId), true).includes(choice)) {
        return { ok: false, error: { kind: 'validation', message: 'This plant needs no fertiliser.', retryable: false } };
      }
      grow.fertiliser = choice;
      return { ok: true, data: clone(grow) };
    },
    async setPartnerSuggestions(on: boolean) {
      const res = await run(() => null, null);
      if (!res.ok) return res;
      me.partnerSuggestions = on;
      return { ok: true, data: clone(me) };
    },
  };
}
