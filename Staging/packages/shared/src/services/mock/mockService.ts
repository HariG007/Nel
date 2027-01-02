/**
 * Sample-data service with switchable scenarios, so every screen state can be reached on the phone:
 * normal, slow (loading), empty, error, offline, suspended. It implements the whole NelService contract
 * with the same rules the server will enforce (shared domain functions), so screens built on it keep
 * working when Supabase replaces it in Phase 6. The in-app dev panel flips `scenario`; release builds never include it.
 */

import { CREDIT_EARN, type LedgerEntry } from '../../domain/credits.ts';
import { canStartPlant, canUnlockWithCredits, tierPlants, tierProgress } from '../../domain/entitlement.ts';
import { checkCheer, LIMITS, type Cheer } from '../../domain/limits.ts';
import {
  checkAge, checkNickname, checkReminderTime, cityForPincode, CONSENT_VERSION, isOtpCode, maskPhone, midCycleDay,
  normalizeIndianMobile, OTP,
} from '../../domain/onboarding.ts';
import { fertiliserOptions, getPlant, PLANTS, tierRule, typicalDays, type FertiliserChoice } from '../../domain/plants.ts';
import { isMascot, maskContact, normalizeContact, VERIFY, type ContactKind } from '../../domain/identity.ts';
import { HUBS } from '../../domain/place.ts';
import { plantSlots, streakBonusXp } from '../../domain/progression.ts';
import { harvestCredits, harvestXp, ladderNodes, ladderTable, levelState, levelsReached, snapXp } from '../../domain/ladder.ts';
import { applyRepair, canPause, evaluateThrough, FREEZE_CAP, keepRun, monthlyFreeze, newStreak, nextFreezeOn, pauseAfterResume, planPause, recordCheckIn, REPAIR_ADS, repairCheck, type StreakBreak, type StreakEvent, type StreakRun, type StreakState } from '../../domain/streak.ts';
import { streakCells, streakStory, type StreakStory } from '../../domain/celebrate.ts';
import { STREAK_LOG_DAYS, type StreakLog } from '../../domain/streakCalendar.ts';
import { balance as ledgerBalance, CREDIT_PRICE } from '../../domain/credits.ts';
import { ledgerPage, walletSummary } from '../../domain/wallet.ts';
import { digestTimeOk, inboxView, unreadCount } from '../../domain/notify.ts';
import { canRequestExport, type ExportRequest } from '../../domain/privacy.ts';
import { activeWeatherPause, type AppStatus, type WeatherPause } from '../../domain/appStatus.ts';
import { localizeServerMessage } from '../../i18n/server.ts';
import { normalizeSearch, SEARCH_MIN_CHARS, searchAllowed, searchGrowers } from '../../domain/search.ts';
import { canSave, canVoteQuestion, checkQuestion, monthKey, orderQuestions, questionsCloseAt, sessionStatus } from '../../domain/learn.ts';
import { canAttachSnap, canStartChat, chatState, chatSuggestions, checkMessage, samePlantWindow, sentToday, type ChatStatus, type StruggleTag } from '../../domain/chat.ts';
import type { Locale } from '../../theme/tokens.ts';
import { canUpvote, canVote, hasNotify, marketPromptDue, pollOpen, resultsVisible, sortIdeas, thresholdProgress } from '../../domain/polls.ts';
import { checkSnapSend, maskNote, SNAP_PER_DAY, SNAP_PER_SEND, snapExpiresOn, snapSendable } from '../../domain/snapShare.ts';
import { addDays, dayRange, daysBetween, isMorningWindow, istDayKey, istMinuteOfDay, istStartOfDay, type DayKey } from '../../domain/time.ts';
import { checkDishCaption, harvestGate, HARVEST_AMOUNTS, nextPlantAfter } from '../../domain/harvest.ts';
import { canChangePlant, canMove, easierPlant, FAIL_REASONS, learningLog, restartBy, restartKeepsStreak } from '../../domain/failure.ts';
import { nextSlot } from '../../domain/garden.ts';
import { cleanShop, type Shop } from '../../domain/shop.ts';
import {
  badgeFor, canHelp, checkPost, decodeCursor, encodeCursor, isTalkKey, mythGuess, mythsFor, newSince, parseTalkCatalog, pick3, postMonth, rankPosts,
  talkGate, VERDICTS, type PostKind, type TalkBadge, type Verdict,
} from '../../domain/talk.ts';
import { sampleTalkCatalog, SAMPLE_TALK_POSTS } from './talkData.ts';
import { ASK_FARMER_IDS, ASK_FARMERS_TOTAL, SAMPLE_ASK_ANSWERED, SAMPLE_ASK_MINE } from './askData.ts';
import { answerByDay, ASK_DEFAULTS, checkAsk, canChangeAsk, orderAnswered, type AskState } from '../../domain/ask.ts';
import { pickSponsor, type SponsorPlacement } from '../../domain/sponsors.ts';
import { canShare, checkShareCaption, shareState, streakMilestoneFor, type Milestone } from '../../domain/share.ts';
import { isReusedPicture } from '../../domain/journal.ts';
import {
  boardMonth, isRising, monthStart, pastMonths, pointsToPass, rankWatchers, rewardEligible, scopeState, shownOnBoard, topPercent, HALL_SIZE,
  type BoardScope, type WatcherMonth,
} from '../../domain/boards.ts';
import { certificateEligible, certificateIssuedOn, certificateNumber, isCertificateNumber } from '../../domain/certificate.ts';
import { monthlyScore, rankBoard, type MonthStats } from '../../domain/progression.ts';
import { checkFeedback, eraseOn, FEEDBACK_PER_DAY, keepScreenshot, type FeedbackContext, type FeedbackInput } from '../../domain/account.ts';
import { badgeShelf, cheersInWeek, newlyEarned, sunriseCheers, type BadgeShelf, type BadgeStats } from '../../domain/badges.ts';
import { sampleInsights, sampleSky } from './insights.ts';
import type { SkyNow, SkyWeather } from '../../domain/sky.ts';
import { STEP_LOCKED, stepOpen, type StepAction, type StepProgress } from '../../domain/steps.ts';
import { emptyReactions, ownInsights, sampleHealth, sampleMinute } from './myInsights.ts';
import { meanHealth, readyWindow, weekOf, windowDays, type CareRecord, type FinishedGrow } from '../../domain/myInsights.ts';
import { SOON_GAMES, splashBonusOpen, splashReward, splashSchedule, splashScore, splashTimingOk } from '../../domain/splash.ts';
import { expectedStage, SESSION_MINUTES, STAGE_TAPS } from '../../domain/capture.ts';
import { gardenOrder, growState } from '../../domain/garden.ts';
import { careToday, timeline, type CareTask, type SnapRecord } from '../../domain/hub.ts';
import type { HelpScore, Problem, Symptom } from '../../domain/doctor.ts';
import { parseHelpScore } from '../../domain/doctor.ts';
import type { PlantId } from '../../domain/plants.ts';
import { checkInMilestone, MILESTONES, QUEUE_HOURS, queueHoursLeft, sproutDay, trustScore, type MilestoneKey, type TrustReason } from '../../domain/checkin.ts';
import { dailyVoice, plantVoice } from '../../domain/voice.ts';
import { CHEER_REACTIONS, cheerChange, isCheerReaction, watcherProgress, type CheerReaction } from '../../domain/watch.ts';
import type {
  AreaResult, PlantInsights, Dish, PastCrop, PauseState, StreakInfo, RepairState, RepairSession, Board, BoardGroup, BoardRow, HallMonth, Certificate, CaptureContext, CaptureTarget, FailResult, HarvestResult, Catalog, CatalogEntry, CheckInOutcome, Consents, DataRequest, FeedItem, ShareView, FollowState, Grow, GrowDetail,
  ChatCandidate, ChatMessage, ChatSummary, ChatThread, TalkRooms, TalkRoomCard, TalkPage, TalkPost, MythDeck, MythAnswer, LearnExpert, LearnHub, LearnItem, QnaBoard, QnaQuestion, QnaSession, Connections, ConnectionPerson, AskAnswered, AskBoard, AskFarmer, AskQuestion, GrowerHit, GrowerProfile, Idea, InboxItem, PersonRef, PrivacyCenter, ReceivedSnap, SendSnapResult, SnapTarget, SnapTargets, MyInsights, AttentionItem, GamesHub, SplashRound, SplashResult, Me, ContactCodeRequest, NelService, OtpRequest, PlantPage, Poll, Result, ServiceError,
  LadderView, LevelUp, ServiceErrorKind, Session, Settings, Stage, FactOfDay, WeatherStake, Impact, ReportReason, CheerState, HarvestReveal, RevealItem, Wallet,
} from '../types.ts';
import {
  sampleBadgeEarned, sampleBadgeSeed, sampleBoardPlayers, sampleBoardSeed, SAMPLE_GROUPS, CITY_STATE, type BoardPlayer, sampleConsents, sampleDays, sampleFeed, sampleGarden, sampleGrowers, sampleFollowers, sampleInboxAt, sampleLedger, sampleChats, sampleExperts, sampleLearn, sampleSession, sampleQuestions, sampleShop, SHOP_TAG, sampleSponsors, sampleSponsorBanners,
  sampleMe, samplePollSeeds, sampleIdeas, type PollSeed, sampleSettings, sampleStakes, sampleImpactSeed, SAMPLE_COMMUNITY,
  sampleReveals, type RevealSeed, sampleFollowRequests,
} from './data.ts';
import { followingOrder, nearbyPosts, requestsToShow, type FollowRequest } from '../../domain/discover.ts';
import { buildFeed, cleanSeen, FEED_DEFAULTS, growersToWatch } from '../../domain/feedRank.ts';
import { revealFor, revealOpen } from '../../domain/reveal.ts';
import { canPickStake, cheersHelped, FACT_LIBRARY, factOfDay, stakePoints } from '../../domain/feedExtras.ts';
import { checkIntro, cleanIntroText, FOLLOW_REQUESTS_PER_DAY, INTRO_CARDS, REPORT_REASONS, type IntroStory } from '../../domain/profile.ts';

export type Scenario = 'normal' | 'slow' | 'empty' | 'error' | 'offline' | 'suspended' | 'maintenance';

/** locale: the language the person reads (the real server gets it from Accept-Language); messages come back in it. */
export interface MockOptions {
  scenario: Scenario; latencyMs: number; now: () => Date; locale?: Locale;
  /** Send the very same picture on two days to review (on by default). The web preview turns it off: its test camera shows one fixed picture. */
  reuseCheck?: boolean;
}

const ERR: Record<'error' | 'offline' | 'suspended' | 'maintenance', ServiceError> = {
  maintenance: { kind: 'maintenance', message: 'Nel is getting a quick tune-up.', retryable: true },
  error: { kind: 'server', message: 'We could not load this. Your streak is safe.', retryable: true },
  offline: { kind: 'offline', message: 'You are offline.', retryable: true },
  suspended: { kind: 'suspended', message: 'Your account is paused while we review a report.', retryable: false },
};

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
declare function setTimeout(cb: () => void, ms: number): unknown; // provided by React Native and Node
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const monthStartKey = (now: Date) => monthStart(now);
/** A board without one player: the rest close up, shared ranks kept. */
function rankWithout(rows: ReadonlyArray<{ userId: string; score: number; rank: number }>, id: string) {
  const left = rows.filter((r) => r.userId !== id);
  return left.map((r, i) => ({ ...r, rank: i > 0 && left[i - 1]!.rank === r.rank ? 0 : i + 1 })).map((r, i, all) => ({ ...r, rank: r.rank === 0 ? all.slice(0, i).reverse().find((x) => x.rank !== 0)!.rank : r.rank }));
}
const fail = <T>(kind: ServiceErrorKind, message: string, code?: string): Result<T> => ({ ok: false, error: { kind, message, retryable: kind === 'network' || kind === 'server', code } });
const zeroCheers = (): Record<CheerReaction, number> => ({ heart: 0, adore: 0, amazing: 0, bravo: 0, aww: 0 });

/** The one tip a soft pass shows, for its biggest trust gap. */
const SOFT_HINT: Record<TrustReason, string> = {
  anchor: 'Counted. Next time, line the tray up with the outline.',
  motion: 'Counted. Hold the phone by hand so the clip shows a little movement.',
  clip: 'Counted with your photo. The short clip did not save this time.',
  glare: 'Counted. Tilt the phone a little to avoid glare on the container.',
  location: 'Counted. Your area could not be checked this time.',
  checks: 'Counted. Our quick checks could not run on this phone.',
  offline: 'Counted from your offline queue.',
};

const NEXT_TASK: Record<string, string> = {
  none: 'Mist morning and evening',
  later: 'Change the water today',
  regular: 'Keep the soil evenly moist',
  expert: 'Follow the guide for today',
};

function detailOf(g: Grow, today: string): GrowDetail {
  const plant = getPlant(g.plantId);
  return {
    ...g,
    days: sampleDays(g.startedOn, g.day, g.totalDays, { todayDone: g.status === 'done_today' }),
    stage: g.day <= 2 ? 'sown' : g.day <= 5 ? 'sprouted' : g.day < g.totalDays - 1 ? 'first_leaves' : 'ready',
    visibility: 'public',
    movesUsed: 0,
    lastMovedOn: null,
    pauseUsed: false,
    feeding: {
      choice: g.fertiliser, lastFedOn: g.fertiliser === 'natural' || g.fertiliser === 'artificial' ? addDays(today, -3) : null, nextOn: null,
      options: fertiliserOptions(plant, plant.feeding !== 'later'), potted: plant.feeding !== 'later',
    },
    cheers: { heart: 2, adore: 5, amazing: 4, bravo: 3, aww: 1 },
    watchers: 7,
    careToday: [],
  };
}

export function createMockService(initial: Partial<MockOptions> = {}): NelService & { options: MockOptions; reset(): void; devSetDay(growId: string, day: number): void; devFeedbackInbox(): Array<FeedbackInput & { id: string; at: string; context: FeedbackContext; status: 'new' }>; devAdjustCredits(amount: number, note: string): void; devExport(to: 'ready' | 'expired'): void; devSetVersions(min: string, latest: string): void; devPollPrompt(on: boolean): void; devWeatherPause(on: boolean): void; devSky(w: SkyWeather | null): void; devSkyTemp(c: number | null): void; devSteps(mode: 'all' | 'new' | number): void; devStreakStory(kind: 'continue' | 'freeze' | 'broken' | 'pause' | 'repair'): void; devAdRewarded(sessionId: string, txId: string): boolean } {
  const options: MockOptions = { scenario: 'normal', latencyMs: 250, now: () => new Date(), ...initial };
  const today = () => istDayKey(options.now());
  /** The feed share (founder, 29 Dec 2026): weekly shares used, milestones reached and posted, picture fingerprints. */
  let weeklyUsedOn: DayKey[] = [], reached: Milestone[] = [], postedMilestones: string[] = [];
  const prints = new Map<string, Array<{ day: DayKey; print: string }>>();
  /** Brands this grower hid (founder, 29 Dec 2026). */
  const hiddenSponsors = new Set<string>();
  /** A reveal reaches followers, for a week after the plant ends (PRD 7.2). */
  const visibleReveal = (r: RevealSeed): boolean => {
    const g = growers.get(r.growerId);
    return !!g && revealOpen(daysBetween(r.endedOn, today()))
      && revealFor({ meId: me.id, growerId: r.growerId, following: g.follow === 'following', blocked: g.blocked });
  };

  let me: Me, settings: Settings, consents: Consents, grows: Map<string, GrowDetail>, feed: FeedItem[], growers: Map<string, GrowerProfile>;
  let forcePrompt = false;
  /** Splash (PRD 8.4): open rounds by id, the best score, the day the bonus was last earned, plays today. */
  let splash: { rounds: Map<string, { seed: string; startedAt: number }>; best: number; claimedOn: string | null; todayScore: number | null; plays: number; playsOn: string | null };
  /** IST minute of each day's check-in (My insights' best time). */
  let snapMinutes: Map<string, number>;
  let polls: PollSeed[], ideas: Idea[], pollPromptShown: Map<string, string>, interest: Set<string>, inbox: InboxItem[], ledger: LedgerEntry[], badgeEarned: Map<string, string>, badgeSeed: typeof sampleBadgeSeed;
  let boardPlayers: BoardPlayer[], boardSeed: typeof sampleBoardSeed, boardGroups: { society: BoardGroup | null; college: BoardGroup | null };
  let cheers: Array<Cheer & { growId: string; reaction: CheerReaction; removed?: boolean }>, keys: Map<string, unknown>, otps: Map<string, { phone: string; at: number; tries: number }>;
  let contactCodes: Map<string, { kind: ContactKind; value: string; at: number; tries: number }>, contactSends: { day: string; count: number };
  let lastCheckInDay: string | null, deletion: DataRequest | null, seq: number, onboarded: boolean;
  /** The streak engine (domain/streak.ts) behind me.streak, and the account's counted days, for the splash's week. */
  let streakEng: StreakState, streakDone: Set<string>;
  /** Streaks that ended, newest first, for the streak podium. The sample grower's best 6 ended in November. */
  let runs: StreakRun[] = [];
  let dataExport: ExportRequest | null, historyCount: number;
  /** Snaps you sent (S61) and snaps sent to you (S62). */
  let sentSnaps: Array<{ id: string; to: string; growId: string; takenOn: string; note: string; sentAt: string }>;
  let receivedSnaps: ReceivedSnap[];
  /** What the console says about versions (preview controls change it). */
  let versions = { min: '0.1.0', latest: '0.1.0' };
  /** Preview: a regional weather pause the console declared (PRD 16.5). */
  let weatherPause: WeatherPause | null = null;
  let skyOverride: SkyWeather | null = null;
  let skyTempOverride: number | null = null;
  // Step by step (steps.ts): days with a counted snap, ever; and whether this account is past the steps (the sample
  // account is: it has grown for weeks; a new account is not).
  let snapDays = new Set<string>();
  let pastSteps = true;
  const stepsNow = (): StepProgress => (pastSteps || me.role === 'watcher'
    ? { all: true, snaps: snapDays.size, harvests: me.harvests, longestStreak: me.streak.longest }
    : { all: false, snaps: snapDays.size, harvests: me.harvests, longestStreak: me.streak.longest });
  const locked = (action: StepAction) => !stepOpen(action, stepsNow());
  const lockedFail = <T,>(action: StepAction): Result<T> => fail('forbidden', 'This opens a little later.', `${STEP_LOCKED}:${action}`);
  /** When grower searches ran (rate limit, PRD 16.2). */
  let searchTimes: number[] = [];
  /** Grower chats (PRD 7.13): messages as stored (masked already) and how many chats I started today. */
  let chats: Map<string, { id: string; peerId: string; plantId: PlantId; status: ChatStatus; tag: StruggleTag | null; muted: boolean; readAt: string; messages: ChatMessage[] }>;
  let chatsStarted: { day: string; count: number };
  /** Learning Hub saves and Ask a farmer questions and votes (Part 37). */
  let learnSaved: Set<string>;
  let questions: Array<{ id: string; text: string; plantId: PlantId | null; votes: number; status: 'open' | 'picked' | 'answered'; askedBy: string; at: string; answerId: string | null; myVote: boolean; mine: boolean; masked: boolean }>;
  let qnaVotes: { day: string; count: number };
  type StoredAsk = { id: string; text: string; plantId: PlantId | null; day: number | null; city: string | null; withSnap: boolean; at: string; masked: boolean; answer: { by: string; text: string; at: string } | null; helped: boolean; superseded: boolean; withdrawn: boolean };
  let askMine: StoredAsk[], askMeToo: Set<string>;
  /** Who follows you (S10): the sample's followers, then anyone whose request you approve. A fresh account starts empty. */
  let myFollowers: Map<string, { id: string; nickname: string; city: string | null; role: 'grower' | 'watcher' }>;
  // Grow Talk (founder, 30 Dec 2026). The catalog is server content, read through the same parser the app trusts.
  type StoredTalk = {
    id: string; room: string; parent: string | null; kind: PostKind; text: string; createdAt: string; helped: number; solved: boolean;
    author: { id: string; nickname: string; badge: TalkBadge; org: string | null; city: string | null }; symptoms: string[]; mine: boolean;
    note: { verdict: Verdict | null; text: string; by: string; org: string; checkedOn: string } | null; hiddenForMe: boolean;
  };
  const talkCatalog = parseTalkCatalog(sampleTalkCatalog(), new Set(PLANTS.map((p) => p.id)));
  let talkPosts: StoredTalk[], talkHelped: Set<string>, talkReported: Set<string>, talkSeen: Map<string, string>, talkLast: Map<string, string>;
  let talkDay: { day: string; posts: number; helped: number; reports: number }, mythAnswers: Map<string, Verdict>;
  /** When each plant was started (the 48-hour window to swap a wrong pick), and which were swapped already. */
  let startedAt: Map<string, string>, swapped: Set<string>;
  /** The admin Feedback inbox (the console reads it in the admin phase). */
  // The month's free Freeze, the last break and its repair (founder, 29 Dec 2026). `unseenEvents`: misses settled
  // before the next snap, kept so that snap's splash still tells them.
  let grantedMonth: string | null, lastBreak: StreakBreak | null, lastRepairOn: string | null, unseenEvents: StreakEvent[];
  let repairs: Map<string, { needed: number; watched: Set<string>; until: string; breakAt: string; done: boolean }>, openRepair: string | null, adTx: Set<string>;
  let feedbackInbox: Array<FeedbackInput & { id: string; at: string; context: FeedbackContext; status: 'new' }>;
  let leaveReasons: Array<{ reason: string | null; comment: string; at: string }>;
  let sessions: Map<string, { issued: number; expires: number }>, anchored: Set<string>, sprouted: Set<string>, leaves: Set<string>;
  let pausedDays: string[];
  let stakes: WeatherStake[];
  let reveals: RevealSeed[];
  let followRequests: FollowRequest[];
  let watcherDays: Set<string>;
  let inspirations: Array<{ inspirerId: string; plantId: PlantId; growId: string }>;
  let userReports: Array<{ id: string; targetId: string; reason: ReportReason; at: string }>;
  let requestsToday: { day: string; count: number };
  let reports: Array<{ id: string; growId: string; plantId: PlantId; city: string; day: string; symptom: Symptom; problem: Problem; helped: boolean | null; score: HelpScore | null }>;
  let harvests: Map<string, HarvestResult>;
  let endedOn: Map<string, string>;
  let failures: Map<string, FailResult>;
  /** Plants moved since their last snap: that snap sets the new spot (no ghost, no location penalty). */
  let moved: Set<string>;
  /** Plants started as a restart within 48 hours of a failed crop (the streak is kept). */
  let restarts: Map<string, string>;
  let history: Map<string, Record<string, SnapRecord>>, careDone: Map<string, { day: string; tasks: Set<CareTask> }>;

  function reset() {
    weeklyUsedOn = []; reached = []; postedMilestones = []; prints.clear();
    snapDays = new Set(); pastSteps = true;
    me = clone(sampleMe);
    settings = clone(sampleSettings);
    consents = clone(sampleConsents);
    // Sample plants keep their Day N relative to today, and were last snapped yesterday.
    grows = new Map(sampleGarden.map((g) => {
      const startedOn = addDays(today(), -(g.day - 1));
      const re: Grow = { ...clone(g), startedOn, joinedOn: startedOn, lastSnapOn: addDays(today(), -1) };
      return [g.id, detailOf(re, today())];
    }));
    feed = clone(sampleFeed);
    grantedMonth = null; lastBreak = null; lastRepairOn = null; unseenEvents = [];
    repairs = new Map(); openRepair = null; adTx = new Set();
    growers = new Map(clone(sampleGrowers).map((g) => [g.id, g]));
    // Today's questions close at IST midnight tonight (23:59 IST is 18:29 UTC).
    polls = clone(samplePollSeeds);
    ideas = clone(sampleIdeas);
    pollPromptShown = new Map();
    splash = { rounds: new Map(), best: 0, claimedOn: null, todayScore: null, plays: 0, playsOn: null };
    interest = new Set();
    inbox = sampleInboxAt(options.now());
    ledger = clone(sampleLedger);
    badgeEarned = new Map(Object.entries(sampleBadgeEarned));
    boardPlayers = sampleBoardPlayers(options.now());
    badgeSeed = { ...sampleBadgeSeed };
    boardSeed = { ...sampleBoardSeed };
    boardGroups = { society: null, college: null };
    cheers = [];
    stakes = sampleStakes(options.now());
    reveals = sampleReveals(options.now());
    followRequests = sampleFollowRequests(options.now());
    myFollowers = new Map(sampleFollowers.map((f) => [f.id, { ...f }]));
    userReports = [];
    watcherDays = new Set();
    inspirations = [];
    requestsToday = { day: '', count: 0 };
    keys = new Map();
    otps = new Map();
    contactCodes = new Map();
    contactSends = { day: '', count: 0 };
    lastCheckInDay = null;
    // The sample grower snapped every day of the current streak, up to yesterday.
    streakDone = new Set(Array.from({ length: me.streak.current }, (_, i) => addDays(today(), -(i + 1))));
    runs = me.streak.longest > me.streak.current ? [{ days: me.streak.longest, endedOn: addDays(today(), -26) }, { days: 3, endedOn: addDays(today(), -61) }, { days: 2, endedOn: addDays(today(), -80) }] : [];
    streakEng = {
      ...newStreak(me.streak.freezes), current: me.streak.current, longest: me.streak.longest,
      lastCheckInDay: me.streak.current > 0 ? addDays(today(), -1) : null, evaluatedThrough: me.streak.current > 0 ? addDays(today(), -1) : null,
    };
    deletion = null;
    dataExport = null;
    {
      const t0 = options.now().getTime();
      const at = (h: number) => new Date(t0 - h * 3600_000).toISOString();
      // Earlier sends, so the picker has people under Recent.
      sentSnaps = [
        { id: 'ss_1', to: 'u_meena', growId: 'g_1', takenOn: addDays(today(), -2), note: '', sentAt: at(50) },
        { id: 'ss_2', to: 'w_anitha', growId: 'g_1', takenOn: addDays(today(), -2), note: '', sentAt: at(49) },
        { id: 'ss_3', to: 'u_karthik', growId: 'g_2', takenOn: addDays(today(), -5), note: '', sentAt: at(120) },
      ];
      receivedSnaps = [{
        id: 'rs_1', from: { id: 'u_meena', nickname: 'Meena', city: 'Chennai' }, plantId: 'methi', day: 6, photoUrl: null,
        note: 'First true leaves!', sentAt: at(2), expiresOn: snapExpiresOn(istDayKey(new Date(t0 - 2 * 3600_000))), reaction: null,
      }];
    }
    historyCount = 46; // seen sprouts and recent searches in the sample account
    feedbackInbox = [];
    leaveReasons = [];
    seq = 100;
    onboarded = false;
    sessions = new Map();
    anchored = new Set(sampleGarden.map((g) => g.id)); // sample plants already have their Day-1 anchor
    sprouted = new Set(sampleGarden.filter((g) => g.day > sproutDay(g.plantId)).map((g) => g.id));
    leaves = new Set();
    pausedDays = [];
    careDone = new Map();
    reports = [];
    harvests = new Map();
    endedOn = new Map();
    startedAt = new Map();
    swapped = new Set();
    weatherPause = null;
    searchTimes = [];
    chats = new Map(sampleChats.map((c) => {
      const messages: ChatMessage[] = c.messages.map((m, i) => ({
        id: `${c.id}_m${i}`, mine: m.mine, text: m.text, chip: m.chip ?? null, masked: false, helped: !!m.helped,
        snap: m.snapDay ? { url: null, day: m.snapDay } : null,
        at: new Date(options.now().getTime() - m.minutesAgo * 60_000).toISOString(),
      }));
      // Karthik's reply is unread; the rest were read.
      const readAt = c.id === 'c_karthik' ? messages[0]!.at : messages.at(-1)!.at;
      return [c.id, { id: c.id, peerId: c.peerId, plantId: c.plantId, status: c.status, tag: c.tag, muted: !!c.muted, readAt, messages }];
    }));
    chatsStarted = { day: '', count: 0 };
    learnSaved = new Set(['l_monsoon']);
    questions = sampleQuestions.map((q) => ({
      id: q.id, text: q.text, plantId: q.plantId, votes: q.votes, status: q.status, askedBy: q.askedBy, answerId: q.answerId ?? null,
      at: new Date(options.now().getTime() - q.daysAgo * 86_400_000).toISOString(), myVote: !!q.myVote, mine: false, masked: false,
    }));
    qnaVotes = { day: '', count: 0 };
    {
      const at = new Date(options.now().getTime() - (SAMPLE_ASK_MINE.daysAgo + 1) * 86_400_000).toISOString();
      askMine = [{
        id: SAMPLE_ASK_MINE.id, text: SAMPLE_ASK_MINE.question[options.locale ?? 'en'], plantId: SAMPLE_ASK_MINE.plantId, day: SAMPLE_ASK_MINE.day, city: null,
        withSnap: true, at, masked: false, helped: false, superseded: false, withdrawn: false,
        answer: { by: SAMPLE_ASK_MINE.by, text: SAMPLE_ASK_MINE.answer[options.locale ?? 'en'], at: new Date(options.now().getTime() - SAMPLE_ASK_MINE.daysAgo * 86_400_000).toISOString() },
      }];
      askMeToo = new Set();
    }
    talkPosts = SAMPLE_TALK_POSTS.map((p) => ({
      id: p.id, room: p.room, parent: p.parent ?? null, kind: p.kind, text: p.text, helped: p.helped, solved: !!p.solved,
      createdAt: new Date(options.now().getTime() - p.hoursAgo * 3_600_000).toISOString(),
      author: { id: p.who.id, nickname: p.who.nickname, badge: p.who.badge, org: 'org' in p.who ? (p.who.org ?? null) : null, city: p.who.city },
      symptoms: p.symptoms ?? [], mine: false, note: p.note ?? null, hiddenForMe: false,
    }));
    talkHelped = new Set();
    talkReported = new Set();
    // Mustard's Day 3 room was last opened a day ago, so its newer posts show as new.
    talkSeen = new Map([['mustard_normal', new Date(options.now().getTime() - 24 * 3_600_000).toISOString()]]);
    talkLast = new Map();
    talkDay = { day: '', posts: 0, helped: 0, reports: 0 };
    mythAnswers = new Map();
    failures = new Map();
    moved = new Set();
    restarts = new Map();
    // Sample history: every day before today was snapped, with the plant's daily voice.
    history = new Map([...grows.values()].map((g) => {
      const rec: Record<string, SnapRecord> = {};
      for (let d = 1; d < g.day; d++) {
        const stage = expectedStage(g.plantId, d);
        rec[addDays(g.startedOn, d - 1)] = { outcome: 'pass', photoUrl: null, caption: dailyVoice('en', stage, d, g.id), stage };
      }
      return [g.id, rec];
    }));
    snapMinutes = new Map();
    for (const rec of history.values()) for (const d of Object.keys(rec)) snapMinutes.set(d, sampleMinute(d));
  }
  reset();

  const id = (p: string) => `${p}_${++seq}`;

  /** Applies the scenario, then runs `make`. `empty` is what an empty account returns. */
  /** A paused (suspended) account can still report a problem, log out and delete itself (PRD 15.4, 28a). */
  /** A poll as you may see it: counts only once you voted or it closed; your city's distance from the threshold. */
  /** A chat as Messages shows it; null once 30 days quiet (deleted) or the other grower is blocked. */
  const chatView = (c: (typeof chats extends Map<string, infer V> ? V : never)): ChatSummary | null => {
    const peer = growers.get(c.peerId);
    const last = c.messages.at(-1);
    if (!peer || peer.blocked || !last) return null;
    const life = chatState(last.at, options.now());
    if (life === 'deleted') return null;
    const status: ChatStatus = (c.status === 'open' || c.status === 'request_out' || c.status === 'request_in') && life === 'closed' ? 'closed' : c.status;
    const mine = [...grows.values()].find((g) => g.plantId === c.plantId && g.status !== 'harvested' && g.status !== 'failed');
    const theirs = peer.plants.find((p) => p.plantId === c.plantId && p.status !== 'harvested' && p.status !== 'failed');
    return {
      id: c.id, peer: { id: peer.id, nickname: peer.nickname, city: peer.city, band: peer.band }, plantId: c.plantId,
      myDay: mine?.day ?? null, theirDay: theirs?.day ?? null, status, tag: c.tag,
      lastText: last.text, lastChip: last.chip, lastAt: last.at, lastMine: last.mine,
      unread: c.messages.filter((m) => !m.mine && m.at > c.readAt).length, muted: c.muted,
    };
  };
  const threadOf = (c: (typeof chats extends Map<string, infer V> ? V : never)): ChatThread | null => {
    const chat = chatView(c);
    if (!chat) return null;
    return { chat, messages: clone(c.messages), sentToday: sentToday(c.messages, options.now()) };
  };
  const lang = () => options.locale ?? 'en';
  const expertOf = (id: string): LearnExpert => {
    const e = sampleExperts[id]!;
    return { id, name: e.name, role: e.role[lang()], verified: e.verified, city: e.city };
  };
  const learnItem = (it: (typeof sampleLearn)[number]): LearnItem => ({
    id: it.id, kind: it.kind, title: it.title[lang()], summary: it.summary[lang()], body: it.body.map((b) => b[lang()]),
    plantIds: [...it.plantIds], seasons: [...it.seasons], regions: [...it.regions], language: it.language, subtitles: [...it.subtitles],
    expert: expertOf(it.expert), videoUrl: null, minutes: it.minutes, pinned: !!it.pinned, saved: learnSaved.has(it.id), answers: it.answers ?? null,
    publishedAt: new Date(options.now().getTime() - it.daysAgo * 86_400_000).toISOString(),
  });
  const session = (): QnaSession => {
    // The month's session: a few days ahead at 7 pm IST.
    const day = addDays(istDayKey(options.now()), sampleSession.daysAhead);
    const startsAt = new Date(`${day}T13:30:00.000Z`).toISOString();
    return {
      id: sampleSession.id, title: sampleSession.title[lang()], expert: expertOf(sampleSession.expert), startsAt, minutes: sampleSession.minutes,
      liveUrl: null, status: sessionStatus(startsAt, options.now(), sampleSession.minutes), questionsCloseAt: questionsCloseAt(startsAt).toISOString(),
    };
  };
  const askFarmerOf = (id: string): AskFarmer => {
    const e = sampleExperts[id]!;
    return { id, name: e.name, role: e.role[lang()], city: e.city, verified: e.verified };
  };
  // The sample's farmers start on a question half an hour after it comes in.
  const askState = (q: StoredAsk): AskState => (q.answer ? 'answered' : options.now().getTime() - new Date(q.at).getTime() >= 30 * 60_000 ? 'looking' : 'asked');
  const askView = (q: StoredAsk): AskQuestion => ({
    id: q.id, text: q.text, plantId: q.plantId, day: q.day, city: q.city, withSnap: q.withSnap, state: askState(q), askedAt: q.at,
    answerBy: answerByDay(q.at, ASK_DEFAULTS), masked: q.masked, helped: q.helped,
    answer: q.answer ? { by: askFarmerOf(q.answer.by), text: q.answer.text, at: q.answer.at } : null,
  });
  /** Your open question, or your latest answer until you ask another. */
  const askCurrent = (): StoredAsk | null => {
    const live = askMine.filter((q) => !q.withdrawn && !q.superseded);
    return live.find((q) => !q.answer) ?? live.filter((q) => q.answer).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
  };
  const askAnsweredList = (): AskAnswered[] => SAMPLE_ASK_ANSWERED.map((a) => {
    const at = new Date(options.now().getTime() - a.daysAgo * 86_400_000).toISOString();
    const mine = askMeToo.has(a.id);
    return { id: a.id, question: a.question[lang()], plantId: a.plantId, answer: { by: askFarmerOf(a.by), text: a.answer[lang()], at }, meToo: a.meToo + (mine ? 1 : 0), myMeToo: mine, answeredAt: at };
  });
  const questionView = (q: (typeof questions)[number]): QnaQuestion => ({
    id: q.id, text: q.text, plantId: q.plantId, votes: q.votes, myVote: q.myVote, mine: q.mine, status: q.status,
    askedAt: q.at, askedBy: q.mine ? me.nickname : q.askedBy, answerId: q.answerId, masked: q.masked,
  });
  const talkToday = () => {
    if (talkDay.day !== today()) talkDay = { day: today(), posts: 0, helped: 0, reports: 0 };
    return talkDay;
  };
  const talkGateNow = () => {
    const counted = [...history.values()].reduce((n, rec) => n + Object.values(rec).filter((r) => r.outcome === 'pass' || r.outcome === 'soft_pass').length, 0);
    return talkGate({ paused: options.scenario === 'suspended', countedSnaps: counted, joinedOn: me.joinedOn ?? null, now: options.now() });
  };
  const talkCategory = (key: string, loc: Locale) => {
    const c = talkCatalog.categories.find((x) => x.key === key);
    return { key, title: c ? pick3(c.title, loc) : key, icon: c?.icon ?? '' };
  };
  const talkCard = (r: (typeof talkCatalog.rooms)[number], number: number, loc: Locale): TalkRoomCard => {
    const all = talkPosts.filter((p) => p.room === r.id && !p.hiddenForMe);
    const last = all.reduce<string | null>((m, p) => (!m || p.createdAt > m ? p.createdAt : m), null);
    return {
      id: r.id, plantId: r.plantId, category: talkCategory(r.category, loc), number, question: pick3(r.question, loc),
      posts: all.length, newCount: newSince(all, talkSeen.get(r.id) ?? null), lastAt: last, hasSummary: !!r.summary,
    };
  };
  const talkView = (p: StoredTalk, loc: Locale, withReplies: boolean): TalkPost => {
    const room = talkCatalog.rooms.find((r) => r.id === p.room);
    const sym = new Map((room?.symptoms ?? []).map((x) => [x.key, pick3(x.label, loc)]));
    const kids = withReplies ? talkPosts.filter((x) => x.parent === p.id && !x.hiddenForMe).sort((a, b) => Number(b.solved) - Number(a.solved) || a.createdAt.localeCompare(b.createdAt)) : [];
    return {
      id: p.id, roomId: p.room, parentId: p.parent, kind: p.kind, text: p.text,
      author: { ...p.author, character: null }, month: postMonth(p.createdAt), createdAt: p.createdAt, helped: p.helped, myHelped: talkHelped.has(p.id),
      mine: p.mine, solved: p.solved, symptoms: p.symptoms.filter((k) => sym.has(k)).map((k) => ({ key: k, label: sym.get(k)! })),
      note: p.note ? { verdict: p.note.verdict, text: p.note.text, by: { name: p.note.by, org: p.note.org }, checkedOn: p.note.checkedOn } : null,
      replies: kids.slice(0, 3).map((k) => talkView(k, loc, false)), replyCount: kids.length,
    };
  };
  const mythAnswer = (mythId: string, loc: Locale): MythAnswer | null => {
    const m = talkCatalog.myths.find((x) => x.id === mythId);
    const g = mythAnswers.get(mythId);
    if (!m || !g) return null;
    return { guess: g, verdict: m.verdict, note: pick3(m.note, loc), by: { name: m.by, org: m.org }, checkedOn: m.checkedOn, result: mythGuess(m.verdict, g) };
  };
  const votedToday = () => (qnaVotes.day === today() ? qnaVotes.count : 0);
  const startedDay = () => chatsStarted.day;
  const mutualWith = (gid: string) => growers.get(gid)?.follow === 'following' && sampleFollowers.some((f) => f.id === gid);
  /** Console-written text (polls, ideas, inbox lines) in the person's language, as the server sends it (PRD 14.4). */
  const say = (text: string) => localizeServerMessage(text, options.locale ?? 'en');
  function pollView(p: PollSeed): Poll {
    const show = resultsVisible(p, options.now());
    const total = p.options.reduce((a, o) => a + o.votes, 0);
    return {
      id: p.id, kind: p.kind, audience: p.audience, question: say(p.question), myVote: p.myVote, closesAt: p.closesAt, notifyMe: p.notifyMe,
      options: p.options.map((o) => ({ id: o.id, label: say(o.label), votes: show ? o.votes : null })),
      totalVotes: show ? total : null,
      threshold: p.threshold && p.city ? (() => {
        const now = thresholdProgress({ wanting: p.city.wanting, activeInCity: p.city.active, notifyCount: p.city.notify }, p.threshold);
        return { city: p.city.name, goalPct: p.threshold.cityPct, goalNotify: p.threshold.notify, nowPct: now.cityPct, nowNotify: now.notify, met: now.met };
      })() : null,
    };
  }
  const ALWAYS = { whileSuspended: true } as const;
  /**
   * The Hall of Fame (PRD 10.3): the top 10 of each of the last 3 closed months. In this sample you are 2nd among
   * growers last month (growers only) and 3rd among watchers the month before, so certificates can be tried.
   */
  function hallMonths(who: 'grower' | 'watcher'): HallMonth[] {
    return pastMonths(options.now(), 3).map((month, i) => {
      const players = sampleBoardPlayers(options.now(), 77 + i).filter((p) => p.city === me.city || !CITY_STATE[me.city]);
      const ranked = who === 'grower'
        ? rankBoard(players.map((p) => ({ userId: p.id, harvests: p.grower.harvests + 1, validCheckInDays: 20 + (p.grower.days % 11), completedPlantTypes: p.grower.types, trustAverage: p.grower.trust, longestStreak: p.grower.streak, lastCheckInAt: p.grower.lastAt })))
        : rankWatchers(players.map((p) => ({ userId: p.id, streakDays: 10 + p.watcher.streakDays, distinctGrowers: p.watcher.growers, lastCheerAt: p.watcher.lastAt })));
      const byId = new Map(players.map((p) => [p.id, p]));
      const rows: BoardRow[] = ranked.filter((r) => r.rank <= HALL_SIZE).slice(0, HALL_SIZE).map((r) => {
        const p = byId.get(r.userId)!;
        return { rank: r.rank, userId: r.userId, nickname: p.nickname, city: p.city, score: r.score, prevRank: null, isMe: false, canOpen: growers.has(r.userId), harvests: p.grower.harvests + 1, streak: who === 'grower' ? p.grower.streak : 10 + p.watcher.streakDays };
      });
      const place = who === 'grower' ? (i === 0 && me.role === 'grower' ? 2 : 0) : i === 1 ? 3 : 0;
      if (!place || me.browseOnly || rows.length < place) return { month, rows };
      const above = rows[place - 2];
      const at = rows[place - 1]!;
      const score = above ? Math.max(at.score + 1, Math.floor((above.score + at.score) / 2)) : at.score + 12;
      const mine: BoardRow = { rank: place, userId: me.id, nickname: me.nickname, city: me.city, score, prevRank: null, isMe: true, canOpen: false, harvests: who === 'grower' ? 3 : 0, streak: who === 'grower' ? 28 : 26 };
      const after = rows.slice(place - 1).map((r) => ({ ...r, rank: r.rank + 1 }));
      return { month, rows: [...rows.slice(0, place - 1), mine, ...after].filter((r) => r.rank <= HALL_SIZE).slice(0, HALL_SIZE) };
    });
  }
  /** Yours, from the same Hall of Fame: one per top-3 place, newest first. */
  function myCertificates(): Certificate[] {
    const out: Certificate[] = [];
    for (const who of ['grower', 'watcher'] as const) {
      for (const m of hallMonths(who)) {
        const r = m.rows.find((x) => x.isMe);
        if (!r || !certificateEligible(r.rank)) continue;
        out.push({
          id: certificateNumber({ month: m.month, who, rank: r.rank, userId: me.id }),
          month: m.month, who, rank: r.rank, nickname: r.nickname, city: r.city, score: r.score,
          harvests: who === 'grower' ? r.harvests : null, streak: r.streak, issuedOn: certificateIssuedOn(m.month),
        });
      }
    }
    return out.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : a.who === 'grower' ? -1 : 1));
  }

  async function run<T>(make: () => Result<T> | T, empty?: T, opts?: { whileSuspended?: boolean; config?: boolean }): Promise<Result<T>> {
    // Each call keeps the scenario and clock it started with: another call may change them while this one waits.
    const s = options.scenario;
    const now = options.now;
    await sleep(s === 'slow' ? Math.max(options.latencyMs, 2500) : options.latencyMs);
    const loc = options.locale ?? 'en';
    const say = (e: ServiceError): ServiceError => ({ ...e, message: localizeServerMessage(e.message, loc) });
    if (s === 'error' || s === 'offline' || (s === 'suspended' && !opts?.whileSuspended) || (s === 'maintenance' && !opts?.config)) return { ok: false, error: say(ERR[s]) };
    if (s === 'empty' && empty !== undefined) return { ok: true, data: clone(empty) };
    const laterNow = options.now;
    options.now = now;
    let out: Result<T> | T;
    try {
      out = make();
    } finally {
      options.now = laterNow;
    }
    if (out && typeof out === 'object' && 'ok' in out && typeof (out as { ok: unknown }).ok === 'boolean') {
      const r = out as Result<T>;
      return r.ok ? { ok: true, data: clone(r.data) } : { ok: false, error: say(r.error) };
    }
    return { ok: true, data: clone(out as T) };
  }

  /** Same key, same answer: a retried write never counts twice (PRD 17.8). */
  function once<T>(key: string, make: () => Result<T>): Result<T> {
    if (keys.has(key)) return keys.get(key) as Result<T>;
    const r = make();
    if (r.ok) keys.set(key, r);
    return r;
  }

  const grant = (amount: number, reason: LedgerEntry['reason'], ref: string, meta?: LedgerEntry['meta'], note?: string) => {
    if (ledger.some((l) => l.ref === ref)) return;
    ledger.unshift({ id: id('l'), at: options.now().toISOString(), amount, reason, ref, ...(meta ? { meta } : {}), ...(note ? { note } : {}) });
    me.credits += amount;
  };
  // The level the server keeps (ladder.ts): XP floor and gate both reached, never below the highest reached, and each
  // new level's credits paid once (key level:<n>). The sample account starts at its level with nothing owed.
  const ladderStats = () => ({
    xp: me.xp, harvests: me.harvests, longestStreak: me.streak.longest,
    plantTypes: new Set([...grows.values()].filter((x) => x.status === 'harvested').map((x) => x.plantId)).size,
  });
  let levelKept = levelState(ladderStats()).n;
  const settleLevel = (): LevelUp[] => {
    const view = levelState({ ...ladderStats(), floor: levelKept });
    const reached = levelsReached(levelKept, view);
    for (const r of reached) if (r.rewards.credits > 0) grant(r.rewards.credits, 'level_up', `level:${r.n}`, undefined, `Level ${r.n}`);
    levelKept = Math.max(levelKept, view.n);
    me.level = view;
    return reached.map((r) => ({ n: r.n, chapter: r.chapter, chapterStart: r.chapterStart, credits: r.rewards.credits, slots: r.rewards.slots, tiers: r.rewards.tiers }));
  };
  const earn = (badgeId: string) => {
    if (!badgeEarned.has(badgeId)) badgeEarned.set(badgeId, options.now().toISOString());
    if (!me.badges.includes(badgeId)) me.badges.push(badgeId);
  };
  /** What badges are measured against (PRD 6.4); every value only grows. */
  const badgeStats = (): BadgeStats => {
    const times = cheers.map((c) => c.at);
    return {
      growerStreakBest: me.streak.longest,
      watcherStreakBest: me.watcherStreak.longest,
      sprouts: [...sprouted].filter((gid) => grows.has(gid)).length,
      harvests: me.harvests,
      failedLogged: [...grows.values()].filter((g) => g.status === 'failed').length,
      weekCheers: badgeSeed.weekCheers + cheersInWeek(times, options.now()),
      sunriseCheers: badgeSeed.sunriseCheers + sunriseCheers(times),
      harvestsWatched: badgeSeed.harvestsWatched + reveals.filter((r) => r.outcome === 'harvested' && growers.get(r.growerId)?.follow === 'following').length,
    };
  };
  /** Your month on the boards: check-in days from your snaps this month, harvests, trust; cheers. */
  const myMonth = (now: Date): { grower: MonthStats; watcher: WatcherMonth } => {
    const start = monthStartKey(now);
    const days = new Set<string>();
    for (const rec of history.values()) for (const [d, r] of Object.entries(rec)) if (d >= start && (r.outcome === 'pass' || r.outcome === 'soft_pass')) days.add(d);
    const types = [...grows.values()].filter((g) => g.status === 'harvested').map((g) => g.plantId);
    const cheered = new Set(cheers.filter((c) => !c.removed && istDayKey(c.at) >= start).map((c) => c.growerId));
    const lastCheck = lastCheckInDay ? new Date(`${lastCheckInDay}T03:00:00.000Z`) : null;
    return {
      grower: { userId: me.id, harvests: me.harvests, validCheckInDays: Math.min(31, boardSeed.days + days.size), completedPlantTypes: types, trustAverage: boardSeed.trust, longestStreak: me.streak.longest, lastCheckInAt: lastCheck },
      watcher: {
        userId: me.id, streakDays: boardSeed.wDays + watcherDays.size, distinctGrowers: boardSeed.wGrowers + cheered.size,
        lastCheerAt: cheers.at(-1)?.at ?? null,
      },
    };
  };
  /** Records any badge whose goal is now reached; the server does the same after each counted action. */
  const syncBadges = () => {
    for (const b of newlyEarned(badgeStats(), new Set(badgeEarned.keys()))) earn(b);
  };
  const status = (): AppStatus => {
    const on = options.scenario === 'maintenance';
    // A window ends on the next quarter hour at least 30 minutes away.
    const end = new Date(Math.ceil((options.now().getTime() + 30 * 60_000) / (15 * 60_000)) * 15 * 60_000);
    return { minVersion: versions.min, latestVersion: versions.latest, maintenance: { on, until: on ? end.toISOString() : null }, weatherPauses: weatherPause ? [{ ...weatherPause }] : [] };
  };
  const pausedByWeather = () => (me.browseOnly ? null : activeWeatherPause(status(), me.city, today()));
  /** Days of the preview's weather pause (protected for the streak). */
  const weatherDays = (): string[] => (weatherPause ? dayRange(weatherPause.from, weatherPause.to) : []);
  /** Re-derives Day N and the snap state from server time (PRD 5.2, 16.4); harvested and failed plants are left as they are. */
  const refresh = (g: GrowDetail): GrowDetail => {
    if (g.status === 'harvested' || g.status === 'failed') return g;
    const st = growState({
      plantId: g.plantId, startedOn: g.startedOn, joinedOn: g.joinedOn, lastSnapOn: g.lastSnapOn, pausedDays, now: options.now(),
      streakSafeToday: lastCheckInDay === today() || !!pausedByWeather(), streak: me.streak.current,
    });
    g.day = st.day;
    g.totalDays = Math.max(g.totalDays, st.day);
    g.status = st.status;
    g.harvestReady = st.harvestReady;
    g.optionalToday = st.optionalToday;
    g.missedDays = st.missedDays;
    g.needsHelp = st.needsHelp;
    g.pausedUntil = st.pausedUntil;
    const started = startedAt.get(g.id);
    const swap = started ? canChangePlant({ status: g.status, startedAt: new Date(started), changed: swapped.has(g.id) }, options.now()) : null;
    g.changeableUntil = swap?.ok ? swap.until.toISOString() : null;
    const done = careDone.get(g.id);
    g.careToday = careToday(g.plantId, g.day).map((c) => ({ ...c, done: !!done && done.day === today() && done.tasks.has(c.task) }));
    g.days = timeline({ startedOn: g.startedOn, joinedOn: g.joinedOn, totalDays: g.totalDays, today: today(), snaps: history.get(g.id) ?? {}, pausedDays });
    return g;
  };
  /** The marketplace poll when its My Garden card is due (PRD 7.6), else null. */
  const pollDue = (): PollSeed | null => {
    const p = polls.find((x) => x.kind === 'marketplace');
    if (!p) return null;
    const maxDay = Math.max(0, ...[...grows.values()].map((g) => g.day));
    const due = marketPromptDue({ maxDay: forcePrompt ? Math.max(maxDay, 5) : maxDay, harvests: me.harvests, voted: !!p.myVote, lastShownOn: pollPromptShown.get(p.id) ?? null, today: today(), open: pollOpen(p, options.now()) });
    return due ? p : null;
  };
  /** Finished grows as My insights reads them: days, feeding, amount and how hot the grow's days were. */
  const finishedGrows = (): FinishedGrow[] => [...grows.values()]
    .filter((g) => g.status === 'harvested' || g.status === 'failed')
    .map((g) => ({
      growId: g.id, plantId: g.plantId, outcome: g.status as FinishedGrow['outcome'], days: g.day, endedOn: endedOn.get(g.id) ?? today(),
      fertiliser: g.feeding.choice ?? 'later', amount: harvests.get(g.id)?.amount ?? null,
      // The care-rule weather would say this; December in the pilot cities is mild.
      hotShare: Number((endedOn.get(g.id) ?? today()).slice(5, 7)) >= 3 && Number((endedOn.get(g.id) ?? today()).slice(5, 7)) <= 5 ? 0.7 : 0.1,
    }));
  /** Your rank this month on your city's grower board, as the board computes it; null when you are not on it. */
  const cityRank = (): { rank: number; total: number } | null => {
    if (me.browseOnly || me.privacy === 'private' || !settings.publicBoards) return null;
    const players = boardPlayers.filter((p) => p.city === me.city && !growers.get(p.id)?.blocked);
    const rows: MonthStats[] = players.map((p) => ({ userId: p.id, harvests: p.grower.harvests, validCheckInDays: p.grower.days, completedPlantTypes: p.grower.types, trustAverage: p.grower.trust, longestStreak: p.grower.streak, lastCheckInAt: p.grower.lastAt }));
    rows.push(myMonth(options.now()).grower);
    const r = rankBoard(rows).find((x) => x.userId === me.id);
    return r ? { rank: r.rank, total: rows.length } : null;
  };
  /** Today's line for one of your plants (the template, with the streak). */
  const voiceFor = (g: GrowDetail, stage: Stage): string | null => {
    return plantVoice({ locale: me.locale, stage, day: g.day, seed: g.id, streak: me.streak.current });
  };
  /** Cheers today and the watcher-streak target, which scales down on a quiet day (PRD 16.6). */
  const cheerState = (): CheerState => {
    const now = options.now();
    const mine = cheers.filter((c) => istDayKey(c.at) === today());
    const available = new Set(feed.filter((x) => x.growerId !== me.id && !growers.get(x.growerId)?.blocked && !growers.get(x.growerId)?.muted).map((x) => x.growerId)).size;
    return {
      today: mine.filter((c) => !c.removed).map((c) => ({ growId: c.growId, growerId: c.growerId, reaction: c.reaction })),
      // A cheer taken back leaves today's progress, but still uses one of the day's cheers (the cap below).
      progress: watcherProgress(cheers.filter((c) => !c.removed), now, available),
      remaining: Math.max(0, LIMITS.cheersPerDay - mine.length),
      watcherStreak: { ...me.watcherStreak },
    };
  };
  const active = () => [...grows.values()].filter((g) => g.status !== 'harvested' && g.status !== 'failed').map(refresh);
  const asGrow = (g: GrowDetail): Grow => ({
    id: g.id, plantId: g.plantId, startedOn: g.startedOn, day: g.day, totalDays: g.totalDays, status: g.status, fertiliser: g.fertiliser,
    nextTask: localizeServerMessage(g.nextTask, options.locale ?? 'en'), photoUrl: g.photoUrl, joinedOn: g.joinedOn, lastSnapOn: g.lastSnapOn, harvestReady: g.harvestReady,
    optionalToday: g.optionalToday, missedDays: g.missedDays, needsHelp: g.needsHelp, pausedUntil: g.pausedUntil,
  });
  const unlocks = () => ({ xp: me.xp, harvests: me.harvests, permanent: me.permanentUnlocks });

  const pauseState = (): PauseState => ({
    days: pausedDays.filter((d) => d >= today()).sort(),
    available: canPause(active()),
  });
  /** Days that neither count nor break the streak: pauses, weather pauses and repaired days. */
  const protectedSet = () => new Set([...pausedDays, ...weatherDays(), ...(streakEng.repairedDays ?? [])]);
  /** Remember what a settled miss did: an ended run for the podium, and the break a repair could undo. */
  const noteEvents = (events: readonly StreakEvent[]) => {
    for (const e of events) {
      if (e.type !== 'reset') continue;
      runs = keepRun(runs, e.lost, e.day);
      lastBreak = { lost: e.lost, missedDay: e.day, at: istStartOfDay(addDays(e.day, 1)).toISOString() };
      openRepair = null;
    }
  };
  /**
   * Bring the streak up to now, as the server's 00:05 IST job does: this month's free Freeze arrives if none is held,
   * then every day up to yesterday is judged (a Freeze covers a miss, else the streak ends). Idempotent.
   */
  const settleStreak = () => {
    const judge = (through: string) => {
      if (!streakEng.lastCheckInDay) return;
      const r = evaluateThrough({ ...streakEng, freezes: me.streak.freezes }, through, { allowedGap: 1, protectedDays: protectedSet() });
      streakEng = r.state;
      noteEvents(r.events);
      unseenEvents.push(...r.events);
      me.streak.current = streakEng.current;
      me.streak.longest = streakEng.longest;
      me.streak.freezes = streakEng.freezes;
    };
    // Days of an earlier month are judged with that month's Freeze, before this month's arrives.
    const yesterday = addDays(today(), -1);
    const lastMonthEnd = addDays(`${today().slice(0, 7)}-01`, -1);
    if (grantedMonth !== null && grantedMonth < today().slice(0, 7)) judge(lastMonthEnd < yesterday ? lastMonthEnd : yesterday);
    const m = monthlyFreeze({ freezes: me.streak.freezes, grantedMonth }, today());
    grantedMonth = m.grantedMonth;
    me.streak.freezes = m.freezes;
    streakEng = { ...streakEng, freezes: m.freezes };
    judge(yesterday);
  };
  const repairNow = () => repairCheck({ lastBreak, lastRepairOn, checkedDays: new Set(streakDone), protectedDays: protectedSet() }, options.now());
  const repairState = (): RepairState => {
    const c = repairNow();
    const open = openRepair ? repairs.get(openRepair) : undefined;
    if (c.ok) {
      const live = open && !open.done && open.breakAt === lastBreak?.at ? open : undefined;
      return { status: 'available', lost: c.lost, missedDay: c.missedDay, until: c.until, nextOn: null, needed: REPAIR_ADS, watched: live ? Math.min(REPAIR_ADS, live.watched.size) : 0, sessionId: live ? openRepair : null };
    }
    if (c.reason === 'weekly' && lastBreak) return { status: 'weekly', lost: lastBreak.lost, missedDay: lastBreak.missedDay, until: null, nextOn: c.nextOn ?? null, needed: REPAIR_ADS, watched: 0, sessionId: null };
    return { status: 'none', lost: 0, missedDay: null, until: null, nextOn: null, needed: REPAIR_ADS, watched: 0, sessionId: null };
  };
  const streakInfo = (): StreakInfo => {
    settleStreak();
    return {
      streak: { ...me.streak }, credits: me.credits, freezeCap: FREEZE_CAP, nextFreezeOn: nextFreezeOn(today()),
      frozenDays: [...streakEng.frozenDays].reverse().slice(0, 5), pause: pauseState(),
      runs: runs.map((r) => ({ ...r })),
      log: streakLog(),
      repair: repairState(),
    };
  };
  /**
   * The calendar's day log: the current streak's snaps, the days of the streaks that ended (each ran up to the day
   * before it ended), Freezes and pauses, within the last STREAK_LOG_DAYS days.
   */
  const streakLog = (): StreakLog => {
    const floor = addDays(today(), -(STREAK_LOG_DAYS - 1));
    const done = new Set(streakDone);
    for (const r of runs) for (let k = 1; k <= r.days; k++) done.add(addDays(r.endedOn, -k));
    const keep = (ds: Iterable<string>) => [...new Set(ds)].filter((d) => d >= floor && d <= today()).sort();
    const doneDays = keep(done);
    return { done: doneDays, frozen: keep(streakEng.frozenDays), repaired: keep(streakEng.repairedDays ?? []), paused: keep([...pausedDays, ...weatherDays()]), since: doneDays[0] ?? null };
  };

  /** Preview only: move a plant to Day `day`, keeping today's snap and filling the days before as counted. */
  const devSetDay = (growId: string, day: number) => {
    const g = grows.get(growId);
    if (!g || g.status === 'harvested' || g.status === 'failed' || day < 1) return;
    const startedOn = addDays(today(), -(day - 1));
    const old = history.get(g.id) ?? {};
    const rec: Record<string, SnapRecord> = {};
    for (let d = 1; d <= day; d++) {
      const date = addDays(startedOn, d - 1);
      const kept = old[date];
      if (kept) rec[date] = kept;
      else if (date !== today()) {
        const stage = expectedStage(g.plantId, d);
        rec[date] = { outcome: 'pass', photoUrl: null, caption: dailyVoice('en', stage, d, g.id), stage };
      }
    }
    history.set(g.id, rec);
    g.startedOn = startedOn;
    g.joinedOn = startedOn;
    if (g.lastSnapOn !== today()) g.lastSnapOn = addDays(today(), -1);
    g.totalDays = Math.max(getPlant(g.plantId).cycle.max, day);
    refresh(g);
  };

  return {
    options,
    reset,
    devSetDay,
    /** Preview only: stands in for Google Play's real-time notifications (PRD 22.8.5). */

    // ── Sign-in and onboarding ─────────────────────────────────────────────
    requestOtp: (phone) => run<OtpRequest>(() => {
      const e164 = normalizeIndianMobile(phone);
      if (!e164) return fail('validation', 'Enter a 10-digit Indian mobile number.', 'phone_invalid');
      const prev = [...otps.values()].filter((o) => o.phone === e164).pop();
      const wait = prev ? OTP.resendSec - Math.floor((options.now().getTime() - prev.at) / 1000) : 0;
      if (wait > 0) return fail('rate_limited', `You can ask for a new code in ${wait} s.`, 'resend_wait');
      const requestId = id('otp');
      otps.set(requestId, { phone: e164, at: options.now().getTime(), tries: 0 });
      return { ok: true, data: { requestId, maskedPhone: maskPhone(e164), resendInSec: OTP.resendSec, expiresInSec: OTP.expirySec } };
    }),

    /** Sample codes: 123456 signs in, 000000 is expired; anything else is wrong. */
    verifyOtp: (requestId, code) => run<Session>(() => {
      const req = otps.get(requestId);
      if (!req) return fail('not_found', 'This code has expired. Ask for a new one.', 'otp_expired');
      if (!isOtpCode(code)) return fail('validation', 'Enter the 6-digit code.', 'otp_format');
      if (req.tries >= OTP.maxAttempts) return fail('rate_limited', 'Too many tries. Ask for a new code.', 'otp_locked');
      if (code === '000000' || options.now().getTime() - req.at > OTP.expirySec * 1000) return fail('validation', 'This code has expired. Ask for a new one.', 'otp_expired');
      if (code !== '123456') {
        req.tries += 1;
        const left = OTP.maxAttempts - req.tries;
        return fail('validation', left > 0 ? `That code is not right. ${left} tries left.` : 'Too many tries. Ask for a new code.', left > 0 ? 'otp_wrong' : 'otp_locked');
      }
      otps.delete(requestId);
      // The code proves the number: it is the account's confirmed phone from now on.
      me.contact = { ...me.contact, phone: req.phone, phoneVerified: true };
      // Signing in during the grace days restores an account that was set to be deleted (PRD 16.1).
      if (deletion && deletion.status === 'pending' && deletion.kind === 'delete') {
        deletion.status = 'cancelled';
        return { ok: true, data: { userId: me.id, isNew: false, restored: true } };
      }
      return { ok: true, data: { userId: me.id, isNew: true } };
    }),

    setArea: (input) => run<AreaResult>(() => {
      if (input.kind === 'skip') { me.browseOnly = true; return { ok: true, data: { city: null, browseOnly: true } }; }
      if (input.kind === 'gps' || input.kind === 'city') {
        const city = input.city.trim();
        if (!city || city.length > 40) return fail('validation', 'Pick your city.', 'city_invalid');
        me.browseOnly = false;
        me.city = city;
        return { ok: true, data: { city, browseOnly: false } };
      }
      const hub = cityForPincode(input.pincode);
      if (!hub) return fail('validation', 'Enter a 6-digit pincode.', 'pincode_invalid');
      me.browseOnly = false;
      me.city = hub.city;
      return { ok: true, data: { city: hub.city, browseOnly: false } };
    }),

    completeOnboarding: (input) => run<Me>(() => {
      const age = checkAge(input.dob, today());
      if (!age.ok) return fail('forbidden', 'Nel is for people 18 and over.', `age_${age.reason}`);
      const nick = checkNickname(input.nickname);
      if (!nick.ok) return fail('validation', 'Pick a nickname of 3 to 20 letters or numbers.', `nickname_${nick.reason}`);
      if (!checkReminderTime(input.reminderTime).ok) return fail('validation', 'Pick a time between 6 am and 10 pm.', 'reminder_time');
      if (input.role === 'grower' && !input.consents.camera) return fail('validation', 'Growing needs the camera. You can watch without it.', 'camera_needed');
      if (input.mascot !== undefined && !isMascot(input.mascot)) return fail('validation', 'Pick one of the characters.', 'mascot');
      let intro: IntroStory | null = null;
      const cards = { who: input.intro?.who?.trim() || undefined, why: input.intro?.why?.trim() || undefined, what: input.intro?.what?.trim() || undefined };
      if (cards.who || cards.why || cards.what) {
        const story: IntroStory = { kind: 'cards', featured: false, cards };
        const ok = checkIntro(story);
        if (!ok.ok) return fail('validation', 'Your intro cannot hold numbers, links or handles.', `intro_${ok.reason}`);
        intro = story;
      }
      me.nickname = nick.value;
      me.locale = input.locale;
      me.role = input.role;
      if (input.mascot) me.mascot = input.mascot;
      me.intro = intro;
      settings.locale = input.locale;
      settings.reminderTime = input.reminderTime;
      consents = { ...input.consents, version: CONSENT_VERSION, at: options.now().toISOString() };
      // A new account starts with an empty garden; the plants picked in first launch are started next.
      // Only the first call clears it, so a retried finish never wipes plants already started.
      if (!onboarded) {
        grows.clear();
        me.xp = 0; me.harvests = 0; me.credits = 0; me.badges = [];
        badgeEarned.clear();
        badgeSeed = { weekCheers: 0, sunriseCheers: 0, harvestsWatched: 0 };
        boardSeed = { days: 0, trust: 80, wDays: 0, wGrowers: 0 };
        boardGroups = { society: null, college: null };
        me.joinedOn = today();
        me.streak = { current: 0, longest: 0, freezes: 0 };
        streakEng = newStreak(0);
        streakDone = new Set();
        // A new account gets this month's Freeze even if the sample account was already settled this month (the
        // app may ask for the account before sign-up ends), and carries no break or repair from it.
        grantedMonth = null; lastBreak = null; lastRepairOn = null; unseenEvents = [];
        snapDays = new Set(); pastSteps = false;
        runs = [];
        me.watcherStreak = { current: 0, longest: 0, freezes: 0 };
        me.followers = 0;
        me.following = 0;
        myFollowers.clear();
        for (const g of growers.values()) g.follow = 'none';
        onboarded = true;
      }
      return { ok: true, data: me };
    }),

    getConsents: () => run(() => consents),
    setConsents: (c) => run<Consents>(() => {
      consents = { ...c, version: CONSENT_VERSION, at: options.now().toISOString() };
      return { ok: true, data: consents };
    }),

    // ── Me, settings, privacy ──────────────────────────────────────────────
    // ── Your profile: the mascot, and confirming a number or an email (S46) ──
    setMascot: (mascot) => run<Me>(() => {
      if (!isMascot(mascot)) return fail('validation', 'Pick one of the three.', 'mascot_invalid');
      me.mascot = mascot;
      return me;
    }),

    saveIntro: (input) => run<Me>(() => {
      const src = input && typeof input === 'object' ? input : {};
      const cards: Partial<Record<(typeof INTRO_CARDS)[number], string>> = {};
      for (const k of INTRO_CARDS) {
        const v = cleanIntroText((src as Record<string, unknown>)[k]);
        if (v) cards[k] = v;
      }
      if (!Object.keys(cards).length) { me.intro = null; return me; }
      const story: IntroStory = { kind: 'cards', featured: me.intro?.featured ?? false, cards };
      const ok = checkIntro(story);
      if (!ok.ok) return fail('validation', ok.reason === 'too_long' ? 'Keep each answer to 140 characters.' : 'Your intro cannot hold numbers, links or handles.', `intro_${ok.reason}${ok.card ? `:${ok.card}` : ''}`);
      me.intro = story;
      return me;
    }),

    updateProfile: (patch) => run<Me>(() => {
      let nickname = me.nickname;
      let city = me.city;
      if (patch.nickname !== undefined) {
        const nick = checkNickname(patch.nickname);
        if (!nick.ok) return fail('validation', 'Pick a nickname of 3 to 20 letters or numbers.', `nickname_${nick.reason}`);
        nickname = nick.value;
      }
      if (patch.city !== undefined) {
        if (!HUBS.some((h) => h.city === patch.city)) return fail('validation', 'Pick your city.', 'city_invalid');
        city = patch.city;
      }
      me.nickname = nickname;
      me.city = city;
      return me;
    }),

    /** Sample: 123456 confirms, 000000 is expired; taken@nel.in and +91 99999 99999 belong to someone else. */
    requestContactCode: (kind, value) => run<ContactCodeRequest>(() => {
      const v = normalizeContact(kind, value);
      if (!v) return fail('validation', kind === 'phone' ? 'Enter a 10-digit Indian mobile number.' : 'Enter an email address like name@example.com.', kind === 'phone' ? 'phone_invalid' : 'email_invalid');
      if ((kind === 'phone' && me.contact.phoneVerified && me.contact.phone === v) || (kind === 'email' && me.contact.emailVerified && me.contact.email === v)) {
        return fail('validation', 'This one is already confirmed.', 'already_verified');
      }
      if (v === 'taken@nel.in' || v === '+919999999999') return fail('validation', 'This is already used by another account.', 'contact_taken');
      const day = today();
      if (contactSends.day !== day) contactSends = { day, count: 0 };
      if (contactSends.count >= VERIFY.perDay) return fail('rate_limited', 'Too many codes today. Try again tomorrow.', 'code_daily_cap');
      const prev = [...contactCodes.values()].filter((c) => c.kind === kind).pop();
      const wait = prev ? VERIFY.resendSec - Math.floor((options.now().getTime() - prev.at) / 1000) : 0;
      if (wait > 0) return fail('rate_limited', `You can ask for a new code in ${wait} s.`, 'resend_wait');
      for (const [k, c] of contactCodes) if (c.kind === kind) contactCodes.delete(k);   // one live code per kind
      const requestId = id('vc');
      contactCodes.set(requestId, { kind, value: v, at: options.now().getTime(), tries: 0 });
      contactSends.count += 1;
      return { ok: true, data: { requestId, kind, masked: maskContact(kind, v), resendInSec: VERIFY.resendSec, expiresInSec: VERIFY.expirySec } };
    }),

    confirmContactCode: (requestId, code) => run<Me>(() => {
      const req = contactCodes.get(requestId);
      if (!req) return fail('not_found', 'This code has expired. Ask for a new one.', 'otp_expired');
      if (!isOtpCode(code)) return fail('validation', 'Enter the 6-digit code.', 'otp_format');
      if (req.tries >= VERIFY.maxAttempts) return fail('rate_limited', 'Too many tries. Ask for a new code.', 'otp_locked');
      if (code === '000000' || options.now().getTime() - req.at > VERIFY.expirySec * 1000) return fail('validation', 'This code has expired. Ask for a new one.', 'otp_expired');
      if (code !== '123456') {
        req.tries += 1;
        const left = VERIFY.maxAttempts - req.tries;
        return fail('validation', left > 0 ? `That code is not right. ${left} tries left.` : 'Too many tries. Ask for a new code.', left > 0 ? 'otp_wrong' : 'otp_locked');
      }
      contactCodes.delete(requestId);
      me.contact = req.kind === 'phone'
        ? { ...me.contact, phone: req.value, phoneVerified: true }
        : { ...me.contact, email: req.value, emailVerified: true };
      return me;
    }),

    getMe: () => run(() => {
      settleStreak(); // the streak as of now: this month's Freeze, and any day missed since
      syncBadges();
      me.plantsGrown = grows.size;
      // The counts on Profile are the lists' own lengths, so the row and the page always agree.
      me.following = [...growers.values()].filter((g) => g.follow === 'following' && !g.blocked).length;
      me.followers = [...myFollowers.keys()].filter((id) => !growers.get(id)?.blocked).length;
      me.lastHarvestOn = [...grows.values()].filter((g) => g.status === 'harvested').map((g) => endedOn.get(g.id) ?? '').filter(Boolean).sort().at(-1) ?? null;
      settleLevel();
      me.steps = stepsNow();
      return me;
    }),
    getSettings: () => run(() => settings),
    updateSettings: (patch) => run<Settings>(() => {
      const quiet = patch.quietHours ?? settings.quietHours;
      const time = patch.reminderTime ?? settings.reminderTime;
      if (!checkReminderTime(time, quiet).ok) return fail('validation', 'Pick a reminder time outside your quiet hours.', 'reminder_time');
      if (!digestTimeOk(patch.digestTime ?? settings.digestTime, quiet)) return fail('validation', 'Pick a digest time outside your quiet hours.', 'digest_time');
      const retimed = (patch.reminderTime !== undefined && patch.reminderTime !== settings.reminderTime) || (patch.digestTime !== undefined && patch.digestTime !== settings.digestTime);
      settings = { ...settings, ...patch, timesChangedOn: retimed ? today() : settings.timesChangedOn ?? null, notify: { ...settings.notify, ...(patch.notify ?? {}) } };
      if (patch.partnerSuggestions !== undefined) me.partnerSuggestions = patch.partnerSuggestions;
      if (patch.locale) me.locale = patch.locale;
      return { ok: true, data: settings };
    }),
    setPrivacy: (mode) => run(() => { me.privacy = mode; return me; }),
    setPartnerSuggestions: (on) => run(() => { me.partnerSuggestions = on; settings.partnerSuggestions = on; return me; }),
    requestData: (kind) => run<DataRequest>(() => {
      const r: DataRequest = { id: id('dr'), kind, status: 'pending', dueOn: addDays(today(), kind === 'delete' ? 7 : 3) };
      if (kind === 'delete') deletion = r; // 7-day grace to cancel (PRD 16.1)
      return { ok: true, data: r };
    }),
    deleteAccount: (reason, comment) => run<DataRequest>(() => {
      if (deletion && deletion.status === 'pending') return { ok: true, data: deletion };
      deletion = { id: id('dr'), kind: 'delete', status: 'pending', dueOn: eraseOn(today()) };
      leaveReasons.push({ reason, comment: comment.trim().slice(0, 500), at: options.now().toISOString() });
      return { ok: true, data: deletion };
    }, undefined, ALWAYS),
    signOut: () => run<{ ok: true }>(() => ({ ok: true, data: { ok: true } }), undefined, ALWAYS),
    sendFeedback: (input, context) => run(() => {
      const check = checkFeedback(input);
      if (!check.ok) return fail('validation', check.reason === 'too_long' ? 'Keep it under 1,000 characters.' : 'Pick what it is about.', check.reason);
      const day = today();
      if (feedbackInbox.filter((f) => istDayKey(new Date(f.at)) === day && f.context.userId === context.userId).length >= FEEDBACK_PER_DAY) {
        return fail('rate_limited', 'Thank you for all your notes today. Send more tomorrow.', 'feedback_daily');
      }
      const shot = keepScreenshot(input.kind, input.screenshot);
      // The image itself uploads with the live app; the preview keeps only its size.
      const item = { ...input, comment: check.comment, screenshot: shot ? { uri: '', width: shot.width, height: shot.height } : null, id: id('fb'), at: options.now().toISOString(), context, status: 'new' as const };
      feedbackInbox.push(item);
      return { ok: true, data: { id: item.id, at: item.at, status: item.status } };
    }, undefined, ALWAYS),
    devFeedbackInbox: () => feedbackInbox.map((f) => ({ ...f })),
    /** Preview only: a correction (a fraud reversal) or putting it back, to see a negative balance. */
    devAdjustCredits: (amount, note) => {
      ledger.unshift({ id: id('l'), at: options.now().toISOString(), amount, reason: amount < 0 ? 'fraud_reversal' : 'admin_adjustment', ref: `dev:${id('adj')}`, note });
      me.credits = ledgerBalance(ledger);
    },
    getSnapTargets: (growId, takenOnIn) => run<SnapTargets>(() => {
      const g = grows.get(growId);
      if (!g) return fail('not_found', 'This plant is not in your garden.');
      const rec = history.get(growId) ?? {};
      const takenOn = takenOnIn ?? today();
      const r = rec[takenOn];
      // The sample garden has no stored day for a fresh session: today's counted snap stands in for it.
      const counted = r ? r.outcome === 'pass' || r.outcome === 'soft_pass' : takenOn === today() && g.status === 'done_today';
      if (!counted) return fail('validation', 'Only counted snaps can be sent.', 'not_counted');
      if (!snapSendable(takenOn, today())) return fail('validation', 'Snaps can be sent for 7 days.', 'too_old');
      const blocked = (id: string) => !!growers.get(id)?.blocked;
      const sentToday = sentSnaps.filter((x) => istDayKey(new Date(x.sentAt)) === today()).length;
      const people: SnapTarget[] = sampleFollowers.filter((f) => !blocked(f.id)).map((f) => {
        const mine = sentSnaps.filter((x) => x.to === f.id);
        return {
          id: f.id, nickname: f.nickname, city: f.city, role: f.role,
          lastSentAt: mine.length ? mine.map((x) => x.sentAt).sort().at(-1)! : null,
          sent: mine.some((x) => x.growId === growId && x.takenOn === takenOn),
        };
      });
      return {
        ok: true,
        data: {
          snap: { growId, plantId: g.plantId, day: Math.max(1, daysBetween(g.startedOn, takenOn) + 1), takenOn, photoUrl: r?.photoUrl ?? g.photoUrl ?? null },
          people, dailyLeft: Math.max(0, SNAP_PER_DAY - sentToday),
        },
      };
    }),
    sendSnap: (input) => run<SendSnapResult>(() => once(`snap:${input.key}`, () => {
      const g = grows.get(input.growId);
      if (!g) return fail('not_found', 'This plant is not in your garden.');
      const check = checkSnapSend({
        to: input.to, me: me.id,
        followers: new Set(sampleFollowers.map((f) => f.id)),
        blocked: new Set([...growers.values()].filter((x) => x.blocked).map((x) => x.id)),
        alreadySent: new Set(sentSnaps.filter((x) => x.growId === input.growId && x.takenOn === input.takenOn).map((x) => x.to)),
        sentToday: sentSnaps.filter((x) => istDayKey(new Date(x.sentAt)) === today()).length,
        takenOn: input.takenOn, today: today(),
      });
      if (!check.ok) {
        const words = { none: 'Pick someone to send it to.', too_many: `Pick up to ${SNAP_PER_SEND} people at a time.`, daily_limit: 'That is all the snaps you can send today.', too_old: 'Snaps can be sent for 7 days.' };
        return fail(check.reason === 'daily_limit' ? 'rate_limited' : 'validation', words[check.reason], `snap_${check.reason}`);
      }
      const note = maskNote(input.note);
      const at = options.now().toISOString();
      for (const to of check.deliver) sentSnaps.push({ id: id('ss'), to, growId: input.growId, takenOn: input.takenOn, note, sentAt: at });
      const byId = new Map(sampleFollowers.map((f) => [f.id, f]));
      const sentToday = sentSnaps.filter((x) => istDayKey(new Date(x.sentAt)) === today()).length;
      return {
        ok: true,
        data: {
          delivered: check.deliver.map((pid) => ({ id: pid, nickname: byId.get(pid)!.nickname, city: byId.get(pid)!.city })),
          skipped: check.skipped,
          dailyLeft: Math.max(0, SNAP_PER_DAY - sentToday),
        },
      };
    })),
    getReceivedSnap: (rid) => run<ReceivedSnap>(() => {
      const r = receivedSnaps.find((x) => x.id === rid);
      // Expired, removed by the sender, or from someone you blocked: the same neutral answer (PRD 16.6).
      if (!r || r.expiresOn < today() || growers.get(r.from.id)?.blocked) return fail('not_found', 'This snap is no longer available.');
      return { ok: true, data: { ...r } };
    }),
    reactToSnap: (rid, reaction) => run<ReceivedSnap>(() => {
      const r = receivedSnaps.find((x) => x.id === rid);
      if (!r || r.expiresOn < today() || growers.get(r.from.id)?.blocked) return fail('not_found', 'This snap is no longer available.');
      if (reaction !== null && !isCheerReaction(reaction)) return fail('validation', 'A cheer is one emoji.', 'bad_reaction');
      r.reaction = reaction;
      return { ok: true, data: { ...r } };
    }),
    getSky: () => run<SkyNow | null>(() => {
      if (me.browseOnly || !me.city) return { ok: true, data: null };
      const base = sampleSky(me.city, options.now());
      if (!base) return { ok: true, data: null };
      const forced = skyOverride ? { ...base, weather: skyOverride, updatedAt: options.now().toISOString() } : base;
      return { ok: true, data: forced && skyTempOverride !== null ? { ...forced, tempC: skyTempOverride } : forced };
    }),
    /** Preview only: force the sky over your city (null goes back to the sample reading). */
    devSky: (w: SkyWeather | null) => { skyOverride = w; },
    /** Preview only: the temperature over your city (null goes back to the sample reading). */
    devSkyTemp: (c: number | null) => { skyTempOverride = c === null || !Number.isFinite(c) ? null : Math.max(-10, Math.min(55, c)); },
    /** Preview only: step by step as a new grower ('new', or a number of snap days) or past every step ('all'). */
    devSteps: (mode: 'all' | 'new' | number) => {
      if (mode === 'all') { pastSteps = true; return; }
      pastSteps = false;
      const n = mode === 'new' ? 0 : Math.max(0, Math.min(60, Math.floor(mode)));
      snapDays = new Set(Array.from({ length: n }, (_, k) => addDays(today(), -(k + 1))));
    },
    getAppStatus: () => run<AppStatus>(() => ({ ok: true, data: status() }), undefined, { whileSuspended: true, config: true }),
    /** Preview only: a cyclone pause over your city for today and the next 2 days (PRD 16.5), or none. */
    devWeatherPause: (on: boolean) => {
      weatherPause = on ? { id: 'wp_preview', cities: [me.city], from: today(), to: addDays(today(), 2), reason: 'cyclone' } : null;
    },
    /** Preview only: what the console says about versions. */
    devSetVersions: (min: string, latest: string) => { versions = { min, latest }; },
    getPrivacyCenter: () => run<PrivacyCenter>(() => {
      const ref = (g: GrowerProfile): PersonRef => ({ id: g.id, nickname: g.nickname, city: g.city });
      const all = [...growers.values()].sort((a, b) => a.nickname.localeCompare(b.nickname));
      return {
        ok: true,
        data: {
          mode: me.privacy, publicBoards: settings.publicBoards, hideArea: settings.hideArea, locationPaused: settings.locationPaused,
          blocked: all.filter((g) => g.blocked).map(ref), muted: all.filter((g) => g.muted && !g.blocked).map(ref),
          export: dataExport ? { ...dataExport } : null, historyCount,
        },
      };
    }),
    requestExport: () => run<ExportRequest>(() => {
      const check = canRequestExport(dataExport, today());
      if (!check.ok) return check.reason === 'preparing'
        ? fail('validation', 'Your data is already being prepared.', 'export_preparing')
        : fail('validation', 'Your data is ready to download.', 'export_ready');
      dataExport = { id: id('ex'), requestedOn: today(), readyOn: null, status: 'preparing' };
      return { ok: true, data: { ...dataExport } };
    }),
    clearHistory: () => run<{ cleared: number }>(() => {
      const n = historyCount;
      historyCount = 0;
      return { ok: true, data: { cleared: n } };
    }),
    /** Preview only: the export finishes preparing now (or its link runs out). */
    devExport: (to: 'ready' | 'expired') => {
      if (!dataExport) dataExport = { id: id('ex'), requestedOn: today(), readyOn: null, status: 'preparing' };
      dataExport.status = 'ready';
      dataExport.readyOn = to === 'ready' ? today() : addDays(today(), -9);
      if (to === 'ready') inbox.unshift({ id: id('i'), kind: 'system', title: 'Your data file is ready', body: 'Download it from Privacy and data within 7 days.', at: options.now().toISOString(), read: false, link: '/privacy' });
      if (to === 'expired') dataExport.requestedOn = addDays(today(), -10);
    },
    cancelDeletion: (reqId) => run<DataRequest>(() => {
      if (!deletion || deletion.id !== reqId) return fail('not_found', 'No deletion is pending.');
      deletion.status = 'cancelled';
      return { ok: true, data: deletion };
    }),

    // ── Plants and garden ──────────────────────────────────────────────────
    // The whole ladder with where you stand (the climbing path): every level's state, floor, gate and rewards.
    getLadder: () => run<LadderView>(() => {
      const level = levelState({ ...ladderStats(), floor: levelKept });
      return { ok: true, data: { level, levels: ladderNodes(level), total: ladderTable().length } };
    }),
    getCatalog: () => run<Catalog>(() => {
      const mine = active();
      const growing = new Set(mine.map((g) => g.plantId));
      const u = unlocks();
      const entries = PLANTS.map((plant): CatalogEntry => {
        const check = canStartPlant(plant.id, u);
        const unlock = plant.tier === 0 ? undefined : {
          tier: plant.tier as 1 | 2 | 3 | 4, ...tierProgress(plant.tier as 1 | 2 | 3 | 4, me.xp, me.harvests), credits: tierRule(plant.tier).credits,
        };
        // A grow already started keeps growing even if its unlock has lapsed (PRD 4.3).
        if (growing.has(plant.id)) return { plant, state: 'growing', ...(check.allowed ? { via: check.via } : {}), ...(unlock ? { unlock } : {}) };
        if (!check.allowed) return { plant, state: 'locked', ...(unlock ? { unlock } : {}) };
        return { plant, state: 'open', via: check.via, ...(unlock ? { unlock } : {}) };
      });
      return {
        entries,
        slots: { used: mine.length, total: plantSlots(me.xp, me.harvests), next: nextSlot(me.xp, me.harvests) },
        credits: me.credits,
      };
    }),
    unlockWithCredits: (plantId, key) => run<{ unlocked: PlantId[]; credits: number }>(() => once(`unlock:${key}`, () => {
      if (me.credits < 0) return fail('validation', 'Spending is paused until your balance is back above zero.', 'negative_balance');
      if (locked('spend')) return lockedFail('spend');
      const check = canUnlockWithCredits(plantId, { ...unlocks(), credits: me.credits });
      if (check === 'launch' || check === 'open') return fail('validation', 'This plant is already open to you.', 'already_open');
      const plant = getPlant(plantId);
      const tier = plant.tier as 1 | 2 | 3 | 4;
      const cost = tierRule(tier).credits;
      if (check === 'credits') return fail('validation', `Unlocking this tier costs ${cost} Sprout Credits.`, 'not_enough_credits');
      // Only the plant asked for opens (founder, 31 Dec 2026); its tier partner keeps its own free way in and price.
      grant(-cost, 'spend_tier_unlock', `unlock:${plantId}`);
      const unlocked: PlantId[] = [plantId];
      me.permanentUnlocks = [...new Set([...me.permanentUnlocks, ...unlocked])];
      return { ok: true, data: { unlocked, credits: me.credits } };
    })),


    getGarden: () => run<Grow[]>(() => gardenOrder(active()).map(asGrow), []),
    getGrow: (growId) => run<GrowDetail>(() => {
      const g = grows.get(growId);
      return g ? { ok: true, data: refresh(g) } : fail('not_found', 'This plant was not found.');
    }),


    startPlant: (input, key) => run<Grow>(() => once(`start:${key}`, () => {
      const check = canStartPlant(input.plantId, unlocks());
      if (!check.allowed) return fail('forbidden', `Unlocks at ${check.freePath}.`, 'plant_locked');
      if (active().length >= plantSlots(me.xp, me.harvests)) return fail('validation', 'All your plant slots are in use. Harvest one to free a slot.', 'slots_full');
      const plant = getPlant(input.plantId);
      const opts = fertiliserOptions(plant, true);
      if (input.fertiliser && !opts.includes(input.fertiliser)) return fail('validation', 'This plant needs no fertiliser.', 'no_fertiliser');
      const total = typicalDays(plant);
      const day = input.mode === 'already' && input.since ? midCycleDay(plant.cycle.max, input.since) : 1;
      const g: Grow = {
        id: id('g'), plantId: plant.id, startedOn: addDays(today(), -(day - 1)), day, totalDays: Math.max(total, day),
        status: 'snap_today', fertiliser: input.fertiliser ?? null, nextTask: 'Take your first snap today', photoUrl: null,
        joinedOn: today(), lastSnapOn: null, harvestReady: false, optionalToday: false, missedDays: 0, needsHelp: false, pausedUntil: null,
      };
      grows.set(g.id, detailOf(g, today()));
      history.set(g.id, {});
      if (day === 1) startedAt.set(g.id, options.now().toISOString());
      const failed = input.restartOf ? failures.get(input.restartOf) : undefined;
      if (failed && restartKeepsStreak(new Date(failed.failedAt), options.now())) restarts.set(g.id, failed.growId);
      if (day > sproutDay(plant.id)) sprouted.add(g.id); // joined mid-cycle: already up
      // Grow this too (PRD 6.6): keep the link to the grower who inspired it; Inspiration XP is paid at Day 3 by the server.
      if (input.inspiredBy && input.inspiredBy !== me.id && growers.has(input.inspiredBy)) inspirations.push({ inspirerId: input.inspiredBy, plantId: plant.id, growId: g.id });
      if (me.role === 'watcher') me.role = 'grower';
      return { ok: true, data: g };
    })),

    changePlant: (growId, plantId, key) => run<GrowDetail>(() => once(`swap:${key}`, () => {
      const g = grows.get(growId);
      if (!g) return fail('not_found', 'This plant was not found.');
      const started = startedAt.get(g.id);
      const check = started ? canChangePlant({ status: g.status, startedAt: new Date(started), changed: swapped.has(g.id) }, options.now()) : { ok: false as const, reason: 'late' as const };
      if (!check.ok) return fail('validation', check.reason === 'used' ? 'This plant was already swapped once.' : 'The 48 hours to swap this plant have passed.', `swap_${check.reason}`);
      if (plantId === g.plantId) return fail('validation', 'That is the plant already growing.', 'same_plant');
      const allowed = canStartPlant(plantId, unlocks());
      if (!allowed.allowed) return fail('forbidden', `Unlocks at ${allowed.freePath}.`, 'plant_locked');
      const plant = getPlant(plantId);
      const next = detailOf({
        ...asGrow(g), plantId, startedOn: today(), day: 1, totalDays: typicalDays(plant), status: 'snap_today', fertiliser: null,
        nextTask: 'Take your first snap today', photoUrl: null, harvestReady: false, optionalToday: false, missedDays: 0, needsHelp: false,
      }, today());
      // The streak, XP and snaps already sent stay; only the plant and its day count change.
      next.lastSnapOn = g.lastSnapOn;
      grows.set(g.id, next);
      swapped.add(g.id);
      sprouted.delete(g.id);
      return { ok: true, data: refresh(next) };
    })),

    setFertiliser: (growId, choice: FertiliserChoice) => run<Grow>(() => {
      const g = grows.get(growId);
      if (!g) return fail('not_found', 'This plant was not found.');
      if (!g.feeding.options.includes(choice)) return fail('validation', 'This plant needs no fertiliser.', 'no_fertiliser');
      // Switching recalculates from today with no penalty (PRD 4.4); the last-fed date stays as history.
      g.fertiliser = choice;
      g.feeding.choice = choice;
      return { ok: true, data: asGrow(refresh(g)) };
    }),
    markFed: (growId) => run<GrowDetail>(() => {
      const g = grows.get(growId);
      if (!g) return fail('not_found', 'This plant was not found.');
      if (!g.feeding.choice || g.feeding.choice === 'later') return fail('validation', 'Choose how you will feed it first.', 'no_choice');
      g.feeding.lastFedOn = today();
      return { ok: true, data: refresh(g) };
    }),
    markCare: (growId, task, done) => run<GrowDetail>(() => {
      const found = grows.get(growId);
      if (!found) return fail('not_found', 'This plant was not found.');
      const g = refresh(found);
      if (!g.careToday.some((c) => c.task === task)) return fail('validation', 'That is not one of today\'s steps.', 'bad_task');
      const cur = careDone.get(g.id);
      const tasks = cur && cur.day === today() ? cur.tasks : new Set<CareTask>();
      if (done) tasks.add(task); else tasks.delete(task);
      careDone.set(g.id, { day: today(), tasks });
      return { ok: true, data: refresh(g) };
    }),
    // Idempotent by key: the same report sent again (or with "helped" added later) updates one record.
    getPlantInsights: (growId) => run<PlantInsights>(() => {
      const g = grows.get(growId);
      if (!g) return fail('not_found', 'This plant was not found.');
      return {
        ok: true,
        data: sampleInsights({
          growId, plantId: g.plantId, choice: g.feeding.choice, potted: g.feeding.potted,
          city: me.browseOnly ? null : me.city ?? null, now: options.now(), reports,
        }),
      };
    }),
    reportProblem: (growId, report, key) => run<{ id: string }>(() => {
      const g = grows.get(growId);
      if (!g) return fail('not_found', 'This plant was not found.');
      // A score only counts when it helped, and only one of the three choices; anything else is dropped, not failed.
      const helped = report.helped === true || report.helped === false ? report.helped : null;
      const score = helped === true ? parseHelpScore(report.score) : null;
      const existing = reports.find((r) => r.id === key);
      if (existing) {
        if (existing.growId !== growId) return fail('validation', 'This report belongs to another plant.', 'report_key');
        existing.helped = helped;
        existing.score = helped === true ? score ?? existing.score : null;
        return { ok: true, data: { id: existing.id } };
      }
      reports.push({ id: key, growId, plantId: g.plantId, city: me.city ?? 'Unknown', day: today(), symptom: report.symptom, problem: report.problem, helped, score });
      return { ok: true, data: { id: key } };
    }),
    markPotted: (growId) => run<GrowDetail>(() => {
      const found = grows.get(growId);
      if (!found) return fail('not_found', 'This plant was not found.');
      const plant = getPlant(found.plantId);
      if (plant.feeding !== 'later') return fail('validation', 'Only regrown plants move to soil.', 'not_regrow');
      found.feeding.potted = true;
      found.feeding.options = fertiliserOptions(plant, true);
      return { ok: true, data: refresh(found) };
    }),

    harvest: (growId, input, key) => run<HarvestResult>(() => once(`harvest:${key}`, () => {
      const found = grows.get(growId);
      if (!found) return fail('not_found', 'This plant was not found.');
      const done = harvests.get(growId);
      if (done) return { ok: true, data: done }; // harvested already, from another tap or device
      const g = refresh(found);
      const plant = getPlant(g.plantId);
      const gate = harvestGate(g, today());
      if (gate === 'ended') return fail('validation', 'This crop has ended.', 'ended');
      if (gate === 'paused') return fail('validation', 'Resume the plant before you harvest it.', 'paused');
      if (gate === 'too_early') return fail('validation', `Harvest opens on Day ${plant.cycle.min}.`, 'too_early');
      if (gate === 'snap_first') return fail('validation', "Take today's snap first: it is the final photo.", 'snap_first');
      if (!HARVEST_AMOUNTS.includes(input.amount)) return fail('validation', 'Pick how much you harvested.', 'bad_amount');
      const first = me.harvests === 0;
      const slotsBefore = plantSlots(me.xp, me.harvests);
      g.status = 'harvested';
      const newType = ![...grows.values()].some((x) => x.id !== g.id && x.status === 'harvested' && x.plantId === g.plantId);
      me.harvests += 1;
      // Longer crops pay more XP and credits; a plant type harvested for the first time pays a bonus (ladder.ts).
      const harvestXpGot = harvestXp(plant.cycle.min, newType);
      me.xp += harvestXpGot;
      const credits = harvestCredits(plant.cycle.min, first);
      grant(credits, first ? 'first_harvest' : 'harvest', `harvest:${g.id}`);
      if (first) earn('first_harvest');
      g.status = 'harvested'; // counted as a harvested type for the level's gate
      const levelUps = settleLevel();
      const rec = history.get(g.id) ?? {};
      const reel = Object.entries(rec)
        .map(([day, r]) => ({ day: daysBetween(g.startedOn, day) + 1, photoUrl: r.photoUrl, caption: r.caption, stage: r.stage }))
        .filter((r) => r.day >= 1)
        .sort((a, b) => a.day - b.day);
      const result: HarvestResult = {
        growId: g.id, plantId: g.plantId, harvestedOn: today(), days: g.day,
        checkIns: Object.values(rec).filter((r) => r.outcome === 'pass' || r.outcome === 'soft_pass').length,
        streak: me.streak.current, amount: input.amount, xp: harvestXpGot, credits, firstHarvest: first,
        badges: first ? ['first_harvest'] : [], reel,
        slotUnlocked: plantSlots(me.xp, me.harvests) > slotsBefore, nextSlot: nextSlot(me.xp, me.harvests), levelUps,
        next: nextPlantAfter(g.plantId), dish: null, dishOpen: true,
      };
      harvests.set(g.id, result);
      endedOn.set(g.id, today());
      return { ok: true, data: result };
    })),

    getHarvest: (growId) => run<HarvestResult>(() => {
      const h = harvests.get(growId);
      return h ? { ok: true, data: h } : fail('not_found', 'This harvest was not found.');
    }),

    getPastCrops: () => run<PastCrop[]>(() => [...grows.values()]
      .filter((g) => g.status === 'harvested' || g.status === 'failed')
      .map((g) => {
        const rec = history.get(g.id) ?? {};
        const last = Object.keys(rec).sort().reverse().map((d) => rec[d]?.photoUrl).find(Boolean) ?? g.photoUrl ?? null;
        return { growId: g.id, plantId: g.plantId, status: g.status as PastCrop['status'], endedOn: endedOn.get(g.id) ?? today(), days: g.day, photoUrl: last };
      })
      .sort((a, b) => b.endedOn.localeCompare(a.endedOn)), []),

    addDish: (growId, dish, key) => run<Dish>(() => once(`dish:${key}`, () => {
      const h = harvests.get(growId);
      if (!h) return fail('not_found', 'Harvest the plant first.');
      if (!h.dishOpen) return fail('validation', 'The recipe challenge is off right now.', 'dish_off');
      const check = checkDishCaption(dish.caption);
      if (check === 'empty') return fail('validation', 'Add a line about your dish.', 'caption_empty');
      if (check === 'too_long') return fail('validation', 'Keep it to one short line.', 'caption_long');
      if (check === 'contact') return fail('validation', 'Leave out phone numbers, links and handles.', 'caption_contact');
      if (!dish.photoUri) return fail('validation', 'Add a photo of your dish.', 'photo_missing');
      h.dish = { caption: dish.caption.trim(), photoUri: dish.photoUri, postedOn: today() };
      return { ok: true, data: h.dish };
    })),

    failGrow: (growId, reason, key) => run<FailResult>(() => once(`fail:${key}`, () => {
      const found = grows.get(growId);
      if (!found) return fail('not_found', 'This plant was not found.');
      const done = failures.get(growId);
      if (done) return { ok: true, data: done };
      if (found.status === 'harvested') return fail('validation', 'This plant was harvested.', 'ended');
      if (!FAIL_REASONS.includes(reason)) return fail('validation', 'Pick what went wrong.', 'bad_reason');
      const g = refresh(found);
      const at = options.now();
      g.status = 'failed';
      endedOn.set(g.id, today());
      const firstHonest = !me.badges.includes('brave_sower');
      grant(CREDIT_EARN.honest_failure!, 'honest_failure', `fail:${g.id}`);
      if (firstHonest) earn('brave_sower');
      const rec = history.get(g.id) ?? {};
      const log = learningLog(reason, g.plantId);
      const result: FailResult = {
        growId: g.id, plantId: g.plantId, reason, failedOn: today(), failedAt: at.toISOString(), restartBy: restartBy(at).toISOString(),
        credits: CREDIT_EARN.honest_failure!, badge: firstHonest ? 'brave_sower' : null, days: g.day,
        checkIns: Object.values(rec).filter((r) => r.outcome === 'pass' || r.outcome === 'soft_pass').length,
        streak: me.streak.current, learning: { happened: log.happened, nextTime: log.nextTime }, easier: easierPlant(g.plantId),
      };
      failures.set(g.id, result);
      return { ok: true, data: result };
    })),

    getFailure: (growId) => run<FailResult>(() => {
      const f = failures.get(growId);
      return f ? { ok: true, data: f } : fail('not_found', 'This learning log was not found.');
    }),

    moveGrow: (growId, input, key) => run<GrowDetail>(() => once(`move:${key}`, () => {
      const found = grows.get(growId);
      if (!found) return fail('not_found', 'This plant was not found.');
      const g = refresh(found);
      const check = canMove(g, today());
      if (!check.ok) {
        if (check.reason === 'used') return fail('validation', 'You have moved this plant twice already.', 'moves_used');
        if (check.reason === 'cooldown') return fail('validation', `You can move it again in ${check.daysLeft} days.`, 'move_cooldown');
        return fail('validation', 'This crop has ended.', 'ended');
      }
      if (input.kind !== 'spot' && input.kind !== 'area') return fail('validation', 'Pick where it is growing now.', 'bad_kind');
      g.movesUsed += 1;
      g.lastMovedOn = today();
      // The next snap is a fresh anchor: no ghost outline to match, and the area check sets the new spot.
      anchored.delete(g.id);
      moved.add(g.id);
      return { ok: true, data: refresh(g) };
    })),

    pause: (input, key) => run<PauseState>(() => once(`pause:${key}`, () => {
      const growing = active();
      const can = canPause(growing);
      if (can === 'no_plants') return fail('validation', 'Start a plant first.', 'pause_no_plants');
      if (can === 'used') return fail('validation', 'Each crop can be paused once, and one of yours already was.', 'pause_used');
      const startDay = input.start === 'today' ? today() : addDays(today(), 1);
      const plan = planPause({ alreadyUsed: false, days: input.days, startDay, today: today() });
      if (!plan.ok) return fail('validation', plan.reason === 'too_long' ? 'Pause for 1 to 3 days.' : 'Pick 1 to 3 days from today or tomorrow.', `pause_${plan.reason}`);
      pausedDays = [...new Set([...pausedDays, ...plan.days])].sort();
      for (const g of growing) g.pauseUsed = true;
      me.pauseUsed = true;
      return { ok: true, data: pauseState() };
    })),

    resumePause: (key) => run<PauseState>(() => once(`resume:${key}`, () => {
      pausedDays = pauseAfterResume(pausedDays, today());
      active();
      return { ok: true, data: pauseState() };
    })),

    startRepair: (key) => run<RepairSession>(() => once(`repair:${key}`, () => {
      settleStreak();
      const c = repairNow();
      if (!c.ok) {
        const why = { none: 'There is no broken streak to repair.', expired: 'The 48 hours to repair this streak have passed.', missed_more: 'Another day was missed since, so this streak cannot be repaired.', weekly: 'You can repair a streak once a week.' }[c.reason];
        return fail('validation', why, c.reason === 'weekly' ? 'repair_weekly' : c.reason === 'expired' ? 'repair_expired' : 'repair_unavailable');
      }
      const open = openRepair ? repairs.get(openRepair) : undefined;
      if (open && openRepair && !open.done && open.breakAt === lastBreak?.at) {
        return { ok: true, data: { sessionId: openRepair, needed: open.needed, watched: Math.min(open.needed, open.watched.size), until: open.until } };
      }
      const sid = id('rp');
      repairs.set(sid, { needed: REPAIR_ADS, watched: new Set(), until: c.until, breakAt: lastBreak!.at, done: false });
      openRepair = sid;
      return { ok: true, data: { sessionId: sid, needed: REPAIR_ADS, watched: 0, until: c.until } };
    })),

    finishRepair: (sessionId, key) => run<StreakInfo>(() => once(`repairDone:${key}`, () => {
      const r = typeof sessionId === 'string' ? repairs.get(sessionId) : undefined;
      if (!r || sessionId !== openRepair) return fail('validation', 'This repair is no longer open. Start again.', 'repair_session');
      if (r.done) return { ok: true, data: streakInfo() };
      settleStreak();
      const c = repairNow();
      if (!c.ok || !lastBreak || lastBreak.at !== r.breakAt) return fail('validation', 'This streak can no longer be repaired.', c.ok ? 'repair_unavailable' : c.reason === 'weekly' ? 'repair_weekly' : c.reason === 'expired' ? 'repair_expired' : 'repair_unavailable');
      if (r.watched.size < r.needed) return fail('validation', r.needed - r.watched.size === 1 ? 'Watch 1 more video to repair your streak.' : 'Watch 2 more videos to repair your streak.', 'ads_incomplete');
      const b = lastBreak;
      streakEng = applyRepair(streakEng, b);
      r.done = true;
      openRepair = null;
      lastRepairOn = today();
      lastBreak = null;
      // The break is undone, so the next snap's splash does not tell it.
      unseenEvents = unseenEvents.filter((e) => !(e.type === 'reset' && e.day === b.missedDay));
      // The ended run is whole again: it leaves the podium.
      const endedOn = addDays(b.missedDay, -1);
      const k = runs.findIndex((x) => x.endedOn === endedOn && x.days === b.lost);
      if (k >= 0) runs = [...runs.slice(0, k), ...runs.slice(k + 1)];
      me.streak.current = streakEng.current;
      me.streak.longest = streakEng.longest;
      return { ok: true, data: streakInfo() };
    })),

    /**
     * Preview only, standing in for the ad network's server-side verification callback: one rewarded video finished
     * for this repair. A transaction id counts once, only for an open session, and only before it closes.
     */
    devAdRewarded: (sessionId: string, txId: string): boolean => {
      const r = repairs.get(sessionId);
      if (!r || r.done || sessionId !== openRepair) return false;
      if (options.now().getTime() >= new Date(r.until).getTime()) return false;
      if (typeof txId !== 'string' || !txId || adTx.has(txId)) return false;
      adTx.add(txId);
      r.watched.add(txId);
      return true;
    },

    getStreakInfo: () => run<StreakInfo>(() => streakInfo()),

    // ── Camera and check-in ────────────────────────────────────────────────
    getCaptureContext: () => run<CaptureContext>(() => {
      const now = options.now();
      const session = id('cs');
      sessions.set(session, { issued: now.getTime(), expires: now.getTime() + SESSION_MINUTES * 60_000 });
      const mine = active();
      const targets: CaptureTarget[] = gardenOrder(mine)
        .filter((g) => g.status === 'snap_today' || g.status === 'at_risk')
        .map((g) => ({ growId: g.id, plantId: g.plantId, day: g.day, totalDays: g.totalDays, firstSnap: !anchored.has(g.id), ghostUrl: g.photoUrl, status: g.status }));
      return {
        session, expiresAt: new Date(now.getTime() + SESSION_MINUTES * 60_000).toISOString(), serverTime: now.toISOString(),
        morning: isMorningWindow(now), targets, doneToday: mine.filter((g) => g.status === 'done_today').length,
      };
    }, { session: 'empty', expiresAt: '', serverTime: '', morning: false, targets: [], doneToday: 0 }),

    checkIn: (growId, capture, key) => run<CheckInOutcome>(() => once(`checkin:${key}`, () => {
      const g = grows.get(growId);
      if (!g) return fail('not_found', 'This plant was not found.');
      const sess = sessions.get(capture.session);
      const nowMs = options.now().getTime();
      // When was it taken? Live snaps: now. Queued snaps: session time + the phone's monotonic elapsed time,
      // never the device clock (PRD 13.2, 16.4).
      let takenMs = nowMs;
      if (capture.offline) {
        if (!sess) return fail('validation', 'This snap could not be verified. Take a new one.', 'session_expired');
        takenMs = sess.issued + Math.max(0, capture.elapsedMs ?? 0);
        if (takenMs > nowMs + 5 * 60_000) return fail('validation', 'This snap could not be verified. Take a new one.', 'time_invalid');
        if (queueHoursLeft(takenMs, nowMs) <= 0) {
          return fail('validation', `This snap was taken more than ${QUEUE_HOURS} hours ago, so it cannot count. Your plant still grows.`, 'queue_expired');
        }
      } else if (!sess || sess.expires < nowMs) {
        return fail('validation', 'This camera session ran out. Take the snap again.', 'session_expired');
      }
      const takenAt = new Date(takenMs);
      const day = istDayKey(takenAt);
      if (g.lastSnapOn === day) {
        return { ok: true, data: { kind: 'rejected', reason: 'already_today', hint: say('You already snapped this plant today. See you tomorrow.') } };
      }
      if (!capture.lightOk) return { ok: true, data: { kind: 'rejected', reason: 'too_dark', hint: say('Too dark. Move near a window or turn on a light.') } };
      if (capture.sharpOk === false) return { ok: true, data: { kind: 'rejected', reason: 'blurry', hint: say('Too blurry. Hold still and tap the plant to focus.') } };
      if ((capture.plantFound === false && g.day > 2) || capture.anchorScore < 0.3) {
        return { ok: true, data: { kind: 'rejected', reason: 'no_plant', hint: say('We could not find your tray. Line it up with the outline.') } };
      }

      // The same image sent on another day goes to review (founder, 29 Dec 2026: the server never sees the photo).
      const print = typeof capture.print === 'string' && /^[0-9a-f]{16}$/.test(capture.print) ? capture.print : null;
      const seen = prints.get(g.id) ?? [];
      const reused = options.reuseCheck !== false && isReusedPicture(print, seen.filter((x) => x.day !== day).map((x) => x.print));
      if (print) prints.set(g.id, [...seen.filter((x) => x.day !== day), { day, print }].slice(-120));

      if (!g.lastSnapOn || day > g.lastSnapOn) g.lastSnapOn = day;
      if (capture.photoUri) g.photoUrl = capture.photoUri;
      anchored.add(g.id);
      const rec = history.get(g.id) ?? {};
      history.set(g.id, rec);
      if (!snapMinutes.has(day)) snapMinutes.set(day, istMinuteOfDay(options.now()));
      if (capture.stage) g.stage = capture.stage;
      const trust = trustScore(moved.has(g.id) ? { ...capture, locationPass: 'off' } : capture);
      moved.delete(g.id);
      if (trust.verdict === 'review' || reused) {
        rec[day] = { outcome: 'review', photoUrl: capture.photoUri ?? null, caption: null, stage: capture.stage ?? null };
        refresh(g);
        return { ok: true, data: { kind: 'review', streak: me.streak.current, message: say('We are taking a quick look at this snap, usually within a day. Your streak is on hold, not lost. A note will arrive in your inbox.') } };
      }

      const first = lastCheckInDay !== day; // the first counted snap of that IST day moves the streak
      let story: StreakStory = { kind: 'again' };
      if (first) {
        // The streak engine: missed days use a freeze if one is left, else the streak ends; protected days (a
        // pause, a weather pause) neither count nor break it (PRD 5.2, 5.5, 16.4).
        settleStreak(); // this month's Freeze first, and any misses up to yesterday (kept to tell below)
        const longestBefore = streakEng.longest;
        const previousCheckIn = streakEng.lastCheckInDay;
        const protectedDays = protectedSet();
        if (!previousCheckIn || day > previousCheckIn) {
          const r = recordCheckIn({ ...streakEng, freezes: me.streak.freezes }, takenAt, { allowedGap: 1, protectedDays });
          streakEng = r.state;
          noteEvents(r.events);
          // Misses settled before this snap (on opening the app) are told now, with any found just now.
          const events = [...unseenEvents, ...r.events];
          unseenEvents = [];
          const between = previousCheckIn ? dayRange(addDays(previousCheckIn, 1), addDays(day, -1)) : [];
          story = streakStory({
            first: true, events, previousCheckIn, today: day, current: r.state.current, longestBefore,
            protectedSince: between.length > 0 && between.every((d) => protectedDays.has(d)) ? between.length : 0, comeback: r.comeback,
          });
          me.streak.current = streakEng.current;
          me.streak.longest = streakEng.longest;
          me.streak.freezes = streakEng.freezes;
        }
        streakDone.add(day);
        snapDays.add(day);
        if (!lastCheckInDay || day > lastCheckInDay) lastCheckInDay = day;
        // A streak milestone can be posted for a few days, with this plant's journal photos.
        const m = streakMilestoneFor(g.id, me.streak.current, day);
        if (m && !reached.some((x) => x.id === m.id)) reached.push(m);
      }
      refresh(g);
      const morning = first && isMorningWindow(takenAt);
      // The day's first snap earns the check-in; the 2nd to 4th plants snapped that day earn a little each (ladder.ts).
      const plantsBefore = [...history.entries()].filter(([id, r]) => id !== g.id && (r[day]?.outcome === 'pass' || r[day]?.outcome === 'soft_pass')).length;
      const xp = snapXp({ firstToday: first, morning: isMorningWindow(takenAt), plantsBefore });
      const bonusXp = first ? streakBonusXp(me.streak.current) : 0;
      const milestone = checkInMilestone({ plantId: g.plantId, plantDay: g.day, streak: first ? me.streak.current : 0, sprouted: sprouted.has(g.id) });
      if (milestone === 'first_sprout') sprouted.add(g.id);
      const rule = milestone ? MILESTONES[milestone] : null;
      if (rule?.badge) earn(rule.badge);
      if (rule && rule.credits > 0) grant(rule.credits, 'streak_7', `streak7:${day}`);
      const milestoneXp = rule?.xp ?? 0;
      me.xp += xp + bonusXp + milestoneXp;
      const levelUps = settleLevel();
      const counted = {
        levelUps,
        plantDay: g.day, streak: me.streak.current, xp, morning, bonusXp, milestone, milestoneXp, credits: rule?.credits ?? 0,
        caption: voiceFor(g, capture.stage ?? expectedStage(g.plantId, g.day)), late: capture.offline,
        story,
        week: streakCells({
          today: day, done: streakDone, frozen: new Set(streakEng.frozenDays), repaired: new Set(streakEng.repairedDays ?? []), paused: new Set([...pausedDays, ...weatherDays()]),
          since: [...streakDone].sort()[0] ?? null,
        }),
        freezesLeft: me.streak.freezes,
        longest: me.streak.longest,
      };
      const soft = trust.verdict === 'soft_pass' ? say(SOFT_HINT[trust.reasons[0] ?? 'checks']) : null;
      rec[day] = { outcome: soft ? 'soft_pass' : 'pass', photoUrl: capture.photoUri ?? null, caption: counted.caption, stage: capture.stage ?? null };
      refresh(g);
      return { ok: true, data: soft ? { kind: 'soft_pass', hint: soft, ...counted } : { kind: 'pass', ...counted } };
    })),

    setStage: (growId, stage) => run<{ stage: Stage; milestone: MilestoneKey | null }>(() => {
      const found = grows.get(growId);
      if (!found) return fail('not_found', 'This plant was not found.');
      const g = refresh(found);
      if (g.status !== 'done_today') return fail('validation', 'Take today\'s snap first.', 'no_snap');
      if (!STAGE_TAPS.includes(stage)) return fail('validation', 'Pick one of the stages shown.', 'bad_stage');
      g.stage = stage;
      const rec = history.get(g.id)?.[today()];
      if (rec) rec.stage = stage;
      refresh(g);
      // First true leaves is a milestone the first time the grower marks it (PRD 5.3).
      const milestone = stage === 'first_leaves' && !leaves.has(g.id) ? 'first_leaves' : null;
      if (stage === 'first_leaves') leaves.add(g.id);
      return { ok: true, data: { stage, milestone } };
    }),

    // ── Watch ──────────────────────────────────────────────────────────────
    getFeed: (tab, opts) => run<FeedItem[]>(() => {
      const nowMs = options.now().getTime();
      // The sample's posts are dated 13 Dec: they stand for "today", at the same clock time (yesterday if that is still ahead).
      const rebase = (x: FeedItem): FeedItem => {
        if (!x.id.startsWith('f_')) return x;
        const clock = x.postedAt.slice(10);
        let at = Date.parse(`${new Date(nowMs).toISOString().slice(0, 10)}${clock}`);
        if (!Number.isFinite(at)) return x;
        if (at > nowMs) at -= 86_400_000;
        return { ...x, postedAt: new Date(at).toISOString() };
      };
      // Blocked growers are hidden both ways; muted ones stay followed but leave your feeds (PRD 6.2, 16.6).
      const visible = feed.filter((x) => !growers.get(x.growerId)?.blocked && !growers.get(x.growerId)?.muted).map(rebase);
      const following = new Set([...growers.values()].filter((g) => g.follow === 'following').map((g) => g.id));
      if (tab === 'following') return followingOrder(visible.filter((x) => following.has(x.growerId))).slice(0, FEED_DEFAULTS.pageMax * 2);
      const cheered = new Map<string, number>();
      for (const c of cheers) if (!c.removed && nowMs - c.at.getTime() < 14 * 86_400_000) cheered.set(c.growerId, (cheered.get(c.growerId) ?? 0) + 1);
      const viewer = {
        meId: me.id, city: me.browseOnly ? null : me.city, following, language: me.locale,
        myPlants: new Set(active().map((g) => g.plantId as string)), seen: new Set(cleanSeen(opts?.seen)), cheered,
      };
      if (tab === 'suggest') return growersToWatch(visible, viewer, 10);
      return buildFeed(tab === 'nearby' ? 'nearby' : tab === 'discover' ? 'discover' : 'today', visible, viewer, nowMs);
    }, []),
    getShareState: () => run<ShareView>(() => {
      const st = shareState({ today: today(), weeklyUsedOn, reached, posted: postedMilestones });
      const mine = active().filter((g) => !!g.lastSnapOn).map((g) => ({ growId: g.id, plantId: g.plantId, day: g.day }));
      return { ok: true, data: { ...st, grows: mine } };
    }, { weeklyLeft: 0, nextWeeklyOn: null, milestones: [], grows: [] }),
    shareToFeed: (input, photoUris, key) => run<FeedItem>(() => once(`share:${key}`, () => {
      const st = shareState({ today: today(), weeklyUsedOn, reached, posted: postedMilestones });
      const check = canShare(input, st, active().map((g) => g.id));
      if (!check.ok) {
        const msg: Record<typeof check.reason, string> = {
          no_weekly: "This week's share is used. A new one arrives on Monday.",
          milestone_gone: 'This milestone can no longer be posted.',
          not_yours: 'This plant was not found.',
          too_big: 'These photos are too big to post. Try fewer.',
          bad_collage: 'Pick 1 to 7 photos from different days.',
          caption: 'Keep the line to 200 characters and 4 lines.',
          caption_link: 'Links can’t go in a post. Take it out to post.',
          caption_contact: 'Phone numbers, emails and @handles can’t go in a post.',
          caption_markup: 'Plain words only: no code or formatting.',
        };
        return fail('validation', msg[check.reason], `share_${check.reason}`);
      }
      if (!Array.isArray(photoUris) || photoUris.length !== input.photos.length) return fail('validation', 'Pick 1 to 7 photos from different days.', 'share_bad_collage');
      const g = grows.get(input.growId)!;
      const m = input.kind === 'milestone' ? st.milestones.find((x) => x.id === input.milestoneId) ?? null : null;
      if (m) postedMilestones.push(m.id);
      else weeklyUsedOn.push(today());
      const item: FeedItem = {
        id: `f_me_${feed.length + 1}_${Date.now() % 100000}`, growId: g.id, growerId: me.id, growerNickname: me.nickname,
        city: me.city ?? '', distanceBand: null, plantId: g.plantId, day: g.day, totalDays: g.totalDays,
        caption: say('Your plant shared its story.'), cheers: 0, loopUrl: null, loop: [], vitality: 80, welcomeCrew: false,
        postedAt: options.now().toISOString(), stage: g.stage, language: me.locale,
        kind: m ? 'milestone' : 'weekly', photos: photoUris.slice(0, 7), milestone: m ? { kind: m.kind, value: m.value } : null,
        // Each photo's Day N, from the day it was taken (the post shows them oldest first).
        photoDays: input.photos.slice(0, 7).map((ph) => Math.max(1, g.day - daysBetween(ph.day, today()))),
        note: (() => { const c = checkShareCaption(input.caption); return c.ok ? c.text : ''; })(),
      };
      feed.unshift(item);
      return { ok: true, data: item };
    })),
    getSponsor: (slot) => run<SponsorPlacement | null>(() => {
      if (slot !== 'garden' && slot !== 'watch') return fail('validation', 'Something went wrong. Try again.', 'sponsor_slot');
      const viewer = {
        userId: me.id, city: me.browseOnly || !me.city ? null : me.city, role: me.role,
        growing: active().map((g) => g.plantId), partnerSuggestions: settings.partnerSuggestions, hiddenSponsors: [...hiddenSponsors],
      };
      return { ok: true, data: pickSponsor(sampleSponsorBanners, sampleSponsors, viewer, slot, today()) };
    }, null),
    hideSponsor: (sponsorId) => run<{ hidden: string[] }>(() => {
      if (!sampleSponsors.some((s) => s.id === sponsorId)) return fail('not_found', 'Something went wrong. Try again.', 'sponsor_gone');
      if (hiddenSponsors.size < 200) hiddenSponsors.add(sponsorId);
      return { ok: true, data: { hidden: [...hiddenSponsors] } };
    }),
    getShop: () => run<Shop>(
      () => ({ ok: true, data: { city: me.browseOnly || !me.city ? null : me.city, products: cleanShop(sampleShop, SHOP_TAG), tag: SHOP_TAG } }),
      { city: null, products: [], tag: SHOP_TAG },
    ),
    getLearnHub: () => run<LearnHub>(() => {
      const s = session();
      return { ok: true, data: { items: sampleLearn.map(learnItem), savedCount: learnSaved.size, session: s, openQuestions: questions.filter((q) => q.status !== 'answered').length } };
    }),
    getLearnItem: (id) => run<LearnItem>(() => {
      const it = sampleLearn.find((x) => x.id === id);
      if (!it) return fail('not_found', 'This item is no longer in the Learning Hub.', 'learn_gone');
      return { ok: true, data: learnItem(it) };
    }),
    saveLearnItem: (id, on) => run<LearnItem>(() => {
      const it = sampleLearn.find((x) => x.id === id);
      if (!it) return fail('not_found', 'This item is no longer in the Learning Hub.', 'learn_gone');
      if (on) {
        const check = canSave(learnSaved.size, learnSaved.has(id));
        if (!check.ok) return fail('validation', 'Your saved list is full. Remove one to save this.', 'learn_full');
        learnSaved.add(id);
      } else learnSaved.delete(id);
      return { ok: true, data: learnItem(it) };
    }),
    getQnaBoard: () => run<QnaBoard>(() => {
      const s = session();
      const month = monthKey(options.now());
      return {
        ok: true,
        data: {
          session: s, questions: orderQuestions(questions.map(questionView)),
          askedThisMonth: questions.filter((q) => q.mine && monthKey(new Date(q.at)) === month).length,
          votedToday: votedToday(), closed: options.now().getTime() >= new Date(s.questionsCloseAt).getTime(),
        },
      };
    }),
    askQuestion: (text, plantId, key) => run<QnaQuestion>(() => once(`qna:${key}`, () => {
      const s = session();
      const month = monthKey(options.now());
      const check = checkQuestion({
        text, now: options.now(), sessionStartsAt: s.startsAt, existing: questions.filter((q) => q.status !== 'answered'),
        askedThisMonth: questions.filter((q) => q.mine && monthKey(new Date(q.at)) === month).length,
      });
      if (!check.ok) {
        const msg = {
          too_short: 'Write a little more: at least 10 characters.', too_long: 'Keep it to 140 characters.',
          monthly_cap: 'You can ask 3 questions a month.', closed: 'Questions for this session have closed.',
          duplicate: 'Someone asked this already. Upvote theirs instead.',
        }[check.reason];
        return fail(check.reason === 'monthly_cap' ? 'rate_limited' : 'validation', msg, check.reason === 'duplicate' ? `qna_duplicate:${check.duplicateOf}` : `qna_${check.reason}`);
      }
      const q = { id: `q_${options.now().getTime()}`, text: check.text, plantId, votes: 0, status: 'open' as const, askedBy: me.nickname, at: options.now().toISOString(), answerId: null, myVote: false, mine: true, masked: check.masked };
      questions.push(q);
      return { ok: true, data: questionView(q) };
    })),
    voteQuestion: (id, on) => run<QnaQuestion>(() => {
      const q = questions.find((x) => x.id === id);
      if (!q) return fail('not_found', 'This question is no longer here.');
      if (q.myVote === on) return { ok: true, data: questionView(q) };
      const s = session();
      const check = canVoteQuestion({ mine: q.mine, votedToday: votedToday(), alreadyVoted: q.myVote, closed: q.status !== 'open' || options.now().getTime() >= new Date(s.questionsCloseAt).getTime() });
      if (!check.ok) {
        const msg = { own: 'You cannot upvote your own question.', daily_cap: 'That is 10 upvotes today. More tomorrow.', closed: 'Voting has closed for this question.' }[check.reason];
        return fail(check.reason === 'daily_cap' ? 'rate_limited' : 'validation', msg, `qna_${check.reason}`);
      }
      if (on) {
        if (qnaVotes.day !== today()) qnaVotes = { day: today(), count: 0 };
        qnaVotes.count += 1;
      }
      q.myVote = on;
      q.votes = Math.max(0, q.votes + (on ? 1 : -1));
      return { ok: true, data: questionView(q) };
    }),
    getAsk: () => run<AskBoard>(() => {
      const myPlants = [...grows.values()].filter((g) => g.status !== 'harvested' && g.status !== 'failed').map((g) => g.plantId);
      const current = askCurrent();
      return {
        ok: true,
        data: {
          farmers: ASK_FARMER_IDS.map(askFarmerOf), farmersTotal: ASK_FARMERS_TOTAL, mine: current ? askView(current) : null,
          answered: orderAnswered(askAnsweredList(), myPlants), limits: ASK_DEFAULTS, paused: options.scenario === 'suspended',
        },
      };
    }, undefined, { whileSuspended: true }),
    askFarmer: (input, key) => run<AskQuestion>(() => once(`ask:${key}`, () => {
      const open = askMine.filter((q) => !q.withdrawn && !q.answer).length;
      const check = checkAsk({
        text: input?.text, paused: options.scenario === 'suspended', openMine: open, limits: ASK_DEFAULTS, force: !!input?.force,
        answered: askAnsweredList().map((a) => ({ id: a.id, question: a.question })),
      });
      if (!check.ok) {
        const msg = {
          paused: 'Your account is paused while we review a report.', too_short: 'Write a little more: at least 10 characters.',
          too_long: 'Keep it to 200 characters.', open: 'You already have a question with the farmers. Wait for the answer or take it back.',
          duplicate: 'A farmer has answered this already.',
        }[check.reason];
        return fail(check.reason === 'paused' ? 'suspended' : check.reason === 'open' ? 'rate_limited' : 'validation', msg, check.reason === 'duplicate' ? `ask_duplicate:${check.duplicateOf}` : `ask_${check.reason}`);
      }
      const plantId = input.plantId && PLANTS.some((x) => x.id === input.plantId) ? input.plantId : null;
      const grow = plantId ? [...grows.values()].find((g) => g.plantId === plantId && g.status !== 'harvested' && g.status !== 'failed') : undefined;
      for (const q of askMine) if (q.answer) q.superseded = true;
      const q: StoredAsk = {
        id: `ask_${options.now().getTime()}_${seq++}`, text: check.text, plantId, day: grow ? grow.day : null, city: me.city ?? null,
        // Today's snap goes along only if there is one (a counted snap today on that grow).
        withSnap: !!input.withSnap && !!grow && grow.lastSnapOn === today(), at: options.now().toISOString(), masked: check.masked,
        answer: null, helped: false, superseded: false, withdrawn: false,
      };
      askMine.push(q);
      return { ok: true, data: askView(q) };
    })),
    editAsk: (id, text) => run<AskQuestion>(() => {
      const q = askMine.find((x) => x.id === id && !x.withdrawn);
      if (!q) return fail('not_found', 'This question is no longer here.');
      if (!canChangeAsk({ mine: true, state: askState(q) })) return fail('validation', 'A farmer has started on this question, so it can no longer change.', 'ask_locked');
      const check = checkAsk({ text, paused: options.scenario === 'suspended', openMine: 0, limits: ASK_DEFAULTS, force: true, answered: [] });
      if (!check.ok) {
        const msg = { paused: 'Your account is paused while we review a report.', too_short: 'Write a little more: at least 10 characters.', too_long: 'Keep it to 200 characters.', open: '', duplicate: '' }[check.reason];
        return fail(check.reason === 'paused' ? 'suspended' : 'validation', msg, `ask_${check.reason}`);
      }
      q.text = check.text;
      q.masked = check.masked;
      return { ok: true, data: askView(q) };
    }),
    withdrawAsk: (id) => run<{ id: string }>(() => {
      const q = askMine.find((x) => x.id === id && !x.withdrawn);
      if (!q) return { ok: true, data: { id } };
      if (!canChangeAsk({ mine: true, state: askState(q) })) return fail('validation', 'A farmer has started on this question, so it can no longer change.', 'ask_locked');
      q.withdrawn = true;
      return { ok: true, data: { id } };
    }),
    helpedAsk: (id, on) => run<AskQuestion>(() => {
      const q = askMine.find((x) => x.id === id && !x.withdrawn);
      if (!q) return fail('not_found', 'This question is no longer here.');
      if (!q.answer) return fail('validation', 'There is no answer to mark yet.', 'ask_unanswered');
      q.helped = !!on;
      return { ok: true, data: askView(q) };
    }),
    meTooAsk: (id, on) => run<AskAnswered>(() => {
      const a = askAnsweredList().find((x) => x.id === id);
      if (!a) return fail('not_found', 'This question is no longer here.');
      if (on) askMeToo.add(id); else askMeToo.delete(id);
      return { ok: true, data: askAnsweredList().find((x) => x.id === id)! };
    }),
    getTalkRooms: (plantId) => run<TalkRooms>(() => {
      const loc = options.locale ?? 'en';
      const mine = [...new Set(active().map((g) => g.plantId))];
      const plant = plantId ?? mine[0] ?? 'mustard';
      if (!PLANTS.some((p) => p.id === plant)) return fail('not_found', 'This plant has no rooms yet.', 'talk_plant');
      const rooms = talkCatalog.rooms.filter((r) => r.plantId === plant).map((r, i) => talkCard(r, i + 1, loc));
      return { ok: true, data: { plantId: plant, rooms, myPlants: mine, myths: mythsFor(talkCatalog.myths, plant, new Set()).length, catalogVersion: talkCatalog.version } };
    }, undefined, { whileSuspended: true }),
    getTalkRoom: (roomId, sort, cursor) => run<TalkPage>(() => {
      const loc = options.locale ?? 'en';
      const at = talkCatalog.rooms.findIndex((r) => r.id === roomId);
      const room = at >= 0 ? talkCatalog.rooms[at]! : null;
      if (!room || !isTalkKey(roomId)) return fail('not_found', 'This room is no longer here.', 'talk_room');
      const number = talkCatalog.rooms.filter((r) => r.plantId === room.plantId).findIndex((r) => r.id === roomId) + 1;
      const card = talkCard(room, number, loc);
      const top = talkPosts.filter((p) => p.room === roomId && !p.parent && !p.hiddenForMe);
      const ranked = rankPosts(top.map((p) => ({ ...p, badge: p.author.badge, hasNote: !!p.note, city: p.author.city })), sort === 'city' || sort === 'newest' ? sort : 'helpful', { now: options.now(), city: me.city });
      const from = decodeCursor(cursor);
      const size = talkCatalog.limits.pageSize;
      const page = ranked.slice(from, from + size).map((p) => talkView(p, loc, true));
      talkSeen.set(roomId, options.now().toISOString());
      const sym = new Map(room.symptoms.map((x) => [x.key, pick3(x.label, loc)]));
      return {
        ok: true,
        data: {
          room: {
            ...card,
            picture: room.picture ? { normal: pick3(room.picture.normal, loc), problem: pick3(room.picture.problem, loc), ref: room.picture.ref } : null,
            symptoms: [...sym].map(([key, label]) => ({ key, label })),
            summary: room.summary ? { text: pick3(room.summary.text, loc), by: { name: room.summary.by, org: room.summary.org }, checkedOn: room.summary.checkedOn } : null,
          },
          posts: page, next: from + size < ranked.length ? encodeCursor(from + size) : null, total: ranked.length,
          gate: talkGateNow(), limits: talkCatalog.limits, postedToday: talkToday().posts, helpedToday: talkToday().helped,
        },
      };
    }, undefined, { whileSuspended: true }),
    postTalk: (input, key) => run<TalkPost>(() => once(`talk:${key}`, () => {
      const loc = options.locale ?? 'en';
      const room = talkCatalog.rooms.find((r) => r.id === input.roomId);
      if (!room) return fail('not_found', 'This room is no longer here.', 'talk_room');
      const parent = input.parentId ? talkPosts.find((p) => p.id === input.parentId) : null;
      if (input.parentId && (!parent || parent.room !== room.id || parent.parent || parent.hiddenForMe)) return fail('not_found', 'That post is no longer here.', 'talk_post');
      const dayAgo = options.now().getTime() - 86_400_000;
      const check = checkPost({
        text: typeof input.text === 'string' ? input.text : '', kind: input.kind, isReply: !!parent, gate: talkGateNow(), limits: talkCatalog.limits, now: options.now(),
        postedToday: talkToday().posts, lastInRoomAt: talkLast.get(room.id) ?? null,
        myRecent: talkPosts.filter((p) => p.mine && p.room === room.id && new Date(p.createdAt).getTime() > dayAgo),
        symptoms: Array.isArray(input.symptoms) ? input.symptoms : [], allowedSymptoms: new Set(room.symptoms.map((x) => x.key)),
      });
      if (!check.ok) {
        const msg = {
          too_short: 'Write a little more.', too_long: 'Keep it to 280 characters.', daily_cap: 'That is 20 posts today. More tomorrow.',
          cooldown: 'Wait a few seconds before posting here again.', gate: 'You can post after your first counted snap, or after a week on Nel.',
          paused: 'Your account is paused while we review a report.', kind: 'That kind of post cannot go there.', duplicate: 'You said nearly the same thing here already.',
        }[check.reason];
        const kind = check.reason === 'daily_cap' || check.reason === 'cooldown' ? 'rate_limited' : check.reason === 'paused' ? 'suspended' : 'validation';
        return fail(kind, msg, `talk_${check.reason}`);
      }
      const harvestsHere = [...harvests.values()].filter((h) => h.plantId === room.plantId).length;
      const helpedPosts = talkPosts.filter((p) => p.mine && p.helped > 0).length;
      const post: StoredTalk = {
        id: id('tp'), room: room.id, parent: parent?.id ?? null, kind: input.kind, text: check.text, createdAt: options.now().toISOString(), helped: 0, solved: false,
        author: { id: me.id, nickname: me.nickname, badge: badgeFor({ expert: false, harvests: harvestsHere, helpedPosts }), org: null, city: me.browseOnly ? null : me.city },
        symptoms: check.symptoms, mine: true, note: null, hiddenForMe: false,
      };
      talkPosts.push(post);
      talkToday().posts += 1;
      talkLast.set(room.id, post.createdAt);
      return { ok: true, data: talkView(post, loc, true) };
    })),
    helpTalk: (postId, on) => run<{ id: string; helped: number; myHelped: boolean }>(() => {
      const p = talkPosts.find((x) => x.id === postId && !x.hiddenForMe);
      if (!p) return fail('not_found', 'That post is no longer here.', 'talk_post');
      const already = talkHelped.has(postId);
      if (already === on) return { ok: true, data: { id: postId, helped: p.helped, myHelped: on } };
      const check = canHelp({ mine: p.mine, on, already, helpedToday: talkToday().helped, limits: talkCatalog.limits });
      if (!check.ok) return fail(check.reason === 'daily_cap' ? 'rate_limited' : 'validation', check.reason === 'own' ? 'You cannot mark your own post as helpful.' : 'That is a lot of helpful taps today. More tomorrow.', `talk_help_${check.reason}`);
      if (on) { talkHelped.add(postId); p.helped += 1; talkToday().helped += 1; } else { talkHelped.delete(postId); p.helped = Math.max(0, p.helped - 1); }
      return { ok: true, data: { id: postId, helped: p.helped, myHelped: on } };
    }),
    markTalkSolved: (postId) => run<{ id: string; parentId: string }>(() => {
      const p = talkPosts.find((x) => x.id === postId && !x.hiddenForMe);
      const parent = p?.parent ? talkPosts.find((x) => x.id === p.parent) : null;
      if (!p || !parent) return fail('not_found', 'That post is no longer here.', 'talk_post');
      if (!parent.mine || parent.kind !== 'question') return fail('validation', 'Only the person who asked can mark an answer as solved.', 'talk_solve');
      for (const x of talkPosts) if (x.parent === parent.id) x.solved = x.id === p.id;
      return { ok: true, data: { id: p.id, parentId: parent.id } };
    }),
    reportTalk: (postId, reason) => run<{ id: string }>(() => {
      const p = talkPosts.find((x) => x.id === postId);
      if (!p) return fail('not_found', 'That post is no longer here.', 'talk_post');
      if (p.mine) return fail('validation', 'You cannot report your own post.', 'talk_report_own');
      if (!['spam', 'unsafe', 'location', 'impersonation', 'self_harm', 'other'].includes(reason)) return fail('validation', 'Pick a reason.', 'talk_report_reason');
      if (!talkReported.has(postId)) {
        if (talkToday().reports >= talkCatalog.limits.reportsPerDay) return fail('rate_limited', 'You have reported a lot today. Our team will look at them.', 'talk_report_cap');
        talkReported.add(postId);
        talkToday().reports += 1;
      }
      // A reported post (and its replies) leaves the reporter's view at once; the team reviews it.
      for (const x of talkPosts) if (x.id === postId || x.parent === postId) x.hiddenForMe = true;
      return { ok: true, data: { id: postId } };
    }),
    getMyths: (plantId) => run<MythDeck>(() => {
      const loc = options.locale ?? 'en';
      const answered = new Set(mythAnswers.keys());
      const cards = mythsFor(talkCatalog.myths, plantId, answered).map((m) => ({ id: m.id, category: talkCategory(m.category, loc), claim: pick3(m.claim, loc), answered: mythAnswer(m.id, loc) }));
      const right = [...mythAnswers].filter(([id, g]) => { const m = talkCatalog.myths.find((x) => x.id === id); return m ? mythGuess(m.verdict, g) === 'right' : false; }).length;
      return { ok: true, data: { cards, answered: cards.filter((c) => c.answered).length, right } };
    }, { cards: [], answered: 0, right: 0 }),
    answerMyth: (mythId, guess) => run<MythAnswer>(() => {
      const loc = options.locale ?? 'en';
      if (!talkCatalog.myths.some((m) => m.id === mythId)) return fail('not_found', 'This card is no longer here.', 'myth_gone');
      if (!VERDICTS.includes(guess)) return fail('validation', 'Pick Works, Partly or Myth.', 'myth_guess');
      // The first guess stands: asking again returns the same answer.
      if (!mythAnswers.has(mythId)) mythAnswers.set(mythId, guess);
      return { ok: true, data: mythAnswer(mythId, loc)! };
    }),
    getChats: () => run<ChatSummary[]>(() => {
      const rank = (c: ChatSummary) => (c.status === 'request_in' ? 0 : c.status === 'closed' || c.status === 'declined' ? 2 : 1);
      const list = [...chats.values()].map(chatView).filter((c): c is ChatSummary => c !== null);
      return { ok: true, data: list.sort((a, b) => rank(a) - rank(b) || b.lastAt.localeCompare(a.lastAt)) };
    }, []),
    getChat: (chatId) => run<ChatThread>(() => {
      const c = chats.get(chatId);
      const th = c ? threadOf(c) : null;
      if (!c || !th) return fail('not_found', 'This chat is no longer here.', 'chat_gone');
      c.readAt = options.now().toISOString();
      return { ok: true, data: { ...th, chat: { ...th.chat, unread: 0 } } };
    }),
    getChatCandidates: (growId) => run<ChatCandidate[]>(() => {
      const g = grows.get(growId);
      if (!g) return fail('not_found', 'This plant was not found.');
      if (startedDay() !== today()) chatsStarted = { day: today(), count: 0 };
      const list = [...growers.values()].filter((p) => p.id !== me.id && !p.blocked && p.privacy !== 'private').flatMap((p) => {
        const theirs = p.plants.find((x) => x.plantId === g.plantId && x.status !== 'harvested' && x.status !== 'failed');
        if (!theirs) return [];
        const mutual = mutualWith(p.id);
        const sameCity = !!p.city && p.city === me.city;
        const existing = [...chats.values()].find((c) => c.peerId === p.id && c.plantId === g.plantId && chatView(c)?.status !== 'closed');
        const check = canStartChat({
          myRole: me.role, self: false, blocked: p.blocked, samePlant: true, mutualFollow: mutual, sameCity,
          theirPrivacy: p.privacy, newChatsToday: chatsStarted.count, existing: !!existing,
        });
        if (!check.ok && check.reason !== 'exists' && check.reason !== 'daily_cap') return [];
        return [{ id: p.id, nickname: p.nickname, city: p.city, band: p.band, day: theirs.day, mutual, sameCity, check, chatId: existing?.id ?? null }];
      });
      return { ok: true, data: chatSuggestions(list, g.day).map(({ sameCity: _s, ...c }) => c) };
    }, []),
    startChat: (input, key) => run<ChatSummary>(() => once(`chat:${key}`, () => {
      const g = grows.get(input.growId);
      const p = growers.get(input.growerId);
      if (!g || !p) return fail('not_found', 'This grower is not available.');
      if (startedDay() !== today()) chatsStarted = { day: today(), count: 0 };
      const existing = [...chats.values()].find((c) => c.peerId === p.id && c.plantId === g.plantId && chatView(c)?.status !== 'closed');
      const check = canStartChat({
        myRole: me.role, self: p.id === me.id, blocked: p.blocked, samePlant: samePlantWindow(p.plants, g.plantId, today()),
        mutualFollow: mutualWith(p.id), sameCity: !!p.city && p.city === me.city, theirPrivacy: p.privacy, newChatsToday: chatsStarted.count, existing: !!existing,
      });
      if (!check.ok) {
        const msg: Record<string, string> = {
          watcher: 'Chats are between growers.', self: 'You cannot message yourself.',
          blocked: 'Unblock this grower first.', not_same_plant: 'Chats are for growers of the same plant.',
          not_connected: 'Follow each other, or grow in the same city, to start a chat.', requests_off: 'This grower is not taking chat requests.',
          daily_cap: 'You can start 5 new chats a day.', exists: 'You already have a chat with this grower about this plant.',
        };
        return fail(check.reason === 'daily_cap' ? 'rate_limited' : 'validation', msg[check.reason] ?? 'Not possible now.', `chat_${check.reason}`);
      }
      const msgCheck = checkMessage({ text: input.text || (input.chip ? ' ' : ''), sentToday: 0, status: 'open', mine: true });
      if (!input.chip && !msgCheck.ok) return fail('validation', msgCheck.reason === 'too_long' ? 'Keep it to 200 characters.' : 'Write a short question.', `chat_${msgCheck.reason}`);
      const text = msgCheck.ok ? msgCheck.text.trim() : '';
      const now = options.now().toISOString();
      const id = `c_${p.id}_${g.plantId}_${options.now().getTime()}`;
      const snapDay = input.attachSnap && canAttachSnap(g.lastSnapOn, options.now()) ? g.day : null;
      chats.set(id, {
        id, peerId: p.id, plantId: g.plantId, status: 'request_out', tag: input.tag, muted: false, readAt: now,
        messages: [{ id: `${id}_m0`, mine: true, text, chip: input.chip, snap: snapDay ? { url: g.photoUrl, day: snapDay } : null, at: now, helped: false, masked: msgCheck.ok && msgCheck.masked }],
      });
      chatsStarted.count += 1;
      return { ok: true, data: chatView(chats.get(id)!)! };
    })),
    sendMessage: (chatId, input, key) => run<ChatThread>(() => once(`msg:${key}`, () => {
      const c = chats.get(chatId);
      const view = c ? chatView(c) : null;
      if (!c || !view) return fail('not_found', 'This chat is no longer here.', 'chat_gone');
      const check = checkMessage({ text: input.text || (input.chip ? ' ' : ''), sentToday: sentToday(c.messages, options.now()), status: view.status, mine: true });
      if (!check.ok && !(input.chip && check.reason === 'empty')) {
        const msg = { empty: 'Write a short message.', too_long: 'Keep it to 200 characters.', daily_cap: 'That is 20 messages in this chat today. Carry on tomorrow.', closed: 'This chat has closed.', pending: 'Wait for them to accept your request.' }[check.reason];
        return fail(check.reason === 'daily_cap' ? 'rate_limited' : 'validation', msg, `chat_${check.reason}`);
      }
      const g = [...grows.values()].find((x) => x.plantId === c.plantId && x.status !== 'harvested' && x.status !== 'failed');
      const now = options.now().toISOString();
      c.messages.push({
        id: `${c.id}_m${c.messages.length}`, mine: true, text: check.ok ? check.text : '', chip: input.chip, at: now, helped: false,
        masked: check.ok && check.masked, snap: input.attachSnap && g && canAttachSnap(g.lastSnapOn, options.now()) ? { url: g.photoUrl, day: g.day } : null,
      });
      c.readAt = now;
      return { ok: true, data: threadOf(c)! };
    })),
    answerChat: (chatId, accept) => run<ChatSummary>(() => {
      const c = chats.get(chatId);
      if (!c || c.status !== 'request_in') return fail('not_found', 'This request is no longer open.', 'request_gone');
      c.status = accept ? 'open' : 'declined';
      c.readAt = options.now().toISOString();
      return { ok: true, data: chatView(c)! };
    }),
    markReplyHelped: (chatId, messageId) => run<ChatThread>(() => {
      const c = chats.get(chatId);
      const m = c?.messages.find((x) => x.id === messageId);
      if (!c || !m || m.mine) return fail('not_found', 'This message is gone.');
      // The helper earns +5 XP once (on the server, for them).
      m.helped = true;
      return { ok: true, data: threadOf(c)! };
    }),
    setChatMuted: (chatId, muted) => run<ChatSummary>(() => {
      const c = chats.get(chatId);
      if (!c) return fail('not_found', 'This chat is no longer here.', 'chat_gone');
      c.muted = muted;
      return { ok: true, data: chatView(c)! };
    }),
    searchGrowers: (query) => run<GrowerHit[]>(() => {
      const now = options.now().getTime();
      if (!searchAllowed(searchTimes, now)) return fail('rate_limited', 'Searching too fast. Wait a minute and try again.', 'search_rate');
      if (normalizeSearch(query).length >= SEARCH_MIN_CHARS) searchTimes = [...searchTimes.filter((x) => now - x < 60_000), now];
      return {
        ok: true,
        data: searchGrowers([...growers.values()].filter((g) => g.id !== me.id), query).map((g) => {
          const growing = g.plants.find((p) => p.status !== 'harvested' && p.status !== 'failed');
          return {
            id: g.id, nickname: g.nickname, city: g.city, band: g.band, follow: g.follow, privacy: g.privacy,
            plant: growing && !g.photosHidden ? { plantId: growing.plantId, day: growing.day, totalDays: growing.totalDays } : null,
          };
        }),
      };
    }, []),
    getGrower: (gid) => run<GrowerProfile>(() => {
      const g = growers.get(gid);
      return g ? { ok: true, data: g } : fail('not_found', 'This grower is not available.');
    }),
    setFollow: (gid, on) => run<FollowState>(() => {
      const g = growers.get(gid);
      if (!g) return fail('not_found', 'This grower is not available.');
      if (on && g.follow === 'none' && locked('follow')) return lockedFail('follow');
      if (on && g.follow === 'none' && me.following >= LIMITS.follows) return fail('rate_limited', `You can follow up to ${LIMITS.follows} growers.`, 'follow_cap');
      if (g.blocked) return fail('validation', 'Unblock this grower first.', 'blocked');
      if (on && g.follow === 'none' && g.privacy !== 'public') {
        if (requestsToday.day !== today()) { requestsToday.day = today(); requestsToday.count = 0; }
        if (requestsToday.count >= FOLLOW_REQUESTS_PER_DAY) return fail('rate_limited', `You can send up to ${FOLLOW_REQUESTS_PER_DAY} follow requests a day.`, 'request_cap');
        requestsToday.count += 1;
      }
      const was = g.follow;
      g.follow = !on ? 'none' : g.privacy === 'followers' ? (was === 'following' ? 'following' : 'requested') : 'following';
      if (was !== 'following' && g.follow === 'following') { me.following += 1; g.followers += 1; }
      if (was === 'following' && g.follow === 'none') { me.following -= 1; g.followers -= 1; }
      return { ok: true, data: g.follow };
    }),
    getConnections: () => run<Connections>(() => {
      const plantOf = (gid: string) => {
        const g = growers.get(gid);
        const p = g?.plants.find((x) => x.status !== 'harvested' && x.status !== 'failed');
        return p ? { plantId: p.plantId, day: p.day, totalDays: p.totalDays } : null;
      };
      const followerIds = new Set(myFollowers.keys());
      const followers: ConnectionPerson[] = [...myFollowers.values()]
        .filter((f) => !growers.get(f.id)?.blocked)
        .map((f) => ({ id: f.id, nickname: f.nickname, city: f.city, role: f.role, follow: growers.get(f.id)?.follow ?? 'none', followsYou: true, plant: f.role === 'grower' ? plantOf(f.id) : null }));
      const following: ConnectionPerson[] = [...growers.values()]
        .filter((g) => g.follow === 'following' && !g.blocked)
        .map((g) => ({ id: g.id, nickname: g.nickname, city: g.city, role: 'grower' as const, follow: g.follow, followsYou: followerIds.has(g.id), plant: plantOf(g.id) }));
      return { ok: true, data: { followers, following } };
    }, { followers: [], following: [] }),
    getFollowRequests: () => run<FollowRequest[]>(() => requestsToShow(followRequests, me.privacy), []),
    answerFollowRequest: (rid, approve) => run<{ followers: number }>(() => {
      const r = followRequests.find((x) => x.id === rid);
      if (!r || me.privacy === 'public') return fail('not_found', 'This request is no longer open.', 'request_gone');
      followRequests = followRequests.filter((x) => x.id !== rid);
      if (approve && !myFollowers.has(r.fromId)) {
        myFollowers.set(r.fromId, { id: r.fromId, nickname: r.nickname, city: r.city, role: growers.has(r.fromId) ? 'grower' : 'watcher' });
        me.followers += 1;
      }
      return { ok: true, data: { followers: me.followers } };
    }),
    getPlantPage: (growId) => run<PlantPage>(() => {
      const item = feed.find((x) => x.growId === growId);
      const grower = item ? growers.get(item.growerId) : undefined;
      // Blocked either way: as if it did not exist (PRD 16.6).
      if (!item || !grower || grower.blocked) return fail('not_found', 'This plant is no longer shared.');
      if (grower.privacy !== 'public' && grower.follow !== 'following') return fail('forbidden', 'Only approved followers see this plant.', 'followers_only');
      const mine = cheers.find((c) => c.growId === growId && !c.removed && istDayKey(c.at) === today());
      const tally = zeroCheers();
      tally.adore = Math.ceil(item.cheers * 0.3); tally.bravo = Math.floor(item.cheers * 0.15); tally.amazing = Math.floor(item.cheers * 0.2); tally.aww = Math.floor(item.cheers * 0.05); tally.heart = item.cheers - tally.adore - tally.bravo - tally.amazing - tally.aww;
      const startedOn = addDays(today(), -(item.day - 1));
      // Arjun missed Day 4 and used a Freeze on Day 6 (sample variety).
      const extra = grower.nickname === 'Arjun' ? { missed: [4], frozen: [6] } : {};
      const days = sampleDays(startedOn, item.day, item.totalDays, { todayDone: true, ...extra }).map((d) => ({
        ...d,
        // Template lines are shown in the viewer's language; a grower's own words stay as written (PRD 16.6).
        caption: d.caption !== null && d.stage ? plantVoice({ locale: me.locale, stage: d.stage, day: d.day, seed: growId }) : null,
      }));
      // Today's stage is the one the grower tapped today, so the chip, the day card and the voice agree.
      const stageToday = days.find((d) => d.day === item.day)?.stage ?? item.stage;
      return {
        ok: true,
        data: {
          grow: { id: growId, plantId: item.plantId, day: item.day, totalDays: item.totalDays, status: 'done_today', startedOn },
          grower: { id: grower.id, nickname: grower.nickname, city: grower.city, band: grower.band },
          days,
          cheers: tally,
          myCheerToday: mine?.reaction ?? null,
          harvested: false,
          failed: false,
          stageToday,
          vitality: item.vitality,
          photosHidden: grower.photosHidden,
          inspired: (item.cheers % 7) + inspirations.filter((x) => x.inspirerId === grower.id && x.plantId === item.plantId).length,
        },
      };
    }),
    getReveals: () => run<RevealItem[]>(() => reveals
      .filter((r) => visibleReveal(r))
      .sort((a, b) => (a.endedOn < b.endedOn ? 1 : a.endedOn > b.endedOn ? -1 : 0))
      .map((r) => ({ growId: r.growId, growerNickname: growers.get(r.growerId)?.nickname ?? '', plantId: r.plantId, outcome: r.outcome, endedOn: r.endedOn })), []),
    getReveal: (growId) => run<HarvestReveal>(() => {
      const r = reveals.find((x) => x.growId === growId);
      const grower = r ? growers.get(r.growerId) : undefined;
      // Deleted, blocked or no longer shared: one neutral message, never why (PRD 16.6).
      if (!r || !grower || grower.blocked) return fail('not_found', 'This plant is no longer shared.', 'reveal_gone');
      if (grower.privacy !== 'public' && grower.follow !== 'following') return fail('forbidden', 'Only approved followers see this plant.', 'followers_only');
      const started = addDays(r.endedOn, -(r.days - 1));
      const reel = sampleDays(started, r.days, r.days, { todayDone: true })
        .filter((d) => r.outcome === 'harvested' || d.day <= r.checkIns)
        .map((d) => ({ day: d.day, photoUrl: null, caption: d.stage ? plantVoice({ locale: me.locale, stage: d.stage, day: d.day, seed: growId }) : null, stage: d.stage }));
      return {
        ok: true,
        data: {
          growId: r.growId, growerNickname: grower.nickname, plantId: r.plantId, outcome: r.outcome, endedOn: r.endedOn,
          grower: { id: grower.id, nickname: grower.nickname, city: grower.city, band: grower.band },
          days: r.days, checkIns: r.checkIns, streak: r.streak, amount: r.amount,
          reel, photosHidden: grower.photosHidden,
          learning: r.outcome === 'failed' && r.reason ? (({ happened, nextTime }) => ({ happened, nextTime }))(learningLog(r.reason, r.plantId)) : null,
          cheers: { ...r.cheers }, watchers: r.watchers, following: grower.follow === 'following',
        },
      };
    }),
    getFactOfDay: () => run<FactOfDay | null>(() => {
      const fact = factOfDay(FACT_LIBRARY, today(), { myPlants: active().map((g) => g.plantId), allowDrafts: true });
      return fact ? { fact, day: today() } : null;
    }),

    getStakes: () => run<WeatherStake[]>(() => {
      const now = options.now();
      return stakes
        .filter((x) => x.growerId !== me.id && !growers.get(x.growerId)?.blocked && !growers.get(x.growerId)?.muted)
        // Resolved stakes stay for a day after their window, so the watcher sees how it went.
        .filter((x) => !x.resolved || now.getTime() - new Date(x.openedAt).getTime() < 72 * 3600_000)
        .map((x) => ({ ...x, points: stakePoints(x.myPick, x.resolved) }))
        .sort((a, b) => Number(!!a.resolved) - Number(!!b.resolved) || Number(!!a.myPick) - Number(!!b.myPick) || (a.openedAt < b.openedAt ? 1 : -1));
    }, []),

    pickStake: (stakeId, pick, key) => run<WeatherStake>(() => once(`stake:${key}`, () => {
      const x = stakes.find((st) => st.id === stakeId);
      if (!x) return fail('not_found', 'This weather stake has ended.');
      if (pick !== 'survive' && pick !== 'struggle') return fail('validation', 'Pick survive or struggle.', 'bad_pick');
      const check = canPickStake(x, me.id, options.now());
      if (!check.ok) {
        const msg = { own: "You can't pick on your own plant.", picked: 'You already picked.', closed: 'Picks closed. It resolves from the next check-ins.', resolved: 'This stake has resolved.' }[check.reason];
        return fail('validation', msg, `stake_${check.reason}`);
      }
      x.myPick = pick;
      x.counts = { ...x.counts, [pick]: x.counts[pick] + 1 };
      return { ok: true, data: { ...x, points: stakePoints(x.myPick, x.resolved) } };
    })),

    getImpact: () => run<Impact>(() => {
      const now = options.now();
      const seed = sampleImpactSeed(now);
      const fromFeed = feed.map((x) => ({ growId: x.growId, startedOn: addDays(today(), -(x.day - 1)), harvestedOn: null, failedOn: null }));
      const helped = cheersHelped(
        [...seed.cheers, ...cheers.filter((c) => !c.removed).map((c) => ({ growId: c.growId, at: c.at.toISOString() }))],
        [...seed.plants, ...fromFeed],
        now,
      );
      return { helped, ...SAMPLE_COMMUNITY };
    }),

    getCheerState: () => run<CheerState>(() => cheerState()),

    cheer: (growId, reaction, key) => run<{ counted: boolean; total: number; countsForStreak: boolean; streakDay: boolean; state: CheerState }>(() => once(`cheer:${key}`, () => {
      const item = feed.find((x) => x.growId === growId);
      const g = item ? growers.get(item.growerId) : undefined;
      if (!item || !g || g.blocked) return fail('not_found', 'This plant is no longer shared.');
      if (item.growerId === me.id) return fail('validation', "Your own plants can't take your cheers.", 'own_plant');
      if (reaction !== null && !isCheerReaction(reaction)) return fail('validation', 'A cheer is one emoji.', 'bad_reaction');
      if (reaction !== null && locked('cheer') && !cheers.some((c) => c.growId === growId && istDayKey(c.at) === today())) return lockedFail('cheer');
      const now = options.now();
      // Today's cheer on this plant can be changed, taken back and given again (cheerChange); only a new one counts.
      const had = cheers.find((c) => c.growId === growId && istDayKey(c.at) === today());
      const change = cheerChange(had ? { reaction: had.reaction, removed: !!had.removed } : null, reaction);
      if (change !== 'new') {
        if (had && change === 'change' && reaction) { g.wallOfCheers[had.reaction] = Math.max(0, (g.wallOfCheers[had.reaction] ?? 0) - 1); g.wallOfCheers[reaction] = (g.wallOfCheers[reaction] ?? 0) + 1; had.reaction = reaction; }
        if (had && change === 'remove') { had.removed = true; item.cheers = Math.max(0, item.cheers - 1); g.wallOfCheers[had.reaction] = Math.max(0, (g.wallOfCheers[had.reaction] ?? 0) - 1); }
        if (had && change === 'restore' && reaction) { had.removed = false; had.reaction = reaction; item.cheers += 1; g.wallOfCheers[reaction] = (g.wallOfCheers[reaction] ?? 0) + 1; }
        return { ok: true, data: { counted: false, total: item.cheers, countsForStreak: false, streakDay: false, state: cheerState() } };
      }
      if (!reaction) return fail('validation', 'A cheer is one emoji.', 'bad_reaction');
      const check = checkCheer(cheers, { growerId: item.growerId, growId }, now);
      if (!check.ok) return fail('rate_limited', check.reason === 'daily_cap' ? `You have used all ${LIMITS.cheersPerDay} cheers today.` : 'You cheered this plant today.', check.reason);
      const before = cheerState().progress.done;
      cheers.push({ growerId: item.growerId, at: now, growId, reaction });
      item.cheers += 1;
      g.wallOfCheers[reaction] += 1;
      const after = cheerState();
      // The watcher-streak day is earned once, when today's target is first reached (PRD 6.4).
      const streakDay = !before && after.progress.done && !watcherDays.has(today());
      if (streakDay) {
        watcherDays.add(today());
        me.watcherStreak.current += 1;
        me.watcherStreak.longest = Math.max(me.watcherStreak.longest, me.watcherStreak.current);
        if (me.watcherStreak.current % 7 === 0) grant(CREDIT_EARN.watcher_streak_week ?? 10, 'watcher_streak_week', `wstreak:${today()}`);
      }
      return { ok: true, data: { counted: true, total: item.cheers, countsForStreak: check.countsForStreak, streakDay, state: cheerState() } };
    })),

    report: (targetId, reason, key) => run<{ id: string }>(() => once(`report:${key}`, () => {
      if (!REPORT_REASONS.includes(reason)) return fail('validation', 'Pick a reason.', 'bad_reason');
      const had = userReports.find((r) => r.targetId === targetId);
      if (had) return { ok: true, data: { id: had.id } };
      const r = { id: id('rep'), targetId, reason, at: options.now().toISOString() };
      userReports.push(r);
      return { ok: true, data: { id: r.id } };
    })),
    mute: (uid, on) => run<{ muted: boolean }>(() => {
      const g = growers.get(uid);
      if (!g) return fail('not_found', 'This grower is not available.');
      g.muted = on;
      return { ok: true, data: { muted: on } };
    }),
    block: (uid, on) => run<{ blocked: boolean }>(() => {
      const g = growers.get(uid);
      if (!g) return fail('not_found', 'This grower is not available.');
      g.blocked = on;
      // Blocking ends the follow both ways; cheers already counted stay (PRD 16.6).
      if (on && g.follow === 'following') { me.following = Math.max(0, me.following - 1); g.followers = Math.max(0, g.followers - 1); }
      if (on) g.follow = 'none';
      return { ok: true, data: { blocked: on } };
    }),

    // ── Community and rewards ──────────────────────────────────────────────
    getBoard: (q) => run<Board>(() => {
      const now = options.now();
      const t = today();
      const scope: BoardScope = q.scope;
      const plantId = scope === 'plant' ? (q.plantId ?? [...grows.values()][0]?.plantId ?? 'mustard') : null;
      const joined = new Set<BoardScope>([...(boardGroups.society ? ['society' as const] : []), ...(boardGroups.college ? ['college' as const] : [])]);
      const joinedGroup = scope === 'society' ? boardGroups.society : scope === 'college' ? boardGroups.college : null;
      const state = scopeState(scope, { browseOnly: me.browseOnly, joined, members: joinedGroup?.members ?? null });
      const bm = boardMonth(now);
      const group = scope === 'society' ? boardGroups.society : scope === 'college' ? boardGroups.college : null;
      const base = { who: q.who, scope, plantId, month: bm.month, resetsAt: bm.resetsAt.toISOString(), state, group };
      if (state !== 'ok') return { ...base, rows: [], me: null, insights: null };
      const myState = CITY_STATE[me.city] ?? null;
      const inScope = (p: BoardPlayer) => {
        if (growers.get(p.id)?.blocked) return false; // blocking hides both ways (PRD 16.6)
        switch (scope) {
          case 'city': return p.city === me.city;
          case 'state': return myState ? p.state === myState : true;
          case 'friends': return growers.get(p.id)?.follow === 'following';
          case 'rising': return p.city === me.city && isRising(p.joinedOn, t);
          case 'plant': return p.city === me.city && !!plantId && p.plants.includes(plantId);
          case 'society': return p.society && p.city === me.city;
          case 'college': return p.college;
        }
      };
      const players = boardPlayers.filter(inScope);
      const meIn = shownOnBoard(scope, { privateMode: me.privacy === 'private', publicBoards: settings.publicBoards })
        && (scope !== 'rising' || isRising(me.joinedOn, t))
        && (scope !== 'plant' || [...grows.values()].some((g) => g.plantId === plantId))
        && (q.who !== 'grower' || !locked('board'));
      const mine = myMonth(now);
      // Rank today and yesterday (points minus the drift) for the movement pills.
      const rank = (yesterday: boolean) => {
        if (q.who === 'grower') {
          const rows: MonthStats[] = players.map((p) => ({ userId: p.id, harvests: p.grower.harvests, validCheckInDays: Math.max(0, p.grower.days - (yesterday ? 1 + Math.max(0, p.drift % 4) : 0)), completedPlantTypes: p.grower.types, trustAverage: p.grower.trust - (yesterday ? p.drift * 4 : 0), longestStreak: p.grower.streak, lastCheckInAt: p.grower.lastAt }));
          if (meIn || !yesterday) rows.push({ ...mine.grower, validCheckInDays: Math.max(0, mine.grower.validCheckInDays - (yesterday ? 1 : 0)) });
          return rankBoard(rows);
        }
        const rows: WatcherMonth[] = players.map((p) => ({ userId: p.id, streakDays: Math.max(0, p.watcher.streakDays - (yesterday && p.drift > 0 ? 1 : 0)), distinctGrowers: p.watcher.growers + (yesterday ? p.drift : 0), lastCheerAt: p.watcher.lastAt }));
        if (meIn || !yesterday) rows.push({ ...mine.watcher, streakDays: Math.max(0, mine.watcher.streakDays - (yesterday ? 1 : 0)) });
        return rankWatchers(rows);
      };
      const nowRanks = rank(false);
      const prev = new Map(rank(true).map((r) => [r.userId, r.rank]));
      const myScore = nowRanks.find((r) => r.userId === me.id)?.score ?? 0;
      // Off public boards: you are taken out and the rest close up; only you see your score.
      const ranked = meIn ? nowRanks : rankWithout(nowRanks, me.id);
      const byId = new Map(players.map((p) => [p.id, p]));
      const rows: BoardRow[] = ranked.map((r) => {
        const p = byId.get(r.userId);
        const isMe = r.userId === me.id;
        return {
          rank: r.rank, userId: r.userId, nickname: isMe ? me.nickname : p?.nickname ?? '', city: isMe ? (settings.hideArea ? null : me.city) : p?.city ?? null,
          score: r.score, prevRank: prev.get(r.userId) ?? null, isMe, canOpen: !isMe && growers.has(r.userId),
          harvests: isMe ? me.harvests : p?.grower.harvests ?? 0,
          streak: q.who === 'grower' ? (isMe ? me.streak.longest : p?.grower.streak ?? 0) : (isMe ? mine.watcher.streakDays : p?.watcher.streakDays ?? 0),
        };
      });
      const meRow = rows.find((r) => r.isMe) ?? null;
      const reward = rewardEligible({ joinedOn: me.joinedOn, today: t, flagged: false });
      const above = meRow ? rows.filter((r) => r.rank < meRow.rank).at(-1) ?? null : null;
      const insights = meRow ? {
        history: [meRow.rank + 5, meRow.rank + 3, meRow.prevRank ?? meRow.rank, meRow.rank],
        topPercent: topPercent(meRow.rank, rows.length),
        toPass: pointsToPass(meRow.score, above?.score ?? null),
      } : null;
      return {
        ...base, rows,
        me: { rank: meRow?.rank ?? null, score: meRow?.score ?? myScore, prevRank: meRow?.prevRank ?? null, shown: !!meRow, reward },
        insights,
      };
    }),
    getHallOfFame: (who) => run<HallMonth[]>(() => hallMonths(who), []),
    getCertificates: () => run<Certificate[]>(() => myCertificates(), []),
    getCertificate: (id) => run<Certificate>(() => {
      if (!isCertificateNumber(id)) return fail('not_found', 'This certificate was not found.');
      const c = myCertificates().find((x) => x.id === id);
      return c ? { ok: true, data: c } : fail('not_found', 'This certificate was not found.');
    }),
    getBoardGroups: (kind) => run<BoardGroup[]>(() => (me.browseOnly && kind === 'society' ? [] : SAMPLE_GROUPS[kind].map((g) => ({ ...g }))), []),
    joinBoardGroup: (kind, groupId) => run<BoardGroup | null>(() => {
      if (groupId === null) { boardGroups[kind] = null; return { ok: true, data: null }; }
      if (kind === 'society' && me.browseOnly) return fail('validation', 'Society boards need your area.', 'no_area');
      const g = SAMPLE_GROUPS[kind].find((x) => x.id === groupId);
      if (!g) return fail('not_found', 'That group was not found.');
      boardGroups[kind] = { ...g };
      return { ok: true, data: boardGroups[kind] };
    }),
    getLedger: () => run(() => ledger, []),
    getWallet: () => run<Wallet>(() => {
      settleStreak();
      return { ...walletSummary(ledger, options.now()), freezes: { held: me.streak.freezes, cap: FREEZE_CAP } };
    }, { ...walletSummary([], options.now()), freezes: { held: 0, cap: FREEZE_CAP } }),
    getLedgerPage: (q) => run(() => ledgerPage(ledger, q), { entries: [], next: null, total: 0 }),
    getBadges: () => run<BadgeShelf>(() => { syncBadges(); return badgeShelf(badgeStats(), Object.fromEntries(badgeEarned)); }),
    getPolls: () => run(() => polls.filter((p) => p.audience === 'all' || me.role === 'grower').map(pollView), []),
    vote: (pollId, optionId) => run<Poll>(() => {
      const p = polls.find((x) => x.id === pollId);
      if (!p) return fail('not_found', 'This poll has closed.');
      const check = canVote(p, { role: me.role, now: options.now() });
      if (!check.ok) {
        return check.reason === 'voted' ? fail('validation', 'You already voted.', 'already_voted')
          : check.reason === 'closed' ? fail('validation', 'This poll has closed.', 'poll_closed')
          : fail('forbidden', 'This question is for growers.', 'not_for_you');
      }
      const opt = p.options.find((o) => o.id === optionId);
      if (!opt) return fail('validation', 'Pick one of the answers.');
      opt.votes += 1;
      p.myVote = optionId;
      if (p.city && optionId !== 'none') p.city.wanting += 1;
      return { ok: true, data: pollView(p) };
    }),
    setNotifyMe: (pollId, on) => run<Poll>(() => {
      const p = polls.find((x) => x.id === pollId);
      if (!p) return fail('not_found', 'This poll has closed.');
      if (!hasNotify(p.kind)) return fail('validation', 'There is nothing to notify about here.', 'no_notify');
      if (p.notifyMe !== on && p.city) p.city.notify += on ? 1 : -1;
      p.notifyMe = on;
      return { ok: true, data: pollView(p) };
    }),
    getPollPrompt: () => run<Poll | null>(() => {
      const p = pollDue();
      return { ok: true, data: p ? pollView(p) : null };
    }, null),
    /** Preview only: treat the garden as past Day 5, so the My Garden poll card can be seen. */
    devPollPrompt: (on: boolean) => { forcePrompt = on; },
    dismissPollPrompt: (pollId) => run<{ ok: true }>(() => {
      pollPromptShown.set(pollId, today());
      return { ok: true, data: { ok: true } };
    }),
    getIdeas: () => run(() => sortIdeas(ideas).map((i) => ({ ...i, title: say(i.title), body: say(i.body) })), []),
    upvoteIdea: (ideaId, on) => run<Idea>(() => {
      const i = ideas.find((x) => x.id === ideaId);
      if (!i) return fail('not_found', 'This idea is no longer on the board.');
      if (!canUpvote(i.status)) return fail('validation', 'This one has shipped.', 'shipped');
      if (i.mine !== on) i.votes += on ? 1 : -1;
      i.mine = on;
      return { ok: true, data: { ...i, title: say(i.title), body: say(i.body) } };
    }),
    recordInterest: (kind, ref) => run<{ counted: boolean }>(() => {
      const k = `${kind}:${ref}`;
      const counted = !interest.has(k);
      interest.add(k);
      return { ok: true, data: { counted } };
    }),
    getInbox: () => run(() => inboxView(inbox, 'all').map((i) => ({ ...i, title: say(i.title), body: say(i.body) })), []),
    markAllRead: () => run<{ count: number }>(() => {
      const n = unreadCount(inbox);
      for (const it of inbox) it.read = true;
      return { ok: true, data: { count: n } };
    }),
    markRead: (itemId) => run<InboxItem>(() => {
      const it = inbox.find((x) => x.id === itemId);
      if (!it) return fail('not_found', 'This message is gone.');
      it.read = true;
      return { ok: true, data: { ...it, title: say(it.title), body: say(it.body) } };
    }),
    getGames: () => run<GamesHub>(() => {
      const t = today();
      const todayOnly = splash.playsOn === t;
      return {
        splash: { bonusOpen: splashBonusOpen(splash.claimedOn, t), best: splash.best, todayScore: todayOnly ? splash.todayScore : null, plays: todayOnly ? splash.plays : 0 },
        soon: SOON_GAMES.map((g) => ({ id: g, interested: interest.has(`game:${g}`) })),
      };
    }),
    startSplash: () => run<SplashRound>(() => {
      if (locked('play')) return lockedFail('play');
      const roundId = id('sr');
      const seed = `${me.id}:${roundId}:${options.now().getTime()}`;
      splash.rounds.set(roundId, { seed, startedAt: options.now().getTime() });
      return { roundId, seed, startedAt: options.now().toISOString(), bonusOpen: splashBonusOpen(splash.claimedOn, today()), best: splash.best };
    }),
    finishSplash: (roundId, caught, pausedMs) => run<SplashResult>(() => {
      const round = splash.rounds.get(roundId);
      if (!round) return fail('not_found', 'This round has ended. Start a new one.', 'round_unknown');
      splash.rounds.delete(roundId);
      if (!splashTimingOk(round.startedAt, options.now().getTime(), pausedMs)) return fail('validation', 'That round did not run its 30 seconds, so it was not counted.', 'round_timing');
      const sc = splashScore(splashSchedule(round.seed), caught);
      if (!sc.valid) return fail('validation', 'That round could not be counted.', 'round_invalid');
      const t = today();
      if (splash.playsOn !== t) { splash.playsOn = t; splash.plays = 0; splash.todayScore = null; }
      splash.plays += 1;
      splash.todayScore = Math.max(splash.todayScore ?? 0, sc.score);
      const newBest = sc.score > splash.best;
      splash.best = Math.max(splash.best, sc.score);
      let reward: SplashResult['reward'] = null;
      if (sc.score > 0 && splashBonusOpen(splash.claimedOn, t)) {
        splash.claimedOn = t;
        reward = splashReward(sc.score);
        me.xp += reward.xp;
        settleLevel();
        if (reward.credits > 0) grant(reward.credits, 'game_bonus', `splash:${t}`, undefined, 'Splash');
      }
      return { ok: true, data: { score: sc.score, drops: sc.drops, golden: sc.golden, best: splash.best, newBest, reward } };
    }),
    getMyInsights: (range) => run<MyInsights>(() => {
      const now = options.now().toISOString();
      // One check-in a day across plants: the best outcome counts, with its photo health and plant.
      const rank = { pass: 0, soft_pass: 1, review: 2 } as const;
      const byDay = new Map<string, { outcome: 'pass' | 'soft_pass' | 'review'; plantId: PlantId }>();
      for (const [growId, rec] of history) {
        const plantId = grows.get(growId)?.plantId;
        if (!plantId) continue;
        for (const [d, r] of Object.entries(rec)) {
          const was = byDay.get(d);
          if (!was || rank[r.outcome] < rank[was.outcome]) byDay.set(d, { outcome: r.outcome, plantId });
        }
      }
      const checkIns = [...byDay].sort(([a], [b]) => a.localeCompare(b)).map(([day, c]) => ({
        day, outcome: c.outcome, plantId: c.plantId, minute: snapMinutes.get(day) ?? sampleMinute(day), health: sampleHealth(day, c.outcome),
      }));
      // Cheers on your plants: the totals by kind, spread over the days you snapped (the server keeps each one's day).
      const reactions = emptyReactions();
      for (const g of grows.values()) for (const k of CHEER_REACTIONS) reactions[k] += g.cheers[k];
      const total = Object.values(reactions).reduce((a, b) => a + b, 0);
      const snapped = checkIns.filter((c) => c.outcome !== 'review').map((c) => c.day);
      const cheersByDay: Record<string, number> = {};
      snapped.forEach((d, i) => { cheersByDay[d] = Math.floor(total / snapped.length) + (i < total % snapped.length ? 1 : 0); });
      const mine = active();
      const t = today();
      const inRange = new Set(windowDays(t, range));
      const plants = mine.map((g) => ({
        growId: g.id, plantId: g.plantId, day: g.day, total: g.totalDays,
        status: g.harvestReady ? 'ready' as const : g.status === 'at_risk' ? 'at_risk' as const : 'growing' as const,
        health: meanHealth(Object.entries(history.get(g.id) ?? {}).filter(([d]) => inRange.has(d)).map(([d, r]) => sampleHealth(d, r.outcome))),
        ready: readyWindow(g.plantId, g.day, t),
      }));
      // This week's care: today's from what you marked; earlier days stand in for the server's log (most steps done, the odd one missed).
      const care: CareRecord[] = [];
      for (const g of mine) {
        for (const day of weekOf(t)) {
          if (day > t) break;
          const n = g.day - daysBetween(day, t);
          if (n < 1) continue;
          const done = careDone.get(g.id);
          for (const c of careToday(g.plantId, n)) {
            care.push({
              growId: g.id, day, task: c.task,
              done: day === t ? !!done && done.day === t && done.tasks.has(c.task) : sampleHealth(`care:${g.id}:${day}:${c.task}`) >= 70,
            });
          }
        }
      }
      const attention: AttentionItem[] = [];
      for (const g of mine) {
        if (g.status === 'at_risk') attention.push({ kind: 'at_risk', growId: g.id, plantId: g.plantId, n: 0 });
        if (g.harvestReady) attention.push({ kind: 'harvest_ready', growId: g.id, plantId: g.plantId, n: 0 });
        if (g.needsHelp) attention.push({ kind: 'needs_help', growId: g.id, plantId: g.plantId, n: 0 });
        if (g.missedDays > 0) attention.push({ kind: 'missed', growId: g.id, plantId: g.plantId, n: g.missedDays });
        const recent = Object.keys(history.get(g.id) ?? {}).sort().slice(-3).map((d) => history.get(g.id)![d]!.outcome);
        const poor = recent.filter((o) => o === 'review').length;
        if (poor) attention.push({ kind: 'low_health', growId: g.id, plantId: g.plantId, n: poor });
      }
      const starts = [...grows.values()].map((g) => (g.joinedOn > g.startedOn ? g.joinedOn : g.startedOn)).sort();
      return ownInsights({
        today: today(), now, range, streak: me.streak, since: starts[0] ?? null, checkIns, pausedDays, frozenDays: [],
        finished: finishedGrows(), plants, attention, city: me.browseOnly ? null : me.city, rank: cityRank(), xp: me.xp,
        ledger: ledger.map((e) => ({ at: e.at, amount: e.amount })), credits: me.credits,
        cheersByDay, reactions, followers: me.followers, care,
      });
    }),
    /**
     * Preview only: set up what the next snap will tell (the streak splash's stories). Today's snaps are taken back so
     * the next snap is today's first, and the streak is set as if the grower last snapped:
     * continue: yesterday; freeze: two days ago with a freeze left (it saves yesterday); broken: three days ago with no
     * freeze (the streak ends, two days missed: no repair); pause: three days ago, with the two days between paused;
     * repair: two days ago with no freeze, so yesterday's miss ended the streak and it can be repaired with videos.
     */
    devStreakStory: (kind: 'continue' | 'freeze' | 'broken' | 'pause' | 'repair') => {
      const t = today();
      for (const g of grows.values()) {
        const rec = history.get(g.id);
        if (rec) delete rec[t];
        if (g.lastSnapOn === t) g.lastSnapOn = Object.keys(rec ?? {}).filter((d) => d < t).sort().at(-1) ?? null;
        refresh(g);
      }
      const back = kind === 'continue' ? 1 : kind === 'freeze' || kind === 'repair' ? 2 : 3;
      const last = addDays(t, -back);
      const run = Math.max(5, me.streak.current);
      pausedDays = kind === 'pause' ? [...new Set([...pausedDays, addDays(t, -2), addDays(t, -1)])].sort() : pausedDays.filter((d) => d >= t);
      streakDone = new Set(Array.from({ length: run }, (_, i) => addDays(last, -i)));
      const freezes = kind === 'freeze' ? Math.max(1, me.streak.freezes) : kind === 'broken' || kind === 'repair' ? 0 : me.streak.freezes;
      streakEng = { ...newStreak(freezes), current: run, longest: Math.max(run, me.streak.longest), lastCheckInDay: last, evaluatedThrough: last };
      me.streak = { current: run, longest: streakEng.longest, freezes };
      // This month's Freeze is already given (or used), so the story plays as set; no break or repair is left over.
      grantedMonth = t.slice(0, 7);
      lastBreak = null; unseenEvents = []; openRepair = null;
      lastCheckInDay = last;
    },
  };
}
