import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canAskSos, canSendTip, medicOrder, SOS_COOLDOWN_HOURS, SOS_OPEN_HOURS, SOS_TIPS, sosClosesAt, sosSuggestion, tipsFor,
} from '../src/domain/sos.ts';

// Part 35 (PRD 7.4): Plant SOS and the Plant Medic board. (Save-the-streak gifts left, 29 Dec 2026.)

// PARKED with Plant SOS (founder, 29 Dec 2026): the pure rules stay tested for the later phase; the service has none.
test('tips: approved templates only, matched to what the grower sees', () => {
  assert.deepEqual(tipsFor('fuzz').slice(0, 2), ['air_flow', 'let_dry']);
  assert.ok(tipsFor(null).length >= 4, 'not sure gets the general list');
  for (const s of ['fuzz', 'yellow', 'bugs', 'hulls'] as const) for (const tip of tipsFor(s)) assert.ok(SOS_TIPS.includes(tip));
});

test('the app suggests asking on mold, a vitality drop or two missed days; never when one is open or the crop ended', () => {
  const base = { status: 'snap_today', openSos: false, lastProblem: null, vitality: [80, 78], missedDays: 0 } as const;
  assert.equal(sosSuggestion(base), null);
  assert.equal(sosSuggestion({ ...base, lastProblem: 'fuzz' }), 'mold');
  assert.equal(sosSuggestion({ ...base, vitality: [82, 70, 60] }), 'vitality');
  assert.equal(sosSuggestion({ ...base, missedDays: 2 }), 'missed');
  assert.equal(sosSuggestion({ ...base, missedDays: 2, openSos: true }), null);
  assert.equal(sosSuggestion({ ...base, lastProblem: 'fuzz', status: 'harvested' }), null);
});

test('one open SOS per plant, then a quiet day; never for an ended or paused crop', () => {
  const now = new Date('2026-12-23T06:00:00Z');
  const h = (n: number) => new Date(now.getTime() + n * 3_600_000).toISOString();
  assert.deepEqual(canAskSos({ status: 'snap_today', open: null, lastClosedAt: null }, now), { ok: true });
  assert.deepEqual(canAskSos({ status: 'snap_today', open: { closesAt: h(10) }, lastClosedAt: null }, now), { ok: false, reason: 'open' });
  assert.deepEqual(canAskSos({ status: 'snap_today', open: null, lastClosedAt: h(-(SOS_COOLDOWN_HOURS - 1)) }, now), { ok: false, reason: 'cooldown' });
  assert.deepEqual(canAskSos({ status: 'snap_today', open: null, lastClosedAt: h(-(SOS_COOLDOWN_HOURS + 1)) }, now), { ok: true });
  assert.deepEqual(canAskSos({ status: 'failed', open: null, lastClosedAt: null }, now), { ok: false, reason: 'ended' });
  assert.deepEqual(canAskSos({ status: 'paused', open: null, lastClosedAt: null }, now), { ok: false, reason: 'paused' });
  assert.equal(sosClosesAt(now).toISOString(), h(SOS_OPEN_HOURS));
});

test('a helper sends one approved tip, never on their own plant or across a block', () => {
  const ok = { own: false, alreadySent: false, open: true, blocked: false, tip: 'air_flow', symptom: 'fuzz' } as const;
  assert.deepEqual(canSendTip(ok), { ok: true });
  assert.deepEqual(canSendTip({ ...ok, own: true }), { ok: false, reason: 'own' });
  assert.deepEqual(canSendTip({ ...ok, alreadySent: true }), { ok: false, reason: 'sent' });
  assert.deepEqual(canSendTip({ ...ok, open: false }), { ok: false, reason: 'closed' });
  assert.deepEqual(canSendTip({ ...ok, blocked: true }), { ok: false, reason: 'blocked' });
  assert.deepEqual(canSendTip({ ...ok, tip: 'spray pesticide' }), { ok: false, reason: 'not_approved' });
});

test('board order: unanswered first, then fewest tips, then newest', () => {
  const cards = [
    { id: 'a', tipCount: 2, openedAt: '2026-12-23T01:00:00Z' },
    { id: 'b', tipCount: 0, openedAt: '2026-12-22T01:00:00Z' },
    { id: 'c', tipCount: 1, openedAt: '2026-12-23T02:00:00Z' },
    { id: 'd', tipCount: 0, openedAt: '2026-12-23T03:00:00Z' },
  ];
  assert.deepEqual(medicOrder(cards).map((c) => c.id), ['d', 'b', 'c', 'a']);
});
