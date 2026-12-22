import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions, showUpdateNudge, updateGate } from '../src/domain/appStatus.ts';
import { FAQ, HELP_TOPICS, LEGAL_DOCS, normalizeText, searchFaq } from '../src/domain/help.ts';
import { keepScreenshot } from '../src/domain/account.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const status = (min: string, latest: string) => ({ minVersion: min, latestVersion: latest, maintenance: { on: false, until: null } });

test('versions compare number by number', () => {
  assert.equal(compareVersions('0.10.0', '0.9.3'), 1);
  assert.equal(compareVersions('1.0', '1.0.0'), 0);
  assert.equal(compareVersions('0.1.0', '0.1.1'), -1);
  assert.equal(compareVersions('x', '0.0.1'), -1);
});

test('update gate: force below the minimum, nudge once per newer version, never block without a status', () => {
  assert.equal(updateGate('0.1.0', status('0.2.0', '0.2.0')), 'force');
  assert.equal(updateGate('0.1.0', status('0.1.0', '0.2.0')), 'soft');
  assert.equal(updateGate('0.2.0', status('0.1.0', '0.2.0')), 'ok');
  assert.equal(updateGate('0.1.0', null), 'ok', 'offline: the app keeps working');
  assert.equal(showUpdateNudge('soft', '0.2.0', null), true);
  assert.equal(showUpdateNudge('soft', '0.2.0', '0.2.0'), false, 'closed for this version');
  assert.equal(showUpdateNudge('soft', '0.3.0', '0.2.0'), true, 'a newer version nudges again');
  assert.equal(showUpdateNudge('force', '0.3.0', null), false);
});

test('help search: every word must match, question matches first, all when empty', () => {
  const e = [
    { id: 'a', q: 'What counts as a check-in?', a: 'One live snap of each plant, every IST day.' },
    { id: 'b', q: 'I missed a day', a: 'A Streak Freeze covers one missed day.' },
    { id: 'c', q: 'Streak freeze rules', a: 'You can hold two.' },
  ];
  assert.equal(searchFaq(e, '').length, 3);
  assert.deepEqual(searchFaq(e, 'STREAK  freeze').map((x) => x.id), ['c', 'b']);
  assert.deepEqual(searchFaq(e, 'freeze day').map((x) => x.id), ['b']);
  assert.deepEqual(searchFaq(e, 'banana'), []);
  assert.equal(normalizeText('  Café  Tamil '), 'cafe tamil');
  assert.equal(searchFaq([{ q: 'ஸ்ட்ரீக் என்ன?', a: 'தினமும்' }], 'ஸ்ட்ரீக்').length, 1);
  assert.ok(FAQ.every((f) => HELP_TOPICS.includes(f.topic)));
  assert.equal(new Set(FAQ.map((f) => f.id)).size, FAQ.length, 'FAQ ids are unique');
  assert.equal(LEGAL_DOCS.length, 6);
});

test('screenshots go only with problem reports and must be a real picture', () => {
  const shot = { uri: 'file://s.png', width: 1080, height: 2400 };
  assert.deepEqual(keepScreenshot('problem', shot), shot);
  assert.equal(keepScreenshot('idea', shot), null);
  assert.equal(keepScreenshot('problem', { ...shot, width: 0 }), null);
  assert.equal(keepScreenshot('problem', { ...shot, uri: '' }), null);
  assert.equal(keepScreenshot('problem', null), null);
});

test('service: app status is served even in maintenance and while paused; other calls wait', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-16T06:31:00.000Z') });
  s.devSetVersions('0.1.0', '0.2.0');
  const ok = await s.getAppStatus();
  assert.ok(ok.ok && ok.data.latestVersion === '0.2.0' && !ok.data.maintenance.on);
  s.options.scenario = 'maintenance';
  const m = await s.getAppStatus();
  assert.ok(m.ok && m.data.maintenance.on && m.data.maintenance.until === '2026-12-16T07:15:00.000Z');
  const me = await s.getMe();
  assert.ok(!me.ok && me.error.kind === 'maintenance' && me.error.retryable);
  s.options.scenario = 'suspended';
  assert.ok((await s.getAppStatus()).ok);
  s.options.scenario = 'offline';
  assert.ok(!(await s.getAppStatus()).ok, 'offline: no status, so the app never blocks');
});
