import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canSave, canVoteQuestion, checkQuestion, filterLearn, LEARN_SAVED_MAX, orderLearn, orderQuestions, QNA_PER_MONTH, QNA_VOTES_PER_DAY,
  questionsCloseAt, readsIn, regionOf, searchLearn, seasonOf, sessionStatus, similar, videoMode, youtubeId, youtubeLinks,
  type LearnFacetItem,
} from '../src/domain/learn.ts';

// Part 37 (PRD 7.8): Learning Hub and Ask a farmer.

const item = (o: Partial<LearnFacetItem> & { id: string }): LearnFacetItem => ({
  kind: 'field_tip', plantIds: [], seasons: [], regions: [], language: 'en', subtitles: [], saved: false, pinned: false,
  publishedAt: '2026-12-01T00:00:00Z', title: 'Tip', summary: '', ...o,
});

test('seasons on IST; regions for launch cities only', () => {
  assert.equal(seasonOf(new Date('2026-04-10T00:00:00Z')), 'summer');
  assert.equal(seasonOf(new Date('2026-07-01T00:00:00Z')), 'monsoon');
  assert.equal(seasonOf(new Date('2026-12-20T00:00:00Z')), 'winter');
  assert.equal(seasonOf(new Date('2026-02-28T19:00:00Z')), 'summer', 'already 1 March in IST');
  assert.equal(regionOf('Bengaluru'), 'bengaluru');
  assert.equal(regionOf('Madurai'), 'tamil_nadu');
  assert.equal(regionOf('Mumbai'), null);
  assert.equal(regionOf(null), null);
});

test('only real YouTube links become videos', () => {
  assert.equal(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://youtu.be/dQw4w9WgXcQ?t=3'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://m.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('https://www.youtube.com/live/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(youtubeId('http://youtube.com/watch?v=dQw4w9WgXcQ'), null, 'https only');
  assert.equal(youtubeId('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(youtubeId('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(youtubeId('https://youtu.be/short'), null);
  assert.equal(youtubeId('javascript:alert(1)'), null);
  const l = youtubeLinks('dQw4w9WgXcQ', 'ta');
  assert.ok(l.embed.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ') && l.embed.includes('cc_lang_pref=ta'));
  assert.equal(videoMode({ lite: true, online: true }), 'link');
  assert.equal(videoMode({ lite: false, online: true }), 'embed');
  assert.equal(videoMode({ lite: false, online: false }), 'offline');
});

test('filters: crop, season, region, language (spoken or subtitled), saved', () => {
  const items = [
    item({ id: 'a', plantIds: ['mustard'], seasons: ['monsoon'], language: 'ta' }),
    item({ id: 'b', regions: ['bengaluru'], language: 'kn', subtitles: ['en'] }),
    item({ id: 'c', saved: true }),
  ];
  const none = { plantId: null, season: null, region: null, language: null, savedOnly: false } as const;
  assert.deepEqual(filterLearn(items, { ...none, plantId: 'mustard' }).map((i) => i.id), ['a', 'b', 'c'], 'no plant tag means every plant');
  assert.deepEqual(filterLearn(items, { ...none, plantId: 'coriander' }).map((i) => i.id), ['b', 'c']);
  assert.deepEqual(filterLearn(items, { ...none, season: 'summer' }).map((i) => i.id), ['b', 'c']);
  assert.deepEqual(filterLearn(items, { ...none, region: 'tamil_nadu' }).map((i) => i.id), ['a', 'c']);
  assert.deepEqual(filterLearn(items, { ...none, language: 'en' }).map((i) => i.id), ['b', 'c']);
  assert.deepEqual(filterLearn(items, { ...none, savedOnly: true }).map((i) => i.id), ['c']);
  assert.equal(readsIn(items[1]!, 'en'), 'subtitled');
  assert.equal(readsIn(items[0]!, 'kn'), 'other');
});

test('order: pinned, my plants, this season, my language, newest', () => {
  const items = [
    item({ id: 'old', publishedAt: '2026-01-01T00:00:00Z' }),
    item({ id: 'new', publishedAt: '2026-12-10T00:00:00Z' }),
    item({ id: 'season', seasons: ['winter'] }),
    item({ id: 'mine', plantIds: ['mustard'] }),
    item({ id: 'pin', pinned: true, language: 'kn' }),
  ];
  assert.deepEqual(orderLearn(items, { myPlants: ['mustard'], season: 'winter', locale: 'ta' }).map((i) => i.id), ['pin', 'mine', 'season', 'new', 'old']);
  assert.deepEqual(searchLearn([item({ id: 'x', title: 'Why mustard gets mold' }), item({ id: 'y', title: 'Keerai' })], 'Mold mustard').map((i) => i.id), ['x']);
  assert.equal(searchLearn([item({ id: 'x' })], '  ').length, 1);
});

test('saving stops at the cap; unsaving never blocked', () => {
  assert.ok(canSave(0, false).ok);
  assert.deepEqual(canSave(LEARN_SAVED_MAX, false), { ok: false, reason: 'full' });
  assert.ok(canSave(LEARN_SAVED_MAX, true).ok);
});

test('Ask a farmer: session clock, closing, question rules, duplicates point to an upvote', () => {
  const start = '2026-12-27T13:30:00Z'; // 7 pm IST, 27 Dec
  assert.equal(sessionStatus(start, new Date('2026-12-27T13:00:00Z')), 'upcoming');
  assert.equal(sessionStatus(start, new Date('2026-12-27T14:00:00Z')), 'live');
  assert.equal(sessionStatus(start, new Date('2026-12-27T15:00:00Z')), 'done');
  assert.equal(questionsCloseAt(start).toISOString(), '2026-12-24T18:30:00.000Z', 'midnight IST, two days before');
  const base = { askedThisMonth: 0, now: new Date('2026-12-20T05:00:00Z'), sessionStartsAt: start, existing: [{ id: 'q1', text: 'Why does my mustard tray get white mold?' }] };
  assert.deepEqual(checkQuestion({ ...base, text: 'Why?' }), { ok: false, reason: 'too_short' });
  assert.equal(checkQuestion({ ...base, text: 'x'.repeat(141) }).ok, false);
  assert.deepEqual(checkQuestion({ ...base, askedThisMonth: QNA_PER_MONTH, text: 'How deep should a palak pot be?' }), { ok: false, reason: 'monthly_cap' });
  assert.deepEqual(checkQuestion({ ...base, text: 'why does my mustard tray get white mold' }), { ok: false, reason: 'duplicate', duplicateOf: 'q1' });
  const ok = checkQuestion({ ...base, text: 'Call 9845012345: how deep should a palak pot be?' });
  assert.ok(ok.ok && ok.masked && !ok.text.includes('9845012345'));
  assert.deepEqual(checkQuestion({ ...base, now: new Date('2026-12-25T00:00:00Z'), text: 'How deep should a palak pot be?' }), { ok: false, reason: 'closed' });
  assert.ok(!similar('How deep should a palak pot be?', 'When do I harvest coriander leaves?'));
});

test('votes: never your own, 10 a day, taking one back always works; board order', () => {
  assert.deepEqual(canVoteQuestion({ mine: true, votedToday: 0, alreadyVoted: false, closed: false }), { ok: false, reason: 'own' });
  assert.deepEqual(canVoteQuestion({ mine: false, votedToday: QNA_VOTES_PER_DAY, alreadyVoted: false, closed: false }), { ok: false, reason: 'daily_cap' });
  assert.ok(canVoteQuestion({ mine: false, votedToday: QNA_VOTES_PER_DAY, alreadyVoted: true, closed: false }).ok);
  assert.deepEqual(canVoteQuestion({ mine: false, votedToday: 0, alreadyVoted: false, closed: true }), { ok: false, reason: 'closed' });
  const qs = [
    { id: 'a', status: 'open' as const, votes: 3, askedAt: '2026-12-02' },
    { id: 'b', status: 'open' as const, votes: 9, askedAt: '2026-12-03' },
    { id: 'c', status: 'answered' as const, votes: 1, askedAt: '2026-12-01' },
    { id: 'd', status: 'open' as const, votes: 3, askedAt: '2026-12-01' },
  ];
  assert.deepEqual(orderQuestions(qs).map((q) => q.id), ['c', 'b', 'd', 'a']);
});

test('service: hub, item, save, board, ask (duplicate, masked), vote rules', async () => {
  const { createMockService } = await import('../src/services/mock/mockService.ts');
  const s = createMockService({ latencyMs: 0, locale: 'ta' });
  const hub = await s.getLearnHub();
  assert.ok(hub.ok && hub.data.items.length >= 6 && hub.data.session);
  const mold = hub.data.items.find((i) => i.id === 'l_mold')!;
  assert.ok(/[\u0B80-\u0BFF]/.test(mold.title), 'titles in the app language');
  assert.equal(mold.videoUrl, null);
  const saved = await s.saveLearnItem('l_mold', true);
  assert.ok(saved.ok && saved.data.saved);
  const again = await s.getLearnHub();
  assert.ok(again.ok && again.data.savedCount === 2);
  assert.ok(!(await s.getLearnItem('nope')).ok);

  const board = await s.getQnaBoard();
  assert.ok(board.ok && !board.data.closed && board.data.questions[0]!.status === 'answered');
  const dup = await s.askQuestion('my mustard tray gets white fuzz every monsoon, what am I doing wrong?', null, 'k1');
  assert.ok(!dup.ok && dup.error.code === 'qna_duplicate:q_tray');
  const asked = await s.askQuestion('Call 9845012345: when should I sow methi in the cool season?', 'methi', 'k2');
  assert.ok(asked.ok && asked.data.mine && asked.data.masked && !asked.data.text.includes('9845012345'));
  const own = await s.voteQuestion(asked.ok ? asked.data.id : '', true);
  assert.ok(!own.ok && own.error.code === 'qna_own');
  const v = await s.voteQuestion('q_palak', true);
  assert.ok(v.ok && v.data.myVote && v.data.votes === 15);
  const back = await s.voteQuestion('q_palak', false);
  assert.ok(back.ok && !back.data.myVote && back.data.votes === 14);
  const answered = await s.voteQuestion('q_sour', true);
  assert.ok(!answered.ok && answered.error.code === 'qna_closed');
});
