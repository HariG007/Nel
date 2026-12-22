import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canAskSos, canSendTip, medicOrder, rescueAsk, SOS_COOLDOWN_HOURS, SOS_OPEN_HOURS, SOS_TIPS, sosClosesAt, sosSuggestion, tipsFor,
} from '../src/domain/sos.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

// Part 35 (PRD 7.3, 7.4): Plant SOS, the Plant Medic board and save-the-streak rescue.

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

test('rescue asks from 9 pm IST for an opted-in 5+ day streak with no Freeze and no snap today', () => {
  const late = new Date('2026-12-23T15:45:00Z'); // 21:15 IST
  const early = new Date('2026-12-23T14:00:00Z'); // 19:30 IST
  const x = { optedIn: true, streak: 6, freezes: 0, snappedToday: false };
  assert.equal(rescueAsk(x, late), true);
  assert.equal(rescueAsk(x, early), false);
  assert.equal(rescueAsk({ ...x, optedIn: false }, late), false);
  assert.equal(rescueAsk({ ...x, streak: 4 }, late), false);
  assert.equal(rescueAsk({ ...x, freezes: 1 }, late), false);
  assert.equal(rescueAsk({ ...x, snappedToday: true }, late), false);
});

test('service: ask, tips arrive, mark helped, close, then a quiet day', async () => {
  const s = createMockService({ latencyMs: 0 });
  const garden = await s.getGarden();
  assert.ok(garden.ok);
  const gid = garden.data[0]!.id;
  const before = await s.getSos(gid);
  assert.ok(before.ok && before.data.open === null && before.data.canAsk.ok);
  const asked = await s.askSos(gid, 'fuzz', 'k1');
  assert.ok(asked.ok && asked.data.status === 'open' && asked.data.tips.length >= 1);
  const again = await s.askSos(gid, null, 'k2');
  assert.ok(!again.ok && again.error.code === 'sos_open');
  if (!asked.ok) return;
  const helped = await s.markTipHelped(gid, asked.data.tips[0]!.id);
  assert.ok(helped.ok && helped.data.tips[0]!.helped);
  const closed = await s.closeSos(gid);
  assert.ok(closed.ok && closed.data.open === null && !closed.data.canAsk.ok);
});

test('service: the Medic board shows followed growers and public ones in my city; one tip each', async () => {
  const s = createMockService({ latencyMs: 0 });
  const b = await s.getMedicBoard();
  assert.ok(b.ok);
  if (!b.ok) return;
  assert.ok(b.data.cards.length >= 2);
  assert.ok(b.data.cards.every((c) => !('lat' in c) && !('address' in c)));
  assert.equal(b.data.cards[0]!.tipCount, 0, 'unanswered first');
  const card = b.data.cards[0]!;
  const sent = await s.sendTip(card.id, tipsFor(card.symptom)[0]!, 'k1');
  assert.ok(sent.ok && sent.data.myTip !== null && sent.data.tipCount === 1);
  const twice = await s.sendTip(card.id, 'give_time', 'k2');
  assert.ok(!twice.ok && twice.error.code === 'tip_sent');
});

test('service: gifting a Freeze makes a Rescue Hero (XP and the badge count)', async () => {
  const s = createMockService({ latencyMs: 0 });
  const meBefore = await s.getMe();
  const w = await s.getWallet();
  assert.ok(meBefore.ok && w.ok);
  if (!meBefore.ok || !w.ok) return;
  const ask = w.data.giftRequests.find((r) => r.check.ok);
  assert.ok(ask, 'a sample grower is asking');
  const g = await s.giftFreeze(ask!.growerId, 'k1');
  assert.ok(g.ok);
  const meAfter = await s.getMe();
  assert.ok(meAfter.ok && meAfter.data.xp === meBefore.data.xp + 50);
  const shelf = await s.getBadges();
  assert.ok(shelf.ok && shelf.data.items.find((x) => x.id === 'rescue_hero')?.earned);
});
