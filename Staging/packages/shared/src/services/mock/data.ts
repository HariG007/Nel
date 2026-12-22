/** Sample data for Phases 1 to 5. Names are fictional. Cities only, never exact locations. */

import type { SosTip } from '../../domain/sos.ts';
import type { QuickQuestion, StruggleTag } from '../../domain/chat.ts';
import type { Symptom } from '../../domain/doctor.ts';
import type { LedgerEntry } from '../../domain/credits.ts';
import type { CheerReaction } from '../../domain/watch.ts';
import { addDays, istDayKey } from '../../domain/time.ts';
import { predictionFor } from '../../domain/predictions.ts';
import type {
  Consents, DayEntry, FeedItem, Grow, GrowerProfile, Idea, InboxItem, Me, Prediction, Settings, Stage, WeatherStake,
} from '../types.ts';
import type { PollAudience, PollKind, PollThreshold } from '../../domain/polls.ts';
import type { IntroStory } from '../../domain/profile.ts';
import type { PlantId } from '../../domain/plants.ts';
import type { FailReason } from '../../domain/failure.ts';
import type { FollowRequest } from '../../domain/discover.ts';

export const SAMPLE_TODAY = '2026-12-13';

export const sampleMe: Me = {
  id: 'u_me',
  nickname: 'Suresh',
  role: 'grower',
  city: 'Bengaluru',
  locale: 'en',
  xp: 240,
  harvests: 0,
  credits: 120,
  streak: { current: 4, longest: 6, freezes: 1 },
  watcherStreak: { current: 2, longest: 5, freezes: 1 },
  sub: 'free',
  subRenewsOn: null,
  permanentUnlocks: [],
  partnerSuggestions: true,
  privacy: 'public',
  browseOnly: false,
  joinedOn: '2026-12-01',
  followers: 12,
  following: 4,
  badges: ['sprout_scout'],
  plantsGrown: 2,
  pauseUsed: false,
};

export const sampleSettings: Settings = {
  locale: 'en',
  reminderTime: '07:30',
  digestTime: '08:00',
  quietHours: { start: '22:00', end: '06:00' },
  eveningCare: false,
  instantAlerts: false,
  weatherStakes: true,
  dataSaver: false,
  publicBoards: true,
  hideArea: false,
  partnerSuggestions: true,
  locationPaused: false,
  notify: { care: true, social: true, harvest: true, sos: false, polls: true },
};

export const sampleConsents: Consents = {
  camera: true, location: true, notifications: true, storage: true, version: '2026-12-v1', at: '2026-12-01T03:00:00.000Z',
};

export const sampleGarden: Grow[] = [
  // Dates are re-anchored to "today" when the sample service starts, so the garden never drifts with the calendar.
  // Both were last snapped yesterday: mustard is due today; coriander is a slow crop, so today is optional.
  {
    id: 'g_1', plantId: 'mustard', startedOn: '2026-12-10', day: 4, totalDays: 8, status: 'snap_today', fertiliser: null, nextTask: 'Mist the tray at 6 PM', photoUrl: null,
    joinedOn: '2026-12-10', lastSnapOn: '2026-12-12', harvestReady: false, optionalToday: false, missedDays: 0, needsHelp: false, pausedUntil: null,
  },
  {
    id: 'g_2', plantId: 'coriander', startedOn: '2026-12-11', day: 3, totalDays: 25, status: 'snap_today', fertiliser: 'natural', nextTask: 'Water tomorrow morning', photoUrl: null,
    joinedOn: '2026-12-11', lastSnapOn: '2026-12-12', harvestReady: false, optionalToday: true, missedDays: 0, needsHelp: false, pausedUntil: null,
  },
];

const VOICE = [
  'Day 1: Tucked in and dreaming green.',
  'Day 2: Something is stirring under here.',
  'Day 3: Hello, world! I just popped up.',
  "Day 4: I'm stretching toward the light!",
  'Day 5: Leaves open, sun please.',
  'Day 6: Getting taller every hour.',
  'Day 7: First true leaves. Look at me.',
  'Day 8: Almost ready for your plate.',
];

/** Day-by-day history up to `day`, with the rest marked upcoming. */
export function sampleDays(startedOn: string, day: number, total: number, opts: { missed?: number[]; frozen?: number[]; todayDone?: boolean } = {}): DayEntry[] {
  const out: DayEntry[] = [];
  const start = new Date(`${startedOn}T00:00:00.000Z`);
  for (let d = 1; d <= total; d++) {
    const date = new Date(start.getTime() + (d - 1) * 86400000).toISOString().slice(0, 10);
    const past = d < day || (d === day && opts.todayDone);
    const outcome: DayEntry['outcome'] = opts.missed?.includes(d) ? 'missed' : opts.frozen?.includes(d) ? 'frozen' : past ? 'pass' : 'upcoming';
    const stage: Stage | null = !past ? null : d <= 2 ? 'sown' : d <= 5 ? 'sprouted' : d < total - 1 ? 'first_leaves' : 'ready';
    out.push({ day: d, date, outcome, photoUrl: null, caption: past ? VOICE[Math.min(d, VOICE.length) - 1] ?? null : null, stage });
  }
  return out;
}

const zeroCheers = (): Record<CheerReaction, number> => ({ mist: 0, crisp: 0, sunshine: 0, sprout: 0 });

const f = (id: string, nick: string, city: string, band: FeedItem['distanceBand'], plantId: FeedItem['plantId'], day: number, total: number, caption: string, cheers: number, stage: Stage, language: FeedItem['language'] = 'en', vitality = 78, postedAt = '2026-12-13T02:10:00.000Z'): FeedItem => ({
  id, growId: `pg_${id}`, growerId: `u_${nick.toLowerCase()}`, growerNickname: nick, city, distanceBand: band, plantId, day, totalDays: total, caption, cheers, loopUrl: null,
  loop: Array.from({ length: Math.min(day, 6) }, (_, i) => ({ day: day - Math.min(day, 6) + 1 + i, photoUrl: null })),
  vitality, welcomeCrew: WELCOME_CREW.has(nick), postedAt, stage, language,
});

/** Admin-seeded Welcome Crew growers: they cheer new growers' posts in their first week (PRD 6.1). */
const WELCOME_CREW = new Set(['Divya', 'Nandini Subramaniam']);

/** Nine growers, so Today's Sprouts plays about 30 seconds (PRD 6.1). Posting times are server times (UTC). */
export const sampleFeed: FeedItem[] = [
  f('f_1', 'Karthik', 'Bengaluru', '1_to_5km', 'mustard', 5, 8, 'Day 5 and I am reaching for the sun.', 18, 'sprouted', 'en', 84, '2026-12-13T02:10:00.000Z'),
  f('f_2', 'Meena', 'Chennai', null, 'sunflower', 3, 9, 'My hulls are finally letting go.', 9, 'sprouted', 'ta', 71, '2026-12-13T01:55:00.000Z'),
  f('f_3', 'Divya', 'Coimbatore', null, 'methi', 6, 7, 'One more day and I am dal-ready.', 24, 'first_leaves', 'ta', 90, '2026-12-13T02:40:00.000Z'),
  f('f_4', 'Arjun', 'Bengaluru', 'over_5km', 'keerai', 9, 18, 'Thin, green and proud of it.', 6, 'first_leaves', 'kn', 62, '2026-12-13T01:20:00.000Z'),
  f('f_5', 'Lakshmi', 'Bengaluru', 'under_1km', 'radish', 4, 7, 'Pink stems showing off today.', 12, 'sprouted', 'kn', 80, '2026-12-13T03:05:00.000Z'),
  f('f_6', 'Farhan', 'Bengaluru', '1_to_5km', 'coriander', 11, 25, 'Slow and steady, like good rasam.', 7, 'first_leaves', 'en', 58, '2026-12-13T00:50:00.000Z'),
  f('f_7', 'Priya', 'Madurai', null, 'mustard', 2, 8, 'Seeds cracked open overnight.', 4, 'sown', 'ta', 66, '2026-12-13T02:25:00.000Z'),
  f('f_8', 'Nandini Subramaniam', 'Mysuru', null, 'pudina', 14, 30, 'New runners every morning on my windowsill.', 15, 'first_leaves', 'kn', 76, '2026-12-13T01:35:00.000Z'),
  f('f_9', 'Ravi', 'Chennai', null, 'moong', 2, 3, 'Tails out. Tomorrow I am breakfast.', 21, 'sprouted', 'ta', 47, '2026-12-13T03:15:00.000Z'),
];

export const FOLLOWING = new Set(['u_karthik', 'u_meena', 'u_priya']);

/** Two people asked to follow you while your account was followers-only (PRD 6.2). Shown only while it still is. */
export function sampleFollowRequests(now: Date): FollowRequest[] {
  const ago = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  return [
    { id: 'fr_suresh', fromId: 'u_suresh', nickname: 'Suresh', city: 'Bengaluru', at: ago(2) },
    { id: 'fr_kavya', fromId: 'u_kavya', nickname: 'Kavya', city: null, at: ago(20) },
  ];
}

/** Grower intro stories (PRD 7.9). Divya's is this week's featured story. */
const INTROS: Record<string, IntroStory> = {
  Karthik: { kind: 'cards', featured: false, cards: {
    who: 'Engineering student, balcony gardener, filter-coffee person.',
    why: 'I started with one mustard tray during exams. Watching it grow calmed me down.',
    what: 'Mustard now, sunflower next. Maybe tomatoes when I unlock them.',
  } },
  Divya: { kind: 'cards', featured: true, cards: {
    who: 'Teacher in Coimbatore. My kitchen window is my farm.',
    why: 'My daughter asked where methi comes from. Now we grow it together.',
    what: 'Methi and keerai, harvested for dal every week.',
  } },
  'Nandini Subramaniam': { kind: 'cards', featured: false, cards: { who: 'I grow herbs for everyone in our building.' } },
};

export const sampleGrowers: GrowerProfile[] = sampleFeed.map((x, i) => ({
  id: x.growerId,
  nickname: x.growerNickname,
  city: x.city,
  band: x.distanceBand,
  bio: ['Balcony grower, early riser.', 'Terrace pots and filter coffee.', 'Kitchen-window microgreens.', 'Learning one plant at a time.', 'Two trays and a cat who watches them.', 'Weekend gardener, weekday watcher.', 'First crop ever.', 'Herbs for the whole building.', 'Sprouts before school runs.'][i] ?? '',
  intro: INTROS[x.growerNickname] ?? null,
  privacy: i === 3 ? 'followers' : 'public',
  follow: FOLLOWING.has(x.growerId) ? 'following' : 'none',
  followers: [86, 41, 120, 9, 33, 18, 2, 64, 27][i] ?? 0,
  streak: { current: [12, 5, 21, 3, 8, 4, 2, 30, 6][i] ?? 0, longest: [15, 9, 21, 6, 8, 11, 2, 30, 9][i] ?? 0, freezes: 1 },
  badges: i === 2 ? ['sprout_scout', 'week_warrior', 'first_harvest'] : ['sprout_scout'],
  plants: [{ id: x.growId, plantId: x.plantId, day: x.day, totalDays: x.totalDays, status: 'done_today' }],
  harvests: [4, 1, 9, 0, 2, 1, 0, 6, 3][i] ?? 0,
  wallOfCheers: { ...zeroCheers(), mist: 20 + 3 * i, crisp: 12 + i, sunshine: 15 + 2 * i, sprout: 8 + i },
  // Distinct watchers: always fewer than the cheers they gave.
  cheerers: Math.round((55 + 7 * i) * 0.6),
  // Karthik and Divya opted in to showing their top cheerers (PRD 6.3).
  topCheerers: x.growerNickname === 'Karthik' ? ['Divya', 'Arjun', 'Meena', 'Lakshmi'] : x.growerNickname === 'Divya' ? ['Karthik', 'Priya'] : null,
  // Ravi keeps his plant photos to himself.
  photosHidden: x.growerNickname === 'Ravi',
  blocked: false,
  muted: false,
}));

/**
 * Today's question on every shared plant (PRD 7.1), from its stage. Crowd counts are samples. Karthik's harvest
 * guess from earlier in the week already resolved, to show a result.
 */
export const samplePredictions: Prediction[] = sampleFeed.flatMap((x): Prediction[] => {
  const spec = predictionFor({ plantId: x.plantId, day: x.day, stage: x.stage });
  if (!spec) return [];
  const label = (k: string) => (k === 'yes' ? 'Yes' : k === 'no' ? 'No' : `Day ${k}`);
  const question = spec.kind === 'sprout' ? `Will it sprout by Day ${spec.byDay}?` : spec.kind === 'leaves' ? `Will it show first leaves by Day ${spec.byDay}?` : 'Which day will it be ready?';
  return [{
    id: `pr_${x.id}`, growId: x.growId, growerId: x.growerId, growerNickname: x.growerNickname, plantId: x.plantId, kind: spec.kind, byDay: spec.byDay,
    question, options: spec.options.map((k) => ({ key: k, label: label(k) })), myChoice: null,
    counts: Object.fromEntries(spec.options.map((k, i) => [k, 3 + ((x.cheers + i * 5) % 11)])), following: false, closesAt: '2026-12-13T18:29:00.000Z', resolved: null,
  }];
});

/** A guess from earlier this week that already resolved: you said Day 6 and it was ready on Day 6. */
export const sampleResolvedPrediction: Prediction = {
  id: 'pr_old_karthik', growId: 'pg_old_karthik', growerId: 'u_karthik', growerNickname: 'Karthik', plantId: 'radish', kind: 'harvest', byDay: 7,
  question: 'Which day will it be ready?', options: ['5', '6', '7'].map((k) => ({ key: k, label: `Day ${k}` })), myChoice: '6',
  counts: { 5: 4, 6: 9, 7: 6 }, following: true, closesAt: '2026-12-10T18:29:00.000Z', resolved: { answer: '6', correct: true, points: 12 },
};

// ── Leaderboards (PRD 10.3) ─────────────────────────────────────────────────────────────────────────────────

/** The state each launch city belongs to, for the state board. */
export const CITY_STATE: Record<string, string> = {
  Bengaluru: 'Karnataka', Mysuru: 'Karnataka', Mangaluru: 'Karnataka', Hubballi: 'Karnataka',
  Chennai: 'Tamil Nadu', Coimbatore: 'Tamil Nadu', Madurai: 'Tamil Nadu', Tiruchirappalli: 'Tamil Nadu',
};

export interface BoardPlayer {
  id: string;
  nickname: string;
  city: string | null;
  state: string;
  joinedOn: string;
  plants: PlantId[];
  society: boolean;
  college: boolean;
  grower: { harvests: number; days: number; types: PlantId[]; trust: number; streak: number; lastAt: Date | null };
  watcher: { streakDays: number; growers: number; predictions: number; correct: number; rescues: number; tips: number; lastAt: Date | null };
  /** How yesterday's points differed, so yesterday's ranks (and the movement pills) are steady. */
  drift: number;
}

/** A small seeded generator, so the sample boards are the same on every run. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BOARD_NAMES: Array<[string, string]> = [
  ['u_karthik', 'Karthik'], ['u_meena', 'Meena'], ['u_divya', 'Divya'], ['u_arjun', 'Arjun'], ['u_lakshmi', 'Lakshmi'],
  ['u_farhan', 'Farhan'], ['u_priya', 'Priya'], ['u_ravi', 'Ravi'], ['u_nandini subramaniam', 'Nandini Subramaniam'],
  ['b_anitha', 'Anitha'], ['b_vikram', 'Vikram'], ['b_sneha', 'Sneha'], ['b_rahul', 'Rahul'], ['b_kavitha', 'Kavitha'],
  ['b_gokul', 'Gokul'], ['b_shalini', 'Shalini'], ['b_harish', 'Harish'], ['b_deepa', 'Deepa'], ['b_naveen', 'Naveen'],
  ['b_ayesha', 'Ayesha'], ['b_manoj', 'Manoj'], ['b_pooja', 'Pooja'], ['b_sanjay', 'Sanjay'], ['b_revathi', 'Revathi'],
  ['b_imran', 'Imran'], ['b_keerthana', 'Keerthana'], ['b_suresh_k', 'Suresh K'], ['b_bhavya', 'Bhavya'], ['b_tarun', 'Tarun'],
  ['b_meghana', 'Meghana'], ['b_aravind', 'Aravind'], ['b_nisha', 'Nisha'], ['b_prakash', 'Prakash'], ['b_divakar', 'Divakar'],
  ['b_venkatalakshmi', 'Venkatalakshmi Ramachandran'], ['b_joseph', 'Joseph'], ['b_harini', 'Harini'], ['b_mohan', 'Mohan'],
  ['b_sowmya', 'Sowmya'], ['b_ganesh', 'Ganesh'], ['b_ritu', 'Ritu'], ['b_yusuf', 'Yusuf'], ['b_chitra', 'Chitra'],
  ['b_kiran', 'Kiran'], ['b_lavanya', 'Lavanya'], ['b_abhishek', 'Abhishek'], ['b_mythili', 'Mythili'], ['b_sathish', 'Sathish'],
  ['b_ananya', 'Ananya'], ['b_rohit', 'Rohit'], ['b_padma', 'Padma'], ['b_zoya', 'Zoya'], ['b_balaji', 'Balaji'], ['b_vidya', 'Vidya'],
  ['b_karan', 'Karan'], ['b_janani', 'Janani'], ['b_mahesh', 'Mahesh'], ['b_tanvi', 'Tanvi'], ['b_dinesh', 'Dinesh'], ['b_asha', 'Asha'],
  ['b_raghav', 'Raghav'], ['b_fathima', 'Fathima'], ['b_nikhil', 'Nikhil'], ['b_geetha', 'Geetha'], ['b_siddharth', 'Siddharth'],
  ['b_preethi', 'Preethi'], ['b_varun', 'Varun'], ['b_indu', 'Indu'], ['b_ashwin', 'Ashwin'], ['b_kalpana', 'Kalpana'], ['b_omkar', 'Omkar'],
  ['b_sunita', 'Sunita'], ['b_hari', 'Hari'], ['b_roopa', 'Roopa'], ['b_chandan', 'Chandan'], ['b_nirmala', 'Nirmala'], ['b_uday', 'Uday'],
];
const FEED_CITY: Record<string, string> = { Karthik: 'Bengaluru', Meena: 'Chennai', Divya: 'Coimbatore', Arjun: 'Bengaluru', Lakshmi: 'Bengaluru', Farhan: 'Bengaluru', Priya: 'Madurai', Ravi: 'Chennai', 'Nandini Subramaniam': 'Mysuru' };
const BOARD_PLANTS: PlantId[] = ['mustard', 'sunflower', 'methi', 'radish', 'moong', 'onion', 'coriander', 'palak', 'keerai', 'pudina'];

/**
 * Players for the sample boards: mostly Bengaluru and Chennai, a few across both states, a third under 30 days
 * old (Rising Stars). Days into the month cap the check-in days, so the numbers stay honest mid-month.
 */
export function sampleBoardPlayers(now: Date, seed = 2026): BoardPlayer[] {
  const rnd = seeded(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)] as T;
  const today = istDayKey(now);
  const dayOfMonth = Number(today.slice(8, 10));
  const cities = ['Bengaluru', 'Bengaluru', 'Bengaluru', 'Chennai', 'Chennai', 'Mysuru', 'Coimbatore', 'Madurai', 'Mangaluru', 'Hubballi', 'Tiruchirappalli'];
  return BOARD_NAMES.map(([id, nickname], i) => {
    const city = FEED_CITY[nickname] ?? pick(cities);
    const harvests = Math.floor(rnd() ** 1.6 * 5);
    const plants = Array.from(new Set([pick(BOARD_PLANTS), pick(BOARD_PLANTS), ...(rnd() < 0.4 ? [pick(BOARD_PLANTS)] : [])]));
    const at = (h: number) => new Date(now.getTime() - h * 3600_000);
    return {
      id, nickname,
      city: i % 13 === 7 ? null : city,
      state: CITY_STATE[city] ?? 'Karnataka',
      joinedOn: addDays(today, -(rnd() < 0.33 ? 3 + Math.floor(rnd() * 25) : 35 + Math.floor(rnd() * 200))),
      plants,
      society: rnd() < 0.3,
      college: rnd() < 0.25,
      grower: {
        harvests, days: Math.min(dayOfMonth, 2 + Math.floor(rnd() * dayOfMonth)), types: plants.slice(0, Math.min(harvests, plants.length)),
        trust: 60 + Math.floor(rnd() * 40), streak: 2 + Math.floor(rnd() * 24), lastAt: at(1 + Math.floor(rnd() * 40)),
      },
      watcher: {
        streakDays: Math.floor(rnd() * dayOfMonth), growers: Math.floor(rnd() * 40), predictions: Math.floor(rnd() * 24),
        correct: 0, rescues: rnd() < 0.15 ? 1 : 0, tips: Math.floor(rnd() ** 2 * 4), lastAt: at(1 + Math.floor(rnd() * 30)),
      },
      drift: Math.round((rnd() - 0.5) * 14),
    };
  }).map((p) => ({ ...p, watcher: { ...p.watcher, correct: Math.floor(p.watcher.predictions * (0.3 + seeded(p.id.length * 31)() * 0.6)) } }));
}

/** Opt-in groups near the sample area. Only you see the one you joined. */
export const SAMPLE_GROUPS = {
  society: [{ id: 'soc_green_acres', name: 'Green Acres, Tower B', members: 28 }, { id: 'soc_lakeview', name: 'Lakeview Residency', members: 3 }, { id: 'soc_palm', name: 'Palm Grove Apartments', members: 41 }],
  college: [{ id: 'col_city_science', name: 'City Science College', members: 126 }, { id: 'col_agri', name: 'Agricultural Sciences Campus', members: 64 }, { id: 'col_design', name: 'School of Design', members: 4 }],
} as const;

/** What the sample account brings into this month's boards (reset for a new account). */
export const sampleBoardSeed = { days: 9, trust: 84, wDays: 6, wGrowers: 12 };


/**
 * The sample account's credits since joining on 1 December (sums to its balance of 120): a welcome grant, tips that
 * helped, friends who reached Day 3, two gifted Freezes (one not needed, so refunded) and a Freeze bought.
 */
export const sampleLedger: LedgerEntry[] = [
  { id: 'l_01', at: '2026-12-01T03:42:00.000Z', amount: 100, reason: 'admin_adjustment', ref: 'welcome:u_me', note: 'Welcome to Nel' },
  { id: 'l_02', at: '2026-12-03T12:50:00.000Z', amount: 5, reason: 'tip_helped', ref: 'tip:t_31', meta: { nickname: 'Meena' } },
  { id: 'l_03', at: '2026-12-05T03:10:00.000Z', amount: 20, reason: 'friend_day3', ref: 'friend:u_priya', meta: { nickname: 'Priya' } },
  { id: 'l_04', at: '2026-12-07T14:35:00.000Z', amount: -30, reason: 'spend_gift_freeze', ref: 'gift:u_arjun:2026-12-07', meta: { nickname: 'Arjun' } },
  { id: 'l_05', at: '2026-12-08T15:40:00.000Z', amount: 30, reason: 'gift_refund', ref: 'giftback:u_arjun:2026-12-07', meta: { nickname: 'Arjun' } },
  { id: 'l_06', at: '2026-12-09T02:20:00.000Z', amount: 5, reason: 'tip_helped', ref: 'tip:t_58', meta: { nickname: 'Karthik' } },
  { id: 'l_07', at: '2026-12-11T14:00:00.000Z', amount: -30, reason: 'spend_gift_freeze', ref: 'gift:u_meena:2026-12-11', meta: { nickname: 'Meena' } },
  { id: 'l_08', at: '2026-12-12T02:45:00.000Z', amount: 20, reason: 'friend_day3', ref: 'friend:u_lakshmi', meta: { nickname: 'Lakshmi' } },
  { id: 'l_09', at: '2026-12-13T13:05:00.000Z', amount: 5, reason: 'tip_helped', ref: 'tip:t_77', meta: { nickname: 'Anand' } },
  { id: 'l_10', at: '2026-12-14T16:30:00.000Z', amount: -30, reason: 'spend_freeze', ref: 'freeze:u_me:2026-12-14' },
  { id: 'l_11', at: '2026-12-15T04:15:00.000Z', amount: 20, reason: 'friend_day3', ref: 'friend:u_anand', meta: { nickname: 'Anand' } },
  { id: 'l_12', at: '2026-12-16T01:20:00.000Z', amount: 5, reason: 'tip_helped', ref: 'tip:t_90', meta: { nickname: 'Divya' } },
];

/** Followed growers who asked for a Freeze today, and when each last received a gifted one (PRD 2.4). */
export const sampleFreezeAsks = ['u_karthik', 'u_meena'];
export const sampleGiftsReceived: Record<string, string> = { u_meena: '2026-12-11', u_arjun: '2026-12-07' };

/** Earned badges with when (ISO), and the watcher counts the sample account starts with (PRD 6.4). */
export const sampleBadgeEarned: Record<string, string> = { sprout_scout: '2026-12-04T03:00:00.000Z' };
export const sampleBadgeSeed = { weekCheers: 11, sunriseCheers: 2, harvestsWatched: 1, rescues: 2, helpfulTips: 4 };

/** Open SOS cards from other growers (PRD 7.4): what they see, how long ago they asked, the tips so far. */
export const sampleSos: Array<{ id: string; growerId: string; symptom: Symptom | null; hoursAgo: number; tips: Array<{ tip: SosTip; from: string; expert?: boolean }> }> = [
  { id: 'sos_farhan', growerId: 'u_farhan', symptom: 'yellow', hoursAgo: 1, tips: [] },
  { id: 'sos_meena', growerId: 'u_meena', symptom: 'fuzz', hoursAgo: 3, tips: [{ tip: 'air_flow', from: 'Karthik' }] },
  { id: 'sos_lakshmi', growerId: 'u_lakshmi', symptom: 'leggy', hoursAgo: 20, tips: [{ tip: 'more_light', from: 'Nel expert', expert: true }, { tip: 'give_time', from: 'Divya' }] },
];

/** Chats in Messages (PRD 7.13). People write in their own words and language; quick questions are chips. */
export const sampleChats: Array<{
  id: string; peerId: string; plantId: PlantId; status: 'open' | 'request_in' | 'closed'; tag: StruggleTag | null; muted?: boolean;
  messages: Array<{ mine: boolean; text: string; chip?: QuickQuestion; snapDay?: number; minutesAgo: number; helped?: boolean }>;
}> = [
  {
    id: 'c_karthik', peerId: 'u_karthik', plantId: 'mustard', status: 'open', tag: 'mold',
    messages: [
      { mine: true, text: 'Is this white fuzz mold or root hairs?', snapDay: 6, minutesAgo: 190 },
      { mine: false, text: 'Root hairs! They go away when you mist. Mine looked the same on Day 3.', minutesAgo: 150 },
    ],
  },
  {
    id: 'c_farhan', peerId: 'u_farhan', plantId: 'coriander', status: 'request_in', tag: 'not_sprouting',
    messages: [{ mine: false, text: 'Day 11 and still patchy here.', chip: 'sprout', minutesAgo: 40 }],
  },
  {
    id: 'c_lakshmi', peerId: 'u_lakshmi', plantId: 'radish', status: 'closed', tag: null,
    messages: [
      { mine: false, text: 'How often do you rinse?', chip: 'water', minutesAgo: 60 * 24 * 9 + 30 },
      { mine: true, text: 'Twice a day, morning and night.', minutesAgo: 60 * 24 * 9 + 10 },
      { mine: false, text: 'நன்றி! நாளை முயல்கிறேன்.', minutesAgo: 60 * 24 * 9 },
    ],
  },
];

/** The first tips that reach a new SOS in the preview, so Helped can be tried at once. */
export const sampleSosReplies: Array<{ tip: SosTip; from: string; expert?: boolean }> = [
  { tip: 'air_flow', from: 'Karthik' },
  { tip: 'let_dry', from: 'Nel expert', expert: true },
];

/** Polls as the server keeps them (votes always counted; the service hides them until you vote). PRD 7.6. */
export interface PollSeed {
  id: string; kind: PollKind; audience: PollAudience; question: string;
  options: Array<{ id: string; label: string; votes: number }>;
  myVote: string | null; closesAt: string; notifyMe: boolean;
  threshold: PollThreshold | null;
  /** Your city's picture for the threshold: active users, how many want something built, Notify me taps. */
  city: { name: string; active: number; wanting: number; notify: number } | null;
}

export const samplePollSeeds: PollSeed[] = [
  {
    id: 'p_market', kind: 'marketplace', audience: 'all',
    question: 'What should Nel add for your city?',
    options: [
      { id: 'buy', label: 'Buy fresh harvest from growers near me', votes: 318 },
      { id: 'swap', label: 'Swap seeds and saplings', votes: 254 },
      { id: 'sell', label: 'Sell my surplus', votes: 121 },
      { id: 'supplies', label: 'Buy seeds and supplies', votes: 176 },
      { id: 'cafe', label: 'Supply a local café', votes: 43 },
      { id: 'none', label: 'Nothing, keep it a pure hobby app', votes: 97 },
    ],
    myVote: null, closesAt: '2027-01-31T18:29:00.000Z', notifyMe: false,
    threshold: { cityPct: 30, notify: 200 },
    city: { name: 'Bengaluru', active: 1840, wanting: 405, notify: 140 },
  },
  {
    id: 'p_sell', kind: 'grower_sell', audience: 'growers',
    question: 'Would you sell your extra harvest?',
    options: [{ id: 'yes', label: 'Yes, to people nearby', votes: 186 }, { id: 'maybe', label: 'Maybe, if it is simple', votes: 140 }, { id: 'no', label: 'No, I grow for myself', votes: 92 }],
    myVote: null, closesAt: '2027-01-31T18:29:00.000Z', notifyMe: false,
    threshold: null, city: null,
  },
  {
    id: 'p_festival', kind: 'festival', audience: 'all',
    question: 'Pick the Pongal theme for January',
    options: [{ id: 'sugarcane', label: 'Sugarcane and turmeric', votes: 162 }, { id: 'kolam', label: 'Kolam garden', votes: 141 }, { id: 'harvest', label: 'First harvest feast', votes: 118 }],
    myVote: null, closesAt: '2027-01-05T18:29:00.000Z', notifyMe: false,
    threshold: null, city: null,
  },
  {
    id: 'p_plant', kind: 'plant', audience: 'all',
    question: 'Which plant should unlock next month?',
    options: [{ id: 'tulsi', label: 'Tulsi', votes: 210 }, { id: 'chilli', label: 'Green chilli', votes: 198 }, { id: 'ctomato', label: 'Cherry tomato', votes: 175 }],
    myVote: 'tulsi', closesAt: '2026-12-20T18:29:00.000Z', notifyMe: false,
    threshold: null, city: null,
  },
];

/** The ideas board (PRD 7.6): what people asked for and where each stands. */
export const sampleIdeas: Idea[] = [
  { id: 'id_widget', title: 'Home-screen widget', body: "Today's photo of a plant you follow, on your home screen.", status: 'building', votes: 412, mine: false },
  { id: 'id_dark', title: 'Dark mode', body: 'A calm dark theme for evening check-ins.', status: 'planned', votes: 288, mine: true },
  { id: 'id_voice', title: 'Voice tips in Tamil and Kannada', body: 'Short spoken care tips for each plant day.', status: 'considering', votes: 241, mine: false },
  { id: 'id_family', title: 'Family garden', body: 'Grow one plant together with family on two phones.', status: 'considering', votes: 196, mine: false },
  { id: 'id_hydro', title: 'Hydroponic jars', body: 'Plant guides for growing in water.', status: 'considering', votes: 87, mine: false },
  { id: 'id_compare', title: 'Day compare slider', body: 'Slide between two days of a plant.', status: 'shipped', votes: 530, mine: true },
];

/**
 * The inbox (S49), placed relative to the preview clock so it always reads as today, yesterday and this week.
 * Personal lines (PRD 9.1); the server writes them in the person's language.
 */
export function sampleInboxAt(now: Date): InboxItem[] {
  const ago = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  return [
    { id: 'i_1', kind: 'care', title: 'Mist your mustard today', body: 'Day 4: a light mist in the morning and again in the evening.', at: ago(1.5), read: false, link: '/garden' },
    { id: 'i_9', kind: 'snap', title: 'Meena sent you a snap', body: 'Methi · Day 6 · “First true leaves!”', at: ago(2), read: false, link: '/snap/rs_1' },
    { id: 'i_2', kind: 'harvest_reveal', title: "Karthik's radish is ready", body: 'See the glow-up and how your guess did.', at: ago(3), read: false, link: '/watch' },
    { id: 'i_3', kind: 'streak', title: 'Meena asked for a Freeze', body: 'Her 9-day streak is at risk today. You can gift one from Sprout Credits.', at: ago(5), read: false, link: '/wallet' },
    { id: 'i_4', kind: 'social', title: "Divya's methi opened its first leaves", body: 'A highlight from a plant you follow.', at: ago(20), read: true, link: '/watch' },
    { id: 'i_5', kind: 'streak', title: 'Cheer 3 growers today', body: 'Your Garden Guardian streak is at 2.', at: ago(26), read: true, link: '/watch' },
    { id: 'i_6', kind: 'system', title: 'Your week in Nel', body: '4 snaps, 12 cheers given and a new badge.', at: ago(50), read: true, link: '/streak' },
    { id: 'i_7', kind: 'poll', title: 'New poll: what should unlock next?', body: 'Vote and see what others picked.', at: ago(74), read: true, link: '/play' },
    { id: 'i_8', kind: 'system', title: 'Sprout Credits arrived', body: 'Priya reached Day 3, so you earned 20 credits.', at: ago(98), read: true, link: '/wallet' },
  ];
}

/**
 * Weather stakes for the preview (PRD 6.9), placed relative to the preview clock: one open, one waiting for the
 * next check-ins, one resolved. City weather only. Farhan has opted out, so he never gets one.
 */
export function sampleStakes(now: Date): WeatherStake[] {
  const ago = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  const mk = (id: string, feedId: string, weather: WeatherStake['weather'], value: number, hoursAgo: number, counts: WeatherStake['counts'], myPick: WeatherStake['myPick'], resolved: WeatherStake['resolved']): WeatherStake => {
    const x = sampleFeed.find((f) => f.id === feedId)!;
    const openedAt = ago(hoursAgo);
    return {
      id, growId: x.growId, growerId: x.growerId, growerNickname: x.growerNickname, plantId: x.plantId, city: x.city, weather, value, openedAt,
      resolvesBy: istDayKey(new Date(new Date(openedAt).getTime() + 48 * 3600_000)), counts, myPick, resolved, points: 0,
    };
  };
  return [
    mk('st_meena', 'f_2', 'heat', 39, 5, { survive: 41, struggle: 17 }, null, null),
    mk('st_divya', 'f_3', 'humid', 88, 30, { survive: 26, struggle: 9 }, 'survive', null),
    mk('st_ravi', 'f_9', 'heavy_rain', 72, 50, { survive: 33, struggle: 21 }, 'struggle', 'survive'),
  ];
}

/** Plants that ended this week for the reveal (PRD 7.2): Karthik's radish came in (you guessed Day 6, right);
 * Meena's sunflower failed to mold on Day 4 (your first-leaves guess was still open, so it is void); Ravi's moong
 * came in but you neither follow him nor guessed, so you get no reveal. */
export interface RevealSeed {
  growId: string; growerId: string; plantId: PlantId; outcome: 'harvested' | 'failed'; endedOn: string;
  days: number; checkIns: number; streak: number; amount: 'little' | 'bowl' | 'lots' | null; reason: FailReason | null;
  guesses: Array<{ id: string; kind: 'sprout' | 'leaves' | 'harvest'; byDay: number; choice: string; answer: string | null }>;
  cheers: Record<CheerReaction, number>; watchers: number;
}

export function sampleReveals(now: Date): RevealSeed[] {
  const today = istDayKey(now);
  return [
    { growId: 'pg_old_karthik', growerId: 'u_karthik', plantId: 'radish', outcome: 'harvested', endedOn: addDays(today, -1), days: 6, checkIns: 6, streak: 9, amount: 'bowl', reason: null,
      guesses: [{ id: 'pr_old_karthik', kind: 'harvest', byDay: 7, choice: '6', answer: '6' }], cheers: { mist: 17, crisp: 9, sunshine: 11, sprout: 5 }, watchers: 17 },
    { growId: 'pg_old_meena', growerId: 'u_meena', plantId: 'sunflower', outcome: 'failed', endedOn: addDays(today, -2), days: 4, checkIns: 3, streak: 5, amount: null, reason: 'mold',
      guesses: [{ id: 'pr_old_meena', kind: 'leaves', byDay: 6, choice: 'yes', answer: null }], cheers: { mist: 8, crisp: 2, sunshine: 4, sprout: 3 }, watchers: 9 },
    { growId: 'pg_old_ravi', growerId: 'u_ravi', plantId: 'moong', outcome: 'harvested', endedOn: addDays(today, -1), days: 3, checkIns: 3, streak: 6, amount: 'lots', reason: null,
      guesses: [], cheers: { mist: 6, crisp: 4, sunshine: 3, sprout: 2 }, watchers: 8 },
  ];
}

/** Plants this watcher cheered earlier this month, and how far they got, for the impact counter (PRD 6.10). */
export function sampleImpactSeed(now: Date): { cheers: Array<{ growId: string; at: string }>; plants: Array<{ growId: string; startedOn: string; harvestedOn: string | null; failedOn: string | null }> } {
  const today = istDayKey(now);
  const first = `${today.slice(0, 7)}-01`;
  const day = (n: number) => { const d = addDays(first, n); return d > today ? today : d; };
  return {
    cheers: [
      { growId: 'old_1', at: `${day(1)}T04:00:00.000Z` },
      { growId: 'old_2', at: `${day(2)}T04:00:00.000Z` },
      { growId: 'old_3', at: `${day(3)}T04:00:00.000Z` },
    ],
    plants: [
      { growId: 'old_1', startedOn: day(0), harvestedOn: day(8), failedOn: null },
      { growId: 'old_2', startedOn: day(1), harvestedOn: null, failedOn: null },
      { growId: 'old_3', startedOn: day(2), harvestedOn: null, failedOn: day(4) },
    ],
  };
}

/** Community counters for the preview (PRD 6.10). The server counts them for the pilot cities. */
export const SAMPLE_COMMUNITY = { growingNow: 1248, harvestsThisMonth: 312 } as const;

/** People who follow the sample account (approved): growers you also follow, and watchers. City only. */
export const sampleFollowers: Array<{ id: string; nickname: string; city: string; role: 'grower' | 'watcher' }> = [
  { id: 'u_karthik', nickname: 'Karthik', city: 'Bengaluru', role: 'grower' },
  { id: 'u_meena', nickname: 'Meena', city: 'Chennai', role: 'grower' },
  { id: 'u_priya', nickname: 'Priya', city: 'Madurai', role: 'grower' },
  { id: 'u_divya', nickname: 'Divya', city: 'Coimbatore', role: 'grower' },
  { id: 'u_ravi', nickname: 'Ravi', city: 'Chennai', role: 'grower' },
  { id: 'w_anitha', nickname: 'Anitha', city: 'Chennai', role: 'watcher' },
  { id: 'w_bala', nickname: 'Bala', city: 'Bengaluru', role: 'watcher' },
  { id: 'w_chitra', nickname: 'Chitra', city: 'Coimbatore', role: 'watcher' },
  { id: 'w_deepak', nickname: 'Deepak', city: 'Bengaluru', role: 'watcher' },
  { id: 'w_gowri', nickname: 'Gowri', city: 'Mysuru', role: 'watcher' },
  { id: 'w_imran', nickname: 'Imran', city: 'Bengaluru', role: 'watcher' },
  { id: 'w_jaya', nickname: 'Jaya', city: 'Madurai', role: 'watcher' },
];
