import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canStartChat, CHAT_MAX_CHARS, CHAT_MESSAGES_PER_DAY, CHAT_NEW_PER_DAY, chatNotifyAllowed, chatState, chatSuggestions,
  checkMessage, maskContacts, samePlantWindow, sentToday,
} from '../src/domain/chat.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

// Part 36 (PRD 7.13): grower chat rules.

const base = { myRole: 'grower', self: false, blocked: false, samePlant: true, mutualFollow: false, sameCity: true, theirPrivacy: 'public', newChatsToday: 0, existing: false } as const;

test('who can start: growers of the same plant, followed both ways or in the same city; always as a request', () => {
  assert.deepEqual(canStartChat(base), { ok: true, needsAccept: true });
  assert.deepEqual(canStartChat({ ...base, myRole: 'watcher' }), { ok: false, reason: 'watcher' });
  assert.deepEqual(canStartChat({ ...base, samePlant: false }), { ok: false, reason: 'not_same_plant' });
  assert.deepEqual(canStartChat({ ...base, sameCity: false }), { ok: false, reason: 'not_connected' });
  assert.deepEqual(canStartChat({ ...base, sameCity: false, mutualFollow: true }), { ok: true, needsAccept: true });
  assert.deepEqual(canStartChat({ ...base, theirPrivacy: 'followers' }), { ok: false, reason: 'requests_off' }, 'followers-only: off unless mutual');
  assert.deepEqual(canStartChat({ ...base, theirPrivacy: 'followers', mutualFollow: true }), { ok: true, needsAccept: true });
  assert.deepEqual(canStartChat({ ...base, blocked: true }), { ok: false, reason: 'blocked' });
  assert.deepEqual(canStartChat({ ...base, newChatsToday: CHAT_NEW_PER_DAY }), { ok: false, reason: 'daily_cap' });
  assert.deepEqual(canStartChat({ ...base, existing: true }), { ok: false, reason: 'exists' });
});

test('same plant now, or harvested in the last 30 days', () => {
  assert.equal(samePlantWindow([{ plantId: 'methi', status: 'snap_today' }], 'methi', '2026-12-23'), true);
  assert.equal(samePlantWindow([{ plantId: 'methi', status: 'harvested', endedOn: '2026-12-01' }], 'methi', '2026-12-23'), true);
  assert.equal(samePlantWindow([{ plantId: 'methi', status: 'harvested', endedOn: '2026-11-01' }], 'methi', '2026-12-23'), false);
  assert.equal(samePlantWindow([{ plantId: 'radish', status: 'snap_today' }], 'methi', '2026-12-23'), false);
});

test('phone numbers, links, emails and UPI IDs are masked', () => {
  assert.deepEqual(maskContacts('call me 98450 12345'), { text: 'call me •••', masked: true });
  assert.deepEqual(maskContacts('+91 9845012345 ok'), { text: '••• ok', masked: true });
  assert.equal(maskContacts('see www.seeds.in/offer').text, 'see •••');
  assert.equal(maskContacts('pay asha@okaxis').text, 'pay •••');
  assert.equal(maskContacts('mail asha.k@gmail.com').text, 'mail •••');
  assert.deepEqual(maskContacts('Day 5, 2 times a day'), { text: 'Day 5, 2 times a day', masked: false });
});

test('a message: trimmed, 200 characters, 20 a day, only in an open chat', () => {
  const open = { sentToday: 0, status: 'open', mine: true } as const;
  assert.deepEqual(checkMessage({ ...open, text: '  hi  there ' }), { ok: true, text: 'hi there', masked: false });
  assert.deepEqual(checkMessage({ ...open, text: '   ' }), { ok: false, reason: 'empty' });
  assert.deepEqual(checkMessage({ ...open, text: 'அ'.repeat(CHAT_MAX_CHARS + 1) }), { ok: false, reason: 'too_long' });
  assert.equal(checkMessage({ ...open, text: 'அ'.repeat(CHAT_MAX_CHARS) }).ok, true, 'characters, not bytes');
  assert.deepEqual(checkMessage({ ...open, text: 'ok', sentToday: CHAT_MESSAGES_PER_DAY }), { ok: false, reason: 'daily_cap' });
  assert.deepEqual(checkMessage({ ...open, text: 'ok', status: 'request_out' }), { ok: false, reason: 'pending' });
  assert.deepEqual(checkMessage({ ...open, text: 'ok', status: 'closed' }), { ok: false, reason: 'closed' });
});

test('chats close after 7 quiet days and are deleted after 30', () => {
  const now = new Date('2026-12-23T06:00:00Z');
  const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  assert.equal(chatState(ago(2), now), 'open');
  assert.equal(chatState(ago(7), now), 'closed');
  assert.equal(chatState(ago(30), now), 'deleted');
});

test('reply notifications: 3 a day, never in quiet hours (also across midnight)', () => {
  const quiet = { start: '22:00', end: '07:00' };
  assert.equal(chatNotifyAllowed({ sentToday: 0, quiet }, new Date('2026-12-23T06:00:00Z')), true); // 11:30 IST
  assert.equal(chatNotifyAllowed({ sentToday: 3, quiet }, new Date('2026-12-23T06:00:00Z')), false);
  assert.equal(chatNotifyAllowed({ sentToday: 0, quiet }, new Date('2026-12-23T17:00:00Z')), false); // 22:30 IST
  assert.equal(chatNotifyAllowed({ sentToday: 0, quiet }, new Date('2026-12-23T00:30:00Z')), false); // 06:00 IST
});

test('suggestions: closest day first, then mutual follows, then the same city; at most 5', () => {
  const gs = [
    { id: 'a', day: 9, mutual: false, sameCity: true },
    { id: 'b', day: 5, mutual: false, sameCity: true },
    { id: 'c', day: 5, mutual: true, sameCity: false },
    { id: 'd', day: 6, mutual: false, sameCity: false },
    { id: 'e', day: 1, mutual: false, sameCity: true },
    { id: 'f', day: 3, mutual: false, sameCity: true },
  ];
  assert.deepEqual(chatSuggestions(gs, 5).map((g) => g.id), ['c', 'b', 'd', 'f', 'a']);
});

test('messages sent today count by the IST day', () => {
  const now = new Date('2026-12-23T06:00:00Z');
  const msgs = [
    { mine: true, at: '2026-12-23T01:00:00Z' },
    { mine: false, at: '2026-12-23T02:00:00Z' },
    { mine: true, at: '2026-12-22T17:00:00Z' }, // 22:30 IST yesterday
    { mine: true, at: '2026-12-22T19:00:00Z' }, // 00:30 IST today
  ];
  assert.equal(sentToday(msgs, now), 2);
});

test('service: list, open (marks read), candidates, start as a request, send rules, answer, helped, mute', async () => {
  const s = createMockService({ latencyMs: 0 });
  const list = await s.getChats();
  assert.ok(list.ok);
  assert.equal(list.data[0]!.status, 'request_in', 'requests come first');
  const karthik = list.data.find((c) => c.id === 'c_karthik')!;
  assert.ok(karthik.unread >= 1 && karthik.peer.city === 'Bengaluru');
  assert.ok(!('lat' in karthik.peer) && !('area' in karthik.peer), 'never finer than city and band');
  const open = await s.getChat('c_karthik');
  assert.ok(open.ok && open.data.chat.unread === 0);
  const after = await s.getChats();
  assert.ok(after.ok && after.data.find((c) => c.id === 'c_karthik')!.unread === 0);

  const cands = await s.getChatCandidates('g_1');
  assert.ok(cands.ok);
  assert.equal(cands.data.find((c) => c.id === 'u_karthik')!.chatId, 'c_karthik');
  assert.equal(cands.data.find((c) => c.id === 'u_priya')?.chatId ?? null, cands.data.find((c) => c.id === 'u_priya') ? 'c_priya' : null, 'Priya asked first: her request opens');
  const cor = await s.getChatCandidates('g_2');
  assert.ok(cor.ok);
  const farhan = cor.data.find((c) => c.id === 'u_farhan');
  assert.ok(farhan && farhan.check.ok && farhan.chatId === null, 'a public grower of coriander in the same city can be asked');

  const started = await s.startChat({ growId: 'g_2', growerId: 'u_farhan', tag: 'not_sprouting', chip: null, text: 'Call me on 98450 12345?', attachSnap: false }, 'k1');
  assert.ok(started.ok && started.data.status === 'request_out');
  const th = await s.getChat(started.ok ? started.data.id : '');
  assert.ok(th.ok && th.data.messages[0]!.masked && !th.data.messages[0]!.text.includes('98450'));
  const pending = await s.sendMessage(started.ok ? started.data.id : '', { text: 'hello?', chip: null, attachSnap: false }, 'k2');
  assert.ok(!pending.ok && pending.error.code === 'chat_pending');
  const dup = await s.startChat({ growId: 'g_2', growerId: 'u_farhan', tag: null, chip: 'water', text: '', attachSnap: false }, 'k3');
  assert.ok(!dup.ok && dup.error.code === 'chat_exists');

  const empty = await s.sendMessage('c_karthik', { text: '   ', chip: null, attachSnap: false }, 'k4');
  assert.ok(!empty.ok && empty.error.code === 'chat_empty');
  const long = await s.sendMessage('c_karthik', { text: 'x'.repeat(CHAT_MAX_CHARS + 1), chip: null, attachSnap: false }, 'k5');
  assert.ok(!long.ok && long.error.code === 'chat_too_long');
  const sent = await s.sendMessage('c_karthik', { text: 'Thanks, trying that', chip: null, attachSnap: true }, 'k6');
  assert.ok(sent.ok && sent.data.messages.at(-1)!.mine && sent.data.sentToday >= 1);
  const replay = await s.sendMessage('c_karthik', { text: 'Thanks, trying that', chip: null, attachSnap: true }, 'k6');
  assert.ok(replay.ok && replay.data.messages.length === sent.data.messages.length, 'same key sends once');

  const accepted = await s.answerChat('c_priya', true);
  assert.ok(accepted.ok && accepted.data.status === 'open');
  const again = await s.answerChat('c_priya', false);
  assert.ok(!again.ok);

  const theirs = sent.ok ? sent.data.messages.find((m) => !m.mine)! : null;
  const helped = await s.markReplyHelped('c_karthik', theirs!.id);
  assert.ok(helped.ok && helped.data.messages.find((m) => m.id === theirs!.id)!.helped);
  const mine = await s.markReplyHelped('c_karthik', sent.ok ? sent.data.messages.at(-1)!.id : '');
  assert.ok(!mine.ok, 'only their replies can be marked helpful');
  const muted = await s.setChatMuted('c_karthik', true);
  assert.ok(muted.ok && muted.data.muted);

  const closed = await s.sendMessage('c_lakshmi', { text: 'hi', chip: null, attachSnap: false }, 'k7');
  assert.ok(!closed.ok && closed.error.code === 'chat_closed');
});

test('doctor symptoms map to struggle tags; days group by IST; snap only with today\'s check-in', async () => {
  const { tagForSymptom, chatDays, canAttachSnap } = await import('../src/domain/chat.ts');
  assert.equal(tagForSymptom('fuzz'), 'mold');
  assert.equal(tagForSymptom('bugs'), 'pests');
  assert.equal(tagForSymptom('hulls'), null);
  assert.equal(tagForSymptom(null), null);
  const days = chatDays([{ at: '2026-12-20T18:00:00Z' }, { at: '2026-12-20T19:00:00Z' }, { at: '2026-12-21T05:00:00Z' }]);
  assert.deepEqual(days.map((d) => [d.day, d.messages.length]), [['2026-12-20', 1], ['2026-12-21', 2]], '19:00 UTC is past midnight IST');
  assert.ok(canAttachSnap('2026-12-21', new Date('2026-12-21T05:00:00Z')));
  assert.ok(!canAttachSnap('2026-12-20', new Date('2026-12-21T05:00:00Z')));
  assert.ok(!canAttachSnap(null, new Date()));
});
