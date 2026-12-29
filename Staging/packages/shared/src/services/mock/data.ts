/** Sample data for Phases 1 to 5. Names are fictional. Cities only, never exact locations. */

import type { SosTip } from '../../domain/sos.ts';
import type { QuickQuestion, StruggleTag } from '../../domain/chat.ts';
import type { Symptom } from '../../domain/doctor.ts';
import type { LedgerEntry } from '../../domain/credits.ts';
import type { CheerReaction } from '../../domain/watch.ts';
import { addDays, istDayKey } from '../../domain/time.ts';
import { defaultMascot } from '../../domain/identity.ts';
import type {
  Consents, DayEntry, FeedItem, Grow, GrowerProfile, Idea, InboxItem, Me, Settings, Stage, WeatherStake,
} from '../types.ts';
import type { PollAudience, PollKind, PollThreshold } from '../../domain/polls.ts';
import type { IntroStory } from '../../domain/profile.ts';
import type { PlantId } from '../../domain/plants.ts';
import type { FailReason } from '../../domain/failure.ts';
import type { FollowRequest } from '../../domain/discover.ts';
import type { ShopProduct } from '../../domain/shop.ts';
import type { Sponsor, SponsorBanner } from '../../domain/sponsors.ts';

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
  mascot: 'frog',
  // Signed in with a number (confirmed by the code); no email yet, so no green tick until one is added.
  contact: { phone: '+919876543210', phoneVerified: true, email: null, emailVerified: false },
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

const zeroCheers = (): Record<CheerReaction, number> => ({ heart: 0, adore: 0, amazing: 0, bravo: 0, aww: 0 });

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

export const FOLLOWING = new Set(['u_karthik', 'u_meena']);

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
  intro: INTROS[x.growerNickname] ?? null,
  privacy: i === 3 ? 'followers' : 'public',
  follow: FOLLOWING.has(x.growerId) ? 'following' : 'none',
  followers: [86, 41, 120, 9, 33, 18, 2, 64, 27][i] ?? 0,
  streak: { current: [12, 5, 21, 3, 8, 4, 2, 30, 6][i] ?? 0, longest: [15, 9, 21, 6, 8, 11, 2, 30, 9][i] ?? 0, freezes: 1 },
  badges: i === 2 ? ['sprout_scout', 'week_warrior', 'first_harvest'] : ['sprout_scout'],
  plants: [{ id: x.growId, plantId: x.plantId, day: x.day, totalDays: x.totalDays, status: 'done_today' }],
  harvests: [4, 1, 9, 0, 2, 1, 0, 6, 3][i] ?? 0,
  wallOfCheers: { ...zeroCheers(), heart: 8 + i, adore: 20 + 3 * i, amazing: 15 + 2 * i, bravo: 12 + i, aww: 2 + i },
  // Distinct watchers: always fewer than the cheers they gave.
  cheerers: Math.round((55 + 7 * i) * 0.6),
  // Karthik and Divya opted in to showing their top cheerers (PRD 6.3).
  topCheerers: x.growerNickname === 'Karthik' ? ['Divya', 'Arjun', 'Meena', 'Lakshmi'] : x.growerNickname === 'Divya' ? ['Karthik', 'Priya'] : null,
  // Ravi keeps his plant photos to himself.
  photosHidden: x.growerNickname === 'Ravi',
  blocked: false,
  muted: false,
  mascot: defaultMascot(x.growerId),
  // Karthik, Divya and Priya confirmed both their number and email.
  verified: ['Karthik', 'Divya', 'Priya'].includes(x.growerNickname),
}));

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
  watcher: { streakDays: number; growers: number; tips: number; lastAt: Date | null };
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
        streakDays: Math.floor(rnd() * dayOfMonth), growers: Math.floor(rnd() * 40),
        tips: Math.floor(rnd() ** 2 * 4), lastAt: at(1 + Math.floor(rnd() * 30)),
      },
      drift: Math.round((rnd() - 0.5) * 14),
    };
  });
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
 * helped and friends who reached Day 3. (Freezes are never bought or gifted, founder 29 Dec 2026.)
 */
export const sampleLedger: LedgerEntry[] = [
  { id: 'l_01', at: '2026-12-01T03:42:00.000Z', amount: 40, reason: 'admin_adjustment', ref: 'welcome:u_me', note: 'Welcome to Nel' },
  { id: 'l_02', at: '2026-12-03T12:50:00.000Z', amount: 5, reason: 'tip_helped', ref: 'tip:t_31', meta: { nickname: 'Meena' } },
  { id: 'l_03', at: '2026-12-05T03:10:00.000Z', amount: 20, reason: 'friend_day3', ref: 'friend:u_priya', meta: { nickname: 'Priya' } },
  { id: 'l_06', at: '2026-12-09T02:20:00.000Z', amount: 5, reason: 'tip_helped', ref: 'tip:t_58', meta: { nickname: 'Karthik' } },
  { id: 'l_08', at: '2026-12-12T02:45:00.000Z', amount: 20, reason: 'friend_day3', ref: 'friend:u_lakshmi', meta: { nickname: 'Lakshmi' } },
  { id: 'l_09', at: '2026-12-13T13:05:00.000Z', amount: 5, reason: 'tip_helped', ref: 'tip:t_77', meta: { nickname: 'Anand' } },
  { id: 'l_11', at: '2026-12-15T04:15:00.000Z', amount: 20, reason: 'friend_day3', ref: 'friend:u_anand', meta: { nickname: 'Anand' } },
  { id: 'l_12', at: '2026-12-16T01:20:00.000Z', amount: 5, reason: 'tip_helped', ref: 'tip:t_90', meta: { nickname: 'Divya' } },
];


/** Earned badges with when (ISO), and the watcher counts the sample account starts with (PRD 6.4). */
export const sampleBadgeEarned: Record<string, string> = { sprout_scout: '2026-12-04T03:00:00.000Z' };
export const sampleBadgeSeed = { weekCheers: 11, sunriseCheers: 2, harvestsWatched: 1, helpfulTips: 4 };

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
    id: 'c_priya', peerId: 'u_priya', plantId: 'mustard', status: 'request_in', tag: 'not_sprouting',
    messages: [{ mine: false, text: 'Day 2 and only half my tray is up. Normal?', chip: 'sprout', minutesAgo: 40 }],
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
  { id: 'id_sos', title: 'Plant SOS', body: 'Ask followers and growers nearby when a plant is in trouble.', status: 'shipped', votes: 530, mine: true },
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
    { id: 'i_2', kind: 'harvest_reveal', title: "Karthik's radish is ready", body: 'See the glow-up from Day 1 to harvest.', at: ago(3), read: false, link: '/watch' },
    { id: 'i_3', kind: 'streak', title: 'Your Freeze for this month is here', body: 'One free Freeze covers a missed day on its own. A new one comes on the 1st.', at: ago(5), read: false, link: '/streak' },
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

/** Plants that ended this week for the reveal (PRD 7.2): Karthik's radish came in; Meena's sunflower failed to
 * mold on Day 4 (a Learning reveal); Ravi's moong came in but you don't follow him, so you get no reveal. */
export interface RevealSeed {
  growId: string; growerId: string; plantId: PlantId; outcome: 'harvested' | 'failed'; endedOn: string;
  days: number; checkIns: number; streak: number; amount: 'little' | 'bowl' | 'lots' | null; reason: FailReason | null;
  cheers: Record<CheerReaction, number>; watchers: number;
}

export function sampleReveals(now: Date): RevealSeed[] {
  const today = istDayKey(now);
  return [
    { growId: 'pg_old_karthik', growerId: 'u_karthik', plantId: 'radish', outcome: 'harvested', endedOn: addDays(today, -1), days: 6, checkIns: 6, streak: 9, amount: 'bowl', reason: null,
      cheers: { heart: 5, adore: 17, amazing: 11, bravo: 9, aww: 4 }, watchers: 17 },
    { growId: 'pg_old_meena', growerId: 'u_meena', plantId: 'sunflower', outcome: 'failed', endedOn: addDays(today, -2), days: 4, checkIns: 3, streak: 5, amount: null, reason: 'mold',
      cheers: { heart: 3, adore: 8, amazing: 4, bravo: 2, aww: 2 }, watchers: 9 },
    { growId: 'pg_old_ravi', growerId: 'u_ravi', plantId: 'moong', outcome: 'harvested', endedOn: addDays(today, -1), days: 3, checkIns: 3, streak: 6, amount: 'lots', reason: null,
      cheers: { heart: 2, adore: 6, amazing: 3, bravo: 4, aww: 1 }, watchers: 8 },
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

/** Learning Hub sample (Part 37, PRD 7.8): text in all three languages; drafts for the agri expert to confirm. */
type L3 = Record<'en' | 'ta' | 'kn', string>;
export const sampleExperts: Record<string, { name: string; role: L3; verified: boolean; city: string | null }> = {
  e_kavitha: { name: 'Dr. Kavitha Rao', role: { en: 'Horticulturist', ta: 'தோட்டக்கலை நிபுணர்', kn: 'ತೋಟಗಾರಿಕೆ ತಜ್ಞರು' }, verified: true, city: 'Bengaluru' },
  e_murugan: { name: 'Murugan K.', role: { en: 'Organic farmer', ta: 'இயற்கை விவசாயி', kn: 'ಸಾವಯವ ರೈತರು' }, verified: true, city: 'Chennai' },
  e_shruthi: { name: 'Shruthi N.', role: { en: 'Horticulture student', ta: 'தோட்டக்கலை மாணவி', kn: 'ತೋಟಗಾರಿಕೆ ವಿದ್ಯಾರ್ಥಿನಿ' }, verified: true, city: 'Bengaluru' },
};

export const sampleLearn: Array<{
  id: string; kind: 'video' | 'field_tip' | 'interview' | 'myth' | 'seasonal'; title: L3; summary: L3; body: L3[];
  plantIds: PlantId[]; seasons: Array<'summer' | 'monsoon' | 'winter'>; regions: Array<'bengaluru' | 'tamil_nadu'>;
  language: 'en' | 'ta' | 'kn'; subtitles: Array<'en' | 'ta' | 'kn'>; expert: string; minutes: number; daysAgo: number; pinned?: boolean; answers?: string;
}> = [
  {
    id: 'l_mold', kind: 'video', expert: 'e_kavitha', language: 'kn', subtitles: ['en', 'ta'], minutes: 2, daysAgo: 3, pinned: true,
    plantIds: ['mustard', 'sunflower', 'methi', 'radish'], seasons: ['monsoon', 'winter'], regions: [],
    title: { en: 'Mold or root hairs? The 20-second check', ta: 'பூஞ்சையா, வேர் முடியா? 20 விநாடி சோதனை', kn: 'ಬೂಷ್ಟೋ, ಬೇರಿನ ಕೂದಲೋ? 20 ಸೆಕೆಂಡ್ ಪರೀಕ್ಷೆ' },
    summary: { en: 'Mist the tray: root hairs fade, mold stays.', ta: 'தட்டில் தெளியுங்கள்: வேர் முடி மறையும், பூஞ்சை இருக்கும்.', kn: 'ಟ್ರೇಗೆ ಸಿಂಪಡಿಸಿ: ಬೇರಿನ ಕೂದಲು ಮಾಯವಾಗುತ್ತದೆ, ಬೂಷ್ಟು ಉಳಿಯುತ್ತದೆ.' },
    body: [
      { en: 'Root hairs are fine white fuzz on the roots only. They show as the tray dries and fade when you mist.', ta: 'வேர் முடி என்பது வேர்களில் மட்டும் உள்ள மெல்லிய வெள்ளை இழை. தட்டு உலரும்போது தெரியும், தெளித்தால் மறையும்.', kn: 'ಬೇರಿನ ಕೂದಲು ಬೇರುಗಳ ಮೇಲೆ ಮಾತ್ರ ಇರುವ ತೆಳು ಬಿಳಿ ನಾರು. ಟ್ರೇ ಒಣಗಿದಾಗ ಕಾಣುತ್ತದೆ, ಸಿಂಪಡಿಸಿದಾಗ ಮಾಯವಾಗುತ್ತದೆ.' },
      { en: 'Mold is grey or cottony, spreads over stems and seeds, and smells musty. Remove that patch, give more air and water less from the top.', ta: 'பூஞ்சை சாம்பல் அல்லது பஞ்சு போல் இருக்கும், தண்டுகளிலும் விதைகளிலும் பரவும், மக்கிய வாசனை வரும். அந்தப் பகுதியை அகற்றி, காற்றோட்டம் கொடுத்து, மேலிருந்து குறைவாக நீர் ஊற்றுங்கள்.', kn: 'ಬೂಷ್ಟು ಬೂದು ಅಥವಾ ಹತ್ತಿಯಂತೆ ಇರುತ್ತದೆ, ಕಾಂಡ ಮತ್ತು ಬೀಜಗಳ ಮೇಲೆ ಹರಡುತ್ತದೆ, ಮುಗ್ಗಲು ವಾಸನೆ ಬರುತ್ತದೆ. ಆ ಭಾಗ ತೆಗೆದು, ಗಾಳಿ ಕೊಡಿ, ಮೇಲಿನಿಂದ ಕಡಿಮೆ ನೀರು ಹಾಕಿ.' },
      { en: 'Check in the morning, before the first mist.', ta: 'காலையில், முதல் தெளிப்புக்கு முன் பாருங்கள்.', kn: 'ಬೆಳಿಗ್ಗೆ, ಮೊದಲ ಸಿಂಪಡಣೆಗೆ ಮುನ್ನ ನೋಡಿ.' },
    ],
  },
  {
    id: 'l_monsoon', kind: 'seasonal', expert: 'e_kavitha', language: 'en', subtitles: ['ta', 'kn'], minutes: 3, daysAgo: 20,
    plantIds: [], seasons: ['monsoon'], regions: ['bengaluru'],
    title: { en: 'Monsoon on the balcony', ta: 'பால்கனியில் மழைக்காலம்', kn: 'ಬಾಲ್ಕನಿಯಲ್ಲಿ ಮಳೆಗಾಲ' },
    summary: { en: 'Less misting, more air, and shelter from heavy rain.', ta: 'குறைவாகத் தெளிப்பு, அதிகக் காற்று, கனமழையிலிருந்து பாதுகாப்பு.', kn: 'ಕಡಿಮೆ ಸಿಂಪಡಣೆ, ಹೆಚ್ಚು ಗಾಳಿ, ಜೋರು ಮಳೆಯಿಂದ ರಕ್ಷಣೆ.' },
    body: [
      { en: 'Humid days need less water: mist once instead of twice if the soil still feels damp.', ta: 'ஈரப்பதமான நாட்களில் குறைவான நீர் போதும்: மண் இன்னும் ஈரமாக இருந்தால் இருமுறைக்குப் பதில் ஒருமுறை தெளியுங்கள்.', kn: 'ತೇವದ ದಿನಗಳಲ್ಲಿ ಕಡಿಮೆ ನೀರು ಸಾಕು: ಮಣ್ಣು ಇನ್ನೂ ತೇವವಿದ್ದರೆ ಎರಡು ಬಾರಿ ಬದಲು ಒಮ್ಮೆ ಸಿಂಪಡಿಸಿ.' },
      { en: 'Keep trays where air moves, out of driving rain.', ta: 'காற்று ஓடும் இடத்தில், சாரல் படாமல் தட்டுகளை வையுங்கள்.', kn: 'ಗಾಳಿ ಓಡಾಡುವ, ಎರಚಲು ಮಳೆ ತಾಗದ ಜಾಗದಲ್ಲಿ ಟ್ರೇ ಇಡಿ.' },
      { en: 'Bottom-water so the top stays dry and mold has less to grow on.', ta: 'அடியிலிருந்து நீர் ஊற்றுங்கள்; மேற்பரப்பு உலர்ந்திருந்தால் பூஞ்சை குறையும்.', kn: 'ಕೆಳಗಿನಿಂದ ನೀರು ಕೊಡಿ; ಮೇಲ್ಭಾಗ ಒಣಗಿದ್ದರೆ ಬೂಷ್ಟು ಕಡಿಮೆ.' },
    ],
  },
  {
    id: 'l_keerai', kind: 'interview', expert: 'e_murugan', language: 'ta', subtitles: ['en'], minutes: 6, daysAgo: 9,
    plantIds: ['keerai'], seasons: [], regions: ['tamil_nadu'],
    title: { en: 'Thandu keerai, from seed to plate', ta: 'தண்டுக் கீரை: விதை முதல் தட்டு வரை', kn: 'ದಂಟಿನ ಸೊಪ್ಪು: ಬೀಜದಿಂದ ತಟ್ಟೆಯವರೆಗೆ' },
    summary: { en: "A farmer's way to sow fine seeds evenly.", ta: 'சிறு விதைகளைச் சீராக விதைக்க ஒரு விவசாயியின் வழி.', kn: 'ಸಣ್ಣ ಬೀಜಗಳನ್ನು ಸಮವಾಗಿ ಬಿತ್ತಲು ರೈತರ ವಿಧಾನ.' },
    body: [
      { en: 'Mix the fine seeds with dry sand so they spread thinly.', ta: 'சிறு விதைகளை உலர்ந்த மணலுடன் கலந்தால் மெல்லியதாகப் பரவும்.', kn: 'ಸಣ್ಣ ಬೀಜಗಳನ್ನು ಒಣ ಮರಳಿನೊಂದಿಗೆ ಬೆರೆಸಿದರೆ ತೆಳುವಾಗಿ ಹರಡುತ್ತವೆ.' },
      { en: 'Water gently with a mist; a heavy pour washes seeds into one corner.', ta: 'மெதுவாகத் தெளித்து நீர் ஊற்றுங்கள்; வேகமாக ஊற்றினால் விதைகள் ஒரு மூலைக்குப் போகும்.', kn: 'ಮೆಲ್ಲಗೆ ಸಿಂಪಡಿಸಿ ನೀರು ಕೊಡಿ; ಜೋರಾಗಿ ಸುರಿದರೆ ಬೀಜಗಳು ಒಂದು ಮೂಲೆಗೆ ಹೋಗುತ್ತವೆ.' },
      { en: 'Cut baby leaves at 10 to 15 cm and the plant sends out more.', ta: '10 முதல் 15 செ.மீ.யில் இளம் இலைகளை வெட்டினால் மேலும் துளிர்க்கும்.', kn: '10 ರಿಂದ 15 ಸೆಂ.ಮೀ.ನಲ್ಲಿ ಎಳೆ ಎಲೆ ಕತ್ತರಿಸಿದರೆ ಮತ್ತೆ ಚಿಗುರುತ್ತದೆ.' },
    ],
  },
  {
    id: 'l_sugar', kind: 'myth', expert: 'e_kavitha', language: 'en', subtitles: ['ta', 'kn'], minutes: 1, daysAgo: 14,
    plantIds: [], seasons: [], regions: [],
    title: { en: 'Myth: sugar water makes seeds sprout faster', ta: 'தவறான நம்பிக்கை: சர்க்கரை நீர் விதைகளை வேகமாக முளைக்கச் செய்யும்', kn: 'ತಪ್ಪು ನಂಬಿಕೆ: ಸಕ್ಕರೆ ನೀರು ಬೀಜಗಳನ್ನು ಬೇಗ ಮೊಳಕೆಯೊಡೆಸುತ್ತದೆ' },
    summary: { en: 'Seeds carry their own food. Sugar feeds mold instead.', ta: 'விதைகளுக்குள்ளேயே உணவு உண்டு. சர்க்கரை பூஞ்சைக்குத்தான் உணவாகும்.', kn: 'ಬೀಜದೊಳಗೇ ಆಹಾರವಿದೆ. ಸಕ್ಕರೆ ಬೂಷ್ಟಿಗೆ ಆಹಾರವಾಗುತ್ತದೆ.' },
    body: [
      { en: 'Seeds carry their own food. Sugar in the water feeds mold and bacteria, not the seed.', ta: 'விதைகளுக்குள்ளேயே உணவு உண்டு. நீரில் உள்ள சர்க்கரை விதைக்கு அல்ல, பூஞ்சைக்கும் பாக்டீரியாவுக்கும் உணவாகும்.', kn: 'ಬೀಜದೊಳಗೇ ಆಹಾರವಿದೆ. ನೀರಿನಲ್ಲಿರುವ ಸಕ್ಕರೆ ಬೀಜಕ್ಕಲ್ಲ, ಬೂಷ್ಟು ಮತ್ತು ಬ್ಯಾಕ್ಟೀರಿಯಾಕ್ಕೆ ಆಹಾರ.' },
      { en: 'Clean water, warmth and air are what a seed needs.', ta: 'சுத்தமான நீர், வெதுவெதுப்பு, காற்று இவையே விதைக்குத் தேவை.', kn: 'ಶುದ್ಧ ನೀರು, ಬೆಚ್ಚನೆ ಮತ್ತು ಗಾಳಿ ಇವೇ ಬೀಜಕ್ಕೆ ಬೇಕು.' },
    ],
  },
  {
    id: 'l_coriander', kind: 'field_tip', expert: 'e_murugan', language: 'ta', subtitles: ['en', 'kn'], minutes: 2, daysAgo: 6,
    plantIds: ['coriander'], seasons: [], regions: [],
    title: { en: 'Split coriander seeds before sowing', ta: 'விதைக்கும் முன் கொத்தமல்லி விதைகளை உடையுங்கள்', kn: 'ಬಿತ್ತುವ ಮುನ್ನ ಕೊತ್ತಂಬರಿ ಬೀಜ ಒಡೆಯಿರಿ' },
    summary: { en: 'Each round seed holds two; splitting helps both sprout.', ta: 'ஒவ்வொரு உருண்டை விதையிலும் இரண்டு விதைகள்; உடைத்தால் இரண்டும் முளைக்கும்.', kn: 'ಪ್ರತಿ ದುಂಡು ಬೀಜದಲ್ಲಿ ಎರಡು ಬೀಜ; ಒಡೆದರೆ ಎರಡೂ ಮೊಳೆಯುತ್ತವೆ.' },
    body: [
      { en: 'Each coriander "seed" is a small fruit with two seeds inside.', ta: 'ஒவ்வொரு கொத்தமல்லி "விதை"யும் உள்ளே இரண்டு விதைகள் கொண்ட சிறு பழம்.', kn: 'ಪ್ರತಿ ಕೊತ್ತಂಬರಿ "ಬೀಜ"ವೂ ಒಳಗೆ ಎರಡು ಬೀಜಗಳಿರುವ ಸಣ್ಣ ಹಣ್ಣು.' },
      { en: 'Press gently with a rolling pin to split them, then soak for a few hours.', ta: 'சப்பாத்திக் கட்டையால் மெதுவாக அழுத்தி உடைத்து, சில மணி நேரம் ஊற வையுங்கள்.', kn: 'ಲಟ್ಟಣಿಗೆಯಿಂದ ಮೆಲ್ಲಗೆ ಒತ್ತಿ ಒಡೆದು, ಕೆಲವು ಗಂಟೆ ನೆನೆಸಿ.' },
      { en: 'Sprouts show in about 7 to 14 days. Keep the soil evenly moist meanwhile.', ta: 'சுமார் 7 முதல் 14 நாளில் முளை தெரியும். அதுவரை மண்ணைச் சீராக ஈரமாக வையுங்கள்.', kn: 'ಸುಮಾರು 7 ರಿಂದ 14 ದಿನದಲ್ಲಿ ಮೊಳಕೆ ಕಾಣುತ್ತದೆ. ಅಲ್ಲಿಯವರೆಗೆ ಮಣ್ಣನ್ನು ಸಮವಾಗಿ ತೇವವಾಗಿಡಿ.' },
    ],
  },
  {
    id: 'l_heat', kind: 'seasonal', expert: 'e_shruthi', language: 'kn', subtitles: ['en', 'ta'], minutes: 2, daysAgo: 40,
    plantIds: ['palak', 'coriander', 'pudina'], seasons: ['summer'], regions: [],
    title: { en: 'Keep leafy greens cool in summer', ta: 'கோடையில் கீரைகளைக் குளிர்ச்சியாக வையுங்கள்', kn: 'ಬೇಸಿಗೆಯಲ್ಲಿ ಸೊಪ್ಪನ್ನು ತಂಪಾಗಿಡಿ' },
    summary: { en: 'An evening check above 35°C, and shade after noon.', ta: '35°C-க்கு மேல் மாலையில் ஒரு சோதனை, மதியத்துக்குப் பின் நிழல்.', kn: '35°C ಮೇಲೆ ಸಂಜೆ ಒಂದು ಪರೀಕ್ಷೆ, ಮಧ್ಯಾಹ್ನದ ನಂತರ ನೆರಳು.' },
    body: [
      { en: 'Above 35°C, add an evening check and move pots out of the afternoon sun.', ta: '35°C-க்கு மேல், மாலையிலும் ஒருமுறை பாருங்கள்; மதிய வெயிலிலிருந்து தொட்டிகளை நகர்த்துங்கள்.', kn: '35°C ಮೇಲೆ, ಸಂಜೆಯೂ ಒಮ್ಮೆ ನೋಡಿ; ಮಧ್ಯಾಹ್ನದ ಬಿಸಿಲಿನಿಂದ ಕುಂಡಗಳನ್ನು ಸರಿಸಿ.' },
      { en: 'Coriander flowers early in heat: sow in partial shade and harvest young.', ta: 'வெப்பத்தில் கொத்தமல்லி சீக்கிரம் பூக்கும்: பகுதி நிழலில் விதைத்து, இளமையிலேயே அறுவடை செய்யுங்கள்.', kn: 'ಬಿಸಿಲಿನಲ್ಲಿ ಕೊತ್ತಂಬರಿ ಬೇಗ ಹೂ ಬಿಡುತ್ತದೆ: ಭಾಗಶಃ ನೆರಳಿನಲ್ಲಿ ಬಿತ್ತಿ, ಎಳೆಯದಾಗಿರುವಾಗಲೇ ಕೊಯ್ಯಿರಿ.' },
    ],
  },
  {
    id: 'l_mint', kind: 'video', expert: 'e_shruthi', language: 'en', subtitles: ['ta', 'kn'], minutes: 4, daysAgo: 12,
    plantIds: ['pudina'], seasons: [], regions: [],
    title: { en: 'One mint cutting, endless chutneys', ta: 'ஒரு புதினாத் தண்டு, முடிவில்லாச் சட்னி', kn: 'ಒಂದು ಪುದೀನ ಕಡ್ಡಿ, ಮುಗಿಯದ ಚಟ್ನಿ' },
    summary: { en: 'Root a stem in water, then pot it and pinch the tips.', ta: 'தண்டை நீரில் வேர்விடச் செய்து, தொட்டியில் நட்டு, நுனிகளைக் கிள்ளுங்கள்.', kn: 'ಕಡ್ಡಿಗೆ ನೀರಿನಲ್ಲಿ ಬೇರು ಬರಿಸಿ, ಕುಂಡದಲ್ಲಿ ನೆಟ್ಟು, ತುದಿ ಚಿವುಟಿ.' },
    body: [
      { en: 'Take a 10 cm stem, strip the lower leaves and stand it in water.', ta: '10 செ.மீ. தண்டை எடுத்து, கீழ் இலைகளை நீக்கி, நீரில் வையுங்கள்.', kn: '10 ಸೆಂ.ಮೀ. ಕಡ್ಡಿ ತೆಗೆದು, ಕೆಳಗಿನ ಎಲೆ ತೆಗೆದು, ನೀರಿನಲ್ಲಿ ಇಡಿ.' },
      { en: 'Roots show in about 7 to 10 days; then move it to a pot.', ta: 'சுமார் 7 முதல் 10 நாளில் வேர் வரும்; பிறகு தொட்டிக்கு மாற்றுங்கள்.', kn: 'ಸುಮಾರು 7 ರಿಂದ 10 ದಿನದಲ್ಲಿ ಬೇರು ಬರುತ್ತದೆ; ನಂತರ ಕುಂಡಕ್ಕೆ ಸ್ಥಳಾಂತರಿಸಿ.' },
      { en: 'Pinch the tips often to make it bushy.', ta: 'அடர்த்தியாக வளர நுனிகளை அடிக்கடி கிள்ளுங்கள்.', kn: 'ದಟ್ಟವಾಗಿ ಬೆಳೆಯಲು ತುದಿಗಳನ್ನು ಆಗಾಗ ಚಿವುಟಿ.' },
    ],
  },
  {
    id: 'l_sour', kind: 'field_tip', expert: 'e_murugan', language: 'ta', subtitles: ['en', 'kn'], minutes: 2, daysAgo: 25, answers: 'q_sour',
    plantIds: ['moong'], seasons: [], regions: [],
    title: { en: 'Why moong sprouts turn sour', ta: 'பாசிப்பயறு முளை ஏன் புளிக்கிறது', kn: 'ಹೆಸರುಕಾಳು ಮೊಳಕೆ ಏಕೆ ಹುಳಿಯಾಗುತ್ತದೆ' },
    summary: { en: 'Rinse, drain well, and let them breathe.', ta: 'அலசி, நன்றாக வடித்து, காற்றோட்டம் கொடுங்கள்.', kn: 'ತೊಳೆದು, ಚೆನ್ನಾಗಿ ಸೋಸಿ, ಗಾಳಿ ಆಡಲು ಬಿಡಿ.' },
    body: [
      { en: 'Rinse 2 to 3 times a day and drain well; standing water turns sour.', ta: 'நாளுக்கு 2 முதல் 3 முறை அலசி நன்றாக வடியுங்கள்; தேங்கிய நீர் புளிக்கும்.', kn: 'ದಿನಕ್ಕೆ 2 ರಿಂದ 3 ಬಾರಿ ತೊಳೆದು ಚೆನ್ನಾಗಿ ಸೋಸಿ; ನಿಂತ ನೀರು ಹುಳಿಯಾಗುತ್ತದೆ.' },
      { en: 'Use a container that breathes, not a sealed box.', ta: 'மூடிய பெட்டி அல்ல, காற்றோட்டமுள்ள பாத்திரம் பயன்படுத்துங்கள்.', kn: 'ಮುಚ್ಚಿದ ಡಬ್ಬಿ ಬೇಡ, ಗಾಳಿಯಾಡುವ ಪಾತ್ರೆ ಬಳಸಿ.' },
      { en: 'If it smells sour or feels slimy, throw that batch away and start fresh.', ta: 'புளிப்பு வாசனையோ வழுவழுப்போ இருந்தால் அதை எறிந்துவிட்டுப் புதிதாகத் தொடங்குங்கள்.', kn: 'ಹುಳಿ ವಾಸನೆ ಅಥವಾ ಲೋಳೆ ಇದ್ದರೆ ಆ ಬ್ಯಾಚ್ ಎಸೆದು ಹೊಸದಾಗಿ ಶುರುಮಾಡಿ.' },
    ],
  },
];

export const sampleSession = {
  id: 's_dec', expert: 'e_murugan', minutes: 45, daysAhead: 5,
  title: { en: 'Balcony greens through the cool season', ta: 'குளிர்காலத்தில் பால்கனிக் கீரைகள்', kn: 'ಚಳಿಗಾಲದಲ್ಲಿ ಬಾಲ್ಕನಿ ಸೊಪ್ಪು' } as L3,
};

/** Ask a farmer questions as people typed them (any language). */
export const sampleQuestions: Array<{ id: string; text: string; plantId: PlantId | null; votes: number; status: 'open' | 'picked' | 'answered'; askedBy: string; daysAgo: number; answerId?: string; myVote?: boolean }> = [
  { id: 'q_palak', text: 'How deep should a pot be for palak on a small balcony?', plantId: 'palak', votes: 14, status: 'open', askedBy: 'Divya', daysAgo: 4 },
  { id: 'q_light', text: 'Is a north-facing balcony enough light for methi?', plantId: 'methi', votes: 11, status: 'picked', askedBy: 'Arjun', daysAgo: 6 },
  { id: 'q_tray', text: 'My mustard tray gets white fuzz every monsoon. What am I doing wrong?', plantId: 'mustard', votes: 9, status: 'open', askedBy: 'Karthik', daysAgo: 2, myVote: true },
  { id: 'q_keerai', text: 'கீரை விதைகள் ஏன் சீராக முளைக்கவில்லை?', plantId: 'keerai', votes: 6, status: 'open', askedBy: 'Lakshmi', daysAgo: 1 },
  { id: 'q_sour', text: 'How do I stop my moong sprouts smelling sour?', plantId: 'moong', votes: 21, status: 'answered', askedBy: 'Ravi', daysAgo: 32, answerId: 'l_sour' },
];

/**
 * Grow shop sample (founder, 29 Dec 2026). Staging links are Amazon searches for the right thing; the real catalogue
 * names product pages (ASINs) chosen by Nel from the founder's Associates account. Names are plain, with no brand.
 */
const shopItem = (id: string, category: ShopProduct['category'], en: string, ta: string, kn: string, plants: PlantId[], q: string): ShopProduct =>
  ({ id, category, name: { en, ta, kn }, plants, link: { kind: 'search', q } });
const MICRO: PlantId[] = ['mustard', 'sunflower', 'methi', 'radish', 'wheatgrass'];
const POTTED: PlantId[] = ['coriander', 'palak', 'keerai', 'pudina', 'tulsi', 'chilli', 'ctomato', 'okra', 'brinjal', 'curry', 'lemongrass', 'onion'];
export const SHOP_TAG = 'nelgrows-21';
export const sampleShop: ShopProduct[] = [
  shopItem('k_micro', 'kits', 'Microgreens starter kit: 2 trays, cocopeat and 4 seed packs', 'மைக்ரோகிரீன்ஸ் தொடக்கக் கிட்: 2 தட்டுகள், கோகோபீட், 4 விதைப் பொட்டலங்கள்', 'ಮೈಕ್ರೋಗ್ರೀನ್ಸ್ ಆರಂಭಿಕ ಕಿಟ್: 2 ಟ್ರೇ, ಕೋಕೋಪೀಟ್, 4 ಬೀಜದ ಪೊಟ್ಟಣ', ['mustard', 'sunflower', 'methi', 'radish'], 'microgreens starter kit trays seeds'),
  shopItem('so_coco', 'soil', 'Cocopeat block, makes about 75 litres', 'கோகோபீட் கட்டி, சுமார் 75 லிட்டர்', 'ಕೋಕೋಪೀಟ್ ಬ್ಲಾಕ್, ಸುಮಾರು 75 ಲೀಟರ್', [], 'cocopeat block 5 kg'),
  shopItem('s_mustard', 'seeds', 'Mustard microgreen seeds, 100 g', 'கடுகு மைக்ரோகிரீன் விதைகள், 100 கி', 'ಸಾಸಿವೆ ಮೈಕ್ರೋಗ್ರೀನ್ ಬೀಜ, 100 ಗ್ರಾಂ', ['mustard'], 'mustard microgreen seeds'),
  shopItem('p_tray', 'pots', 'Microgreen trays with drain holes, set of 5', 'வடிகால் துளையுள்ள மைக்ரோகிரீன் தட்டுகள், 5', 'ನೀರು ಹರಿಯುವ ರಂಧ್ರದ ಮೈಕ್ರೋಗ್ರೀನ್ ಟ್ರೇ, 5', MICRO, 'microgreen trays with holes'),
  shopItem('w_spray', 'water', 'Mist spray bottle, 1 litre', 'பனித்துளி தெளிப்பான், 1 லிட்டர்', 'ಮಂಜು ಸಿಂಪಡಿಸುವ ಬಾಟಲಿ, 1 ಲೀಟರ್', [], 'plant mist spray bottle 1 litre'),
  shopItem('k_herb', 'kits', 'Kitchen herb kit: tulsi, mint and coriander', 'சமையலறை மூலிகைக் கிட்: துளசி, புதினா, கொத்தமல்லி', 'ಅಡುಗೆಮನೆ ಗಿಡಮೂಲಿಕೆ ಕಿಟ್: ತುಳಸಿ, ಪುದೀನ, ಕೊತ್ತಂಬರಿ', ['tulsi', 'pudina', 'coriander'], 'herb growing kit tulsi mint coriander'),
  shopItem('s_sunflower', 'seeds', 'Sunflower microgreen seeds, 200 g', 'சூரியகாந்தி மைக்ரோகிரீன் விதைகள், 200 கி', 'ಸೂರ್ಯಕಾಂತಿ ಮೈಕ್ರೋಗ್ರೀನ್ ಬೀಜ, 200 ಗ್ರಾಂ', ['sunflower'], 'sunflower microgreen seeds'),
  shopItem('f_vermi', 'feed', 'Vermicompost, 5 kg', 'மண்புழு உரம், 5 கிலோ', 'ಎರೆಹುಳು ಗೊಬ್ಬರ, 5 ಕೆಜಿ', POTTED, 'organic vermicompost 5 kg'),
  shopItem('s_methi', 'seeds', 'Methi seeds for microgreens, 250 g', 'மைக்ரோகிரீன்களுக்கான வெந்தய விதைகள், 250 கி', 'ಮೈಕ್ರೋಗ್ರೀನ್ಸ್‌ಗೆ ಮೆಂತ್ಯ ಬೀಜ, 250 ಗ್ರಾಂ', ['methi'], 'methi seeds for microgreens'),
  shopItem('so_mix', 'soil', 'Potting mix with compost, 10 kg', 'உரம் கலந்த தொட்டி மண், 10 கிலோ', 'ಗೊಬ್ಬರ ಬೆರೆತ ಕುಂಡದ ಮಣ್ಣು, 10 ಕೆಜಿ', POTTED, 'potting mix with compost 10 kg'),
  shopItem('k_wheat', 'kits', 'Wheatgrass kit: seeds, tray and cocopeat', 'கோதுமைப் புல் கிட்: விதை, தட்டு, கோகோபீட்', 'ಗೋಧಿ ಹುಲ್ಲು ಕಿಟ್: ಬೀಜ, ಟ್ರೇ, ಕೋಕೋಪೀಟ್', ['wheatgrass'], 'wheatgrass growing kit'),
  shopItem('s_radish', 'seeds', 'Radish microgreen seeds, 100 g', 'முள்ளங்கி மைக்ரோகிரீன் விதைகள், 100 கி', 'ಮೂಲಂಗಿ ಮೈಕ್ರೋಗ್ರೀನ್ ಬೀಜ, 100 ಗ್ರಾಂ', ['radish'], 'radish microgreen seeds'),
  shopItem('s_coriander', 'seeds', 'Coriander seeds, split for sowing, 100 g', 'விதைப்பதற்கான உடைத்த கொத்தமல்லி விதைகள், 100 கி', 'ಬಿತ್ತಲು ಒಡೆದ ಕೊತ್ತಂಬರಿ ಬೀಜ, 100 ಗ್ರಾಂ', ['coriander'], 'coriander seeds for sowing'),
  shopItem('p_bags', 'pots', 'Grow bags, 12 inch, set of 6', 'வளர்ப்புப் பைகள், 12 அங்குலம், 6', 'ಗ್ರೋ ಬ್ಯಾಗ್, 12 ಇಂಚು, 6', ['chilli', 'ctomato', 'okra', 'brinjal', 'curry', 'lemongrass'], 'grow bags 12 inch'),
  shopItem('k_veg', 'kits', 'Balcony vegetable kit: chilli, tomato and okra', 'பால்கனி காய்கறிக் கிட்: மிளகாய், தக்காளி, வெண்டை', 'ಬಾಲ್ಕನಿ ತರಕಾರಿ ಕಿಟ್: ಮೆಣಸಿನಕಾಯಿ, ಟೊಮೆಟೊ, ಬೆಂಡೆ', ['chilli', 'ctomato', 'okra'], 'balcony vegetable growing kit'),
  shopItem('s_keerai', 'seeds', 'Keerai seeds, mixed greens, 50 g', 'கீரை விதைகள், கலவை, 50 கி', 'ಸೊಪ್ಪಿನ ಬೀಜ, ಮಿಶ್ರ, 50 ಗ್ರಾಂ', ['keerai', 'palak'], 'keerai seeds amaranth palak'),
  shopItem('f_seaweed', 'feed', 'Seaweed liquid plant food, 500 ml', 'கடற்பாசி திரவ உரம், 500 மி.லி', 'ಕಡಲಕಳೆ ದ್ರವ ಗೊಬ್ಬರ, 500 ಮಿ.ಲೀ', POTTED, 'organic seaweed liquid fertilizer'),
  shopItem('s_veg', 'seeds', 'Chilli, tomato and brinjal seeds', 'மிளகாய், தக்காளி, கத்தரி விதைகள்', 'ಮೆಣಸಿನಕಾಯಿ, ಟೊಮೆಟೊ, ಬದನೆ ಬೀಜ', ['chilli', 'ctomato', 'brinjal'], 'chilli tomato brinjal seeds'),
  shopItem('p_self', 'pots', 'Self-watering pots, set of 3', 'தானே நீர் பாய்ச்சும் தொட்டிகள், 3', 'ತಾನೇ ನೀರುಣಿಸುವ ಕುಂಡಗಳು, 3', ['coriander', 'pudina', 'tulsi', 'palak', 'keerai', 'onion'], 'self watering pots set of 3'),
  shopItem('s_moong', 'seeds', 'Whole moong for sprouting, 500 g', 'முளைகட்டுவதற்கான பச்சைப் பயறு, 500 கி', 'ಮೊಳಕೆಗೆ ಹೆಸರು ಕಾಳು, 500 ಗ್ರಾಂ', ['moong'], 'whole moong for sprouting'),
  shopItem('f_neem', 'feed', 'Neem cake powder, 1 kg', 'வேப்பம் புண்ணாக்குத் தூள், 1 கிலோ', 'ಬೇವಿನ ಹಿಂಡಿ ಪುಡಿ, 1 ಕೆಜಿ', POTTED, 'neem cake powder organic'),
  shopItem('w_can', 'water', 'Watering can with a long spout, 2 litres', 'நீண்ட மூக்குடைய நீர் ஊற்றும் கேன், 2 லிட்டர்', 'ಉದ್ದ ನಳಿಕೆಯ ನೀರಿನ ಕ್ಯಾನ್, 2 ಲೀಟರ್', [], 'watering can long spout 2 litre'),
  shopItem('t_scissors', 'tools', 'Small harvest scissors', 'அறுவடைக்கான சிறிய கத்தரிக்கோல்', 'ಕೊಯ್ಲಿಗೆ ಸಣ್ಣ ಕತ್ತರಿ', [], 'garden harvest scissors small'),
  shopItem('so_perlite', 'soil', 'Perlite, 1 litre', 'பெர்லைட், 1 லிட்டர்', 'ಪರ್ಲೈಟ್, 1 ಲೀಟರ್', POTTED, 'perlite for plants'),
  shopItem('t_set', 'tools', 'Hand tool set: trowel, fork and rake', 'கைக் கருவித் தொகுப்பு: மண்வெட்டி, முள்கரண்டி, வாரி', 'ಕೈ ಉಪಕರಣ ಸೆಟ್: ಸಲಿಕೆ, ಮುಳ್ಳು, ಕುಂಟೆ', POTTED, 'garden hand tool set 3 piece'),
];

/**
 * Sponsor sample (founder, 29 Dec 2026): made-up brands (no real company), with paperwork on file. "Old Soil" has a
 * check that ran out, so it never shows. Dates run through 2027 so staging keeps showing them.
 */
export const sampleSponsors: Sponsor[] = [
  { id: 'sp_mann', brand: 'Mannvasam Organics', kind: 'fertiliser', certificate: { kind: 'fco', number: 'FCO/TN/OF/2026/0412' }, noHarmfulChemicals: true, checkedOn: '2026-12-01', page: 'mannvasam-organics' },
  { id: 'sp_vithai', brand: 'Vithai Seed House', kind: 'seeds', certificate: { kind: 'seed_licence', number: 'KA/SL/2026/1187' }, noHarmfulChemicals: true, checkedOn: '2026-11-20', page: 'vithai-seed-house' },
  { id: 'sp_coco', brand: 'Coco Bloom', kind: 'soil', certificate: { kind: 'lab', number: 'NABL TC-7731/26' }, noHarmfulChemicals: true, checkedOn: '2026-12-05', page: 'coco-bloom' },
  { id: 'sp_old', brand: 'Old Soil Co.', kind: 'soil', certificate: { kind: 'lab', number: 'NABL TC-1010/24' }, noHarmfulChemicals: true, checkedOn: '2024-06-01', page: 'old-soil' },
];
const ln = (en: string, ta: string, kn: string) => ({ en, ta, kn });
export const sampleSponsorBanners: SponsorBanner[] = [
  {
    id: 'b_vithai', sponsorId: 'sp_vithai', slots: ['garden'], startsOn: '2026-12-01', endsOn: '2027-12-31',
    target: { plants: ['mustard', 'sunflower', 'methi', 'radish', 'wheatgrass'] },
    title: ln('Microgreen seeds, tested to sprout', 'முளைக்கச் சோதிக்கப்பட்ட மைக்ரோகிரீன் விதைகள்', 'ಮೊಳಕೆಗೆ ಪರೀಕ್ಷಿಸಿದ ಮೈಕ್ರೋಗ್ರೀನ್ ಬೀಜ'),
    body: ln('Every batch is checked before it is packed.', 'ஒவ்வொரு தொகுதியும் பொட்டலமிடும் முன் சோதிக்கப்படுகிறது.', 'ಪ್ರತಿ ಬ್ಯಾಚ್ ಪ್ಯಾಕ್ ಮಾಡುವ ಮೊದಲು ಪರೀಕ್ಷಿಸಲಾಗುತ್ತದೆ.'),
    cta: ln('Meet the brand', 'பிராண்டை அறிக', 'ಬ್ರ್ಯಾಂಡ್ ಪರಿಚಯ'),
  },
  {
    id: 'b_mann', sponsorId: 'sp_mann', slots: ['garden', 'watch'], startsOn: '2026-12-01', endsOn: '2027-12-31',
    target: { cities: ['Bengaluru', 'Chennai', 'Coimbatore'], plants: ['coriander', 'palak', 'keerai', 'pudina', 'tulsi', 'chilli', 'ctomato'] },
    title: ln('Feed herbs the gentle way', 'மூலிகைகளுக்கு மென்மையான உரம்', 'ಗಿಡಮೂಲಿಕೆಗೆ ಸೌಮ್ಯ ಗೊಬ್ಬರ'),
    body: ln('Organic vermicompost with its FCO registration.', 'FCO பதிவுடன் இயற்கை மண்புழு உரம்.', 'FCO ನೋಂದಣಿಯೊಂದಿಗೆ ಸಾವಯವ ಎರೆಹುಳು ಗೊಬ್ಬರ.'),
    cta: ln('Meet the brand', 'பிராண்டை அறிக', 'ಬ್ರ್ಯಾಂಡ್ ಪರಿಚಯ'),
  },
  {
    id: 'b_coco', sponsorId: 'sp_coco', slots: ['watch'], startsOn: '2026-12-01', endsOn: '2027-12-31', target: {},
    title: ln('Cocopeat that holds water', 'நீரைத் தாங்கும் கோகோபீட்', 'ನೀರು ಹಿಡಿದಿಡುವ ಕೋಕೋಪೀಟ್'),
    body: ln('Washed low in salt and lab tested.', 'உப்பு குறைய அலசி, ஆய்வகத்தில் சோதிக்கப்பட்டது.', 'ಉಪ್ಪು ಕಡಿಮೆಯಾಗಲು ತೊಳೆದು, ಪ್ರಯೋಗಾಲಯದಲ್ಲಿ ಪರೀಕ್ಷಿಸಲಾಗಿದೆ.'),
    cta: ln('Meet the brand', 'பிராண்டை அறிக', 'ಬ್ರ್ಯಾಂಡ್ ಪರಿಚಯ'),
  },
  {
    id: 'b_old', sponsorId: 'sp_old', slots: ['garden', 'watch'], startsOn: '2026-01-01', endsOn: '2027-12-31', target: {},
    title: ln('Old soil', 'பழைய மண்', 'ಹಳೆಯ ಮಣ್ಣು'), body: ln('Never shown: its check ran out.', '-', '-'), cta: ln('Open', '-', '-'),
  },
];
