/** Sample data for Phases 1 to 5. Names are fictional. Cities only, never exact locations. */

import type { BoardRow, FeedItem, Grow, Me } from '../types.ts';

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
  sub: 'free',
  permanentUnlocks: [],
  partnerSuggestions: true,
};

export const sampleGarden: Grow[] = [
  { id: 'g_1', plantId: 'mustard', startedOn: '2026-12-10', day: 4, totalDays: 8, status: 'snap_today', fertiliser: null, nextTask: 'Mist the tray at 6 PM', photoUrl: null },
  { id: 'g_2', plantId: 'coriander', startedOn: '2026-12-11', day: 3, totalDays: 25, status: 'done_today', fertiliser: 'natural', nextTask: 'Water tomorrow morning', photoUrl: null },
];

const g = (id: string, nick: string, city: string, band: FeedItem['distanceBand'], plantId: FeedItem['plantId'], day: number, total: number, caption: string, cheers: number): FeedItem => ({
  id, growerId: `u_${nick.toLowerCase()}`, growerNickname: nick, city, distanceBand: band, plantId, day, totalDays: total, caption, cheers, loopUrl: null, postedAt: '2026-12-13T02:10:00.000Z',
});

export const sampleFeed: FeedItem[] = [
  g('f_1', 'Karthik', 'Bengaluru', 'within_10km', 'mustard', 5, 8, 'Day 5 and I am reaching for the sun.', 18),
  g('f_2', 'Meena', 'Chennai', 'same_city', 'sunflower', 3, 9, 'My hulls are finally letting go.', 9),
  g('f_3', 'Divya', 'Coimbatore', 'same_city', 'methi', 6, 7, 'One more day and I am dal-ready.', 24),
  g('f_4', 'Arjun', 'Bengaluru', 'within_25km', 'keerai', 9, 18, 'Thin, green and proud of it.', 6),
];

export const sampleBoard: BoardRow[] = [
  { rank: 1, userId: 'u_karthik', nickname: 'Karthik', score: 64, isMe: false },
  { rank: 2, userId: 'u_meena', nickname: 'Meena', score: 61, isMe: false },
  { rank: 3, userId: 'u_divya', nickname: 'Divya', score: 58, isMe: false },
  { rank: 4, userId: 'u_arjun', nickname: 'Arjun', score: 54, isMe: false },
  { rank: 27, userId: 'u_me', nickname: 'Suresh', score: 24, isMe: true },
];
