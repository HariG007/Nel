import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canSendInstant, categoryOf, digestTimeOk, inboxView, nextDigest, planDigest, unreadCount, type DigestCandidate } from '../src/domain/notify.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const NOW = new Date('2026-12-16T06:30:00.000Z'); // noon IST
const ON = { care: true, harvest: true, sos: true, social: true, polls: true };
const c = (id: string, kind: DigestCandidate['kind'], hoursAgo: number, read = false): DigestCandidate => ({ id, kind, title: id, at: new Date(NOW.getTime() - hoursAgo * 3600_000).toISOString(), read });

test('categories: each kind of message answers to one switch; system notes and offers to none', () => {
  assert.equal(categoryOf('care'), 'care');
  assert.equal(categoryOf('harvest_reveal'), 'harvest');
  assert.equal(categoryOf('streak'), 'sos');
  assert.equal(categoryOf('poll'), 'polls');
  assert.equal(categoryOf('system'), null);
  assert.equal(categoryOf('partner'), null);
});

test('the digest: today, unread, in PRD order, without switched-off categories or a care line after check-in', () => {
  const items = [c('poll', 'poll', 1), c('harvest', 'harvest_reveal', 2), c('care', 'care', 3), c('old', 'care', 30), c('seen', 'social', 1, true)];
  const all = planDigest(items, { now: NOW, enabled: ON, checkedInToday: false });
  assert.equal(all.lead?.id, 'care', 'your care today comes first');
  assert.equal(all.count, 3);
  const after = planDigest(items, { now: NOW, enabled: ON, checkedInToday: true });
  assert.equal(after.lead?.id, 'harvest');
  assert.equal(after.skippedCare, true);
  const quiet = planDigest(items, { now: NOW, enabled: { ...ON, harvest: false, polls: false }, checkedInToday: true });
  assert.equal(quiet.lead, null, 'nothing that matters: no notification at all');
  assert.equal(quiet.count, 0);
});

test('times: the digest stays out of quiet hours, and the next one is today or tomorrow', () => {
  const q = { start: '22:00', end: '06:00' };
  assert.equal(digestTimeOk('08:00', q), true);
  assert.equal(digestTimeOk('23:30', q), false);
  assert.equal(digestTimeOk('05:59', q), false);
  assert.equal(digestTimeOk('8:00', q), false, 'HH:MM only');
  assert.deepEqual(nextDigest(NOW, '18:00'), { day: '2026-12-16', time: '18:00', today: true });
  assert.deepEqual(nextDigest(NOW, '08:00'), { day: '2026-12-17', time: '08:00', today: false });
  assert.equal(canSendInstant(1), true);
  assert.equal(canSendInstant(2), false);
});

test('inbox view: newest first; unread only on request', () => {
  const items = [c('a', 'care', 5), c('b', 'poll', 1, true), c('c', 'social', 3)];
  assert.deepEqual(inboxView(items, 'all').map((i) => i.id), ['b', 'c', 'a']);
  assert.deepEqual(inboxView(items, 'unread').map((i) => i.id), ['c', 'a']);
  assert.equal(unreadCount(items), 2);
});

test('service: inbox reads, marks one and all, and settings refuse a digest in quiet hours', async () => {
  const s = createMockService({ latencyMs: 0, now: () => NOW });
  const inbox = await s.getInbox();
  assert.ok(inbox.ok && inbox.data.length >= 6);
  if (!inbox.ok) return;
  const unread = unreadCount(inbox.data);
  assert.ok(unread >= 2);
  const first = inbox.data.find((i) => !i.read)!;
  assert.ok((await s.markRead(first.id)).ok);
  const all = await s.markAllRead();
  assert.ok(all.ok && all.data.count === unread - 1);
  const again = await s.getInbox();
  assert.ok(again.ok && unreadCount(again.data) === 0);
  const bad = await s.updateSettings({ digestTime: '23:00' });
  assert.ok(!bad.ok && bad.error.code === 'digest_time');
  const good = await s.updateSettings({ digestTime: '18:00', notify: { polls: false } as never });
  assert.ok(good.ok && good.data.digestTime === '18:00' && good.data.notify.polls === false && good.data.notify.care === true);
});

test('quiet hours move a swallowed reminder or digest to the next time outside them', async () => {
  const { timesForQuiet, istHhmm, safeInboxLink } = await import('../src/domain/notify.ts');
  assert.deepEqual(timesForQuiet({ start: '22:00', end: '08:00' }, { reminderTime: '07:00', digestTime: '07:00' }),
    { quietHours: { start: '22:00', end: '08:00' }, reminderTime: '08:00', digestTime: '08:00' });
  assert.deepEqual(timesForQuiet({ start: '21:00', end: '07:00' }, { reminderTime: '07:30', digestTime: '20:00' }),
    { quietHours: { start: '21:00', end: '07:00' }, reminderTime: '07:30', digestTime: '20:00' });
  assert.equal(istHhmm('2026-12-16T06:30:00.000Z'), '12:00');
  assert.equal(istHhmm('2026-12-15T20:00:00.000Z'), '01:30');
  assert.equal(safeInboxLink('/wallet'), '/wallet');
  assert.equal(safeInboxLink('/snap/rs_1'), '/snap/rs_1', 'ids may carry underscores');
  assert.equal(safeInboxLink('//evil.example'), null);
  assert.equal(safeInboxLink('https://evil.example'), null);
  assert.equal(safeInboxLink(null), null);
});
