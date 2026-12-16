/** Sample data for Phases 1 to 5. Names are fictional. Cities only, never exact locations. */

import type { LedgerEntry } from '../../domain/credits.ts';
import type { CheerReaction } from '../../domain/watch.ts';
import { addDays, istDayKey } from '../../domain/time.ts';
import { predictionFor } from '../../domain/predictions.ts';
import type {
  Badge, BoardRow, Consents, DayEntry, FeedItem, Grow, GrowerProfile, InboxItem, Me, Poll, Prediction, Settings, Stage, WeatherStake,
} from '../types.ts';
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

export const sampleBoard: BoardRow[] = [
  { rank: 1, userId: 'u_karthik', nickname: 'Karthik', score: 64, isMe: false },
  { rank: 2, userId: 'u_meena', nickname: 'Meena', score: 61, isMe: false },
  { rank: 3, userId: 'u_divya', nickname: 'Divya', score: 58, isMe: false },
  { rank: 4, userId: 'u_arjun', nickname: 'Arjun', score: 54, isMe: false },
  { rank: 27, userId: 'u_me', nickname: 'Suresh', score: 24, isMe: true },
];

export const sampleLedger: LedgerEntry[] = [
  { id: 'l_1', at: '2026-12-01T03:00:00.000Z', amount: 100, reason: 'admin_adjustment', ref: 'welcome:u_me', note: 'Welcome credits' },
  { id: 'l_2', at: '2026-12-08T03:00:00.000Z', amount: 10, reason: 'streak_7', ref: 'streak7:u_me:2026-12-08' },
  { id: 'l_3', at: '2026-12-10T03:00:00.000Z', amount: 10, reason: 'watcher_streak_week', ref: 'wstreak:u_me:2026-W50' },
];

export const sampleBadges: Badge[] = [
  { id: 'sprout_scout', name: 'Sprout Scout', description: 'A 3-day watcher streak.', earnedAt: '2026-12-04T03:00:00.000Z', progress: 1 },
  { id: 'garden_guardian', name: 'Garden Guardian', description: 'A 7-day watcher streak.', earnedAt: null, progress: 2 / 7 },
  { id: 'first_sprout', name: 'First Sprout', description: 'Your first plant came up.', earnedAt: null, progress: 0 },
  { id: 'week_warrior', name: 'Week Warrior', description: 'Check in 7 days in a row.', earnedAt: null, progress: 4 / 7 },
  { id: 'first_harvest', name: 'First Harvest', description: 'Harvest your first plant.', earnedAt: null, progress: 0 },
  { id: 'mist_captain', name: 'Mist Captain', description: '30 cheers in a week.', earnedAt: null, progress: 11 / 30 },
  { id: 'sunrise_cheerer', name: 'Sunrise Cheerer', description: 'Cheer before 10 am five times.', earnedAt: null, progress: 2 / 5 },
  { id: 'brave_sower', name: 'Brave Sower', description: 'Log a failed crop honestly.', earnedAt: null, progress: 0 },
];

export const samplePolls: Poll[] = [
  {
    id: 'p_1',
    question: 'Should Nel let growers share extra harvest with neighbours?',
    options: [{ id: 'yes', label: 'Yes, nearby swaps', votes: 312 }, { id: 'later', label: 'Maybe later', votes: 140 }, { id: 'no', label: 'No, keep it a hobby', votes: 88 }],
    myVote: null,
    closesAt: '2026-12-31T18:29:00.000Z',
    notifyMe: false,
  },
  {
    id: 'p_2',
    question: 'Which plant should unlock next month?',
    options: [{ id: 'tulsi', label: 'Tulsi', votes: 210 }, { id: 'chilli', label: 'Green chilli', votes: 198 }, { id: 'ctomato', label: 'Cherry tomato', votes: 175 }],
    myVote: 'tulsi',
    closesAt: '2026-12-20T18:29:00.000Z',
    notifyMe: true,
  },
];

export const sampleInbox: InboxItem[] = [
  { id: 'i_1', kind: 'care', title: 'Mist your mustard today', body: 'Your mustard is on Day 4. A light mist morning and evening.', at: '2026-12-13T02:30:00.000Z', read: false, link: '/garden' },
  { id: 'i_2', kind: 'harvest_reveal', title: "Divya's methi is ready", body: 'See the glow-up and how your prediction did.', at: '2026-12-12T13:00:00.000Z', read: false, link: '/watch' },
  { id: 'i_3', kind: 'streak', title: 'Cheer 3 growers today', body: 'Your Garden Guardian streak is at 2.', at: '2026-12-12T03:00:00.000Z', read: true, link: '/watch' },
  { id: 'i_4', kind: 'poll', title: 'New poll: what should unlock next?', body: 'Vote and see what others picked.', at: '2026-12-11T05:00:00.000Z', read: true, link: null },
];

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
