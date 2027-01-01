import test from 'node:test';
import assert from 'node:assert/strict';
import { isNewSession, pickSuggestions, rememberSkip, SESSION_GAP_MS, SKIP_CAP, type SuggestCandidate } from '../src/domain/suggest.ts';

const c = (growerId: string, language = 'en', city: string | null = 'Bengaluru', welcomeCrew = false): SuggestCandidate => ({ growerId, language, city, welcomeCrew });
const me = { id: 'me', locale: 'en', city: 'Bengaluru' };
const none = { followed: new Set<string>(), skipped: new Set<string>() };

test('five picks, crew first, then language and city, never me, followed or skipped', () => {
  const pool = [c('a', 'ta'), c('b', 'en', 'Chennai'), c('me'), c('c'), c('d', 'en', 'Coimbatore', true), c('e'), c('f'), c('g'), c('c')];
  assert.deepEqual(pickSuggestions(pool, me, none), ['d', 'c', 'e', 'f', 'g']);
  assert.deepEqual(pickSuggestions(pool, me, { followed: new Set(['c']), skipped: new Set(['d', 'e']) }), ['f', 'g', 'b', 'a']);
  assert.deepEqual(pickSuggestions(pool, me, none, 2), ['d', 'c']);
  assert.deepEqual(pickSuggestions([], me, none), []);
  assert.deepEqual(pickSuggestions([null as never, c('')], me, none), []);
});

test('a session: first open, coming back after 30 minutes, or a clock that went back', () => {
  const t = 1_800_000_000_000;
  assert.equal(isNewSession(null, t), true);
  assert.equal(isNewSession(t - SESSION_GAP_MS + 1, t), false);
  assert.equal(isNewSession(t - SESSION_GAP_MS, t), true);
  assert.equal(isNewSession(t + 5, t), true);
  assert.equal(isNewSession(Number.NaN, t), true);
});

test('skips are kept once, newest last, and capped', () => {
  assert.deepEqual(rememberSkip(['a', 'b'], 'a'), ['b', 'a']);
  assert.deepEqual(rememberSkip(['a'], ''), ['a']);
  const many = Array.from({ length: SKIP_CAP }, (_, i) => `g${i}`);
  const next = rememberSkip(many, 'new');
  assert.equal(next.length, SKIP_CAP);
  assert.equal(next[0], 'g1');
  assert.equal(next[SKIP_CAP - 1], 'new');
});
