import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alternativeFor, checkFeedback, deleteWordOk, eraseOn, FEEDBACK_MAX, FEEDBACK_TOPICS } from '../src/domain/account.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const ctx = { userId: 'u_me', nickname: 'Suresh', city: 'Bengaluru', role: 'grower' as const, appVersion: '0.1.0', platform: 'android 14', locale: 'en', from: '/profile' };

test('feedback needs a topic of its own kind; the comment is optional and capped at 1,000 characters', () => {
  assert.deepEqual(checkFeedback({ kind: 'idea', topic: null, place: null, comment: '' }), { ok: false, reason: 'no_topic' });
  assert.deepEqual(checkFeedback({ kind: 'idea', topic: 'broke', place: null, comment: '' }), { ok: false, reason: 'wrong_topic' });
  assert.deepEqual(checkFeedback({ kind: 'problem', topic: 'snap', place: 'camera', comment: '  It froze  \n' }), { ok: true, comment: 'It froze' });
  assert.deepEqual(checkFeedback({ kind: 'idea', topic: 'new', place: null, comment: 'x'.repeat(FEEDBACK_MAX + 1) }), { ok: false, reason: 'too_long' });
  assert.equal(checkFeedback({ kind: 'idea', topic: 'new', place: null, comment: 'அ'.repeat(FEEDBACK_MAX) }).ok, true, 'counted in characters, not bytes');
  assert.ok(FEEDBACK_TOPICS.idea.length >= 3 && FEEDBACK_TOPICS.problem.length >= 3);
});

test('delete: the confirm word in any case, a 7-day grace, and one gentle alternative per reason', () => {
  assert.equal(deleteWordOk(' delete '), true);
  assert.equal(deleteWordOk('DELET'), false);
  assert.equal(eraseOn('2026-12-28'), '2027-01-04');
  assert.equal(alternativeFor('break'), 'pause');
  assert.equal(alternativeFor('privacy'), 'private');
  assert.equal(alternativeFor('other'), null);
  assert.equal(alternativeFor(null), null);
});

test('service: feedback reaches the admin inbox with its context, five a day at most', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-16T06:00:00.000Z') });
  for (let i = 0; i < 5; i++) {
    const r = await s.sendFeedback({ kind: 'problem', topic: 'broke', place: 'garden', comment: `note ${i}` }, ctx);
    assert.ok(r.ok);
  }
  const sixth = await s.sendFeedback({ kind: 'idea', topic: 'new', place: null, comment: '' }, ctx);
  assert.ok(!sixth.ok && sixth.error.code === 'feedback_daily');
  const inbox = s.devFeedbackInbox();
  assert.equal(inbox.length, 5);
  assert.equal(inbox[0]!.context.nickname, 'Suresh');
  assert.equal(inbox[0]!.status, 'new');
  const bad = await s.sendFeedback({ kind: 'idea', topic: null, place: null, comment: '' }, ctx);
  assert.ok(!bad.ok && bad.error.code === 'no_topic');
});

test('service: deleting pauses the account for 7 days; signing in again restores it', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-16T06:00:00.000Z') });
  const d = await s.deleteAccount('break', 'Travelling');
  assert.ok(d.ok && d.data.status === 'pending' && d.data.dueOn === '2026-12-23');
  const again = await s.deleteAccount(null, '');
  assert.ok(again.ok && d.ok && again.data.id === d.data.id, 'asking twice keeps one request');
  const otp = await s.requestOtp('9876543210');
  assert.ok(otp.ok);
  if (!otp.ok) return;
  const back = await s.verifyOtp(otp.data.requestId, '123456');
  assert.ok(back.ok && back.data.restored === true);
});

test('service: a paused account can still send feedback, log out and delete itself', async () => {
  const s = createMockService({ latencyMs: 0, scenario: 'suspended' });
  assert.ok((await s.sendFeedback({ kind: 'problem', topic: 'rules', place: null, comment: '' }, ctx)).ok);
  assert.ok((await s.signOut()).ok);
  assert.ok((await s.deleteAccount(null, '')).ok);
  assert.ok(!(await s.getMe()).ok, 'everything else stays paused');
});
