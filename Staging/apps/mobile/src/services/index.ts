import { Platform } from 'react-native';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createMockService, istDayKey, parseSkyNow, SKY_REFRESH_MS, type SkyWeather, normalizeSearch, parseMyWeek, SEARCH_MIN_CHARS, type MyInsights, type CheerReaction, type FailReason, type HarvestAmount, type MoveKind, type Scenario, type AreaInput, type CaptureContext, type CaptureMeta, type CheckInOutcome, type Stage, type CareTask, type FertiliserChoice, type GrowDetail, type OnboardingInput, type PrivacyMode, type Result, type Settings, type StartPlantInput, type ServiceErrorKind, type PlantId, type BoardScope, type StakePick, type WeatherStake, type ReportReason, type CheerState, type FeedbackContext, type FeedbackInput, type LeaveReason, type LedgerFilter, type InboxItem, type PrivacyCenter, type ConsentKey, type Consents, type SendSnapInput, type ReceivedSnap, type Poll, type Idea, type InsightRange, type GamesHub, type GrowerHit, type ChatSummary, type ChatThread, type LearnHub, type LearnItem, type ShareInput, type SponsorSlot, type QnaBoard, type QnaQuestion, type AskAnswered, type AskBoard, type AskInput, type AskQuestion, type ChatStart, type ChatSend, type ContactKind, type MascotId, type Me, type Certificate, type TalkPage, type TalkPost, type TalkPostInput, type TalkRooms, type TalkSort, type MythDeck, type Verdict } from '@nel/shared';
import { useSeenPosts } from '../state/seenPosts';
import { usePrefs } from '../state/prefs';
import { useQueue, type QueuedSnap } from '../state/queue';
import { useSavedInsights } from '../state/insights';

/** One service for the whole app. Phase 6 replaces this line with the Supabase service. */
// The web preview's test camera shows one fixed picture, so the reused-picture check is off there only.
export const service = createMockService({ latencyMs: 450, reuseCheck: Platform.OS !== 'web' });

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

/**
 * The preview scenario (and the preview clock) are part of every query key, so switching them in the dev panel
 * refetches. The clock is folded into the key string; the scenario itself is still read from prefs.
 */
function useScenario() {
  const scenario = usePrefs((s) => s.scenario);
  const clock = usePrefs((s) => s.clock);
  return (clock === 'now' ? scenario : `${scenario}@${clock}`) as Scenario;
}

/** Today at an IST clock time, as an instant. */
function istToday(hh: number, mm: number): Date {
  const now = new Date();
  const ist = new Date(now.getTime() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), hh, mm) - 330 * 60_000);
}

/** Point the sample-data service at the chosen scenario and clock right before each call. */
function call<T>(_key: ReturnType<typeof useScenario>, run: () => Promise<Result<T>>): Promise<T> {
  const p = usePrefs.getState();
  service.options.scenario = p.scenario;
  service.options.locale = p.locale; // like Accept-Language: messages come back in the app language
  service.options.now = p.clock === 'morning' ? () => istToday(7, 30) : p.clock === 'evening' ? () => istToday(21, 30) : () => new Date();
  return unwrap(run());
}

export function useMe() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['me', scenario], queryFn: () => call(scenario, () => service.getMe()) });
}

/** Start a plant (S20): every plant with its state, slots and credits. The server decides. */
/** The level ladder and where you stand (the climbing path, coming); refreshed with the other unlock data. */
export function useLadder() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['ladder', scenario], queryFn: () => call(scenario, () => service.getLadder()) });
}

export function useCatalog() {
  const scenario = useScenario();
  // Always fresh when Grow next opens: XP, harvests, credits and slots change from many places.
  return useQuery({ queryKey: ['catalog', scenario], queryFn: () => call(scenario, () => service.getCatalog()), staleTime: 0 });
}

/** Everything a plant unlock touches. */
const UNLOCK_KEYS = ['catalog', 'ladder', 'me', 'ledger', 'wallet', 'streakInfo', 'myInsights'];

export function useUnlockWithCredits() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { plantId: PlantId; key: string }) => call(scenario, () => service.unlockWithCredits(v.plantId, v.key)),
    onSuccess: () => { for (const key of UNLOCK_KEYS) qc.invalidateQueries({ queryKey: [key] }); },
  });
}

export function useGarden() {
  const scenario = useScenario();
  // Plant states change with the clock (9 pm at-risk, midnight), so the garden refreshes every few minutes.
  return useQuery({ queryKey: ['garden', scenario], queryFn: () => call(scenario, () => service.getGarden()), refetchInterval: 5 * 60_000 });
}

/** One plant with its days, today's care and feeding (S21). */
export function useGrow(id: string) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['grow', id, scenario], queryFn: () => call(scenario, () => service.getGrow(id)), enabled: !!id });
}

/** Someone else's plant (S14, PRD 6.6, 6.8). */
export function usePlantPage(growId: string | undefined) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['plantPage', growId, scenario], enabled: !!growId, queryFn: () => call(scenario, () => service.getPlantPage(growId ?? '')) });
}

/**
 * Plant insights (PRD 4.5, S58), cached for a day. When a fetch fails (offline), the last saved values stand in,
 * with `savedAt` so the sheet can say how old they are.
 */
export function usePlantInsights(growId: string) {
  const scenario = useScenario();
  const saved = useSavedInsights((s) => s.byGrow[growId]);
  const q = useQuery({
    queryKey: ['plantInsights', growId, scenario],
    queryFn: async () => {
      const data = await call(scenario, () => service.getPlantInsights(growId));
      useSavedInsights.getState().save(data);
      return data;
    },
    enabled: !!growId,
    staleTime: 24 * 60 * 60 * 1000,
  });
  const fallback = !q.data && q.isError && saved ? saved : null;
  return {
    data: q.data ?? fallback?.data,
    savedAt: fallback ? fallback.savedAt : null,
    isPending: q.isPending && !q.isError,
    isError: q.isError && !fallback,
    error: q.error,
    refetch: q.refetch,
    isRefetching: q.isRefetching,
  };
}

/** The saved harvest of a plant (S23 reveal, S40 share). */
export function useHarvestResult(growId: string) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['harvest', growId, scenario], queryFn: () => call(scenario, () => service.getHarvest(growId)), enabled: !!growId });
}

/** Harvest now (PRD 5.4). One key per plant, so a double tap or a retry never harvests twice. */
export function useHarvest() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { growId: string; amount: HarvestAmount }) => call(scenario, () => service.harvest(v.growId, { amount: v.amount }, `${v.growId}:harvest`)),
    onSuccess: (r) => {
      qc.setQueryData(['harvest', r.growId, scenario], r);
      for (const key of ['garden', 'grow', 'me', 'badges', 'pastCrops', 'plantInsights', 'capture', 'catalog']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** "How I used it" (PRD 7.11). */
export function useAddDish() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { growId: string; caption: string; photoUri: string; key: string }) =>
      call(scenario, () => service.addDish(v.growId, { caption: v.caption, photoUri: v.photoUri }, v.key)),
    onSuccess: (_d, v) => { qc.invalidateQueries({ queryKey: ['harvest', v.growId] }); },
  });
}

/** Crop failed (PRD 5.5, S24): one key per plant, so a retry never logs twice. */
export function useFailGrow() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { growId: string; reason: FailReason }) => call(scenario, () => service.failGrow(v.growId, v.reason, `${v.growId}:fail`)),
    onSuccess: (r) => {
      qc.setQueryData(['failure', r.growId, scenario], r);
      for (const key of ['garden', 'grow', 'me', 'badges', 'pastCrops', 'capture', 'catalog']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** The learning log of a failed crop. */
export function useFailure(growId: string) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['failure', growId, scenario], queryFn: () => call(scenario, () => service.getFailure(growId)), enabled: !!growId });
}

/** Move my plant (PRD 13, 16.2, S25). */
export function useMoveGrow() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { growId: string; kind: MoveKind; key: string }) => call(scenario, () => service.moveGrow(v.growId, { kind: v.kind }, v.key)),
    onSuccess: (g) => {
      qc.setQueryData(['grow', g.id, scenario], g);
      for (const key of ['garden', 'capture']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Start a plant (one-tap restart after a failed crop, and later Grow next). */
export function useStartPlant() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { input: StartPlantInput; key: string }) => call(scenario, () => service.startPlant(v.input, v.key)),
    onSuccess: () => {
      for (const key of ['garden', 'me', 'capture', 'catalog']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Started the wrong plant: swap it once within 48 hours (PRD 16.5). */
export function useChangePlant() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { growId: string; plantId: PlantId; key: string }) => call(scenario, () => service.changePlant(v.growId, v.plantId, v.key)),
    onSuccess: () => {
      for (const key of ['garden', 'grow', 'me', 'capture', 'catalog', 'plantInsights']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/**
 * Streak, Freezes and pause for S26, and the Garden's streak pill. It carries the credits and the streak, which other
 * actions change (a harvest, an unlock, a snap), so it follows the account: whenever Me refreshes, this refreshes too,
 * keeping the last answer on screen meanwhile. A Freeze is never checked against a stale balance.
 */
export function useStreakInfo() {
  const scenario = useScenario();
  const me = useMe();
  return useQuery({
    queryKey: ['streakInfo', scenario, me.dataUpdatedAt],
    queryFn: () => call(scenario, () => service.getStreakInfo()),
    placeholderData: keepPreviousData,
  });
}

function useStreakWrite<V, R>(write: (v: V) => Promise<Result<R>>) {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: V) => call(scenario, () => write(v)),
    onSuccess: () => {
      for (const key of ['streakInfo', 'garden', 'grow', 'me', 'badges', 'capture', 'catalog', 'wallet', 'ledger']) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Pause for travel (PRD 2.4, 5.2). */
export function usePause() {
  return useStreakWrite((v: { days: number; start: 'today' | 'tomorrow'; key: string }) => service.pause({ days: v.days, start: v.start }, v.key));
}
export function useResumePause() {
  return useStreakWrite((v: { key: string }) => service.resumePause(v.key));
}
/**
 * Repair a broken streak with rewarded videos (founder, 29 Dec 2026): open the session, then finish it once the
 * server has verified the videos. Finishing refreshes everything the streak shows.
 */
export function useStartRepair() {
  const scenario = useScenario();
  return useMutation({ mutationFn: (v: { key: string }) => call(scenario, () => service.startRepair(v.key)) });
}
/**
 * How many videos the server has verified for this repair session (the phone never counts them itself), or null when
 * the session is no longer the open one.
 */
export async function repairProgress(sessionId: string): Promise<number | null> {
  const info = await call(usePrefs.getState().scenario, () => service.getStreakInfo());
  if (info.repair.status !== 'available') return null;
  return info.repair.sessionId === sessionId ? info.repair.watched : 0;
}
export function useFinishRepair() {
  return useStreakWrite((v: { sessionId: string; key: string }) => service.finishRepair(v.sessionId, v.key));
}

/** Harvested and failed crops for My Garden. */
export function usePastCrops() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['pastCrops', scenario], queryFn: () => call(scenario, () => service.getPastCrops()) });
}

/** Plant-hub writes: they update the plant in place and refresh the garden. */
function useGrowWrite<V>(write: (v: V) => Promise<Result<GrowDetail>>) {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: V) => call(scenario, () => write(v)),
    onSuccess: (g) => {
      qc.setQueryData(['grow', g.id, scenario], g);
      qc.invalidateQueries({ queryKey: ['garden'] });
      // The feeding choice and potting change the Feeding insight and its partner card.
      qc.invalidateQueries({ queryKey: ['plantInsights', g.id] });
    },
  });
}

/**
 * Ticking a care step (PRD 7.4). The tick shows at once (an optimistic update of the plant in the cache); ticks on
 * one plant go to the server one after another, in tap order; only the last answer is written back, so quick
 * double taps never flicker; a failure puts the step back as it was.
 */
export function useMarkCare(growId: string) {
  const scenario = useScenario();
  const qc = useQueryClient();
  const key = ['grow', growId, scenario] as const;
  return useMutation({
    mutationKey: ['markCare', growId],
    scope: { id: `markCare:${growId}` },
    mutationFn: (v: { task: CareTask; done: boolean }) => call(scenario, () => service.markCare(growId, v.task, v.done)),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<GrowDetail>(key);
      if (before) qc.setQueryData<GrowDetail>(key, { ...before, careToday: before.careToday.map((c) => (c.task === v.task ? { ...c, done: v.done } : c)) });
      return { before };
    },
    onError: (_e, v, ctx) => {
      // Put back only this step, as it was before this tap; later taps on other steps keep their ticks.
      const was = ctx?.before?.careToday.find((c) => c.task === v.task)?.done;
      const now = qc.getQueryData<GrowDetail>(key);
      if (now && was !== undefined) qc.setQueryData<GrowDetail>(key, { ...now, careToday: now.careToday.map((c) => (c.task === v.task ? { ...c, done: was } : c)) });
    },
    onSuccess: (g) => {
      // Another tick is still on its way: its answer is the newer one, so this one is not written back.
      if (qc.isMutating({ mutationKey: ['markCare', growId] }) > 1) return;
      qc.setQueryData(key, g);
      qc.invalidateQueries({ queryKey: ['garden'] });
    },
  });
}
export const useMarkFed = () => useGrowWrite((v: { growId: string }) => service.markFed(v.growId));
export const useMarkPotted = () => useGrowWrite((v: { growId: string }) => service.markPotted(v.growId));
export function useSetFertiliser() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { growId: string; choice: FertiliserChoice }) => call(scenario, () => service.setFertiliser(v.growId, v.choice)),
    onSuccess: (g) => {
      qc.invalidateQueries({ queryKey: ['grow', g.id] });
      qc.invalidateQueries({ queryKey: ['garden'] });
      // The Feeding insight follows the choice: its line, recipes and which partner product may match.
      qc.invalidateQueries({ queryKey: ['plantInsights', g.id] });
    },
  });
}

/** Feed extras (PRD 6.7, 6.9, 6.10). The fact changes with the IST day, so its key carries the day. */
export function useFactOfDay() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['fact', scenario, istDayKey(new Date())], queryFn: () => call(scenario, () => service.getFactOfDay()) });
}

export function useStakes() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['stakes', scenario], queryFn: () => call(scenario, () => service.getStakes()) });
}

export function usePickStake() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; pick: StakePick; key: string }) => call(scenario, () => service.pickStake(v.id, v.pick, v.key)),
    onSuccess: (stake) => {
      qc.setQueriesData<WeatherStake[]>({ queryKey: ['stakes'] }, (old) => old?.map((x) => (x.id === stake.id ? stake : x)));
    },
  });
}

/** Cheers today: what you cheered, the watcher-streak progress and how many are left (PRD 6.3, 6.4). */
export function useCheerState() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['cheerState', scenario], queryFn: () => call(scenario, () => service.getCheerState()) });
}

/**
 * Send a cheer. The sticker shows at once (optimistic) and goes back if the service says no; the service is the
 * only judge of the rules (one per plant a day, the daily cap, never your own).
 */
export function useCheer() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    // reaction null takes today's cheer back; a different one changes it (only a new cheer uses one of the day's).
    mutationFn: (v: { growId: string; growerId: string; reaction: CheerReaction | null; key: string }) => call(scenario, () => service.cheer(v.growId, v.reaction, v.key)),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: ['cheerState'] });
      const key = ['cheerState', scenario];
      const prev = qc.getQueryData<CheerState>(key);
      if (prev) {
        const had = prev.today.some((c) => c.growId === v.growId);
        const reaction = v.reaction;
        const today = reaction === null
          ? prev.today.filter((c) => c.growId !== v.growId)
          : had ? prev.today.map((c) => (c.growId === v.growId ? { ...c, reaction } : c)) : [...prev.today, { growId: v.growId, growerId: v.growerId, reaction }];
        const growers = new Set(today.map((c) => c.growerId)).size;
        qc.setQueryData<CheerState>(key, {
          ...prev, today, remaining: had || reaction === null ? prev.remaining : Math.max(0, prev.remaining - 1),
          progress: { ...prev.progress, growers: Math.min(growers, prev.progress.target), done: growers >= prev.progress.target },
        });
      }
      return { prev, key };
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(ctx.key, ctx.prev); },
    onSuccess: (r, _v, ctx) => {
      if (ctx) qc.setQueryData(ctx.key, r.state);
      for (const k of ['impact', 'feed', 'grower', 'plantPage', 'me', 'badges']) qc.invalidateQueries({ queryKey: [k] });
    },
  });
}

/** Harvest and Learning reveals for plants you follow (PRD 7.2). */
export function useReveals() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['reveals', scenario], queryFn: () => call(scenario, () => service.getReveals()) });
}

export function useReveal(growId: string | undefined) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['reveal', growId, scenario], enabled: !!growId, queryFn: () => call(scenario, () => service.getReveal(growId ?? '')) });
}

/** A leaderboard (PRD 10.3, S47). Kept for a minute so switching back to a board is instant. */
export function useBoard(q: { who: 'grower' | 'watcher'; scope: BoardScope; plantId: PlantId | null }) {
  const scenario = useScenario();
  return useQuery({
    queryKey: ['board', q.who, q.scope, q.plantId, scenario],
    queryFn: () => call(scenario, () => service.getBoard(q)),
    placeholderData: (prev) => prev,
    staleTime: 60_000,
  });
}

export function useHallOfFame(who: 'grower' | 'watcher') {
  const scenario = useScenario();
  return useQuery({ queryKey: ['hallOfFame', who, scenario], queryFn: () => call(scenario, () => service.getHallOfFame(who)) });
}

/** Your Hall of Fame certificates (S47b). Kept for a day: they change once a month. */
export function useCertificates() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['certificates', scenario], queryFn: () => call(scenario, () => service.getCertificates()), staleTime: 5 * 60_000 });
}

/** One certificate; shown at once from the list when it is already loaded (and offline). */
export function useCertificate(id: string | undefined) {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['certificate', id, scenario],
    queryFn: () => call(scenario, () => service.getCertificate(id ?? '')),
    enabled: !!id,
    initialData: () => qc.getQueryData<Certificate[]>(['certificates', scenario])?.find((c) => c.id === id),
    staleTime: 5 * 60_000,
  });
}

export function useBoardGroups(kind: 'society' | 'college', enabled: boolean) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['boardGroups', kind, scenario], queryFn: () => call(scenario, () => service.getBoardGroups(kind)), enabled });
}

export function useJoinBoardGroup() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { kind: 'society' | 'college'; groupId: string | null }) => call(scenario, () => service.joinBoardGroup(v.kind, v.groupId)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['board'] }); },
  });
}

/** The badge shelf (PRD 6.4, S46). Refreshed after check-ins, harvests, failed crops and cheers. */
// ── Credits wallet (Part 26, S48) ──────────────────────────────────────────

const WALLET_KEYS = ['wallet', 'ledger', 'me', 'streakInfo', 'catalog'];

export function useWallet() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['wallet', scenario], queryFn: () => call(scenario, () => service.getWallet()) });
}

/** History a page at a time (20), newest first; the next page loads only when asked for. */
export function useLedgerPages(filter: LedgerFilter) {
  const scenario = useScenario();
  return useInfiniteQuery({
    queryKey: ['ledger', scenario, filter],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => call(scenario, () => service.getLedgerPage({ filter, cursor: pageParam })),
    getNextPageParam: (last) => last.next,
  });
}

/** Preview only: a correction that takes the balance below zero, or puts it back. */
export function devAdjustCredits(amount: number, note: string, qc: ReturnType<typeof useQueryClient>) {
  service.devAdjustCredits(amount, note);
  for (const key of WALLET_KEYS) qc.invalidateQueries({ queryKey: [key] });
}

export function useBadges() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['badges', scenario], queryFn: () => call(scenario, () => service.getBadges()) });
}

export function useImpact() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['impact', scenario], queryFn: () => call(scenario, () => service.getImpact()) });
}

/**
 * A Watch feed, ranked by the server (at most 20). The seen list is read when the request goes out, not kept in the
 * key, so marking posts seen never refetches by itself; a pull to refresh does. The answer is checked: anything but a
 * list of posts with an id becomes an empty page, never a crash.
 */
export function useFeed(tab: 'today' | 'following' | 'nearby' | 'discover' | 'suggest') {
  const scenario = useScenario();
  return useQuery({
    queryKey: ['feed', tab, scenario],
    queryFn: async () => {
      const list = await call(scenario, () => service.getFeed(tab, { seen: useSeenPosts.getState().seen }));
      return Array.isArray(list) ? list.filter((x) => x && typeof x.id === 'string' && typeof x.growerId === 'string').slice(0, tab === 'following' ? 40 : tab === 'suggest' ? 10 : 20) : [];
    },
  });
}

/** What I can post now: this week's share and any milestone waiting (founder, 29 Dec 2026). */
export function useShareState() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['shareState', scenario], queryFn: () => call(scenario, () => service.getShareState()) });
}

/** Posts a collage of journal photos; the feed and the share state refresh after. */
export function useShareToFeed() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { input: ShareInput; uris: string[]; key: string }) => call(scenario, () => service.shareToFeed(v.input, v.uris, v.key)),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['shareState'] });
      qc.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

// ── Sign-in (S02) ───────────────────────────────────────────────────────────

export function useRequestOtp() {
  const scenario = useScenario();
  return useMutation({ mutationFn: (phone: string) => call(scenario, () => service.requestOtp(phone)) });
}

/**
 * Your mascot (S46). Shown at once (optimistic) and put back if the server says no; the drawer, the profile and
 * every list that shows you read the same record.
 */
export function useSetMascot() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (m: MascotId) => call(scenario, () => service.setMascot(m)),
    onMutate: (m) => {
      const before = qc.getQueryData<Me>(['me', scenario]);
      if (before) qc.setQueryData<Me>(['me', scenario], { ...before, mascot: m });
      return { before };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(['me', scenario], ctx.before); },
    onSuccess: (me) => qc.setQueryData(['me', scenario], me),
  });
}

/** Your intro answers (who, why, what) from Profile. The server's answer replaces the record; profiles that show you refetch. */
export function useSaveIntro() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cards: { who?: string; why?: string; what?: string }) => call(scenario, () => service.saveIntro(cards)),
    onSuccess: (me) => { qc.setQueryData(['me', scenario], me); qc.invalidateQueries({ queryKey: ['grower'] }); },
  });
}

/**
 * Your nickname and city from Edit profile (S46). Saved together; the server's answer replaces the record, and
 * a refusal leaves everything as it was. Lists that show you refetch, so your new name and city show everywhere.
 */
export function useUpdateProfile() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { nickname?: string; city?: string }) => call(scenario, () => service.updateProfile(v)),
    onSuccess: (me) => {
      qc.setQueryData(['me', scenario], me);
      qc.invalidateQueries({ queryKey: ['feed'] }).catch(() => undefined);
    },
  });
}

/** Send a code to a number or an email you are adding (S46b). Only the masked value comes back. */
export function useRequestContactCode() {
  const scenario = useScenario();
  return useMutation({ mutationFn: (v: { kind: ContactKind; value: string }) => call(scenario, () => service.requestContactCode(v.kind, v.value)) });
}

/** Confirm it: the record comes back with the new contact marked confirmed (and the green tick when both are). */
export function useConfirmContactCode() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { requestId: string; code: string }) => call(scenario, () => service.confirmContactCode(v.requestId, v.code)),
    onSuccess: (me) => { qc.setQueryData(['me', scenario], me); qc.invalidateQueries({ queryKey: ['privacy'] }); },
  });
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
/** Follow requests to your account; empty while it is public (PRD 6.2). */
export function useFollowRequests() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['followRequests', scenario], queryFn: () => call(scenario, () => service.getFollowRequests()) });
}

export function useAnswerFollowRequest() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; approve: boolean }) => call(scenario, () => service.answerFollowRequest(v.id, v.approve)),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['followRequests'] });
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['connections'] });
    },
  });
}

/** Your followers and the people you follow (S10). Refreshed after a follow change or an answered request. */
export function useConnections() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['connections', scenario], queryFn: () => call(scenario, () => service.getConnections()), staleTime: 30_000 });
}

export function useSetFollow() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; on: boolean }) => call(scenario, () => service.setFollow(v.id, v.on)),
    onSuccess: (st, v) => {
      // Search results show the new state at once, without another (rate-limited) search.
      qc.setQueriesData<GrowerHit[]>({ queryKey: ['searchGrowers'] }, (old) => old?.map((g) => (g.id === v.id ? { ...g, follow: st } : g)));
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['catalog'] });
      qc.invalidateQueries({ queryKey: ['feed'] });
      qc.invalidateQueries({ queryKey: ['grower'] });
      qc.invalidateQueries({ queryKey: ['connections'] });
      qc.invalidateQueries({ queryKey: ['plantPage'] });
      // Reveals go to followers: following someone can bring theirs into Watch, unfollowing takes it away.
      qc.invalidateQueries({ queryKey: ['reveals'] });
    },
  });
}

/** A grower's public profile (S13, PRD 6.2). */
export function useGrower(id: string | undefined) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['grower', id, scenario], enabled: !!id, queryFn: () => call(scenario, () => service.getGrower(id ?? '')) });
}

/** Learning Hub (Part 37, PRD 7.8): curated items, saved, and the month's Ask a farmer session. */
/** The one sponsor banner for a place (founder, 29 Dec 2026). Picked on the server; the same all day. */
export function useSponsor(slot: SponsorSlot) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['sponsor', slot, scenario], queryFn: () => call(scenario, () => service.getSponsor(slot)), staleTime: 30 * 60_000, retry: 1 });
}

export function useHideSponsor() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(scenario, () => service.hideSponsor(id)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['sponsor'] }); },
  });
}

/** The Grow shop: a small catalogue that changes rarely, so it is kept for an hour and shown from cache offline. */
export function useShop() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['shop', scenario], queryFn: () => call(scenario, () => service.getShop()), staleTime: 60 * 60_000, gcTime: 24 * 60 * 60_000 });
}

export function useLearnHub() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['learn', scenario], queryFn: () => call(scenario, () => service.getLearnHub()) });
}

export function useLearnItem(id: string | undefined) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['learnItem', id, scenario], enabled: !!id, queryFn: () => call(scenario, () => service.getLearnItem(id ?? '')) });
}

export function useSaveLearn() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; on: boolean }) => call(scenario, () => service.saveLearnItem(v.id, v.on)),
    // Saved shows at once; a failure puts it back.
    onMutate: (v) => {
      const prev = qc.getQueriesData<LearnHub>({ queryKey: ['learn'] });
      qc.setQueriesData<LearnHub>({ queryKey: ['learn'] }, (old) => (old ? {
        ...old, savedCount: old.savedCount + (v.on ? 1 : -1), items: old.items.map((i) => (i.id === v.id ? { ...i, saved: v.on } : i)),
      } : old));
      qc.setQueriesData<LearnItem>({ queryKey: ['learnItem', v.id] }, (old) => (old ? { ...old, saved: v.on } : old));
      return { prev };
    },
    onError: (_e, v, ctx) => {
      for (const [key, data] of ctx?.prev ?? []) qc.setQueryData(key, data);
      qc.setQueriesData<LearnItem>({ queryKey: ['learnItem', v.id] }, (old) => (old ? { ...old, saved: !v.on } : old));
    },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['learn'] }); },
  });
}

export function useQnaBoard() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['qna', scenario], queryFn: () => call(scenario, () => service.getQnaBoard()) });
}

export function useAskQuestion() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { text: string; plantId: PlantId | null; key: string }) => call(scenario, () => service.askQuestion(v.text, v.plantId, v.key)),
    onSettled: () => { qc.invalidateQueries({ queryKey: ['qna'] }); qc.invalidateQueries({ queryKey: ['learn'] }); },
  });
}

export function useVoteQuestion() {
  const scenario = useScenario();
  const qc = useQueryClient();
  const put = (q: Pick<QnaQuestion, 'id' | 'votes' | 'myVote'>) => qc.setQueriesData<QnaBoard>({ queryKey: ['qna'] }, (old) => (old ? {
    ...old, questions: old.questions.map((x) => (x.id === q.id ? { ...x, votes: q.votes, myVote: q.myVote } : x)),
  } : old));
  return useMutation({
    mutationFn: (v: { id: string; on: boolean; votes: number }) => call(scenario, () => service.voteQuestion(v.id, v.on)),
    onMutate: (v) => { put({ id: v.id, myVote: v.on, votes: Math.max(0, v.votes + (v.on ? 1 : -1)) }); },
    onError: (_e, v) => { put({ id: v.id, myVote: !v.on, votes: v.votes }); },
    onSuccess: (q) => put(q),
  });
}

/**
 * Ask a farmer v1 (30 Dec 2026): one question at a time. Writes update the board at once; Me too and That helped
 * show straight away and roll back if refused.
 */
export function useAskBoard() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['ask', scenario], queryFn: () => call(scenario, () => service.getAsk()), staleTime: 30_000 });
}

function useAskPut() {
  const qc = useQueryClient();
  return {
    mine: (q: AskQuestion | null) => qc.setQueriesData<AskBoard>({ queryKey: ['ask'] }, (old) => (old ? { ...old, mine: q } : old)),
    answered: (id: string, f: (a: AskAnswered) => AskAnswered) => qc.setQueriesData<AskBoard>({ queryKey: ['ask'] }, (old) => (old ? { ...old, answered: old.answered.map((a) => (a.id === id ? f(a) : a)) } : old)),
    refresh: () => qc.invalidateQueries({ queryKey: ['ask'] }),
  };
}

export function useAskFarmer() {
  const scenario = useScenario();
  const put = useAskPut();
  return useMutation({
    mutationFn: (v: AskInput & { key: string }) => call(scenario, () => service.askFarmer({ text: v.text, plantId: v.plantId, withSnap: v.withSnap, force: v.force }, v.key)),
    onSuccess: (q) => put.mine(q),
    onSettled: () => put.refresh(),
  });
}

export function useEditAsk() {
  const scenario = useScenario();
  const put = useAskPut();
  return useMutation({
    mutationFn: (v: { id: string; text: string }) => call(scenario, () => service.editAsk(v.id, v.text)),
    onSuccess: (q) => put.mine(q),
    onError: () => put.refresh(),
  });
}

export function useWithdrawAsk() {
  const scenario = useScenario();
  const put = useAskPut();
  return useMutation({
    mutationFn: (v: { id: string }) => call(scenario, () => service.withdrawAsk(v.id)),
    onSuccess: () => put.mine(null),
    onSettled: () => put.refresh(),
  });
}

export function useHelpedAsk() {
  const scenario = useScenario();
  const qc = useQueryClient();
  const set = (on: boolean) => qc.setQueriesData<AskBoard>({ queryKey: ['ask'] }, (old) => (old && old.mine ? { ...old, mine: { ...old.mine, helped: on } } : old));
  return useMutation({
    mutationFn: (v: { id: string; on: boolean }) => call(scenario, () => service.helpedAsk(v.id, v.on)),
    onMutate: (v) => set(v.on),
    onError: (_e, v) => set(!v.on),
  });
}

export function useMeTooAsk() {
  const scenario = useScenario();
  const put = useAskPut();
  return useMutation({
    mutationFn: (v: { id: string; on: boolean; meToo: number }) => call(scenario, () => service.meTooAsk(v.id, v.on)),
    onMutate: (v) => put.answered(v.id, (a) => ({ ...a, myMeToo: v.on, meToo: Math.max(0, v.meToo + (v.on ? 1 : -1)) })),
    onError: (_e, v) => put.answered(v.id, (a) => ({ ...a, myMeToo: !v.on, meToo: v.meToo })),
    onSuccess: (r) => put.answered(r.id, () => r),
  });
}

/**
 * Grow Talk (30 Dec 2026). Rooms and posts are server content: kept fresh a minute, a room's posts paged (20).
 * Helped taps show at once and roll back if refused; a new post goes to the top of the room's first page.
 */
export function useTalkRooms(plantId: PlantId | null) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['talkRooms', plantId, scenario], queryFn: () => call(scenario, () => service.getTalkRooms(plantId)), staleTime: 60_000, placeholderData: keepPreviousData });
}

export function useTalkRoom(roomId: string | undefined, sort: TalkSort) {
  const scenario = useScenario();
  return useInfiniteQuery({
    queryKey: ['talkRoom', roomId, sort, scenario],
    enabled: !!roomId,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => call(scenario, () => service.getTalkRoom(roomId ?? '', sort, pageParam)),
    getNextPageParam: (last: TalkPage) => last.next,
    staleTime: 30_000,
  });
}

type TalkPages = { pages: TalkPage[]; pageParams: unknown[] };
const mapPosts = (data: TalkPages | undefined, fn: (p: TalkPost) => TalkPost): TalkPages | undefined => (data ? {
  ...data, pages: data.pages.map((pg) => ({ ...pg, posts: pg.posts.map((p) => fn({ ...p, replies: p.replies.map(fn) })) })),
} : data);

export function usePostTalk() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { input: TalkPostInput; key: string }) => call(scenario, () => service.postTalk(v.input, v.key)),
    onSuccess: (post) => {
      qc.setQueriesData<TalkPages>({ queryKey: ['talkRoom', post.roomId] }, (old) => {
        if (!old || !old.pages.length) return old;
        if (post.parentId) return mapPosts(old, (p) => (p.id === post.parentId && !p.replies.some((r) => r.id === post.id) ? { ...p, replies: [...p.replies, post], replyCount: p.replyCount + 1 } : p));
        const [first, ...rest] = old.pages;
        if (!first || first.posts.some((p) => p.id === post.id)) return old;
        return { ...old, pages: [{ ...first, posts: [post, ...first.posts], total: first.total + 1, postedToday: first.postedToday + 1 }, ...rest] };
      });
      qc.invalidateQueries({ queryKey: ['talkRooms'] });
    },
  });
}

export function useHelpTalk() {
  const scenario = useScenario();
  const qc = useQueryClient();
  const put = (id: string, helped: number, myHelped: boolean) => qc.setQueriesData<TalkPages>({ queryKey: ['talkRoom'] }, (old) => mapPosts(old, (p) => (p.id === id ? { ...p, helped, myHelped } : p)));
  return useMutation({
    mutationFn: (v: { id: string; on: boolean; helped: number }) => call(scenario, () => service.helpTalk(v.id, v.on)),
    onMutate: (v) => put(v.id, Math.max(0, v.helped + (v.on ? 1 : -1)), v.on),
    onError: (_e, v) => put(v.id, v.helped, !v.on),
    onSuccess: (r) => put(r.id, r.helped, r.myHelped),
  });
}

export function useSolveTalk() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string }) => call(scenario, () => service.markTalkSolved(v.id)),
    onSuccess: (r) => qc.setQueriesData<TalkPages>({ queryKey: ['talkRoom'] }, (old) => mapPosts(old, (p) => (p.parentId === r.parentId ? { ...p, solved: p.id === r.id } : p))),
  });
}

export function useReportTalk() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; reason: ReportReason }) => call(scenario, () => service.reportTalk(v.id, v.reason)),
    onSuccess: (r) => {
      // Gone from this person's view at once, replies included; the next load agrees.
      qc.setQueriesData<TalkPages>({ queryKey: ['talkRoom'] }, (old) => (old ? {
        ...old, pages: old.pages.map((pg) => ({ ...pg, posts: pg.posts.filter((p) => p.id !== r.id).map((p) => ({ ...p, replies: p.replies.filter((x) => x.id !== r.id) })) })),
      } : old));
    },
  });
}

export function useMyths(plantId: PlantId | null) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['myths', plantId, scenario], queryFn: () => call(scenario, () => service.getMyths(plantId)), staleTime: 5 * 60_000 });
}

export function useAnswerMyth() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; guess: Verdict }) => call(scenario, () => service.answerMyth(v.id, v.guess)),
    onSuccess: (a, v) => qc.setQueriesData<MythDeck>({ queryKey: ['myths'] }, (old) => (old ? {
      ...old, cards: old.cards.map((c) => (c.id === v.id ? { ...c, answered: a } : c)),
      answered: old.answered + (old.cards.find((c) => c.id === v.id)?.answered ? 0 : 1),
      right: old.right + (a.result === 'right' && !old.cards.find((c) => c.id === v.id)?.answered ? 1 : 0),
    } : old)),
  });
}

/** Grower chats (Part 36, PRD 7.13): Messages lists them; a chat opens and is read. */
export function useChats() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['chats', scenario], queryFn: () => call(scenario, () => service.getChats()) });
}

export function useChat(id: string | undefined) {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['chat', id, scenario], enabled: !!id,
    // Live while open (Supabase Realtime later); closed chats wait for the inbox.
    refetchInterval: 15_000,
    queryFn: async () => {
      const th = await call(scenario, () => service.getChat(id ?? ''));
      // Opening reads it: drop the unread count in Messages without another fetch.
      qc.setQueriesData<ChatSummary[]>({ queryKey: ['chats'] }, (old) => old?.map((c) => (c.id === th.chat.id ? { ...c, unread: 0 } : c)));
      return th;
    },
  });
}

/** Up to 5 growers of the same plant I could ask (the plant hub's "Ask a grower"). */
export function useChatCandidates(growId: string | undefined) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['chatCandidates', growId, scenario], enabled: !!growId, queryFn: () => call(scenario, () => service.getChatCandidates(growId ?? '')) });
}

export function useStartChat() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { input: ChatStart; key: string }) => call(scenario, () => service.startChat(v.input, v.key)),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['chats'] });
      qc.invalidateQueries({ queryKey: ['chatCandidates'] });
    },
  });
}

const putThread = (qc: ReturnType<typeof useQueryClient>, th: ChatThread) => {
  qc.setQueriesData<ChatThread>({ queryKey: ['chat', th.chat.id] }, () => th);
  qc.setQueriesData<ChatSummary[]>({ queryKey: ['chats'] }, (old) => old?.map((c) => (c.id === th.chat.id ? { ...th.chat, unread: 0 } : c)));
};

export function useSendMessage() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { chatId: string; input: ChatSend; key: string }) => call(scenario, () => service.sendMessage(v.chatId, v.input, v.key)),
    onSuccess: (th) => putThread(qc, th),
  });
}

export function useAnswerChat() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { chatId: string; accept: boolean }) => call(scenario, () => service.answerChat(v.chatId, v.accept)),
    onSettled: (_d, _e, v) => {
      qc.invalidateQueries({ queryKey: ['chats'] });
      qc.invalidateQueries({ queryKey: ['chat', v.chatId] });
    },
  });
}

export function useMarkReplyHelped() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { chatId: string; messageId: string }) => call(scenario, () => service.markReplyHelped(v.chatId, v.messageId)),
    onSuccess: (th) => putThread(qc, th),
  });
}

export function useSetChatMuted() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { chatId: string; muted: boolean }) => call(scenario, () => service.setChatMuted(v.chatId, v.muted)),
    onSuccess: (chat) => {
      qc.setQueriesData<ChatSummary[]>({ queryKey: ['chats'] }, (old) => old?.map((c) => (c.id === chat.id ? { ...c, muted: chat.muted } : c)));
      qc.setQueriesData<ChatThread>({ queryKey: ['chat', chat.id] }, (old) => (old ? { ...old, chat: { ...old.chat, muted: chat.muted } } : old));
    },
  });
}

/** Growers by nickname (Part 34): only from 2 letters; a result stays for a minute so retyping costs no search. */
export function useSearchGrowers(query: string) {
  const scenario = useScenario();
  const q = normalizeSearch(query);
  return useQuery({
    queryKey: ['searchGrowers', q, scenario],
    enabled: q.length >= SEARCH_MIN_CHARS,
    staleTime: 60_000,
    retry: false,
    placeholderData: keepPreviousData,
    queryFn: () => call(scenario, () => service.searchGrowers(q)),
  });
}

/** Everything a block or a mute changes: feeds, stakes, sprouts, the profile. */
const SOCIAL_KEYS = ['chats', 'chat', 'chatCandidates', 'searchGrowers', 'grower', 'feed', 'stakes', 'me', 'impact', 'plantPage', 'cheerState', 'reveals', 'reveal'];

export function useBlock() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; on: boolean }) => call(scenario, () => service.block(v.id, v.on)),
    onSuccess: () => { for (const key of SOCIAL_KEYS) qc.invalidateQueries({ queryKey: [key] }); },
  });
}

export function useMute() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; on: boolean }) => call(scenario, () => service.mute(v.id, v.on)),
    onSuccess: () => { for (const key of SOCIAL_KEYS) qc.invalidateQueries({ queryKey: [key] }); },
  });
}

export function useReport() {
  const scenario = useScenario();
  return useMutation({
    mutationFn: (v: { targetId: string; reason: ReportReason; key: string }) => call(scenario, () => service.report(v.targetId, v.reason, v.key)),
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
        // Maintenance works like offline here: snaps are taken against today's kept context and queued.
        if (e instanceof ServiceFailure && (e.kind === 'offline' || e.kind === 'maintenance') && kept) {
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
      // The streak calendar's day log and the Garden pill's state change with a counted snap.
      qc.invalidateQueries({ queryKey: ['streakInfo'] });
      qc.invalidateQueries({ queryKey: ['badges'] });
      qc.invalidateQueries({ queryKey: ['catalog'] });
      qc.invalidateQueries({ queryKey: ['grow'] });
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
  let r: Result<CheckInOutcome>;
  try {
    r = { ok: true, data: await call('normal', () => service.checkIn(item.growId, item.capture, item.key)) };
  } catch (e) {
    const f = e instanceof ServiceFailure ? e : new ServiceFailure('server', 'Something went wrong.', true);
    r = { ok: false, error: { kind: f.kind, message: f.message, retryable: f.retryable, code: f.code } };
  }
  if (r.ok) return { kind: 'sent', outcome: r.data };
  if (r.error.kind === 'offline' || r.error.kind === 'maintenance') return { kind: 'offline' };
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

// ── Inbox and notification settings (Part 27, S49) ──────────────────────────

export function useInbox() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['inbox', scenario], queryFn: () => call(scenario, () => service.getInbox()) });
}

/** Opening a message marks it read straight away on screen; the server catches up (and is asked again on failure). */
export function useMarkRead() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => call(scenario, () => service.markRead(id)),
    onMutate: (id) => {
      qc.setQueryData<InboxItem[]>(['inbox', scenario], (old) => old?.map((i) => (i.id === id ? { ...i, read: true } : i)));
    },
    onError: () => { qc.invalidateQueries({ queryKey: ['inbox'] }); },
  });
}

export function useMarkAllRead() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call(scenario, () => service.markAllRead()),
    onMutate: () => {
      const before = qc.getQueryData<InboxItem[]>(['inbox', scenario]);
      qc.setQueryData<InboxItem[]>(['inbox', scenario], (old) => old?.map((i) => ({ ...i, read: true })));
      return { before };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(['inbox', scenario], ctx.before); },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['inbox'] }); },
  });
}

/** Settings change on tap (optimistic); a refused change puts the old value back and says why. */
export function useUpdateSettings() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<Settings>) => call(scenario, () => service.updateSettings(patch)),
    onMutate: (patch) => {
      const before = qc.getQueryData<Settings>(['settings', scenario]);
      if (before) qc.setQueryData<Settings>(['settings', scenario], { ...before, ...patch, notify: { ...before.notify, ...(patch.notify ?? {}) } });
      return { before };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(['settings', scenario], ctx.before); },
    onSuccess: (data, patch) => {
      qc.setQueryData(['settings', scenario], data);
      if ('publicBoards' in patch || 'hideArea' in patch || 'locationPaused' in patch) {
        for (const key of ['privacy', 'me', 'board']) qc.invalidateQueries({ queryKey: [key] });
      }
      if ('partnerSuggestions' in patch) qc.invalidateQueries({ queryKey: ['sponsor'] });
    },
  });
}

/** The optional Stage tap after a snap (PRD 5.1). */
export function useSetStage() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { growId: string; stage: Stage }) => call(scenario, () => service.setStage(v.growId, v.stage)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['garden'] });
      qc.invalidateQueries({ queryKey: ['grow'] });
    },
  });
}

// ── Feedback and leaving (PRD 28a) ──────────────────────────────────────────

/** Send a suggestion or a problem report with who sent it. The screen keeps it in the outbox when offline. */
export function useSendFeedback() {
  const scenario = useScenario();
  return useMutation({
    mutationFn: (v: { input: FeedbackInput; context: FeedbackContext }) => call(scenario, () => service.sendFeedback(v.input, v.context)),
  });
}

/** Ask for the account to be deleted: it pauses now and is erased after the grace days (PRD 16.1). */
export function useDeleteAccount() {
  const scenario = useScenario();
  return useMutation({
    mutationFn: (v: { reason: LeaveReason | null; comment: string }) => call(scenario, () => service.deleteAccount(v.reason, v.comment)),
  });
}

/** A privacy mode changes on tap (optimistic on Privacy and data); a refusal puts the old one back. */
export function useSetPrivacy() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (mode: PrivacyMode) => call(scenario, () => service.setPrivacy(mode)),
    onMutate: (mode) => {
      const before = qc.getQueryData<PrivacyCenter>(['privacy', scenario]);
      if (before) qc.setQueryData<PrivacyCenter>(['privacy', scenario], { ...before, mode });
      return { before };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(['privacy', scenario], ctx.before); },
    onSettled: () => { for (const key of ['me', 'privacy', 'board', 'grower']) qc.invalidateQueries({ queryKey: [key] }); },
  });
}

// ── Settings, privacy and data (Part 28, S50 and S51) ───────────────────────

export function usePrivacyCenter() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['privacy', scenario], queryFn: () => call(scenario, () => service.getPrivacyCenter()) });
}

export function useRequestExport() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call(scenario, () => service.requestExport()),
    onSettled: () => { qc.invalidateQueries({ queryKey: ['privacy'] }); },
  });
}

export function useClearHistory() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => call(scenario, () => service.clearHistory()),
    onSettled: () => { qc.invalidateQueries({ queryKey: ['privacy'] }); },
  });
}

/** Unblock or unmute from the lists on Privacy and data: the row leaves at once and comes back on a refusal. */
export function useUnhide() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { id: string; what: 'blocked' | 'muted' }): Promise<{ ok: true }> => {
      if (v.what === 'blocked') await call(scenario, () => service.block(v.id, false));
      else await call(scenario, () => service.mute(v.id, false));
      return { ok: true };
    },
    onMutate: (v) => {
      const before = qc.getQueryData<PrivacyCenter>(['privacy', scenario]);
      if (before) qc.setQueryData<PrivacyCenter>(['privacy', scenario], { ...before, [v.what]: before[v.what].filter((p) => p.id !== v.id) });
      return { before };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(['privacy', scenario], ctx.before); },
    onSettled: () => { for (const key of ['privacy', ...SOCIAL_KEYS]) qc.invalidateQueries({ queryKey: [key] }); },
  });
}

/** Granting and withdrawing consent are equally easy (PRD 15.3); each change is logged with its version and time. */
export function useSetConsents() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (c: Record<ConsentKey, boolean>) => call(scenario, () => service.setConsents(c)),
    onMutate: (c) => {
      const before = qc.getQueryData<Consents>(['consents', scenario]);
      if (before) qc.setQueryData<Consents>(['consents', scenario], { ...before, ...c });
      return { before };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(['consents', scenario], ctx.before); },
    onSuccess: (data) => { qc.setQueryData(['consents', scenario], data); },
  });
}

// ── Polls, Notify me and the ideas board (PRD 7.6; S34) ─────────────────────

const POLL_KEYS = ['polls', 'pollPrompt'];
const putPoll = (qc: ReturnType<typeof useQueryClient>, scenario: string, poll: Poll) => {
  qc.setQueryData<Poll[]>(['polls', scenario], (old) => old?.map((p) => (p.id === poll.id ? poll : p)));
  qc.setQueryData<Poll | null>(['pollPrompt', scenario], (old) => (old && old.id === poll.id ? poll : old));
};

export function usePolls() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['polls', scenario], queryFn: () => call(scenario, () => service.getPolls()) });
}

export function usePollPrompt() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['pollPrompt', scenario], queryFn: () => call(scenario, () => service.getPollPrompt()) });
}

/** A vote: results appear when the server answers (it is the one that counts). */
export function useVote() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { pollId: string; optionId: string }) => call(scenario, () => service.vote(v.pollId, v.optionId)),
    onSuccess: (poll) => putPoll(qc, scenario, poll),
    onError: () => { for (const key of POLL_KEYS) qc.invalidateQueries({ queryKey: [key] }); },
  });
}

/** Notify me: on at once, put back if refused. */
export function useNotifyMe() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { pollId: string; on: boolean }) => call(scenario, () => service.setNotifyMe(v.pollId, v.on)),
    onMutate: (v) => {
      const before = qc.getQueryData<Poll[]>(['polls', scenario]);
      const prompt = qc.getQueryData<Poll | null>(['pollPrompt', scenario]);
      qc.setQueryData<Poll[]>(['polls', scenario], (old) => old?.map((p) => (p.id === v.pollId ? { ...p, notifyMe: v.on } : p)));
      if (prompt && prompt.id === v.pollId) qc.setQueryData<Poll | null>(['pollPrompt', scenario], { ...prompt, notifyMe: v.on });
      return { before, prompt };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(['polls', scenario], ctx.before);
      if (ctx?.prompt !== undefined) qc.setQueryData(['pollPrompt', scenario], ctx.prompt);
    },
    onSuccess: (poll) => putPoll(qc, scenario, poll),
  });
}

export function useDismissPollPrompt() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pollId: string) => call(scenario, () => service.dismissPollPrompt(pollId)),
    onMutate: () => { qc.setQueryData(['pollPrompt', scenario], null); },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['pollPrompt'] }); },
  });
}

/** My insights (S57): the grower's own numbers, free for everyone. */
/** The week is read without trusting the server (parseMyWeek): a broken one hides its section instead of breaking the page. Stable, so react-query keeps the result. */
const readInsights = (d: MyInsights): MyInsights => ({ ...d, week: parseMyWeek(d.week), plants: Array.isArray(d.plants) ? d.plants.slice(0, 50) : [] });

export function useMyInsights(range: InsightRange) {
  const scenario = useScenario();
  // The last range stays on screen while the next one loads, so switching never blanks the page.
  return useQuery({ queryKey: ['myInsights', scenario, range], queryFn: () => call(scenario, () => service.getMyInsights(range)), placeholderData: keepPreviousData, select: readInsights });
}

/** The Play hub's games (S41). */
export function useGames() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['games', scenario], queryFn: () => call(scenario, () => service.getGames()) });
}

/** A Splash round from the server (its seed). */
export function useStartSplash() {
  const scenario = useScenario();
  return useMutation({ mutationFn: () => call(scenario, () => service.startSplash()) });
}

/** The caught drops, scored on the server; the bonus moves XP and credits, so everything that shows them refreshes. */
export function useFinishSplash() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { roundId: string; caught: number[]; pausedMs: number }) => call(scenario, () => service.finishSplash(v.roundId, v.caught, v.pausedMs)),
    onSettled: () => { for (const key of ['games', 'me', 'ledger', 'wallet', 'myInsights']) qc.invalidateQueries({ queryKey: [key] }); },
  });
}

/** "Notify me" on a game that is coming (counted once). */
export function useGameInterest() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (game: string) => call(scenario, () => service.recordInterest('game', game)),
    onMutate: (game) => {
      qc.setQueryData<GamesHub>(['games', scenario], (old) => old && { ...old, soon: old.soon.map((g) => (g.id === game ? { ...g, interested: true } : g)) });
    },
    onSettled: () => { qc.invalidateQueries({ queryKey: ['games'] }); },
  });
}

export function useIdeas() {
  const scenario = useScenario();
  return useQuery({ queryKey: ['ideas', scenario], queryFn: () => call(scenario, () => service.getIdeas()) });
}

/** One upvote per idea: shown at once, put back if refused. The order stays put until the next load. */
export function useUpvoteIdea() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; on: boolean }) => call(scenario, () => service.upvoteIdea(v.id, v.on)),
    onMutate: (v) => {
      const before = qc.getQueryData<Idea[]>(['ideas', scenario]);
      qc.setQueryData<Idea[]>(['ideas', scenario], (old) => old?.map((i) => (i.id === v.id && i.mine !== v.on ? { ...i, mine: v.on, votes: i.votes + (v.on ? 1 : -1) } : i)));
      return { before };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(['ideas', scenario], ctx.before); },
    onSuccess: (idea) => { qc.setQueryData<Idea[]>(['ideas', scenario], (old) => old?.map((i) => (i.id === idea.id ? idea : i))); },
  });
}

export function useRecordInterest() {
  const scenario = useScenario();
  return useMutation({ mutationFn: (v: { kind: 'buy_nearby'; ref: string }) => call(scenario, () => service.recordInterest(v.kind, v.ref)) });
}

/** Preview only: treat the garden as past Day 5, so the My Garden poll card shows. */

/**
 * The sky over your city for My Garden's header (founder, 2 Jan 2027), asked again every 30 minutes while the app
 * is open. Read tolerantly: a missing, broken or stale reading gives null, and the header shows the plain sky.
 */
export function useSky() {
  const scenario = useScenario();
  return useQuery({
    queryKey: ['sky', scenario],
    queryFn: async () => {
      const raw = await call(scenario, () => service.getSky());
      return raw ? parseSkyNow(raw, new Date()) : null;
    },
    staleTime: SKY_REFRESH_MS,
    refetchInterval: SKY_REFRESH_MS,
    refetchIntervalInBackground: false,
    retry: 1,
  });
}

/** Preview only: force the sky over your city (null goes back to the sample reading). */
export function devSky(w: SkyWeather | null, qc: ReturnType<typeof useQueryClient>) {
  service.devSky(w);
  qc.invalidateQueries({ queryKey: ['sky'] });
}

/** Preview only: step by step as a new grower ('new' or a number of snap days) or with every step open. */
export function devSteps(mode: 'all' | 'new' | number, qc: ReturnType<typeof useQueryClient>) {
  service.devSteps(mode);
  qc.invalidateQueries();
}

/** Preview only: the temperature over your city (null goes back to the sample reading). */
export function devSkyTemp(c: number | null, qc: ReturnType<typeof useQueryClient>) {
  service.devSkyTemp(c);
  qc.invalidateQueries({ queryKey: ['sky'] });
}

/** Preview only: a regional weather pause over your city (PRD 16.5). */
export function devWeatherPause(on: boolean, qc: ReturnType<typeof useQueryClient>) {
  service.devWeatherPause(on);
  for (const key of ['appStatus', 'garden', 'grow']) qc.invalidateQueries({ queryKey: [key] });
}

/** Preview only: set up what the next snap's streak splash tells (today's snaps are taken back). */
export function devStreakStory(kind: 'continue' | 'freeze' | 'broken' | 'pause' | 'repair', qc: ReturnType<typeof useQueryClient>) {
  service.devStreakStory(kind);
  qc.invalidateQueries();
}

export function devPollPrompt(on: boolean, qc: ReturnType<typeof useQueryClient>) {
  service.devPollPrompt(on);
  qc.invalidateQueries({ queryKey: ['pollPrompt'] });
}

// ── Send a snap (PRD 7.14; S61, S62) ────────────────────────────────────────

export function useSnapTargets(growId: string, takenOn: string | null) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['snapTargets', growId, takenOn, scenario], queryFn: () => call(scenario, () => service.getSnapTargets(growId, takenOn)), enabled: !!growId });
}

/** One key per send screen visit, so a retry after a dropped reply never sends twice. */
export function useSendSnap() {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: SendSnapInput) => call(scenario, () => service.sendSnap(v)),
    onSettled: () => { qc.invalidateQueries({ queryKey: ['snapTargets'] }); },
  });
}

export function useReceivedSnap(id: string) {
  const scenario = useScenario();
  return useQuery({ queryKey: ['receivedSnap', id, scenario], queryFn: () => call(scenario, () => service.getReceivedSnap(id)), enabled: !!id });
}

/** Cheer back on a received snap: shown at once, put back if the server refuses. */
export function useReactToSnap(id: string) {
  const scenario = useScenario();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (reaction: CheerReaction | null) => call(scenario, () => service.reactToSnap(id, reaction)),
    onMutate: (reaction) => {
      const before = qc.getQueryData<ReceivedSnap>(['receivedSnap', id, scenario]);
      if (before) qc.setQueryData<ReceivedSnap>(['receivedSnap', id, scenario], { ...before, reaction });
      return { before };
    },
    onError: (_e, _v, ctx) => { if (ctx?.before) qc.setQueryData(['receivedSnap', id, scenario], ctx.before); },
    onSuccess: (data) => { qc.setQueryData(['receivedSnap', id, scenario], data); },
  });
}

/**
 * Versions and maintenance from the console (S54). Asked on start, every 5 minutes and when the app comes back to
 * the front; works while paused and in maintenance. No answer (offline) never blocks the app.
 */
export function useAppStatus() {
  const scenario = useScenario();
  return useQuery({
    queryKey: ['appStatus', scenario],
    queryFn: () => call(scenario, () => service.getAppStatus()),
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
    staleTime: 60_000,
  });
}

/** Preview only: what the console says about versions. */
export function devSetVersions(min: string, latest: string, qc: ReturnType<typeof useQueryClient>) {
  service.devSetVersions(min, latest);
  qc.invalidateQueries({ queryKey: ['appStatus'] });
}

/** Preview only: the data export finishes now, or its link runs out. */
export function devExport(to: 'ready' | 'expired', qc: ReturnType<typeof useQueryClient>) {
  service.devExport(to);
  qc.invalidateQueries({ queryKey: ['privacy'] });
  qc.invalidateQueries({ queryKey: ['inbox'] });
}

/** Send one saved message from the outbox: sent, still offline (try later), or dropped (it can never go). */
export async function sendSavedFeedback(input: FeedbackInput, context: FeedbackContext): Promise<'sent' | 'later' | 'dropped'> {
  try {
    await call('normal', () => service.sendFeedback(input, context));
    return 'sent';
  } catch (e) {
    const f = failureOf(e);
    return f.kind === 'validation' ? 'dropped' : 'later';
  }
}

export function useSignOut() {
  const scenario = useScenario();
  return useMutation({ mutationFn: () => call(scenario, () => service.signOut()) });
}

export function failureOf(e: unknown): ServiceFailure {
  return e instanceof ServiceFailure ? e : new ServiceFailure('server', 'Something went wrong.', true);
}
