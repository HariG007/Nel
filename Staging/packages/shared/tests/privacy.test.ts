import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canRequestExport, exportView, onPublicBoards, privacyEffects, type ExportRequest } from '../src/domain/privacy.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

test('privacy modes: who sees you, who must ask, who finds you', () => {
  assert.deepEqual(privacyEffects('public'), { audience: 'everyone', approveFollowers: false, discoverable: true });
  assert.deepEqual(privacyEffects('followers'), { audience: 'followers', approveFollowers: true, discoverable: false });
  assert.deepEqual(privacyEffects('private'), { audience: 'only_you', approveFollowers: true, discoverable: false });
  assert.equal(onPublicBoards('public', true), true);
  assert.equal(onPublicBoards('followers', true), true);
  assert.equal(onPublicBoards('public', false), false);
  assert.equal(onPublicBoards('private', true), false, 'private never shows on public boards');
});

test('data export: preparing for 3 days, a link for 7, then it can be asked again', () => {
  const req: ExportRequest = { id: 'ex', requestedOn: '2026-12-16', readyOn: null, status: 'preparing' };
  assert.deepEqual(exportView(null, '2026-12-16'), { state: 'none' });
  assert.deepEqual(exportView(req, '2026-12-16'), { state: 'preparing', byDay: '2026-12-19' });
  assert.deepEqual(canRequestExport(req, '2026-12-16'), { ok: false, reason: 'preparing' });
  const ready = { ...req, status: 'ready' as const, readyOn: '2026-12-17' };
  assert.deepEqual(exportView(ready, '2026-12-24'), { state: 'ready', until: '2026-12-24' });
  assert.deepEqual(canRequestExport(ready, '2026-12-20'), { ok: false, reason: 'ready' });
  assert.deepEqual(exportView(ready, '2026-12-25'), { state: 'expired' });
  assert.deepEqual(canRequestExport(ready, '2026-12-25'), { ok: true });
});

test('service: privacy center, one export at a time, clearing history, blocked and muted lists', async () => {
  const s = createMockService({ latencyMs: 0, now: () => new Date('2026-12-16T06:30:00.000Z') });
  const c0 = await s.getPrivacyCenter();
  assert.ok(c0.ok && c0.data.export === null && c0.data.historyCount > 0 && c0.data.blocked.length === 0);
  const ex = await s.requestExport();
  assert.ok(ex.ok && ex.data.status === 'preparing' && ex.data.requestedOn === '2026-12-16');
  const again = await s.requestExport();
  assert.ok(!again.ok && again.error.code === 'export_preparing');
  s.devExport('ready');
  const ready = await s.requestExport();
  assert.ok(!ready.ok && ready.error.code === 'export_ready');
  s.devExport('expired');
  assert.ok((await s.requestExport()).ok, 'an expired link can be asked for again');
  const cleared = await s.clearHistory();
  assert.ok(cleared.ok && cleared.data.cleared > 0);
  const c1 = await s.getPrivacyCenter();
  assert.ok(c1.ok && c1.data.historyCount === 0);
  const someone = c1.ok ? (await s.getFeed()) : null;
  assert.ok(someone);
  const growerId = someone.ok ? someone.data[0]!.growerId : '';
  await s.mute(growerId, true);
  let c2 = await s.getPrivacyCenter();
  assert.ok(c2.ok && c2.data.muted.some((p) => p.id === growerId));
  await s.block(growerId, true);
  c2 = await s.getPrivacyCenter();
  assert.ok(c2.ok && c2.data.blocked.some((p) => p.id === growerId) && !c2.data.muted.some((p) => p.id === growerId), 'blocked people are listed once, as blocked');
  const paused = await s.updateSettings({ locationPaused: true });
  assert.ok(paused.ok && paused.data.locationPaused);
});
