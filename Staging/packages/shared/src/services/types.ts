import type { SkyNow } from '../domain/sky.ts';
import type { StepProgress } from '../domain/steps.ts';
import type { StreakRun } from '../domain/streak.ts';
import type { StreakLog } from '../domain/streakCalendar.ts';
import type { CertRank } from '../domain/certificate.ts';
/**
 * The service contract every screen talks to (PRD 17.6 to 17.8).
 * Phases 1 to 5 use the sample-data implementation (mock/mockService.ts); Phase 6 swaps in Supabase
 * (row-level security, RPC and Edge Functions under /v1) behind this same interface, so screens never change.
 *
 * Rules for every method:
 * - Server time (IST) decides days, streaks and limits; the phone never does.
 * - Writes take an idempotency key where a retry could double-count (check-ins, cheers, votes, grants).
 * - Nothing here ever returns another user's exact location, distance, phone number or device data (PRD 15.7).
 */

import type { FertiliserChoice, Plant, PlantId } from '../domain/plants.ts';
import type { LedgerEntry } from '../domain/credits.ts';
import type { CheerReaction } from '../domain/watch.ts';
import type { PlantFact, StakePick, StakeWeather } from '../domain/feedExtras.ts';
import type { DayKey } from '../domain/time.ts';
import type { PostGate, PostKind, TalkBadge, TalkLimits, TalkSort, Verdict } from '../domain/talk.ts';
import type { AskLimits, AskState } from '../domain/ask.ts';
import type { BadgeShelf } from '../domain/badges.ts';
import type { SoonGame } from '../domain/splash.ts';
import type { Shop } from '../domain/shop.ts';
import type { MilestoneKind, ShareInput, ShareState } from '../domain/share.ts';
import type { SponsorPlacement, SponsorSlot } from '../domain/sponsors.ts';
import type { FeedReason } from '../domain/feedRank.ts';
import type { ChapterId, LevelView, PathNode } from '../domain/ladder.ts';
import type { AttentionKind, BalanceKey, DayMark, FeedingCompare, InsightRange, MyWeek, PaceRow } from '../domain/myInsights.ts';
import type { BoardScope, RewardCheck, ScopeState } from '../domain/boards.ts';
import type { FeedbackContext, FeedbackInput, LeaveReason } from '../domain/account.ts';
import type { LedgerFilter, LedgerPage, WalletSummary } from '../domain/wallet.ts';
import type { ExportRequest } from '../domain/privacy.ts';
import type { AppStatus } from '../domain/appStatus.ts';
import type { IdeaStatus, PollAudience, PollKind } from '../domain/polls.ts';
import type { IntroStory } from '../domain/profile.ts';
import type { Contact, ContactKind, MascotId } from '../domain/identity.ts';
import type { ConsentKey, MidCycleStage } from '../domain/onboarding.ts';
import type { MilestoneKey } from '../domain/checkin.ts';
import type { CareTask } from '../domain/hub.ts';
import type { LearnKind, LearnRegion, Season, SessionStatus } from '../domain/learn.ts';
import type { StreakCell, StreakStory } from '../domain/celebrate.ts';
import type { Locale } from '../theme/tokens.ts';
import type { HelpScore, Problem, Source, Symptom } from '../domain/doctor.ts';
import type { ChatStartCheck, ChatStatus, QuickQuestion, StruggleTag } from '../domain/chat.ts';
import type { DayForecast, MandiLabel, PartnerCard, PestEntry, PriceSummary, Recipe, WeatherCondition } from '../domain/insights.ts';
import type { FeedingCardState } from '../domain/hub.ts';
import type { HarvestAmount, ReelDay } from '../domain/harvest.ts';
import type { FailReason, MoveKind } from '../domain/failure.ts';
import type { RevealOutcome } from '../domain/reveal.ts';
import type { FollowRequest } from '../domain/discover.ts';

export type ServiceErrorKind = 'offline' | 'network' | 'server' | 'not_found' | 'forbidden' | 'rate_limited' | 'validation' | 'suspended' | 'maintenance';

export interface ServiceError { kind: ServiceErrorKind; message: string; retryable: boolean; code?: string }

export type Result<T> = { ok: true; data: T } | { ok: false; error: ServiceError };

export type Role = 'grower' | 'watcher';
export type PrivacyMode = 'public' | 'followers' | 'private';
/** The only distance anyone else ever sees (PRD 6.1, 15.7). */
import type { DistanceBand } from '../domain/area.ts';
export type { DistanceBand };

// ── Account ─────────────────────────────────────────────────────────────────

export interface Streak { current: number; longest: number; freezes: number }

export interface Me {
  id: string;
  nickname: string;
  role: Role;
  city: string; // the hub label; the only location ever shown to others
  locale: Locale;
  xp: number;
  harvests: number;
  credits: number;
  streak: Streak; // grower streak
  watcherStreak: Streak;
  permanentUnlocks: PlantId[];
  /**
   * The level the server keeps (ladder.ts levelState): XP floor and gate both reached, never lower than the highest
   * reached. Optional so an older server still works: the app falls back to levelFor(xp).
   */
  level?: LevelView;
  partnerSuggestions: boolean;
  privacy: PrivacyMode;
  browseOnly: boolean; // declined location: no location-based features (PRD 3.1)
  joinedOn: string; // IST day key
  followers: number;
  following: number;
  badges: string[]; // earned badge ids
  /** Plants started on this account, harvested and failed ones included (the profile's impact counter). */
  plantsGrown: number;
  pauseUsed: boolean; // the 3-day pause for the current crop cycle (PRD 2.4)
  /** The IST day of the latest harvest; with no plant growing, the streak rests 3 days after it (PRD 16.4). */
  lastHarvestOn?: string | null;
  /** The mascot you appear as (no photos). */
  mascot: MascotId;
  /** Your intro story as others see it on your profile (PRD 7.9); null until you write one. */
  intro?: IntroStory | null;
  /** Your number and email and whether each is confirmed; only on your own record, never on a public profile. */
  contact: Contact;
  /**
   * Step by step (steps.ts): which actions are open yet. Optional so an older server still works (everything open);
   * the server enforces the same rules and refuses a locked action with code 'step_locked'.
   */
  steps?: StepProgress;
}

/** A code sent to confirm a number or an email (only the masked value comes back). */
export interface ContactCodeRequest { requestId: string; kind: ContactKind; masked: string; resendInSec: number; expiresInSec: number }

export interface Consents { camera: boolean; location: boolean; notifications: boolean; storage: boolean; version: string; at: string | null }

export interface Settings {
  locale: Locale;
  reminderTime: string; // "HH:MM" IST, one combined daily reminder (PRD 9.1)
  digestTime: string; // social digest time
  /** The IST day the reminder or digest time last changed; a new time applies from the next day (PRD 16.7). */
  timesChangedOn?: string | null;
  quietHours: { start: string; end: string };
  eveningCare: boolean; // off by default (PRD 9.1)
  instantAlerts: boolean; // at most 2 a week (PRD 9.2)
  weatherStakes: boolean; // on by default, growers can opt out (PRD 6.9)
  dataSaver: boolean; // stills instead of loops, wifi-only autoplay (PRD 6.1)
  publicBoards: boolean; // opt out of public leaderboards (PRD 15.4)
  hideArea: boolean; // hide the city label (PRD 15.4)
  partnerSuggestions: boolean; // PRD 22.7
  locationPaused: boolean; // PRD 15.4: the phone stops reading location; check-ins still count
  notify: Record<'care' | 'social' | 'harvest' | 'sos' | 'polls', boolean>;
}

export interface OtpRequest { requestId: string; maskedPhone: string; resendInSec: number; expiresInSec: number }
export interface Session { userId: string; isNew: boolean; /** Signed in during the delete grace days: the account is back. */ restored?: boolean }
/**
 * Area (S04). GPS is turned into a hub label on the phone, so only the label is sent; a pincode is mapped the
 * same way. "skip" makes a browse-only account (PRD 3.1).
 */
export type AreaInput = { kind: 'gps'; city: string } | { kind: 'pincode'; pincode: string } | { kind: 'city'; city: string } | { kind: 'skip' };
export interface AreaResult { city: string | null; browseOnly: boolean }

export interface OnboardingInput {
  locale: Locale;
  dob: string; // IST day key; checked on the server too
  nickname: string;
  consents: Record<ConsentKey, boolean>;
  reminderTime: string;
  role: Role; // "Just watching for now" gives watcher
  /** The character picked on About you; left out keeps the one the account was given. */
  mascot?: MascotId;
  /**
   * The intro story from Say hello (two taps, PRD 7.9): the person's words in their language, built from what they
   * picked, and "What I'm growing" from their plants. Checked like any story (no numbers, links or handles).
   */
  intro?: { who?: string; why?: string; what?: string };
}

// ── Plants and garden ───────────────────────────────────────────────────────

export interface CatalogEntry {
  plant: Plant;
  state: 'open' | 'growing' | 'locked';
  /** Why an open plant is open: a launch plant, or earned (XP, harvests or credits) for good (PRD 4.3). */
  via?: 'launch' | 'earned';
  /** Tier 1 to 4 plants: the free path with the grower's progress, and the early-unlock price in credits (PRD 4.3, 10.2). */
  unlock?: {
    tier: 1 | 2 | 3 | 4;
    xp: { have: number; need: number };
    harvests: { have: number; need: number } | null;
    ratio: number;
    credits: number;
  };
}

/** Start a plant (S20): every plant, plus what decides whether a new grow can start. The server decides entitlement. */
export interface Catalog {
  entries: CatalogEntry[];
  slots: { used: number; total: number; next: { slot: number; xp: number; orFirstHarvest: boolean } | null };
  credits: number;
}

export type StartMode = 'today' | 'already';

export interface StartPlantInput {
  plantId: PlantId;
  mode: StartMode;
  /** Already growing: planted X days ago, or a visual stage (PRD 3.2). */
  since?: { daysAgo: number } | { stage: MidCycleStage };
  fertiliser?: FertiliserChoice;
  inspiredBy?: string; // Grow this too: the original grower's id (PRD 6.6)
  /** A restart after a failed crop (PRD 5.5): within 48 hours it keeps the streak. */
  restartOf?: string;
}

export type GrowStatus = 'snap_today' | 'done_today' | 'at_risk' | 'paused' | 'harvested' | 'failed';

export interface Grow {
  id: string;
  plantId: PlantId;
  startedOn: string; // IST day key
  day: number; // Day N of cycle
  totalDays: number;
  status: GrowStatus;
  fertiliser: FertiliserChoice | null;
  nextTask: string;
  photoUrl: string | null;
  joinedOn: string; // IST day the plant was added to Nel (a mid-cycle join may start later than startedOn)
  lastSnapOn: string | null; // IST day of the last counted snap
  harvestReady: boolean; // from the earliest harvest day (PRD 16.5)
  optionalToday: boolean; // slow crop snapped yesterday: today's snap is optional (PRD 5.2)
  missedDays: number; // unpaused days in a row without a snap, not counting today
  needsHelp: boolean; // 3 days unchecked (PRD 16.4)
  pausedUntil: string | null; // last paused day, when today is paused
}

export type Stage = 'sown' | 'sprouted' | 'first_leaves' | 'ready';

export interface DayEntry {
  day: number;
  date: string; // IST day key
  outcome: CheckInOutcome['kind'] | 'missed' | 'frozen' | 'paused' | 'upcoming' | 'today' | 'not_tracked';
  photoUrl: string | null;
  caption: string | null; // the plant's daily voice
  stage: Stage | null;
}

export interface GrowDetail extends Grow {
  days: DayEntry[];
  stage: Stage;
  visibility: PrivacyMode;
  movesUsed: number; // of 2 (PRD 16.2 "Move my plant (limited)")
  pauseUsed: boolean; // each crop can be paused once (PRD 5.2)
  lastMovedOn: string | null; // 7 days between moves (PRD 13)
  /** Until when a wrong pick can be swapped for another plant, once (PRD 16.5); null when it cannot. */
  changeableUntil?: string | null;
  /** nextOn stays null until the expert sets the timing for this plant (PRD 4.4: no invented schedule). */
  feeding: { choice: FertiliserChoice | null; lastFedOn: string | null; nextOn: string | null; options: FertiliserChoice[]; potted: boolean };
  cheers: Record<CheerReaction, number>;
  watchers: number;
  /** Today's care steps (PRD 4.1); marking them never touches the streak. */
  careToday: Array<{ task: CareTask; times: number; done: boolean }>;
}

/** What the camera sends. The server re-checks everything; the phone never decides the day. */
export interface CaptureMeta {
  session: string; // capture-session token from getCaptureContext (PRD 13.2); expires after SESSION_MINUTES
  capturedAt: string; // device time, ISO; the server stamps its own time
  offline: boolean; // taken offline and queued (PRD 16.3, 12-hour rule)
  stage?: Stage; // the optional quick Stage tap (PRD 7.1)
  lightOk: boolean;
  sharpOk: boolean | null; // null when the phone could not check
  plantFound: boolean | null;
  motionOk: boolean | null; // the clip moved (leaf sway, mist, hand)
  clipOk: boolean; // false: the clip failed but the photo worked, accepted with a soft flag (PRD 16.3)
  glare: boolean;
  anchorScore: number; // 0..1 match with the Day-1 ghost outline (PRD 13)
  locationPass: 'pass' | 'weak' | 'off';
  /**
   * Offline snaps only: milliseconds between receiving the capture session and taking the snap, from the phone's
   * monotonic clock. The server dates the snap as session time + elapsed, never by the device clock (PRD 13.2).
   */
  elapsedMs?: number;
  /**
   * The picture fingerprint (16 hex digits) made on the phone (founder, 29 Dec 2026). Daily photos stay in the
   * grower's journal; the server keeps only this, to spot the very same image sent on two days.
   */
  print?: string | null;
  /** Staging only: the local photo, so the sample garden can show it. Production never uploads a daily snap. */
  photoUri?: string;
}

/** One plant the camera can snap right now. */
export interface CaptureTarget {
  growId: string;
  plantId: PlantId;
  day: number;
  totalDays: number;
  firstSnap: boolean; // no snap yet: this one becomes the Day-1 anchor (PRD 13.2)
  ghostUrl: string | null; // last snap, shown faintly to line up (PRD 5.1)
  status: GrowStatus;
}

/** Opened with the camera. Server time decides the day; the session token ties the snap to this opening. */
export interface CaptureContext {
  session: string;
  expiresAt: string;
  serverTime: string;
  morning: boolean; // 7 to 10 AM IST: double XP (PRD 5.2)
  targets: CaptureTarget[]; // plants still to snap today
  doneToday: number; // plants already snapped today
}

/** What a counted snap earned (PRD 5.2, 5.3, 10.1). */
/** A level just reached (paid once): for the level-up moment and the climbing path. */
export interface LevelUp { n: number; chapter: ChapterId; chapterStart: boolean; credits: number; slots: number | null; tiers: Array<1 | 2 | 3 | 4> }

/** The climbing path: where you stand and the ladder around it (ladder.ts levelPath). */
export interface LadderView { level: LevelView; levels: PathNode[]; total: number }

export interface CountedSnap {
  /** Levels this snap reached (usually none). */
  levelUps?: LevelUp[];
  plantDay: number; // the plant's Day N that counted
  streak: number; // grower streak after this snap
  xp: number; // check-in XP (doubled in the Morning Window); 0 if another plant already counted today
  morning: boolean;
  bonusXp: number; // streak-day bonus (Day 5, 7, 10)
  milestone: MilestoneKey | null;
  milestoneXp: number;
  credits: number;
  caption: string | null; // the plant's daily voice, in the person's language (PRD 6.8); null when the grower turned it off
  late: boolean; // sent later from the offline queue, counted for the day it was taken
  /** How this snap moved the streak, for the splash: start, grow, saved by a freeze, restart, back, again. */
  story: StreakStory;
  /** The last seven days of the grower's streak, today last. */
  week: StreakCell[];
  freezesLeft: number;
  longest: number;
}

/** Result states (S31): pass, soft pass, held for review, retake, queued offline (kept on the phone). */
export type CheckInOutcome =
  | ({ kind: 'pass' } & CountedSnap)
  | ({ kind: 'soft_pass'; hint: string } & CountedSnap)
  | { kind: 'review'; streak: number; message: string }
  | { kind: 'rejected'; reason: 'blurry' | 'too_dark' | 'no_plant' | 'already_today'; hint: string }
  | { kind: 'queued'; expiresInHours: number };

/** Harvest (PRD 5.4, S23). Today's counted snap is the final photo, so the input is only how much came off. */
export interface HarvestInput { amount: HarvestAmount }
export interface PastCrop { growId: string; plantId: PlantId; status: 'harvested' | 'failed'; endedOn: string; days: number; photoUrl: string | null }
/** "How I used it" (PRD 7.11): one photo and a one-line caption, public to watchers. */
export interface Dish { caption: string; photoUri: string; postedOn: string }
export interface HarvestResult {
  growId: string;
  plantId: PlantId;
  harvestedOn: string; // IST day key
  days: number;
  checkIns: number;
  streak: number;
  amount: HarvestAmount;
  xp: number;
  credits: number;
  firstHarvest: boolean;
  badges: string[];
  /** The plant's counted days, for the glow-up (photos where they were kept). */
  reel: ReelDay[];
  /** A new plant slot opened with this harvest. */
  slotUnlocked: boolean;
  nextSlot: { slot: number; xp: number; orFirstHarvest: boolean } | null;
  /** Levels this harvest reached (usually none). */
  levelUps?: LevelUp[];
  /** The one-tap next plant. */
  next: PlantId;
  dish: Dish | null;
  /** The admin can turn the recipe challenge off (PRD 7.11). */
  dishOpen: boolean;
}
/** Crop failed (PRD 5.5, S24): kept as a learning log, with a 48-hour window to restart and keep the streak. */
export interface FailResult {
  growId: string;
  plantId: PlantId;
  reason: FailReason;
  failedOn: string; // IST day key
  failedAt: string; // ISO
  /** Restart before this instant (ISO, 48 hours on) and the streak is kept. */
  restartBy: string;
  credits: number;
  badge: string | null;
  days: number;
  checkIns: number;
  streak: number;
  learning: { happened: string; nextTime: string };
  easier: PlantId;
}

// ── Watch and social ────────────────────────────────────────────────────────

export interface FeedItem {
  id: string;
  /**
   * What reaches the feed (founder, 29 Dec 2026): 'status', a photo-free "Snapped today · Day N" card from a grower
   * you can cheer; 'milestone' or 'weekly', a post the grower chose to share, with a collage of journal photos.
   */
  kind: 'status' | 'milestone' | 'weekly';
  /** The collage photos of a post, oldest first (none on a status card). */
  photos: string[];
  /** What a milestone post celebrates. */
  milestone: { kind: MilestoneKind; value: number } | null;
  /** The grower's own line on a post ('' when none): up to 200 characters on 4 lines (SHARE_CAPTION_MAX). */
  note: string;
  /** Day N of the grow for each collage photo, in the same order (oldest first); missing on older posts. */
  photoDays?: number[];
  growId: string;
  growerId: string;
  growerNickname: string;
  city: string;
  /** Only for growers in your city; null for another city, where the city label alone is shown. */
  distanceBand: DistanceBand | null;
  plantId: PlantId;
  day: number;
  totalDays: number;
  caption: string; // the plant's daily voice
  cheers: number;
  loopUrl: string | null;
  /** The newest days of this grow for the 3-second loop (PRD 6.1), oldest first. `photoUrl` is null when the grower keeps photos private. */
  loop: LoopFrame[];
  /** The green vitality score, 0 to 100: feedback on the plant, never a ranking (PRD 6.1). */
  vitality: number;
  /** An admin-seeded Welcome Crew grower, who cheers new growers' posts in their first week (PRD 6.1 cold start). */
  welcomeCrew: boolean;
  postedAt: string;
  stage: Stage;
  language: Locale;
  /** Why it is on this page (`buildFeed`): your own, someone you follow, the day's most cheered, nearby, or suggested. */
  reason?: FeedReason;
}

/** The share state with the plants I could post about. */
export interface ShareView extends ShareState {
  grows: Array<{ growId: string; plantId: PlantId; day: number }>;
}

export interface LoopFrame { day: number; photoUrl: string | null }

/** The plant fact of the day (PRD 6.7). */
export interface FactOfDay { fact: PlantFact; day: DayKey }

/** A weather stake (PRD 6.9): city-level weather only, never the grower's spot. */
export interface WeatherStake {
  id: string;
  growId: string;
  growerId: string;
  growerNickname: string;
  plantId: PlantId;
  city: string;
  weather: StakeWeather;
  /** The reading that opened it: °C for heat, mm in a day for rain, % humidity for a humid spell. */
  value: number;
  openedAt: string;
  resolvesBy: DayKey;
  counts: Record<StakePick, number>;
  myPick: StakePick | null;
  resolved: StakePick | null;
  /** Points this watcher earned once it resolved. */
  points: number;
}

/** The impact counter (PRD 6.10): the watcher's own number and two community counters. */
export interface Impact { helped: number; growingNow: number; harvestsThisMonth: number }

export type FollowState = 'none' | 'following' | 'requested';

/** A grower found by nickname (Part 34): city and distance band only, never finer (PRD 15.7). */

/** The other grower in a chat: nickname, city and distance band only (PRD 7.13, 15.7). */
export interface ChatPeer { id: string; nickname: string; city: string | null; band: DistanceBand | null }

/** A Learning Hub contributor (PRD 7.8): verified after the admin checks identity and the release form. */
export interface LearnExpert { id: string; name: string; role: string; verified: boolean; city: string | null }

/** A Learning Hub item: title and text in the app language; a video is spoken in one language, with subtitles. */
export interface LearnItem {
  id: string;
  kind: LearnKind;
  title: string;
  summary: string;
  /** Short paragraphs (a field tip, a myth and the fact, an interview's key points). */
  body: string[];
  plantIds: PlantId[];
  seasons: Season[];
  regions: LearnRegion[];
  language: Locale;
  subtitles: Locale[];
  expert: LearnExpert;
  /** A YouTube link (the only video host); null on text items and in sample data. */
  videoUrl: string | null;
  minutes: number;
  publishedAt: string;
  pinned: boolean;
  saved: boolean;
  /** The Ask a farmer question this answers. */
  answers: string | null;
}

export interface QnaSession {
  id: string;
  title: string;
  expert: LearnExpert;
  startsAt: string;
  minutes: number;
  /** A YouTube Live link once the admin schedules it; chat is off, reactions only. */
  liveUrl: string | null;
  status: SessionStatus;
  questionsCloseAt: string;
}

export interface QnaQuestion {
  id: string;
  text: string;
  plantId: PlantId | null;
  votes: number;
  myVote: boolean;
  mine: boolean;
  status: 'open' | 'picked' | 'answered';
  askedAt: string;
  askedBy: string;
  /** The Hub item with the answer, once published. */
  answerId: string | null;
  masked: boolean;
}

export interface LearnHub { items: LearnItem[]; savedCount: number; session: QnaSession | null; openQuestions: number }
export interface QnaBoard { session: QnaSession; questions: QnaQuestion[]; askedThisMonth: number; votedToday: number; closed: boolean }

/** Ask a farmer v1 (30 Dec 2026): one question at a time, answered by a verified farmer, readable by everyone. */
export interface AskFarmer { id: string; name: string; role: string; city: string | null; verified: boolean }
export interface AskAnswer { by: AskFarmer; text: string; at: string }
export interface AskQuestion {
  id: string;
  text: string;
  plantId: PlantId | null;
  /** The grow's day when asked, if it was asked about one of your plants. */
  day: number | null;
  /** City only, never finer. */
  city: string | null;
  withSnap: boolean;
  state: AskState;
  askedAt: string;
  /** IST day the answer is promised by. */
  answerBy: string;
  masked: boolean;
  answer: AskAnswer | null;
  helped: boolean;
}
export interface AskAnswered { id: string; question: string; plantId: PlantId | null; answer: AskAnswer; meToo: number; myMeToo: boolean; answeredAt: string }
export interface AskBoard {
  farmers: AskFarmer[];
  farmersTotal: number;
  /** Your open question, or your latest answer until you ask another. */
  mine: AskQuestion | null;
  answered: AskAnswered[];
  limits: AskLimits;
  paused: boolean;
}
export interface AskInput { text: string; plantId: PlantId | null; withSnap: boolean; force?: boolean }

/** Grow Talk (founder, 30 Dec 2026): text-only rooms per plant and category. All text comes in the app language. */
export interface TalkCategory { key: string; title: string; icon: string }
export interface TalkRoomCard {
  id: string; plantId: PlantId; category: TalkCategory; number: number; question: string;
  posts: number; newCount: number; lastAt: string | null; hasSummary: boolean;
}
export interface TalkRooms { plantId: PlantId; rooms: TalkRoomCard[]; myPlants: PlantId[]; myths: number; catalogVersion: number }
export interface TalkExpert { name: string; org: string }
export interface TalkNote { verdict: Verdict | null; text: string; by: TalkExpert; checkedOn: string }
export interface TalkAuthor { id: string; nickname: string; badge: TalkBadge; org: string | null; city: string | null; character: string | null }
export interface TalkPost {
  id: string; roomId: string; parentId: string | null; kind: PostKind; text: string; author: TalkAuthor;
  /** "YYYY-MM" on IST: shown as "Chennai · Dec" so a tip is read with its season. */
  month: string; createdAt: string; helped: number; myHelped: boolean; mine: boolean; solved: boolean;
  symptoms: Array<{ key: string; label: string }>; note: TalkNote | null;
  /** Replies to a question or tip (one level), oldest first; at most 3 come with the thread, `replyCount` says how many in all. */
  replies: TalkPost[]; replyCount: number;
}
export interface TalkRoomDetail extends TalkRoomCard {
  picture: { normal: string; problem: string; ref: string } | null;
  symptoms: Array<{ key: string; label: string }>;
  summary: { text: string; by: TalkExpert; checkedOn: string } | null;
}
export interface TalkPage { room: TalkRoomDetail; posts: TalkPost[]; next: string | null; total: number; gate: PostGate; limits: TalkLimits; postedToday: number; helpedToday: number }
export interface TalkPostInput { roomId: string; parentId: string | null; kind: PostKind; text: string; symptoms: string[] }
export interface MythCard { id: string; category: TalkCategory; claim: string; answered: MythAnswer | null }
export interface MythAnswer { guess: Verdict; verdict: Verdict; note: string; by: TalkExpert; checkedOn: string; result: 'right' | 'close' | 'wrong' }
export interface MythDeck { cards: MythCard[]; answered: number; right: number }

/** One chat in Messages (S49). */
export interface ChatSummary {
  id: string;
  peer: ChatPeer;
  plantId: PlantId;
  /** Both Day N counters, pinned at the top of the chat; null once that plant has ended. */
  myDay: number | null;
  theirDay: number | null;
  status: ChatStatus;
  tag: StruggleTag | null;
  lastText: string;
  lastChip: QuickQuestion | null;
  lastAt: string;
  lastMine: boolean;
  unread: number;
  muted: boolean;
}

/** A message: up to 200 characters, an optional quick question, today's snap by reference (no new media). */
export interface ChatMessage {
  id: string;
  mine: boolean;
  text: string;
  chip: QuickQuestion | null;
  snap: { url: string | null; day: number } | null;
  at: string;
  /** "That helped" on their reply (+5 XP for them, once). */
  helped: boolean;
  /** Contact details were masked in this message. */
  masked: boolean;
}

export interface ChatThread { chat: ChatSummary; messages: ChatMessage[]; sentToday: number }

/** A grower you could ask on a plant's page (up to 5) or from a profile. */
export interface ChatCandidate { id: string; nickname: string; city: string | null; band: DistanceBand | null; day: number; mutual: boolean; check: ChatStartCheck; chatId: string | null }

export interface ChatStart { growerId: string; growId: string; text: string; chip: QuickQuestion | null; tag: StruggleTag | null; attachSnap: boolean }
export interface ChatSend { text: string; chip: QuickQuestion | null; attachSnap: boolean }

export interface GrowerHit {
  id: string;
  nickname: string;
  city: string | null;
  band: DistanceBand | null;
  follow: FollowState;
  privacy: PrivacyMode;
  /** What they grow now, for one line under the name; null when nothing is growing or photos are hidden. */
  plant: { plantId: PlantId; day: number; totalDays: number } | null;
}

/** Someone in your followers or following list. City only, never finer. */
export interface ConnectionPerson {
  id: string;
  nickname: string;
  city: string | null;
  role: 'grower' | 'watcher';
  /** Your follow towards them (watchers have no plants to follow: always none). */
  follow: FollowState;
  /** They follow you. */
  followsYou: boolean;
  /** What they grow now, for the row's second line. */
  plant: { plantId: PlantId; day: number; totalDays: number } | null;
}
export interface Connections { followers: ConnectionPerson[]; following: ConnectionPerson[] }

export interface GrowerProfile {
  id: string;
  nickname: string;
  city: string | null; // null when the grower hides the area label
  band: DistanceBand | null;
  /** The grower intro story (PRD 7.9): three cards or a short video; null when they have not made one. */
  intro: IntroStory | null;
  privacy: PrivacyMode;
  follow: FollowState;
  followers: number;
  streak: Streak;
  badges: string[];
  plants: Array<Pick<Grow, 'id' | 'plantId' | 'day' | 'totalDays' | 'status'>>;
  harvests: number;
  wallOfCheers: Record<CheerReaction, number>;
  /** Distinct watchers who cheered. */
  cheerers: number;
  /** Top cheerers' nicknames, only when the grower opted in (PRD 6.3); otherwise null. */
  topCheerers: string[] | null;
  /** The grower turned off "Let watchers see my plant photos": plants show without pictures. */
  photosHidden: boolean;
  blocked: boolean;
  /** Muted: hidden from your feeds, still followed, and they are not told. */
  muted: boolean;
  /** The mascot they appear as. */
  mascot: MascotId;
  /** Phone and email both confirmed: the green tick. Never the details themselves. */
  verified: boolean;
}

export interface PlantPage {
  grow: Pick<Grow, 'id' | 'plantId' | 'day' | 'totalDays' | 'status' | 'startedOn'>;
  grower: Pick<GrowerProfile, 'id' | 'nickname' | 'city' | 'band'>;
  days: DayEntry[];
  cheers: Record<CheerReaction, number>;
  myCheerToday: CheerReaction | null;
  harvested: boolean;
  failed: boolean;
  /** The grower's optional quick stage tap today (PRD 7.1). */
  stageToday: Stage | null;
  vitality: number;
  /** The grower keeps plant photos private: the page shows days without pictures. */
  photosHidden: boolean;
  /** People who started this plant with Grow this too from this grower (PRD 6.6). */
  inspired: number;
}

/** A plant you follow that ended in the last week: a Harvest reveal, or a Learning reveal. */
export interface RevealItem {
  growId: string;
  growerNickname: string;
  plantId: PlantId;
  outcome: RevealOutcome;
  endedOn: DayKey;
}

/** The reveal page (PRD 7.2, S18): the glow-up, final stats and the Wall of cheers. */
export interface HarvestReveal extends RevealItem {
  grower: Pick<GrowerProfile, 'id' | 'nickname' | 'city' | 'band'>;
  days: number;
  checkIns: number;
  streak: number;
  /** How much came in; null on a failed crop. */
  amount: HarvestAmount | null;
  /** The days for the glow-up (photos where the grower kept them). */
  reel: ReelDay[];
  photosHidden: boolean;
  /** Learning reveal: what probably happened and what to try next time; null on a harvest. */
  learning: { happened: string; nextTime: string } | null;
  cheers: Record<CheerReaction, number>;
  watchers: number;
  following: boolean;
}

/** Cheers today (PRD 6.3, 6.4): what you cheered, toward the watcher streak, and how many are left. */
export interface CheerState {
  today: Array<{ growId: string; growerId: string; reaction: CheerReaction }>;
  progress: { growers: number; target: number; done: boolean };
  remaining: number;
  watcherStreak: Streak;
}

export type ReportReason = 'spam' | 'unsafe' | 'location' | 'impersonation' | 'self_harm' | 'other';

// ── Community and account ───────────────────────────────────────────────────

/** One row of a leaderboard (PRD 10.3): nicknames and the city label only, never anything finer. */
export interface BoardRow {
  rank: number;
  userId: string;
  nickname: string;
  /** City label; null when the player hides it. */
  city: string | null;
  score: number;
  /** Yesterday's rank on the same board, for the movement pill; null when new to it. */
  prevRank: number | null;
  isMe: boolean;
  /** The player's profile can be opened (private profiles cannot). */
  canOpen: boolean;
  /** Growers: harvests and longest streak this month. Watchers: watcher streak days (in streak). */
  harvests: number;
  streak: number;
}
/** A society or college; members is how many people chose it (the board opens at BOARD_MIN_PEOPLE). */
export interface BoardGroup { id: string; name: string; members: number }
/** Views of your own place on a board, for everyone. Never changes the public board. */
export interface BoardInsights { history: number[]; topPercent: number; toPass: number | null }
export interface Board {
  who: Role;
  scope: BoardScope;
  plantId: PlantId | null;
  /** "2026-12", in IST. */
  month: string;
  resetsAt: string;
  state: ScopeState;
  /** The society or college you joined for that board; only you see its name. */
  group: BoardGroup | null;
  rows: BoardRow[];
  /** Your place, even when you are off public boards (then rank is null and only you see the score). */
  me: { rank: number | null; score: number; prevRank: number | null; shown: boolean; reward: RewardCheck } | null;
  insights: BoardInsights | null;
}
export interface Wallet extends WalletSummary {
  /** Freezes held and the most a grower can hold (one a month, free; never bought). */
  freezes: { held: number; cap: number };
}

export interface HallMonth { month: string; rows: BoardRow[] }

/**
 * A Hall of Fame certificate (S47b): yours, for a top-3 place in a closed month. Issued once at month close and
 * valid for life. Nickname and city only, like the boards.
 */
export interface Certificate {
  /** The certificate number, e.g. NEL-HOF-2611-G2-M4XD (also its id). */
  id: string;
  month: string;
  who: Role;
  rank: CertRank;
  nickname: string;
  city: string | null;
  score: number;
  /** Growers: harvests that month; null for watchers. */
  harvests: number | null;
  /** Growers: longest streak that month. Watchers: watcher streak days. */
  streak: number;
  /** YYYY-MM-DD, the 1st of the month after. */
  issuedOn: string;
}

export interface Poll {
  id: string;
  kind: PollKind;
  audience: PollAudience;
  question: string;
  /** Counts are null until you vote or the poll closes, so they cannot steer a vote (S34). */
  options: Array<{ id: string; label: string; votes: number | null }>;
  totalVotes: number | null;
  myVote: string | null;
  closesAt: string;
  notifyMe: boolean; // interest signal (PRD 7.6)
  /** For polls that decide a build: the threshold (goal) and where your city stands now. */
  threshold: { city: string; goalPct: number; goalNotify: number; nowPct: number; nowNotify: number; met: boolean } | null;
}

/** The ideas board (PRD 7.6): candidate features people upvote, with where each stands. */
export interface Idea { id: string; title: string; body: string; status: IdeaStatus; votes: number; mine: boolean }

export type InboxKind = 'care' | 'harvest_reveal' | 'streak' | 'social' | 'poll' | 'system' | 'partner' | 'snap';
export interface InboxItem { id: string; kind: InboxKind; title: string; body: string; at: string; read: boolean; link: string | null }

export interface GamesHub {
  splash: { bonusOpen: boolean; best: number; todayScore: number | null; plays: number };
  soon: Array<{ id: SoonGame; interested: boolean }>;
}
export interface SplashRound { roundId: string; seed: string; startedAt: string; bonusOpen: boolean; best: number }
export interface SplashResult {
  score: number; drops: number; golden: number; best: number; newBest: boolean;
  /** The daily bonus, when this round earned it; null when it was earned earlier today. */
  reward: { xp: number; credits: number } | null;
}

/** A headline number, the same number for the period before, and a short series (at most 14 points) for its mini chart. */
export interface InsightKpi { value: number; prev: number | null; series: number[] }

/** Something to act on now; `growId` is null in the sample. `n`: days missed, or snaps that looked poor. */
export interface AttentionItem { kind: AttentionKind; growId: string | null; plantId: PlantId; n: number }

/**
 * My insights (PRD 22.8.3, S57): the analytics home, free for every grower (founder, 29 Dec 2026). `range` drives the score, the headline numbers,
 * rhythm, snap health and weather; the calendar, plants, rank and credits keep their own spans.
 * A section is null when there is nothing yet; the screen says what will fill it.
 */
export interface MyInsights {
  asOf: string;
  range: InsightRange;
  score: { value: number; prev: number | null; consistency: number; health: number; morning: number };
  attention: AttentionItem[];
  /** Check-ins, average snap health, cheers received and credits earned in the range; counts are totals per point. */
  kpis: { checkIns: InsightKpi; health: InsightKpi; cheers: InsightKpi; credits: InsightKpi };
  streak: { current: number; longest: number; weeks: DayMark[][]; counted: number };
  rhythm: { byWeekday: number[]; byHour: number[]; best: { hour: number; share: number } | null } | null;
  /** Each check-in's photo health, 0 to 100, oldest first. */
  health: { dots: Array<{ day: DayKey; score: number; plantId: PlantId }>; below: number; avg: number } | null;
  balance: Array<{ key: BalanceKey; value: number }>;
  /**
   * Your plants: `health` is the mean snap health in the range (null with no snaps); `ready` the harvest window as dates
   * from the guide cycle (`readyWindow`).
   */
  plants: Array<{
    growId: string | null; plantId: PlantId; day: number; total: number; status: 'growing' | 'ready' | 'at_risk';
    health: number | null; ready: { from: DayKey; to: DayKey } | null;
  }>;
  /** This week, Monday first (`careWeek`); null when the server sent nothing usable (`parseMyWeek`). Not tied to `range`. */
  week: MyWeek | null;
  harvests: { rows: PaceRow[]; onTime: number; yields: number[] } | null;
  feeding: FeedingCompare | null;
  /** Null for browse-only accounts (no city, no weather). Days are the range, shortened to 14 points at most. */
  weather: { city: string; days: Array<{ day: DayKey; max: number; humidity: number }>; delta: number | null; hot: number; mild: number } | null;
  /** Monthly city rank, oldest first, with month keys ("2026-12"). */
  rank: { history: number[]; months: string[]; rank: number; total: number; topPercent: number | null } | null;
  /** Credits earned and spent per week (last 8 weeks, oldest first), and XP. */
  money: { weeks: Array<{ start: DayKey; earned: number; spent: number }>; xpNow: number; creditsNow: number };
  watchers: { perCheckIn: number; cheers: number; reactions: Record<CheerReaction, number>; followers: number[]; followersNow: number };
}

/** What the admin Feedback inbox received (PRD 28a). */
export interface FeedbackReceipt { id: string; at: string; status: 'new' }

/** Someone you blocked or muted, as listed on Privacy and data (S51). City only. */
export interface PersonRef { id: string; nickname: string; city: string | null }

// ── Send a snap (PRD 7.14; S61, S62) ─────────────────────────────────────────

/** The counted snap being sent: a pointer to the check-in photo, never a copy, never a place. */
export interface SnapToSend { growId: string; plantId: PlantId; day: number; takenOn: DayKey; photoUrl: string | null }

/** A follower you can send to. `sent`: already has this very snap. */
export interface SnapTarget { id: string; nickname: string; city: string | null; role: 'grower' | 'watcher'; lastSentAt: string | null; sent: boolean }

export interface SnapTargets { snap: SnapToSend; people: SnapTarget[]; dailyLeft: number }

/**
 * Send a snap to followers (PRD 7.14). Daily snaps live in the grower's journal (29 Dec 2026): this is the one
 * other way a daily photo leaves the phone, uploaded small at send time, and gone from the server after 30 days.
 */
export interface SendSnapInput { growId: string; takenOn: DayKey; to: string[]; note: string; key: string }

export interface SendSnapResult {
  delivered: PersonRef[];
  skipped: Array<{ id: string; reason: 'not_follower' | 'blocked' | 'already' | 'self' }>;
  dailyLeft: number;
}

/** A snap someone sent you (S62). Gone after 30 days, or at once when the sender removes it or you block them. */
export interface ReceivedSnap {
  id: string;
  from: PersonRef;
  plantId: PlantId;
  day: number;
  photoUrl: string | null;
  note: string;
  sentAt: string;
  expiresOn: DayKey;
  reaction: CheerReaction | null;
}

/** Everything on Privacy and data (S51) in one read. */
export interface PrivacyCenter {
  mode: PrivacyMode;
  publicBoards: boolean;
  hideArea: boolean;
  locationPaused: boolean;
  blocked: PersonRef[];
  muted: PersonRef[];
  export: ExportRequest | null;
  /** Items in your watch and search history (seen sprouts, recent searches). */
  historyCount: number;
}

export interface DataRequest { id: string; kind: 'export' | 'delete'; status: 'pending' | 'ready' | 'done' | 'cancelled'; dueOn: string }

// ── The contract ────────────────────────────────────────────────────────────

export interface NelService {
  // Sign-in and onboarding (S01 to S08)
  requestOtp(phone: string): Promise<Result<OtpRequest>>;
  verifyOtp(requestId: string, code: string): Promise<Result<Session>>;
  // Your profile (S46): the mascot, and adding or confirming a number or email for the green tick
  setMascot(mascot: MascotId): Promise<Result<Me>>;
  /** Your intro answers (who, why, what), checked like onboarding: no links, contacts or markup; all empty clears it. */
  saveIntro(cards: { who?: string; why?: string; what?: string }): Promise<Result<Me>>;
  /** Your nickname (checkNickname) and city (one of the pilot hubs, the only place anyone sees), from Edit profile. */
  updateProfile(patch: { nickname?: string; city?: string }): Promise<Result<Me>>;
  requestContactCode(kind: ContactKind, value: string): Promise<Result<ContactCodeRequest>>;
  confirmContactCode(requestId: string, code: string): Promise<Result<Me>>;
  setArea(input: AreaInput): Promise<Result<AreaResult>>;
  completeOnboarding(input: OnboardingInput): Promise<Result<Me>>;
  getConsents(): Promise<Result<Consents>>;
  setConsents(c: Record<ConsentKey, boolean>): Promise<Result<Consents>>;

  // Me, settings, privacy (S46, S50, S51)
  getMe(): Promise<Result<Me>>;
  getSettings(): Promise<Result<Settings>>;
  updateSettings(patch: Partial<Settings>): Promise<Result<Settings>>;
  setPrivacy(mode: PrivacyMode): Promise<Result<Me>>;
  setPartnerSuggestions(on: boolean): Promise<Result<Me>>;
  requestData(kind: 'export' | 'delete'): Promise<Result<DataRequest>>;
  cancelDeletion(id: string): Promise<Result<DataRequest>>;
  /** Send a snap (S61): your followers you can send this counted snap to. */
  getSnapTargets(growId: string, takenOn: DayKey | null): Promise<Result<SnapTargets>>;
  /** Idempotent by key; the server checks followers, blocks, the 7-day window and the caps, and masks the note. */
  sendSnap(input: SendSnapInput): Promise<Result<SendSnapResult>>;
  /** A snap sent to you (S62). */
  getReceivedSnap(id: string): Promise<Result<ReceivedSnap>>;
  /** Cheer back on a received snap; null takes the cheer back. Counts as a cheer (PRD 6.3). */
  reactToSnap(id: string, reaction: CheerReaction | null): Promise<Result<ReceivedSnap>>;
  /** Minimum and latest app versions and any maintenance window (S54). Served even during maintenance. */
  getAppStatus(): Promise<Result<AppStatus>>;
  /** Privacy and data (S51). */
  getPrivacyCenter(): Promise<Result<PrivacyCenter>>;
  /** Download my data: prepared within 3 days, then a link for 7 (PRD 15.4). Refused while one is preparing or ready. */
  requestExport(): Promise<Result<ExportRequest>>;
  /** Clear watch and search history. */
  clearHistory(): Promise<Result<{ cleared: number }>>;
  /** Delete the account (PRD 28a, 16.1): paused now, erased after the grace days; signing in again restores it. */
  deleteAccount(reason: LeaveReason | null, comment: string): Promise<Result<DataRequest>>;
  /** Ends this session on the server; the phone clears its own data. */
  signOut(): Promise<Result<{ ok: true }>>;
  /** A feature idea or a problem report, with its context, to the admin Feedback inbox (PRD 28a). */
  sendFeedback(input: FeedbackInput, context: FeedbackContext): Promise<Result<FeedbackReceipt>>;

  // Plants and garden (S05, S06, S19 to S26)
  getCatalog(): Promise<Result<Catalog>>;
  /** The level ladder and where you stand on it (the climbing path). */
  getLadder(): Promise<Result<LadderView>>;
  /** Unlock a plant's whole tier early with Sprout Credits (PRD 10.2); unlocked for good. */
  unlockWithCredits(plantId: PlantId, key: string): Promise<Result<{ unlocked: PlantId[]; credits: number }>>;
  getGarden(): Promise<Result<Grow[]>>;
  /** Started the wrong plant: swap it once within 48 hours (PRD 16.5). The day count restarts; streak and XP stay. */
  changePlant(growId: string, plantId: PlantId, key: string): Promise<Result<GrowDetail>>;
  getGrow(id: string): Promise<Result<GrowDetail>>;
  /** Turn the plant's voice on or off, or write today's line yourself (null goes back to the automatic one). */
  /**
   * The sky over the grower's city now, for My Garden's header (founder, 2 Jan 2027). City level only; null for a
   * browse-only account or a city without a reading. The server caches each city for 30 minutes.
   */
  getSky(): Promise<Result<SkyNow | null>>;
  /** Plant insights for one grow (PRD 4.5, S58), city level only. Cached 24 hours on the phone. */
  getPlantInsights(growId: string): Promise<Result<PlantInsights>>;
  startPlant(input: StartPlantInput, key: string): Promise<Result<Grow>>;
  setFertiliser(growId: string, choice: FertiliserChoice): Promise<Result<Grow>>;
  markFed(growId: string): Promise<Result<GrowDetail>>;
  /** Tick or untick one of today's care steps. */
  markCare(growId: string, task: CareTask, done: boolean): Promise<Result<GrowDetail>>;
  /**
   * A Plant Doctor result (S22). Feeds "Struggles near you" (city level only) and the admin's bad-seed-batch
   * note (PRD 4.5.4, 16.5). `helped` is null until the grower says.
   */
  /** One report per key: a later call with the same key updates whether it helped and, only when it helped, how much. */
  reportProblem(growId: string, report: { symptom: Symptom; problem: Problem; helped: boolean | null; score?: HelpScore | null }, key: string): Promise<Result<{ id: string }>>;
  /** Spring onion moved from water to soil: the feeding choice opens (PRD 4.4). */
  markPotted(growId: string): Promise<Result<GrowDetail>>;
  harvest(growId: string, input: HarvestInput, key: string): Promise<Result<HarvestResult>>;
  /** The saved harvest of a plant, for the post-harvest screen and its share card. */
  getHarvest(growId: string): Promise<Result<HarvestResult>>;
  addDish(growId: string, dish: { caption: string; photoUri: string }, key: string): Promise<Result<Dish>>;
  /** Harvested and failed crops, newest first, for My Garden (PRD 5.4: saved with the full timeline). */
  getPastCrops(): Promise<Result<PastCrop[]>>;
  failGrow(growId: string, reason: FailReason, key: string): Promise<Result<FailResult>>;
  /** The learning log of a failed crop. */
  getFailure(growId: string): Promise<Result<FailResult>>;
  /** Move my plant (PRD 13, 16.2): the next snap sets the new spot and, for a new area, re-checks it once. */
  moveGrow(growId: string, input: { kind: MoveKind }, key: string): Promise<Result<GrowDetail>>;
  /** Pause for travel (PRD 2.4, 5.2): 1 to 3 days from today or tomorrow, once per crop, for the whole garden. */
  pause(input: { days: number; start: 'today' | 'tomorrow' }, key: string): Promise<Result<PauseState>>;
  /** End a pause early: today and the days after it count again. */
  resumePause(key: string): Promise<Result<PauseState>>;
  /**
   * Repair the last break with rewarded videos (founder, 29 Dec 2026). `startRepair` opens (or returns the open)
   * session; the app shows each video tagged with its id, the ad network tells the server of every completed one,
   * and `finishRepair` applies the repair once the server has verified `needed` of them.
   */
  startRepair(key: string): Promise<Result<RepairSession>>;
  finishRepair(sessionId: string, key: string): Promise<Result<StreakInfo>>;
  /** Streak, Freezes and pause, for S26. */
  getStreakInfo(): Promise<Result<StreakInfo>>;

  // Camera and check-in (S30, S31, S55)
  getCaptureContext(): Promise<Result<CaptureContext>>;
  checkIn(growId: string, capture: CaptureMeta, key: string): Promise<Result<CheckInOutcome>>;
  /** The optional Stage tap after today's snap; can be changed again the same day (PRD 5.1, 16.5). */
  setStage(growId: string, stage: Stage): Promise<Result<{ stage: Stage; milestone: MilestoneKey | null }>>;

  // Watch (S09 to S18)
  /**
   * A feed page, ranked on the server (`buildFeed`, at most FEED_DEFAULTS.pageMax): Today, Nearby, Discover; 'following'
   * is the plain list of people you follow (newest first) for the cold-start check. `seen`: post ids already shown
   * on this phone, so a refresh brings up what is new (capped by `cleanSeen`).
   */
  /**
   * `suggest`: one item per grower you do not follow yet (their best-cheered post or today's snap day), at most 10,
   * for "Growers to follow" while you follow few people. Not a feed: the app ranks it by language and city.
   */
  getFeed(tab: 'today' | 'following' | 'nearby' | 'discover' | 'suggest', opts?: { seen?: readonly string[] }): Promise<Result<FeedItem[]>>;
  /** What I can post to the feed now: this week's free share and any milestone waiting (founder, 29 Dec 2026). */
  getShareState(): Promise<Result<ShareView>>;
  /** Posts a collage of journal photos. The photos are uploaded small; a retry with the same key posts once. */
  shareToFeed(input: ShareInput, photoUris: string[], key: string): Promise<Result<FeedItem>>;
  /** Grower chat (PRD 7.13). */
  /** Learning Hub and Ask a farmer (PRD 7.8). */
  /** Grow shop (founder, 29 Dec 2026): products picked by Nel, opened on Amazon; most popular in the city first. */
  getShop(): Promise<Result<Shop>>;
  /** The one sponsor banner for a place in the app, or null (founder, 29 Dec 2026): picked on the server. */
  getSponsor(slot: SponsorSlot): Promise<Result<SponsorPlacement | null>>;
  /** Stop showing a brand to this grower. */
  hideSponsor(sponsorId: string): Promise<Result<{ hidden: string[] }>>;
  getLearnHub(): Promise<Result<LearnHub>>;
  getLearnItem(id: string): Promise<Result<LearnItem>>;
  saveLearnItem(id: string, on: boolean): Promise<Result<LearnItem>>;
  getQnaBoard(): Promise<Result<QnaBoard>>;
  askQuestion(text: string, plantId: PlantId | null, key: string): Promise<Result<QnaQuestion>>;
  voteQuestion(id: string, on: boolean): Promise<Result<QnaQuestion>>;
  /** Ask a farmer v1: the board; ask (idempotent by key); edit or take back before a farmer starts; helped; me too. */
  getAsk(): Promise<Result<AskBoard>>;
  askFarmer(input: AskInput, key: string): Promise<Result<AskQuestion>>;
  editAsk(id: string, text: string): Promise<Result<AskQuestion>>;
  withdrawAsk(id: string): Promise<Result<{ id: string }>>;
  helpedAsk(id: string, on: boolean): Promise<Result<AskQuestion>>;
  meTooAsk(id: string, on: boolean): Promise<Result<AskAnswered>>;
  /** Grow Talk: a plant's rooms; a room's posts a page at a time; write (idempotent by key), helped, report; myth cards. */
  getTalkRooms(plantId: PlantId | null): Promise<Result<TalkRooms>>;
  getTalkRoom(roomId: string, sort: TalkSort, cursor: string | null): Promise<Result<TalkPage>>;
  postTalk(input: TalkPostInput, key: string): Promise<Result<TalkPost>>;
  helpTalk(postId: string, on: boolean): Promise<Result<{ id: string; helped: number; myHelped: boolean }>>;
  markTalkSolved(postId: string): Promise<Result<{ id: string; parentId: string }>>;
  reportTalk(postId: string, reason: ReportReason): Promise<Result<{ id: string }>>;
  getMyths(plantId: PlantId | null): Promise<Result<MythDeck>>;
  answerMyth(id: string, guess: Verdict): Promise<Result<MythAnswer>>;
  getChats(): Promise<Result<ChatSummary[]>>;
  getChat(chatId: string): Promise<Result<ChatThread>>;
  getChatCandidates(growId: string): Promise<Result<ChatCandidate[]>>;
  startChat(input: ChatStart, key: string): Promise<Result<ChatSummary>>;
  sendMessage(chatId: string, input: ChatSend, key: string): Promise<Result<ChatThread>>;
  answerChat(chatId: string, accept: boolean): Promise<Result<ChatSummary>>;
  markReplyHelped(chatId: string, messageId: string): Promise<Result<ChatThread>>;
  setChatMuted(chatId: string, muted: boolean): Promise<Result<ChatSummary>>;
  /** Growers by nickname, 2 letters or more; private and blocked growers never appear; 30 searches a minute. */
  searchGrowers(query: string): Promise<Result<GrowerHit[]>>;
  getGrower(id: string): Promise<Result<GrowerProfile>>;
  setFollow(id: string, on: boolean): Promise<Result<FollowState>>;
  /** Follow requests to your account, newest first; none while it is public (PRD 6.2). */
  getFollowRequests(): Promise<Result<FollowRequest[]>>;
  /** Approve (they become a follower) or decline (silently: they are not told). */
  answerFollowRequest(id: string, approve: boolean): Promise<Result<{ followers: number }>>;
  /** Your followers and the people you follow (S10, 30 Dec 2026). */
  getConnections(): Promise<Result<Connections>>;
  getPlantPage(growId: string): Promise<Result<PlantPage>>;
  /** One counted cheer per plant per day; the first 3 distinct growers make the watcher-streak day. */
  /** Cheer a plant, or change today's cheer, or take it back with null (domain/watch cheerChange). */
  cheer(growId: string, reaction: CheerReaction | null, key: string): Promise<Result<{ counted: boolean; total: number; countsForStreak: boolean; streakDay: boolean; state: CheerState }>>;
  getCheerState(): Promise<Result<CheerState>>;
  /** Feed extras (PRD 6.7, 6.9, 6.10). */
  getFactOfDay(): Promise<Result<FactOfDay | null>>;
  getStakes(): Promise<Result<WeatherStake[]>>;
  pickStake(stakeId: string, pick: StakePick, key: string): Promise<Result<WeatherStake>>;
  getImpact(): Promise<Result<Impact>>;
  /** Harvest and Learning reveals for plants you follow, newest first (PRD 7.2). */
  getReveals(): Promise<Result<RevealItem[]>>;
  /** One reveal; a plant deleted, blocked or no longer shared answers not_found with a neutral message (PRD 16.6). */
  getReveal(growId: string): Promise<Result<HarvestReveal>>;
  /** Report a profile or a post (PRD 16.6). One report per reporter and target; a repeat keeps the first. */
  report(targetId: string, reason: ReportReason, key: string): Promise<Result<{ id: string }>>;
  block(userId: string, on: boolean): Promise<Result<{ blocked: boolean }>>;
  mute(userId: string, on: boolean): Promise<Result<{ muted: boolean }>>;

  // Community and rewards (S34, S46 to S49, S56, S57)
  /** A leaderboard (PRD 10.3, S47). Rising Stars, per plant and the opt-in groups are scopes. */
  getBoard(q: { who: Role; scope: BoardScope; plantId?: PlantId | null }): Promise<Result<Board>>;
  /** The top 10 of each closed month, newest first. */
  getHallOfFame(who: Role): Promise<Result<HallMonth[]>>;
  /** Your Hall of Fame certificates (top 3 of a closed month), newest first. */
  getCertificates(): Promise<Result<Certificate[]>>;
  /** One of yours by its number; not_found for anyone else's or a malformed number. */
  getCertificate(id: string): Promise<Result<Certificate>>;
  /** Societies or colleges near your area to choose from (opt-in boards). */
  getBoardGroups(kind: 'society' | 'college'): Promise<Result<BoardGroup[]>>;
  /** Join one (or leave with null). */
  joinBoardGroup(kind: 'society' | 'college', groupId: string | null): Promise<Result<BoardGroup | null>>;
  getLedger(): Promise<Result<LedgerEntry[]>>;
  /** The Sprout Credits wallet (PRD 10.2, S48): balance, this month, the last 8 weeks and Freezes held. */
  getWallet(): Promise<Result<Wallet>>;
  /** History, newest first, a page at a time; `cursor` is the last entry id already shown. */
  getLedgerPage(q: { filter: LedgerFilter; cursor: string | null; limit?: number }): Promise<Result<LedgerPage>>;
  /** The badge shelf (PRD 6.4, S46): earned first, then under way, with progress toward each goal. */
  getBadges(): Promise<Result<BadgeShelf>>;
  getPolls(): Promise<Result<Poll[]>>;
  vote(pollId: string, optionId: string): Promise<Result<Poll>>;
  setNotifyMe(pollId: string, on: boolean): Promise<Result<Poll>>;
  /** The marketplace poll as a My Garden card when it is due (after Day 5 or a harvest, every 2 weeks), else null. */
  getPollPrompt(): Promise<Result<Poll | null>>;
  /** "Not now" on that card: it comes back in 2 weeks. */
  dismissPollPrompt(pollId: string): Promise<Result<{ ok: true }>>;
  getIdeas(): Promise<Result<Idea[]>>;
  upvoteIdea(ideaId: string, on: boolean): Promise<Result<Idea>>;
  /** A tap on a "coming soon" button counts as interest, once per account and thing (PRD 7.6). */
  recordInterest(kind: 'buy_nearby' | 'game', ref: string): Promise<Result<{ counted: boolean }>>;
  /** The Play hub's games (S41): Splash's daily bonus and best, and the Phase 2 teasers. */
  getGames(): Promise<Result<GamesHub>>;
  /** A Splash round (S42): the server's seed, so both sides build the same drops. */
  startSplash(): Promise<Result<SplashRound>>;
  /** The caught drop ids; the server scores them and grants the daily bonus once. */
  finishSplash(roundId: string, caught: number[], pausedMs: number): Promise<Result<SplashResult>>;
  getInbox(): Promise<Result<InboxItem[]>>;
  markRead(id: string): Promise<Result<InboxItem>>;
  markAllRead(): Promise<Result<{ count: number }>>;
  getMyInsights(range: InsightRange): Promise<Result<MyInsights>>;
}

/** Plant insights (PRD 4.5, S58). A section is null when there is no data: its card is hidden, never empty. */
export interface PlantInsights {
  growId: string;
  plantId: PlantId;
  /** The grower's city; null when they share no area (browse only), which hides price and weather. */
  city: string | null;
  /** When this bundle was built (ISO). */
  asOf: string;
  /** Preview data, not from the live sources yet: every sheet says so. */
  sample: boolean;
  price: InsightPrice | null;
  weather: InsightWeather | null;
  pests: InsightPests | null;
  feeding: InsightFeeding;
}

export interface InsightPrice {
  commodity: string;
  label: MandiLabel;
  /** City reports, or the state average when the city has none for a week. */
  scope: 'city' | 'state';
  place: string;
  summary: PriceSummary;
  source: Source;
}

export interface InsightForecastDay extends DayForecast {
  tip: string | null;
  condition: WeatherCondition | null;
}

export interface InsightWeather {
  city: string;
  /** Today and the next 3 days. */
  days: InsightForecastDay[];
  /** When the forecast was fetched (ISO); refreshed every 3 hours. */
  updatedAt: string;
  source: Source;
}

export interface InsightPests {
  entries: PestEntry[];
  /** The admin's "This month" line from TNAU's monthly district forecast. */
  monthNote: string | null;
  /** Plant Doctor reports this week in the city; only when at least 5 growers there grow the plant. */
  struggles: { problem: Problem; reporters: number } | null;
}

export interface InsightFeeding {
  state: FeedingCardState;
  choice: FertiliserChoice | null;
  recipes: Recipe[];
  /** A sponsored card that matches the choice, if a partner has one; the app decides whether to show it. */
  partner: PartnerCard | null;
}

/** The pause for travel (S26): the days it covers from today on, and whether a new one can be set. */
export interface PauseState {
  /** Paused days from today on, in order. Empty when no pause is set or it has ended. */
  days: string[];
  /** ok, used (a growing crop already paused once), or no_plants. */
  available: 'ok' | 'used' | 'no_plants';
}

export interface StreakInfo {
  streak: Streak;
  credits: number;
  /** Freezes held at most (one: a free Freeze arrives each IST month, founder 29 Dec 2026). */
  freezeCap: number;
  /** The IST day the next monthly Freeze can arrive (the 1st of next month). */
  nextFreezeOn: string;
  /** Days a Freeze covered recently, newest first. */
  frozenDays: string[];
  pause: PauseState;
  /** Streaks that ended, newest first (at most RUNS_KEPT), for the streak podium. */
  runs: StreakRun[];
  /** The day log behind the streak calendar, the last STREAK_LOG_DAYS days at most (founder, 27 Dec 2026). */
  log: StreakLog;
  /** Repairing the last break with rewarded videos (founder, 29 Dec 2026). */
  repair: RepairState;
}

/**
 * The last break and whether it can be repaired now. `available`: watch `needed` videos (each verified by the server
 * through the ad network's server-side callback) before `until`; `watched` counts the verified ones in the open
 * session. `weekly`: a repair was used in the last 7 days (`nextOn`). `none`: nothing to repair, the 48 hours
 * passed, or another day was missed since.
 */
export interface RepairState {
  status: 'available' | 'weekly' | 'none';
  lost: number;
  missedDay: string | null;
  until: string | null;
  nextOn: string | null;
  needed: number;
  watched: number;
  sessionId: string | null;
}

/** An open repair: show rewarded videos tagged with `sessionId` until `watched` reaches `needed`. */
export interface RepairSession { sessionId: string; needed: number; watched: number; until: string }
