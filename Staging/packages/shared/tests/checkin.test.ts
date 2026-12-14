import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkInMilestone, queueHoursLeft, queueRoom, sproutDay, trustScore, QUEUE_CAP } from '../src/domain/checkin.ts';
import { dailyVoice, VOICE_LIBRARY } from '../src/domain/voice.ts';

const good = { anchorScore: 0.9, motionOk: true, clipOk: true, glare: false, locationPass: 'pass' as const, sharpOk: true, plantFound: true, offline: false };

test('trust: one weak layer still counts; several go to review (PRD 13.3)', () => {
  assert.equal(trustScore(good).verdict, 'pass');
  assert.ok(trustScore(good).score >= 90);
  assert.equal(trustScore({ ...good, anchorScore: 0.5 }).verdict, 'soft_pass');
  assert.equal(trustScore({ ...good, clipOk: false }).verdict, 'soft_pass');
  assert.deepEqual(trustScore({ ...good, clipOk: false, motionOk: false }).reasons, ['clip']); // no clip: motion is not counted twice
  assert.equal(trustScore({ ...good, glare: true }).verdict, 'soft_pass');
  assert.equal(trustScore({ ...good, locationPass: 'off' }).verdict, 'pass');
  assert.equal(trustScore({ ...good, locationPass: 'weak' }).verdict, 'pass');
  assert.equal(trustScore({ ...good, anchorScore: 0.5, motionOk: false }).verdict, 'review');
  assert.deepEqual(trustScore({ ...good, anchorScore: 0.5, glare: true }).reasons, ['anchor', 'glare']);
  assert.equal(trustScore({ ...good, sharpOk: null, plantFound: null, offline: true }).verdict, 'pass');
  const worst = trustScore({ anchorScore: 0, motionOk: false, clipOk: false, glare: true, locationPass: 'weak', sharpOk: null, plantFound: null, offline: true });
  assert.equal(worst.score, 0);
});

test('milestones: biggest first, first sprout only once (PRD 5.3)', () => {
  assert.equal(sproutDay('mustard'), 2);
  assert.equal(sproutDay('coriander'), 5);
  assert.equal(checkInMilestone({ plantId: 'mustard', plantDay: 7, streak: 7, sprouted: true }), 'harvest_window');
  assert.equal(checkInMilestone({ plantId: 'mustard', plantDay: 6, streak: 7, sprouted: true }), 'week_warrior');
  assert.equal(checkInMilestone({ plantId: 'mustard', plantDay: 3, streak: 5, sprouted: false }), 'streak_5');
  assert.equal(checkInMilestone({ plantId: 'mustard', plantDay: 2, streak: 1, sprouted: false }), 'first_sprout');
  assert.equal(checkInMilestone({ plantId: 'mustard', plantDay: 3, streak: 2, sprouted: true }), null);
  assert.equal(checkInMilestone({ plantId: 'mustard', plantDay: 1, streak: 1, sprouted: false }), null);
});

test('offline queue: 12 hours to send, a size cap with a warning', () => {
  const t0 = Date.UTC(2026, 11, 14, 2);
  assert.equal(queueHoursLeft(t0, t0), 12);
  assert.equal(queueHoursLeft(t0, t0 + 3 * 3_600_000), 9);
  assert.equal(queueHoursLeft(t0, t0 + 13 * 3_600_000), 0);
  assert.equal(queueRoom(0), 'ok');
  assert.equal(queueRoom(8), 'nearly_full');
  assert.equal(queueRoom(QUEUE_CAP), 'full');
});

test('daily voice: same day same caption, next day a different one, every language complete', () => {
  assert.equal(dailyVoice('en', 'sprouted', 3, 'g1'), dailyVoice('en', 'sprouted', 3, 'g1'));
  assert.notEqual(dailyVoice('en', 'sprouted', 3, 'g1'), dailyVoice('en', 'sprouted', 4, 'g1'));
  assert.ok(dailyVoice('ta', 'ready', 9).length > 0);
  for (const locale of ['en', 'ta', 'kn'] as const) {
    for (const stage of ['sown', 'sprouted', 'first_leaves', 'ready'] as const) {
      assert.equal(VOICE_LIBRARY[locale][stage].length, VOICE_LIBRARY.en[stage].length, `${locale} ${stage}`);
    }
  }
  const all = Object.values(VOICE_LIBRARY.en).flat().join(' ');
  assert.ok(!/cure|medicine|healthy|safe to eat/i.test(all)); // no health claims (PRD 6.8)
});

test('reminder time: IST clock to the phone clock', async () => {
  const { istToLocalClock } = await import('../src/domain/time.ts');
  assert.deepEqual(istToLocalClock('07:30', -330), { hour: 7, minute: 30 }); // India
  assert.deepEqual(istToLocalClock('07:30', 0), { hour: 2, minute: 0 }); // London in winter
  assert.deepEqual(istToLocalClock('02:00', 480), { hour: 12, minute: 30 }); // California: the evening before
  assert.deepEqual(istToLocalClock('21:00', -540), { hour: 0, minute: 30 }); // Tokyo: just after midnight
});
