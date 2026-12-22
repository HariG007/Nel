import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canUpvote, canVote, hasNotify, marketPromptDue, percents, resultsVisible, sortIdeas, thresholdProgress } from '../src/domain/polls.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const NOW = new Date('2026-12-22T06:30:00.000Z');
const open = { kind: 'marketplace' as const, audience: 'all' as const, closesAt: '2027-01-31T18:29:00.000Z', myVote: null };

test('voting: once, while open, grower questions for growers; results only after voting or closing', () => {
  assert.deepEqual(canVote(open, { role: 'watcher', now: NOW }), { ok: true });
  assert.deepEqual(canVote({ ...open, myVote: 'buy' }, { role: 'grower', now: NOW }), { ok: false, reason: 'voted' });
  assert.deepEqual(canVote({ ...open, closesAt: '2026-12-01T00:00:00.000Z' }, { role: 'grower', now: NOW }), { ok: false, reason: 'closed' });
  assert.deepEqual(canVote({ ...open, audience: 'growers' }, { role: 'watcher', now: NOW }), { ok: false, reason: 'not_for_you' });
  assert.equal(resultsVisible(open, NOW), false, 'results do not steer the vote');
  assert.equal(resultsVisible({ ...open, myVote: 'buy' }, NOW), true);
  assert.equal(resultsVisible({ ...open, closesAt: '2026-12-01T00:00:00.000Z' }, NOW), true);
  assert.equal(hasNotify('marketplace'), true);
  assert.equal(hasNotify('festival'), false);
});

test('percentages add up to 100', () => {
  assert.deepEqual(percents([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(percents([318, 254, 121, 176, 43, 97]).reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(percents([0, 0]), [0, 0]);
  assert.deepEqual(percents([5]), [100]);
});

test('the marketplace card: after Day 5 or a harvest, every 2 weeks, never after voting', () => {
  const base = { maxDay: 6, harvests: 0, voted: false, lastShownOn: null, today: '2026-12-22', open: true };
  assert.equal(marketPromptDue(base), true);
  assert.equal(marketPromptDue({ ...base, maxDay: 4 }), false);
  assert.equal(marketPromptDue({ ...base, maxDay: 2, harvests: 1 }), true);
  assert.equal(marketPromptDue({ ...base, lastShownOn: '2026-12-10' }), false);
  assert.equal(marketPromptDue({ ...base, lastShownOn: '2026-12-08' }), true);
  assert.equal(marketPromptDue({ ...base, voted: true }), false);
  assert.equal(marketPromptDue({ ...base, open: false }), false);
});

test('threshold: share of the city and Notify me taps, both needed', () => {
  const t = { cityPct: 30, notify: 200 };
  assert.deepEqual(thresholdProgress({ wanting: 405, activeInCity: 1840, notifyCount: 140 }, t), { cityPct: 22, notify: 140, pctMet: false, notifyMet: false, met: false });
  assert.equal(thresholdProgress({ wanting: 600, activeInCity: 1840, notifyCount: 210 }, t).met, true);
  assert.equal(thresholdProgress({ wanting: 600, activeInCity: 0, notifyCount: 210 }, t).cityPct, 0);
});

test('ideas board order and upvotes', () => {
  const ideas = [
    { id: 'a', status: 'considering' as const, votes: 10 }, { id: 'b', status: 'shipped' as const, votes: 99 },
    { id: 'c', status: 'building' as const, votes: 1 }, { id: 'd', status: 'considering' as const, votes: 40 },
  ];
  assert.deepEqual(sortIdeas(ideas).map((i) => i.id), ['c', 'd', 'a', 'b']);
  assert.equal(canUpvote('shipped'), false);
  assert.equal(canUpvote('planned'), true);
});

test('service: counts hidden until voting, grower question for growers, Notify me counts, prompt, ideas, interest', async () => {
  const s = createMockService({ latencyMs: 0, now: () => NOW });
  const list = await s.getPolls();
  assert.ok(list.ok);
  if (!list.ok) return;
  const market = list.data.find((p) => p.id === 'p_market')!;
  assert.ok(market.options.every((o) => o.votes === null) && market.totalVotes === null, 'no counts before voting');
  assert.ok(list.data.some((p) => p.id === 'p_sell'), 'the sample account is a grower');
  assert.equal(market.threshold?.nowPct, 22);
  assert.equal(market.threshold?.goalPct, 30);
  assert.equal(market.threshold?.goalNotify, 200);
  const n = await s.setNotifyMe('p_market', true);
  assert.ok(n.ok && n.data.notifyMe && n.data.threshold?.nowNotify === 141);
  const off = await s.setNotifyMe('p_market', false);
  assert.ok(off.ok && off.data.threshold?.nowNotify === 140);
  assert.ok(!(await s.setNotifyMe('p_festival', true)).ok, 'no Notify me on a theme poll');
  const early = await s.getPollPrompt();
  assert.ok(early.ok && early.data === null, 'the sample plants are on Day 4 and 3: not yet');
  s.devSetDay('g_1', 6);
  const prompt = await s.getPollPrompt();
  assert.ok(prompt.ok && prompt.data?.id === 'p_market', 'from Day 5 the card is due');
  await s.dismissPollPrompt('p_market');
  const later = await s.getPollPrompt();
  assert.ok(later.ok && later.data === null, 'Not now hides it for 2 weeks');
  const v = await s.vote('p_market', 'buy');
  assert.ok(v.ok && v.data.options[0]!.votes === 319 && v.data.totalVotes === 1010);
  const closed = await s.vote('p_plant', 'chilli');
  assert.ok(!closed.ok);
  const ideas = await s.getIdeas();
  assert.ok(ideas.ok && ideas.data[0]!.status === 'building' && ideas.data.at(-1)!.status === 'shipped');
  const up = await s.upvoteIdea('id_voice', true);
  assert.ok(up.ok && up.data.votes === 242 && up.data.mine);
  const again = await s.upvoteIdea('id_voice', true);
  assert.ok(again.ok && again.data.votes === 242, 'one vote per account');
  assert.ok(!(await s.upvoteIdea('id_compare', true)).ok, 'shipped takes no votes');
  const i1 = await s.recordInterest('buy_nearby', 'h_1');
  const i2 = await s.recordInterest('buy_nearby', 'h_1');
  assert.ok(i1.ok && i1.data.counted && i2.ok && !i2.data.counted);
});
