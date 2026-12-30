import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  badgeFor, canHelp, checkPost, clampLimits, cleanPostText, decodeCursor, encodeCursor, mythGuess, mythsFor, newSince, parseTalkCatalog,
  pick3, postMonth, rankPosts, talkGate, TALK_DEFAULTS, type RankablePost,
} from '../src/domain/talk.ts';
import { sampleTalkCatalog } from '../src/services/mock/talkData.ts';
import { PLANTS } from '../src/domain/plants.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const PLANT_IDS = new Set(PLANTS.map((p) => p.id));
const NOW = new Date('2026-12-30T06:00:00Z');

test('server limits are clamped: nonsense keeps the default, min never above max', () => {
  assert.deepEqual(clampLimits(null), TALK_DEFAULTS);
  const l = clampLimits({ maxChars: 99999, postsPerDay: -1, cooldownSec: 1.5, pageSize: 10, minChars: 20, extra: 'x' });
  assert.equal(l.maxChars, TALK_DEFAULTS.maxChars);
  assert.equal(l.postsPerDay, TALK_DEFAULTS.postsPerDay);
  assert.equal(l.cooldownSec, TALK_DEFAULTS.cooldownSec);
  assert.equal(l.pageSize, 10);
  assert.equal(l.minChars, 20);
  const bad = clampLimits({ minChars: 20, maxChars: 40 });
  assert.equal(bad.minChars, 20);
  assert.equal(clampLimits({ minChars: 20, maxChars: 19 }).maxChars, TALK_DEFAULTS.maxChars);
});

test('the catalog parser keeps what it understands and drops the rest', () => {
  const c = parseTalkCatalog({
    version: 3,
    categories: [
      { key: 'water', order: 2, icon: 'water-outline', title: { en: 'Watering' } },
      { key: 'seeds', order: 1, icon: 'x', title: { en: 'Seeds', ta: 'விதை' } },
      { key: 'water', order: 5, title: { en: 'Dupe' } },
      { key: 'Bad Key', title: { en: 'x' } },
      { key: 'notitle' },
      'junk',
    ],
    rooms: [
      { id: 'mustard_water', plantId: 'mustard', category: 'water', question: { en: 'How?' } },
      { id: 'mustard_seeds', plantId: 'mustard', category: 'seeds', question: { en: 'Soak?' }, picture: { normal: { en: 'ok' }, problem: { en: 'bad' } }, symptoms: [{ key: 'a_b', label: { en: 'A' } }, { key: 'a_b', label: { en: 'dupe' } }, { key: 'Bad!' }] },
      { id: 'mango_water', plantId: 'mango', category: 'water', question: { en: 'x' } },
      { id: 'mustard_new', plantId: 'mustard', category: 'future_cat', question: { en: 'x' } },
      { id: 'mustard_water', plantId: 'mustard', category: 'water', question: { en: 'dupe' } },
      { id: 'mustard_noq', plantId: 'mustard', category: 'water' },
    ],
    myths: [
      { id: 'm1', category: 'seeds', claim: { en: 'c' }, note: { en: 'n' }, verdict: 'myth', plantIds: ['mustard', 'mango'] },
      { id: 'm2', category: 'seeds', claim: { en: 'c' }, note: { en: 'n' }, verdict: 'maybe' },
    ],
    limits: { pageSize: 12 },
  }, PLANT_IDS);
  assert.equal(c.version, 3);
  assert.deepEqual(c.categories.map((x) => x.key), ['seeds', 'water']);
  assert.deepEqual(c.rooms.map((r) => r.id), ['mustard_seeds', 'mustard_water']);
  assert.equal(c.rooms[0]!.symptoms.length, 1);
  assert.equal(c.rooms[0]!.picture?.normal.en, 'ok');
  assert.equal(c.rooms[1]!.picture, null);
  assert.deepEqual(c.myths.map((m) => m.id), ['m1']);
  assert.deepEqual(c.myths[0]!.plantIds, ['mustard']);
  assert.equal(c.limits.pageSize, 12);
  assert.equal(parseTalkCatalog('nope', PLANT_IDS).rooms.length, 0);
});

test('the sample catalog gives every plant exactly ten rooms, in the same category order', () => {
  const c = parseTalkCatalog(sampleTalkCatalog(), PLANT_IDS);
  assert.equal(c.categories.length, 10);
  for (const p of PLANTS) {
    const rooms = c.rooms.filter((r) => r.plantId === p.id);
    assert.equal(rooms.length, 10, p.id);
    assert.deepEqual(rooms.map((r) => r.category), c.categories.map((x) => x.key), p.id);
    for (const r of rooms) {
      assert.ok(r.question.ta && r.question.kn, `${r.id} has Tamil and Kannada`);
      assert.ok(!r.question.en.includes('{plant}') && !(r.question.ta ?? '').includes('{plant}'), `${r.id} name filled`);
      assert.ok(r.picture, `${r.id} has a reference picture`);
    }
  }
  assert.ok(c.myths.length >= 8);
  assert.equal(pick3({ en: 'Hi' }, 'ta'), 'Hi');
  assert.equal(pick3({ en: 'Hi', ta: 'வணக்கம்' }, 'ta'), 'வணக்கம்');
});

test('post text is cleaned: hidden, control and direction characters go, lines are capped', () => {
  assert.equal(cleanPostText('  hi\u200B there\u202E!  ', 4), 'hi there!');
  assert.equal(cleanPostText('a\r\n\r\n\r\nb', 4), 'a\nb');
  assert.equal(cleanPostText('1\n2\n3\n4', 2), '1\n2\n3 4');
  assert.equal(cleanPostText('tab\t\tand   spaces', 4), 'tab and spaces');
  assert.equal(cleanPostText(42 as unknown as string, 4), '');
});

test('a post is checked: gate, kind, length, pace, near-copies and symptom chips', () => {
  const base = { text: 'Mist from the side, not the top.', kind: 'worked' as const, isReply: false, gate: 'ok' as const, limits: TALK_DEFAULTS, now: NOW, postedToday: 0, lastInRoomAt: null, myRecent: [] };
  assert.equal(checkPost({ ...base, gate: 'paused' }).ok, false);
  assert.deepEqual(checkPost({ ...base, gate: 'first_snap' }), { ok: false, reason: 'gate' });
  assert.deepEqual(checkPost({ ...base, kind: 'paati', isReply: true }), { ok: false, reason: 'kind' });
  assert.deepEqual(checkPost({ ...base, kind: 'note' }), { ok: false, reason: 'kind' });
  assert.deepEqual(checkPost({ ...base, text: ' a ' }), { ok: false, reason: 'too_short' });
  assert.deepEqual(checkPost({ ...base, text: 'x'.repeat(281) }), { ok: false, reason: 'too_long' });
  assert.equal(checkPost({ ...base, text: 'அ'.repeat(280) }).ok, true, 'counted in characters, not bytes');
  assert.deepEqual(checkPost({ ...base, postedToday: 20 }), { ok: false, reason: 'daily_cap' });
  const cd = checkPost({ ...base, lastInRoomAt: new Date(NOW.getTime() - 10_000).toISOString() });
  assert.equal(cd.ok, false);
  if (!cd.ok) assert.equal(cd.waitSec, 20);
  assert.equal(checkPost({ ...base, myRecent: [{ id: 'p1', text: 'Mist from the side, not the top!' }] }).ok, false);
  const masked = checkPost({ ...base, text: 'Call me on 9876543210 for seeds' });
  assert.ok(masked.ok && masked.masked && !masked.text.includes('9876543210'));
  const q = checkPost({ ...base, kind: 'question', symptoms: ['white_fuzz', 'evil', 'white_fuzz', 'musty', 'a', 'b', 'c'], allowedSymptoms: new Set(['white_fuzz', 'musty', 'a', 'b', 'c']) });
  assert.ok(q.ok);
  if (q.ok) assert.deepEqual(q.symptoms, ['white_fuzz', 'musty', 'a', 'b']);
  const tip = checkPost({ ...base, symptoms: ['white_fuzz'], allowedSymptoms: new Set(['white_fuzz']) });
  assert.ok(tip.ok && tip.symptoms.length === 0, 'only a question carries symptoms');
});

test('who may post: paused never, then a counted snap or a week on Nel', () => {
  assert.equal(talkGate({ paused: true, countedSnaps: 9, joinedOn: '2026-01-01', now: NOW }), 'paused');
  assert.equal(talkGate({ paused: false, countedSnaps: 1, joinedOn: null, now: NOW }), 'ok');
  assert.equal(talkGate({ paused: false, countedSnaps: 0, joinedOn: '2026-12-25', now: NOW }), 'first_snap');
  assert.equal(talkGate({ paused: false, countedSnaps: 0, joinedOn: '2026-12-23', now: NOW }), 'ok');
  assert.equal(talkGate({ paused: false, countedSnaps: 0, joinedOn: 'garbage', now: NOW }), 'first_snap');
});

test('badges, helped taps and the order of posts', () => {
  assert.equal(badgeFor({ expert: true, harvests: 0, helpedPosts: 0 }), 'expert');
  assert.equal(badgeFor({ expert: false, harvests: 3, helpedPosts: 10 }), 'mentor');
  assert.equal(badgeFor({ expert: false, harvests: 3, helpedPosts: 2 }), 'grower');
  assert.equal(badgeFor({ expert: false, harvests: 0, helpedPosts: 50 }), 'new');
  assert.deepEqual(canHelp({ mine: true, on: true, already: false, helpedToday: 0, limits: TALK_DEFAULTS }), { ok: false, reason: 'own' });
  assert.deepEqual(canHelp({ mine: false, on: true, already: false, helpedToday: 60, limits: TALK_DEFAULTS }), { ok: false, reason: 'daily_cap' });
  assert.deepEqual(canHelp({ mine: false, on: false, already: true, helpedToday: 999, limits: TALK_DEFAULTS }), { ok: true });
  const p = (id: string, helped: number, badge: RankablePost['badge'], hoursAgo: number, extra: Partial<RankablePost> = {}): RankablePost => ({
    id, helped, badge, createdAt: new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString(), solved: false, hasNote: false, city: 'Bengaluru', ...extra,
  });
  const posts = [p('a', 10, 'new', 1), p('b', 10, 'expert', 1), p('c', 0, 'new', 0, { hasNote: true }), p('d', 2, 'grower', 0, { city: 'Chennai' })];
  assert.deepEqual(rankPosts(posts, 'helpful', { now: NOW, city: null }).map((x) => x.id), ['c', 'b', 'a', 'd']);
  assert.deepEqual(rankPosts(posts, 'newest', { now: NOW, city: null }).map((x) => x.id), ['c', 'd', 'a', 'b']);
  assert.equal(rankPosts(posts, 'city', { now: NOW, city: 'chennai' })[0]!.id, 'd');
  const old = rankPosts([p('old', 50, 'mentor', 24 * 400), p('new', 20, 'mentor', 2)], 'helpful', { now: NOW, city: null });
  assert.equal(old[0]!.id, 'new', 'very old answers fade');
  assert.deepEqual(rankPosts(posts, 'helpful', { now: NOW, city: null }), rankPosts([...posts].reverse(), 'helpful', { now: NOW, city: null }), 'stable whatever the input order');
});

test('small helpers: month on IST, new since, myth guesses and order, cursors', () => {
  assert.equal(postMonth('2026-12-31T20:00:00Z'), '2027-01');
  assert.equal(newSince([{ createdAt: '2026-12-30T05:00:00Z', mine: false }, { createdAt: '2026-12-30T05:00:00Z', mine: true }, { createdAt: '2026-12-28T05:00:00Z', mine: false }], '2026-12-29T00:00:00Z'), 1);
  assert.equal(newSince([{ createdAt: '2026-12-30T05:00:00Z', mine: false }], null), 0);
  assert.equal(mythGuess('myth', 'myth'), 'right');
  assert.equal(mythGuess('myth', 'partly'), 'close');
  assert.equal(mythGuess('works', 'myth'), 'wrong');
  const deck = mythsFor([{ id: 'all', plantIds: [] }, { id: 'other', plantIds: ['palak'] }, { id: 'mine', plantIds: ['mustard'] }], 'mustard', new Set(['mine']));
  assert.deepEqual(deck.map((m) => m.id), ['all', 'mine']);
  assert.equal(decodeCursor(encodeCursor(40)), 40);
  assert.equal(decodeCursor('p-1'), 0);
  assert.equal(decodeCursor('drop table'), 0);
  assert.equal(decodeCursor(null), 0);
});

test('Grow Talk end to end on the sample service', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  const rooms = await svc.getTalkRooms('mustard');
  assert.ok(rooms.ok);
  if (!rooms.ok) return;
  assert.equal(rooms.data.rooms.length, 10);
  const day3 = rooms.data.rooms.find((r) => r.id === 'mustard_normal')!;
  assert.ok(day3.posts > 0 && day3.newCount > 0 && day3.hasSummary);
  assert.equal(day3.number, 5);
  assert.equal((await svc.getTalkRooms('mango' as never)).ok, false);

  const room = await svc.getTalkRoom('mustard_normal', 'helpful', null);
  assert.ok(room.ok);
  if (!room.ok) return;
  assert.equal(room.data.gate, 'ok');
  assert.ok(room.data.room.picture && room.data.room.summary);
  const q = room.data.posts.find((x) => x.id === 'tp1')!;
  assert.ok(q.replies.length === 2 && q.replies[0]!.solved, 'the solved reply leads');
  assert.ok(room.data.posts.some((x) => x.note?.verdict === 'partly'));
  assert.equal((await svc.getTalkRooms('mustard')).ok && ((await svc.getTalkRooms('mustard')) as { data: { rooms: Array<{ id: string; newCount: number }> } }).data.rooms.find((r) => r.id === 'mustard_normal')!.newCount, 0, 'opening the room clears new');
  assert.equal((await svc.getTalkRoom('../etc', 'helpful', null)).ok, false);

  const post = await svc.postTalk({ roomId: 'mustard_normal', parentId: null, kind: 'question', text: 'Is grey fuzz on day 4 ok? Call 9876543210', symptoms: ['grey_fuzz', 'nope'] }, 'k1');
  assert.ok(post.ok);
  if (!post.ok) return;
  assert.ok(!post.data.text.includes('9876543210'));
  assert.deepEqual(post.data.symptoms.map((s) => s.key), ['grey_fuzz']);
  const again = await svc.postTalk({ roomId: 'mustard_normal', parentId: null, kind: 'question', text: 'Is grey fuzz on day 4 ok? Call 9876543210', symptoms: [] }, 'k1');
  assert.ok(again.ok && again.data.id === post.data.id, 'the same key never posts twice');
  const soon = await svc.postTalk({ roomId: 'mustard_normal', parentId: null, kind: 'worked', text: 'Another thing that worked well', symptoms: [] }, 'k2');
  assert.ok(!soon.ok && soon.error.code === 'talk_cooldown');
  const reply = await svc.postTalk({ roomId: 'mustard_mould', parentId: 'tp1', kind: 'try', text: 'wrong room', symptoms: [] }, 'k3');
  assert.ok(!reply.ok, 'a reply stays in its room');

  const own = await svc.helpTalk(post.data.id, true);
  assert.ok(!own.ok && own.error.code === 'talk_help_own');
  const h = await svc.helpTalk('tp2', true);
  assert.ok(h.ok && h.data.myHelped && h.data.helped === 89);
  const h2 = await svc.helpTalk('tp2', true);
  assert.ok(h2.ok && h2.data.helped === 89, 'helping twice counts once');
  const off = await svc.helpTalk('tp2', false);
  assert.ok(off.ok && off.data.helped === 88);

  const notMine = await svc.markTalkSolved('tp1a');
  assert.ok(!notMine.ok, 'only the asker marks solved');

  const rep = await svc.reportTalk('tp2', 'spam');
  assert.ok(rep.ok);
  const after = await svc.getTalkRoom('mustard_normal', 'newest', null);
  assert.ok(after.ok && !after.data.posts.some((x) => x.id === 'tp2'), 'a reported post leaves the reporter\'s view');
  assert.ok(!(await svc.reportTalk(post.data.id, 'spam')).ok, 'never report yourself');

  const deck = await svc.getMyths('mustard');
  assert.ok(deck.ok && deck.data.cards.length >= 5 && deck.data.cards.every((c) => !c.answered));
  if (!deck.ok) return;
  const card = deck.data.cards[0]!;
  const a1 = await svc.answerMyth(card.id, 'works');
  const a2 = await svc.answerMyth(card.id, 'myth');
  assert.ok(a1.ok && a2.ok && a2.data.guess === 'works', 'the first guess stands');
  assert.ok(!(await svc.answerMyth(card.id, 'maybe' as never)).ok);
  const deck2 = await svc.getMyths('mustard');
  assert.ok(deck2.ok && deck2.data.answered === 1 && deck2.data.cards.at(-1)!.id === card.id, 'answered cards move to the end');
});

test('Grow Talk pages through a busy room and reads while paused', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => NOW });
  const WORDS = ['morning', 'evening', 'bucket', 'spray', 'saucer', 'bottle', 'drip', 'cloth', 'sponge', 'mug', 'jug', 'tray', 'pot', 'cup', 'glass', 'hose', 'can', 'ladle', 'bowl', 'pan', 'tumbler', 'kettle', 'flask', 'pipe', 'wick'];
  let t = NOW.getTime();
  const step = createMockService({ latencyMs: 0, now: () => new Date(t) });
  for (let i = 0; i < 24; i++) {
    t += 2 * 3_600_000; // 12 a day: the daily cap (20) is its own check below
    const r = await step.postTalk({ roomId: 'palak_water', parentId: null, kind: 'worked', text: `${WORDS[i % WORDS.length]} ${WORDS[(i * 7 + 3) % WORDS.length]} ${WORDS[(i * 11 + 5) % WORDS.length]} tip ${i}`, symptoms: [] }, `p${i}`);
    assert.ok(r.ok, `post ${i}`);
  }
  const capped = createMockService({ latencyMs: 0, now: () => NOW });
  for (let i = 0; i < 20; i++) {
    const r = await capped.postTalk({ roomId: `${i < 10 ? 'palak' : 'okra'}_${['seeds', 'medium', 'water', 'light', 'normal', 'mould', 'pests', 'season', 'harvest', 'recipes'][i % 10]}`, parentId: null, kind: 'try', text: `${WORDS[i]} ${WORDS[(i + 9) % WORDS.length]} ${WORDS[(i + 17) % WORDS.length]} idea ${i}`, symptoms: [] }, `c${i}`);
    assert.ok(r.ok, `capped ${i}`);
  }
  const over = await capped.postTalk({ roomId: 'coriander_water', parentId: null, kind: 'try', text: 'one more thought on coriander', symptoms: [] }, 'c99');
  assert.ok(!over.ok && over.error.code === 'talk_daily_cap', 'the day\'s posts are capped');
  const p1 = await step.getTalkRoom('palak_water', 'newest', null);
  assert.ok(p1.ok && p1.data.posts.length === 20 && p1.data.next && p1.data.total === 24);
  if (!p1.ok) return;
  const p2 = await step.getTalkRoom('palak_water', 'newest', p1.data.next);
  assert.ok(p2.ok && p2.data.posts.length === 4 && p2.data.next === null);
  const paused = createMockService({ latencyMs: 0, now: () => NOW, scenario: 'suspended' });
  const r = await paused.getTalkRoom('mustard_normal', 'helpful', null);
  assert.ok(r.ok && r.data.gate === 'paused', 'a paused account still reads, and cannot post');
  void svc;
});
