import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  answerByDay, ASK_DEFAULTS, askStep, canChangeAsk, checkAsk, clampAskLimits, farmerNames, orderAnswered, parseAskState,
} from '../src/domain/ask.ts';
import { createMockService } from '../src/services/mock/mockService.ts';
import { localizeServerMessage } from '../src/i18n/server.ts';

const NOW = new Date('2026-12-30T06:00:00Z');
const base = { paused: false, openMine: 0, limits: ASK_DEFAULTS, answered: [] as Array<{ id: string; question: string }> };

test('limits from the server: nonsense keeps the default, min never above max', () => {
  assert.deepEqual(clampAskLimits(undefined), ASK_DEFAULTS);
  assert.deepEqual(clampAskLimits('x'), ASK_DEFAULTS);
  const l = clampAskLimits({ answerWithinDays: 5, maxOpen: 99, minChars: 2.5, maxChars: 300 });
  assert.equal(l.answerWithinDays, 5);
  assert.equal(l.maxOpen, ASK_DEFAULTS.maxOpen);
  assert.equal(l.minChars, ASK_DEFAULTS.minChars);
  assert.equal(l.maxChars, 300);
  assert.deepEqual(clampAskLimits({ minChars: 40, maxChars: 80 }), { ...ASK_DEFAULTS, minChars: 40, maxChars: 80 });
});

test('an unknown state reads as asked; the dots follow the state', () => {
  assert.equal(parseAskState('looking'), 'looking');
  assert.equal(parseAskState('escalated'), 'asked');
  assert.equal(parseAskState(7), 'asked');
  assert.deepEqual(['asked', 'looking', 'answered'].map((s) => askStep(parseAskState(s))), [0, 1, 2]);
});

test('a question: cleaned, masked, within length, one open at a time, not paused', () => {
  assert.deepEqual(checkAsk({ ...base, text: 'short' }), { ok: false, reason: 'too_short' });
  assert.deepEqual(checkAsk({ ...base, text: 'x'.repeat(201) }), { ok: false, reason: 'too_long' });
  assert.deepEqual(checkAsk({ ...base, text: 12345 }), { ok: false, reason: 'too_short' });
  assert.deepEqual(checkAsk({ ...base, paused: true, text: 'Why is my tray sour?' }), { ok: false, reason: 'paused' });
  assert.deepEqual(checkAsk({ ...base, openMine: 1, text: 'Why is my tray sour?' }), { ok: false, reason: 'open' });
  const ok = checkAsk({ ...base, text: '  Why   is\u200b my tray sour? call 9876543210 ' });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.masked, true);
    assert.ok(!ok.text.includes('9876543210'));
    assert.ok(!ok.text.includes('\u200b'));
    assert.ok(!ok.text.includes('  '));
  }
});

test('a near-copy of an answered question points to it, unless the person asks anyway', () => {
  const answered = [{ id: 'a1', question: 'How do I stop my moong sprouts smelling sour?' }];
  assert.deepEqual(checkAsk({ ...base, answered, text: 'how do i stop moong sprouts smelling sour' }), { ok: false, reason: 'duplicate', duplicateOf: 'a1' });
  assert.equal(checkAsk({ ...base, answered, force: true, text: 'how do i stop moong sprouts smelling sour' }).ok, true);
  assert.equal(checkAsk({ ...base, answered, text: 'Why are my palak leaves turning yellow?' }).ok, true);
});

test('edit and take back only on your own question, before a farmer starts', () => {
  assert.equal(canChangeAsk({ mine: true, state: 'asked' }), true);
  assert.equal(canChangeAsk({ mine: true, state: 'looking' }), false);
  assert.equal(canChangeAsk({ mine: true, state: 'answered' }), false);
  assert.equal(canChangeAsk({ mine: false, state: 'asked' }), false);
});

test('the answer-by day counts IST days', () => {
  // 30 Dec, 11:30 pm IST is still the 30th in IST.
  assert.equal(answerByDay('2026-12-30T18:00:00Z', { answerWithinDays: 3 }), '2027-01-02');
  // 31 Dec, 12:30 am IST is the 31st.
  assert.equal(answerByDay('2026-12-30T19:00:00Z', { answerWithinDays: 3 }), '2027-01-03');
});

test('answered order: your plants first, then most me too, then newest', () => {
  const items = [
    { id: 'a', plantId: 'moong', meToo: 21, answeredAt: '2026-12-27' },
    { id: 'b', plantId: 'mustard', meToo: 2, answeredAt: '2026-12-20' },
    { id: 'c', plantId: null, meToo: 21, answeredAt: '2026-12-29' },
    { id: 'd', plantId: 'palak', meToo: 5, answeredAt: '2026-12-29' },
  ];
  assert.deepEqual(orderAnswered(items, ['mustard']).map((i) => i.id), ['b', 'c', 'a', 'd']);
  assert.deepEqual(orderAnswered(items, []).map((i) => i.id), ['c', 'a', 'd', 'b']);
});

test('farmer names: first names without titles, then how many more', () => {
  assert.deepEqual(farmerNames(['Murugan K.', 'Dr. Kavitha Rao', 'Shruthi N.'], 6), { first: ['Murugan', 'Kavitha'], more: 4 });
  assert.deepEqual(farmerNames(['Murugan K.'], 0), { first: ['Murugan'], more: 0 });
  assert.deepEqual(farmerNames([], 0), { first: [], more: 0 });
});

test('sample service: answered first, then ask, edit, take back, one open at a time', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  const b = await svc.getAsk();
  assert.ok(b.ok);
  if (!b.ok) return;
  assert.equal(b.data.mine?.state, 'answered');
  assert.ok(b.data.mine?.answer?.text);
  assert.ok(b.data.answered.length >= 3);
  assert.equal(b.data.farmers.length >= 2, true);

  const dup = await svc.askFarmer({ text: 'How do I stop my moong sprouts smelling sour?', plantId: 'moong', withSnap: false }, 'k1');
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.equal(dup.error.code, 'ask_duplicate:a_moong');

  const asked = await svc.askFarmer({ text: 'My radish shoots fall over by day 5, why?', plantId: 'radish', withSnap: true }, 'k2');
  assert.ok(asked.ok);
  if (!asked.ok) return;
  assert.equal(asked.data.state, 'asked');
  assert.equal(asked.data.answerBy, '2027-01-02');
  const again = await svc.askFarmer({ text: 'My radish shoots fall over by day 5, why?', plantId: 'radish', withSnap: true }, 'k2');
  assert.ok(again.ok && again.data.id === asked.data.id, 'the same key returns the same question');
  const second = await svc.askFarmer({ text: 'And when do I harvest the radish microgreens?', plantId: 'radish', withSnap: false }, 'k3');
  assert.equal(second.ok, false);
  if (!second.ok) assert.equal(second.error.code, 'ask_open');

  const now = await svc.getAsk();
  assert.ok(now.ok && now.data.mine?.id === asked.data.id, 'the open question replaces the old answer');
  const edited = await svc.editAsk(asked.data.id, 'My radish shoots fall over by day 5. Too little light?');
  assert.ok(edited.ok && edited.data.text.endsWith('light?'));
  const gone = await svc.withdrawAsk(asked.data.id);
  assert.ok(gone.ok);
  const after = await svc.getAsk();
  assert.ok(after.ok && after.data.mine === null, 'after taking it back there is nothing open and the old answer stays put away');
});

test('sample service: a farmer starting locks the question; me too counts once', async () => {
  let t = NOW.getTime();
  const svc = createMockService({ latencyMs: 0, now: () => new Date(t) });
  const q = await svc.askFarmer({ text: 'Why do my sunflower shells stay stuck on?', plantId: 'sunflower', withSnap: false }, 'k');
  assert.ok(q.ok);
  if (!q.ok) return;
  t += 31 * 60_000;
  const b = await svc.getAsk();
  assert.ok(b.ok && b.data.mine?.state === 'looking');
  const edit = await svc.editAsk(q.data.id, 'Why do my sunflower shells stay stuck on the leaves?');
  assert.equal(edit.ok, false);
  if (!edit.ok) assert.equal(edit.error.code, 'ask_locked');
  const m1 = await svc.meTooAsk('a_moong', true);
  const m2 = await svc.meTooAsk('a_moong', true);
  assert.ok(m1.ok && m2.ok && m1.data.meToo === m2.data.meToo && m2.data.myMeToo);
  const m3 = await svc.meTooAsk('a_moong', false);
  assert.ok(m3.ok && m3.data.meToo === m1.data.meToo - 1);
});

test('every new Ask a farmer message reads in Tamil and Kannada', () => {
  for (const m of [
    'You already have a question with the farmers. Wait for the answer or take it back.', 'A farmer has answered this already.',
    'A farmer has started on this question, so it can no longer change.', 'There is no answer to mark yet.',
  ]) {
    assert.notEqual(localizeServerMessage(m, 'ta'), m);
    assert.notEqual(localizeServerMessage(m, 'kn'), m);
  }
});
