import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSnapSend, maskNote, orderTargets, sentSummary, SNAP_NOTE_MAX, snapExpiresOn, snapSendable } from '../src/domain/snapShare.ts';
import { categoryOf } from '../src/domain/notify.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const base = {
  me: 'u_me', followers: new Set(['a', 'b', 'c', 'd']), blocked: new Set(['d']), alreadySent: new Set(['c']),
  sentToday: 0, takenOn: '2026-12-22', today: '2026-12-22',
};

test('notes: phones, links, emails and UPI IDs are masked; length counts characters', () => {
  assert.equal(maskNote('call me 98450 12345 ok'), 'call me ••• ok');
  assert.equal(maskNote('see www.example.com now'), 'see ••• now');
  assert.equal(maskNote('pay suresh@okaxis'), 'pay •••');
  assert.equal(maskNote('mail a.b@mail.co.in'), 'mail •••');
  assert.equal(maskNote('  First   leaves! '), 'First leaves!');
  assert.equal(maskNote('Day 6, 2 leaves'), 'Day 6, 2 leaves', 'short numbers stay');
  assert.equal([...maskNote('இ'.repeat(200))].length, SNAP_NOTE_MAX);
});

test('the 7-day window and the 30-day expiry', () => {
  assert.equal(snapSendable('2026-12-22', '2026-12-22'), true);
  assert.equal(snapSendable('2026-12-16', '2026-12-22'), true);
  assert.equal(snapSendable('2026-12-15', '2026-12-22'), false);
  assert.equal(snapSendable('2026-12-23', '2026-12-22'), false, 'not from the future');
  assert.equal(snapExpiresOn('2026-12-22'), '2027-01-21');
});

test('who a send reaches: followers only; blocked, yourself and repeats skipped; caps hold the whole send', () => {
  const r = checkSnapSend({ ...base, to: ['a', 'a', 'b', 'c', 'd', 'x', 'u_me'] });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.deliver, ['a', 'b']);
  assert.deepEqual(r.skipped.map((s) => s.reason).sort(), ['already', 'blocked', 'not_follower', 'self']);
  assert.deepEqual(checkSnapSend({ ...base, to: [] }), { ok: false, reason: 'none' });
  assert.deepEqual(checkSnapSend({ ...base, to: Array.from({ length: 11 }, (_, i) => `p${i}`) }), { ok: false, reason: 'too_many' });
  assert.deepEqual(checkSnapSend({ ...base, to: ['a', 'b'], sentToday: 29 }), { ok: false, reason: 'daily_limit' });
  assert.deepEqual(checkSnapSend({ ...base, to: ['a'], takenOn: '2026-12-01' }), { ok: false, reason: 'too_old' });
});

test('picker order: recent first (max 6), then A to Z; search matches nickname and city', () => {
  const p = [
    { id: '1', nickname: 'Meena', city: 'Chennai', lastSentAt: '2026-12-20T10:00:00Z' },
    { id: '2', nickname: 'Anitha', city: 'Chennai', lastSentAt: '2026-12-21T10:00:00Z' },
    { id: '3', nickname: 'Bala', city: 'Bengaluru', lastSentAt: null },
  ];
  const o = orderTargets(p, '');
  assert.deepEqual(o.recent.map((x) => x.id), ['2', '1']);
  assert.deepEqual(o.all.map((x) => x.nickname), ['Anitha', 'Bala', 'Meena']);
  const s = orderTargets(p, 'chennai mee');
  assert.deepEqual(s.recent, [], 'a search shows one list');
  assert.deepEqual(s.all.map((x) => x.id), ['1']);
  assert.deepEqual(sentSummary(['A', 'B', 'C', 'D']), { kind: 'many', a: 'A', b: 'B', more: 2 });
  assert.equal(categoryOf('snap'), 'social', 'received snaps are Highlights in the digest');
});

test('service: targets, an idempotent send, repeats skipped, received snaps and cheers back', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-22T06:30:00.000Z') });
  const garden = await s.getGarden();
  assert.ok(garden.ok);
  if (!garden.ok) return;
  const g = garden.data[0]!;
  const ctx = await s.getCaptureContext();
  assert.ok(ctx.ok);
  if (!ctx.ok) return;
  const out = await s.checkIn(g.id, { session: ctx.data.session, capturedAt: ctx.data.serverTime, offline: false, lightOk: true, sharpOk: true, plantFound: true, motionOk: true, clipOk: true, glare: false, anchorScore: 0.9, locationPass: 'pass' }, 'k1');
  assert.ok(out.ok && (out.data.kind === 'pass' || out.data.kind === 'soft_pass'), JSON.stringify(out));
  const t = await s.getSnapTargets(g.id, null);
  assert.ok(t.ok, JSON.stringify(t));
  if (!t.ok) return;
  assert.equal(t.data.people.length, 12);
  assert.ok(t.data.people.some((p) => p.lastSentAt), 'earlier sends show as recent');
  const send = await s.sendSnap({ growId: g.id, takenOn: t.data.snap.takenOn, to: ['u_meena', 'w_bala', 'stranger'], note: 'ring 9845012345', key: 'send-1' });
  assert.ok(send.ok);
  if (!send.ok) return;
  assert.deepEqual(send.data.delivered.map((p) => p.nickname), ['Meena', 'Bala']);
  assert.deepEqual(send.data.skipped, [{ id: 'stranger', reason: 'not_follower' }]);
  const again = await s.sendSnap({ growId: g.id, takenOn: t.data.snap.takenOn, to: ['u_meena', 'w_bala', 'stranger'], note: '', key: 'send-1' });
  assert.ok(again.ok && again.data.delivered.length === 2, 'the same key returns the same answer');
  const repeat = await s.sendSnap({ growId: g.id, takenOn: t.data.snap.takenOn, to: ['u_meena'], note: '', key: 'send-2' });
  assert.ok(repeat.ok && repeat.data.delivered.length === 0 && repeat.data.skipped[0]!.reason === 'already');
  const t2 = await s.getSnapTargets(g.id, null);
  assert.ok(t2.ok && t2.data.people.find((p) => p.id === 'u_meena')!.sent);
  const rs = await s.getReceivedSnap('rs_1');
  assert.ok(rs.ok && rs.data.from.nickname === 'Meena' && rs.data.reaction === null);
  const cheer = await s.reactToSnap('rs_1', 'sprout');
  assert.ok(cheer.ok && cheer.data.reaction === 'sprout');
  assert.ok(!(await s.getReceivedSnap('nope')).ok);
  await s.block('u_meena', true);
  const gone = await s.getReceivedSnap('rs_1');
  assert.ok(!gone.ok && gone.error.kind === 'not_found', 'blocking the sender hides their snaps');
});
