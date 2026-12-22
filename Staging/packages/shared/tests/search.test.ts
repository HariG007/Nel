import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLANTS } from '../src/domain/plants.ts';
import {
  matchLabels, normalizeSearch, plantScore, rememberSearch, RECENT_SEARCHES, SEARCH_MAX_GROWERS, SEARCH_PER_MINUTE,
  searchAllowed, searchGrowers, searchPlants,
} from '../src/domain/search.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

// Part 34: search plants in three languages and in English letters; growers by nickname only.

const ids = (q: string) => searchPlants(PLANTS, q).map((p) => p.id);

test('normalising: case, spaces, accents and punctuation; Tamil and Kannada untouched', () => {
  assert.equal(normalizeSearch('  Pálak  (Spinach) '), 'palak spinach');
  assert.equal(normalizeSearch('கொத்தமல்லி'), 'கொத்தமல்லி');
  assert.equal(normalizeSearch('ಮೆಂತ್ಯ'), 'ಮೆಂತ್ಯ');
});

test('plants match in English, Tamil, Kannada and typed-in-English kitchen names', () => {
  assert.equal(ids('coriander')[0], 'coriander');
  assert.equal(ids('kothamalli')[0], 'coriander');
  assert.equal(ids('கொத்த')[0], 'coriander');
  assert.equal(ids('ಕೊತ್ತಂ')[0], 'coriander');
  assert.equal(ids('vendhayam')[0], 'methi');
  assert.equal(ids('bhindi')[0], 'okra', 'locked plants are found too');
  assert.ok(ids('micro').length >= 4, 'a word inside the name');
  assert.deepEqual(ids('zzz'), []);
});

test('a name beats a kitchen alias; ties keep catalogue order', () => {
  const mint = ids('mint');
  assert.equal(mint[0], 'pudina');
  const greens = ids('microgreens');
  assert.deepEqual(greens.slice(0, 4), ['mustard', 'sunflower', 'methi', 'radish']);
});

test('growers: 2 letters or more, nickname only, never private or blocked, at most 10', () => {
  const gs = [
    { nickname: 'Karthik', privacy: 'public', blocked: false },
    { nickname: 'Kavya', privacy: 'followers', blocked: false },
    { nickname: 'Kamal', privacy: 'private', blocked: false },
    { nickname: 'Kala', privacy: 'public', blocked: true },
    { nickname: 'Arka', privacy: 'public', blocked: false },
  ] as const;
  assert.deepEqual(searchGrowers(gs, 'k'), []);
  assert.deepEqual(searchGrowers(gs, 'ka').map((g) => g.nickname), ['Karthik', 'Kavya', 'Arka']);
  const many = Array.from({ length: 30 }, (_, i) => ({ nickname: `Ravi${i}`, privacy: 'public' as const, blocked: false }));
  assert.equal(searchGrowers(many, 'ravi').length, SEARCH_MAX_GROWERS);
});

test('rate limit: 30 grower searches a minute', () => {
  const now = 1_000_000;
  const times = Array.from({ length: SEARCH_PER_MINUTE }, (_, i) => now - i * 1000);
  assert.equal(searchAllowed(times, now), false);
  assert.equal(searchAllowed(times, now + 60_000), true);
  assert.equal(searchAllowed([], now), true);
});

test('recent searches: newest first, no repeats, at most 6, not single letters', () => {
  let r: string[] = [];
  for (const q of ['methi', 'Mint', 'k', 'METHI ', 'a1', 'a2', 'a3', 'a4', 'a5']) r = rememberSearch(r, q);
  assert.equal(r.length, RECENT_SEARCHES);
  assert.equal(r[0], 'a5');
  assert.ok(!r.includes('k'));
  assert.equal(r.filter((x) => normalizeSearch(x) === 'methi').length, 1);
});

test('problems match their labels in the app language', () => {
  const labels = [['fuzz', 'White fuzz'], ['yellow', 'Yellow leaves'], ['bugs', 'Small insects, sticky leaves']] as const;
  assert.deepEqual(matchLabels(labels, 'leav'), ['yellow', 'bugs']);
  assert.deepEqual(matchLabels(labels, 'y'), [], 'one letter is too little');
});

test('service: grower search keeps to the rules and the rate limit', async () => {
  const s = createMockService({ latencyMs: 0 });
  const r = await s.searchGrowers('kar');
  assert.ok(r.ok && r.data.length === 1 && r.data[0]!.nickname === 'Karthik');
  assert.ok(r.ok && !('lat' in r.data[0]!) && !('bio' in r.data[0]!), 'only the fields a card needs');
  const short = await s.searchGrowers('k');
  assert.ok(short.ok && short.data.length === 0);
  for (let i = 0; i < SEARCH_PER_MINUTE - 1; i++) await s.searchGrowers('me');
  const limited = await s.searchGrowers('me');
  assert.ok(!limited.ok && limited.error.code === 'search_rate');
});
