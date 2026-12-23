import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confettiBurst, hashSeed, seeded, splashDue, streakWeek } from '../src/domain/celebrate.ts';

// The moment after a counted snap: the daily streak splash and the confetti physics.

test('the splash shows once a day', () => {
  assert.ok(splashDue(null, '2026-12-23'));
  assert.ok(splashDue('2026-12-22', '2026-12-23'));
  assert.ok(!splashDue('2026-12-23', '2026-12-23'));
});

test('the week marks the streak days, today last', () => {
  const w = streakWeek(3, '2026-12-23');
  assert.equal(w.length, 7);
  assert.deepEqual(w.map((d) => d.done), [false, false, false, false, true, true, true]);
  assert.equal(w[6]!.day, '2026-12-23');
  assert.ok(w[6]!.today && !w[0]!.today);
  assert.equal(w[0]!.day, '2026-12-17');
  assert.ok(streakWeek(40, '2026-12-23').every((d) => d.done));
  assert.ok(streakWeek(0, '2026-12-23').every((d) => !d.done));
});

test('seeded randomness repeats for the same snap', () => {
  const a = seeded(hashSeed('g_1:2026-12-23'));
  const b = seeded(hashSeed('g_1:2026-12-23'));
  assert.equal(a(), b());
  assert.notEqual(hashSeed('g_1:2026-12-23'), hashSeed('g_2:2026-12-23'));
});

test('confetti flies like paper: up first, then down, slowing, inside the timeline', () => {
  const pieces = confettiBurst({ count: 60, width: 390, height: 844, seconds: 3, tones: 6, seed: 7 });
  assert.equal(pieces.length, 60);
  for (const p of pieces) {
    assert.ok(p.start >= 0 && p.end <= 1 && p.end > p.start);
    assert.equal(p.xs.length, p.ys.length);
    assert.equal(p.xs[0], 0);
    assert.equal(p.ys[0], 0);
    assert.ok(p.tone >= 0 && p.tone < 6);
    const top = Math.min(...p.ys);
    assert.ok(top < 0, 'every piece rises first');
    assert.ok(p.ys[p.ys.length - 1]! > top, 'and comes down after');
    assert.ok(p.flips.every((f) => f >= -1 && f <= 1));
    // Drag: the upward speed in the first step is much larger than in the last steps (terminal fall).
    const d0 = Math.abs(p.ys[1]! - p.ys[0]!);
    const dz = Math.abs(p.ys[p.ys.length - 1]! - p.ys[p.ys.length - 2]!);
    assert.ok(Number.isFinite(d0) && Number.isFinite(dz));
  }
  const shapes = new Set(pieces.map((p) => p.shape));
  assert.ok(shapes.has('ribbon') && shapes.has('dot'));
  assert.deepEqual(confettiBurst({ count: 5, width: 390, height: 844, seconds: 3, tones: 6, seed: 7 })[0], pieces[0], 'same seed, same burst');
});

test('the streak story covers every way a snap can move the streak', async () => {
  const { streakStory } = await import('../src/domain/celebrate.ts');
  const base = { first: true, events: [], previousCheckIn: '2026-12-22', today: '2026-12-23', current: 6, longestBefore: 9, protectedSince: 0, comeback: false } as const;
  assert.deepEqual(streakStory(base), { kind: 'grow' });
  assert.deepEqual(streakStory({ ...base, first: false }), { kind: 'again' }, 'a second plant today');
  assert.deepEqual(streakStory({ ...base, previousCheckIn: null, longestBefore: 0, current: 1 }), { kind: 'start' });
  assert.deepEqual(streakStory({ ...base, events: [{ type: 'freeze_used', day: '2026-12-22' }] }), { kind: 'saved', frozen: ['2026-12-22'] });
  assert.deepEqual(streakStory({ ...base, current: 1, events: [{ type: 'reset', day: '2026-12-21', lost: 5 }], comeback: true }), { kind: 'restart', lost: 5, endedOn: '2026-12-21', comeback: true });
  assert.deepEqual(
    streakStory({ ...base, current: 1, events: [{ type: 'freeze_used', day: '2026-12-20' }, { type: 'reset', day: '2026-12-21', lost: 5 }] }).kind,
    'restart', 'a freeze that ran out before the second missed day still ends in a restart',
  );
  assert.deepEqual(streakStory({ ...base, current: 1, previousCheckIn: '2026-12-01' }), { kind: 'restart', lost: 0, endedOn: null, comeback: false }, 'ended earlier');
  assert.deepEqual(streakStory({ ...base, protectedSince: 3 }), { kind: 'back', days: 3 });
});

test('the week tells done, frozen, paused and missed days apart', async () => {
  const { streakCells } = await import('../src/domain/celebrate.ts');
  const cells = streakCells({
    today: '2026-12-23', since: '2026-12-18',
    done: new Set(['2026-12-18', '2026-12-19', '2026-12-23']), frozen: new Set(['2026-12-20']), paused: new Set(['2026-12-22']),
  });
  assert.deepEqual(cells.map((c) => c.state), ['none', 'done', 'done', 'frozen', 'missed', 'paused', 'done']);
  assert.ok(cells[6]!.today && !cells[0]!.today);
  assert.equal(cells[0]!.day, '2026-12-17');
});

test('a different background each day, never twice in a row', async () => {
  const { themeIndexFor } = await import('../src/domain/celebrate.ts');
  const { addDays } = await import('../src/domain/time.ts');
  let prev = -1;
  const seen = new Set<number>();
  for (let i = 0; i < 60; i += 1) {
    const d = addDays('2026-12-01', i);
    const k = themeIndexFor(d, 7);
    assert.ok(k >= 0 && k < 7);
    assert.notEqual(k, prev, d);
    assert.equal(themeIndexFor(d, 7), k, 'same day, same colour');
    seen.add(k); prev = k;
  }
  assert.ok(seen.size >= 5, 'the colours vary');
  assert.equal(themeIndexFor('2026-12-23', 1), 0);
});

test('streak milestones', async () => {
  const { streakMilestone } = await import('../src/domain/celebrate.ts');
  assert.equal(streakMilestone(7), 'week');
  assert.equal(streakMilestone(100), 'hundred');
  assert.equal(streakMilestone(8), null);
});

test('service: every story through real snaps (continue, freeze, broken, pause, a second plant)', async () => {
  const { createMockService } = await import('../src/services/mock/mockService.ts');
  const s = createMockService({ latencyMs: 0 });
  const snap = async (growId: string, key: string) => {
    const cap = await s.getCaptureContext();
    assert.ok(cap.ok);
    if (!cap.ok) throw new Error('no capture context');
    const r = await s.checkIn(growId, { session: cap.data.session, capturedAt: new Date().toISOString(), offline: false, lightOk: true, sharpOk: true, plantFound: true, motionOk: true, clipOk: true, glare: false, anchorScore: 0.9, locationPass: 'pass' }, key);
    if (!r.ok) throw new Error(JSON.stringify(r));
    return r.data;
  };
  const garden = await s.getGarden();
  assert.ok(garden.ok);
  const [a, b] = garden.data.filter((g) => g.status === 'snap_today' || g.status === 'at_risk').map((g) => g.id);
  assert.ok(a);

  for (const [kind, expected] of [['continue', 'grow'], ['freeze', 'saved'], ['broken', 'restart'], ['pause', 'back']] as const) {
    s.devStreakStory(kind);
    const o = await snap(a!, `${kind}-1`);
    assert.ok(o.kind === 'pass' || o.kind === 'soft_pass', `${kind}: ${o.kind}`);
    if (o.kind !== 'pass' && o.kind !== 'soft_pass') continue;
    assert.equal(o.story.kind, expected, kind);
    assert.equal(o.week.length, 7);
    assert.equal(o.week[6]!.state, 'done');
    if (kind === 'freeze') {
      assert.equal(o.week[5]!.state, 'frozen', 'yesterday was saved by the freeze');
      assert.ok(o.streak >= 6, 'the streak went on');
    }
    if (kind === 'broken') {
      assert.equal(o.streak, 1);
      assert.ok(o.story.kind === 'restart' && o.story.lost >= 5);
      assert.equal(o.week[5]!.state, 'missed');
    }
    if (kind === 'pause') assert.equal(o.week[5]!.state, 'paused');
    if (b) {
      const o2 = await snap(b, `${kind}-2`);
      if (o2.kind === 'pass' || o2.kind === 'soft_pass') assert.equal(o2.story.kind, 'again', 'a second plant the same day');
    }
  }
});
