import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balance, type LedgerEntry } from '../src/domain/credits.ts';
import {
  canGiftFreeze, canSpend, entryKind, groupByDay, ledgerPage, matchesFilter, settleGift, sortLedger, walletSummary, weekStart, WALLET_WEEKS,
} from '../src/domain/wallet.ts';
import { sampleLedger, sampleMe } from '../src/services/mock/data.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const NOW = new Date('2026-12-16T06:30:00.000Z'); // Wed 16 Dec, noon IST
const e = (id: string, at: string, amount: number, reason: LedgerEntry['reason'] = amount > 0 ? 'harvest' : 'spend_freeze'): LedgerEntry => ({ id, at, amount, reason, ref: id });

test('the sample wallet adds up: its ledger sums to the balance on the profile', () => {
  assert.equal(balance(sampleLedger), sampleMe.credits);
});

test('entry kinds and filters: refunds count as earned, corrections as spent', () => {
  assert.equal(entryKind({ reason: 'harvest', amount: 20 }), 'earn');
  assert.equal(entryKind({ reason: 'spend_freeze', amount: -30 }), 'spend');
  assert.equal(entryKind({ reason: 'gift_refund', amount: 30 }), 'refund');
  assert.equal(entryKind({ reason: 'fraud_reversal', amount: -50 }), 'correction');
  assert.equal(entryKind({ reason: 'admin_adjustment', amount: 100 }), 'earn');
  assert.equal(matchesFilter(e('a', '2026-12-01T00:00:00Z', 30, 'gift_refund'), 'earned'), true);
  assert.equal(matchesFilter(e('b', '2026-12-01T00:00:00Z', -50, 'fraud_reversal'), 'spent'), true);
  assert.equal(matchesFilter(e('c', '2026-12-01T00:00:00Z', 5), 'spent'), false);
});

test('history pages: newest first, stable order, no repeats when an entry arrives mid-scroll', () => {
  const ledger = Array.from({ length: 45 }, (_, i) => e(`l${String(i).padStart(2, '0')}`, new Date(Date.UTC(2026, 10, 1 + i)).toISOString(), i % 3 ? 10 : -5));
  const p1 = ledgerPage(ledger, { filter: 'all', cursor: null, limit: 20 });
  assert.equal(p1.entries.length, 20);
  assert.equal(p1.entries[0]!.id, 'l44');
  assert.equal(p1.total, 45);
  const grown = [...ledger, e('new', '2026-12-30T00:00:00Z', 10)];
  const p2 = ledgerPage(grown, { filter: 'all', cursor: p1.next, limit: 20 });
  assert.equal(p2.entries[0]!.id, 'l24', 'continues right after the last one shown');
  const p3 = ledgerPage(grown, { filter: 'all', cursor: p2.next, limit: 20 });
  assert.equal(p3.entries.length, 5);
  assert.equal(p3.next, null);
  const ids = [...p1.entries, ...p2.entries, ...p3.entries].map((x) => x.id);
  assert.equal(new Set(ids).size, 45);
  const spent = ledgerPage(ledger, { filter: 'spent', cursor: null, limit: 50 });
  assert.ok(spent.entries.every((x) => x.amount < 0) && spent.total === 15);
  assert.deepEqual(ledgerPage(ledger, { filter: 'all', cursor: 'missing', limit: 5 }).entries, [], 'an unknown cursor ends the list');
  assert.deepEqual(sortLedger([e('a', '2026-12-01T00:00:00Z', 1), e('b', '2026-12-01T00:00:00Z', 1)]).map((x) => x.id), ['b', 'a']);
});

test('summary: balance, this month in and out, and 8 IST weeks ending this week', () => {
  const s = walletSummary(sampleLedger, NOW);
  assert.equal(s.balance, 120);
  assert.equal(s.negative, false);
  assert.equal(s.monthEarned, 210);
  assert.equal(s.monthSpent, 90);
  assert.equal(s.lifetimeEarned, 210);
  assert.equal(s.weeks.length, WALLET_WEEKS);
  assert.equal(s.weeks[WALLET_WEEKS - 1]!.start, '2026-12-14');
  assert.deepEqual(s.weeks[WALLET_WEEKS - 1], { start: '2026-12-14', earned: 25, spent: 30 });
  assert.equal(weekStart('2026-12-13'), '2026-12-07', 'Sunday belongs to the week that began on Monday');
  // An entry at 00:10 IST on Monday is in the new week even though it is still Sunday in UTC.
  const late = walletSummary([e('x', '2026-12-13T18:40:00.000Z', 10)], NOW);
  assert.equal(late.weeks[WALLET_WEEKS - 1]!.earned, 10);
  const neg = walletSummary([...sampleLedger, e('f', '2026-12-16T05:00:00Z', -200, 'fraud_reversal')], NOW);
  assert.equal(neg.balance, -80);
  assert.equal(neg.negative, true);
});

test('history groups by IST day: today, yesterday, then dates', () => {
  const g = groupByDay(sortLedger(sampleLedger), NOW);
  assert.equal(g[0]!.label, 'today');
  assert.equal(g[1]!.label, 'yesterday');
  assert.equal(g[2]!.key, '2026-12-14');
  assert.equal(g.reduce((n, d) => n + d.items.length, 0), sampleLedger.length);
});

test('spending: a negative balance blocks everything; otherwise what is left after', () => {
  assert.deepEqual(canSpend(120, 30), { ok: true, after: 90 });
  assert.deepEqual(canSpend(20, 30), { ok: false, reason: 'credits', short: 10 });
  assert.deepEqual(canSpend(-5, 30), { ok: false, reason: 'negative', short: 35 });
  assert.deepEqual(canSpend(30, 30), { ok: true, after: 0 });
});

test('gifting a Freeze: asked, 5+ days, no Freeze, once in 30 days, and the giver can pay', () => {
  const r = { id: 'u_k', streak: 9, freezes: 0, asked: true, lastGiftReceivedOn: null };
  const base = { giverId: 'u_me', balance: 120, recipient: r, today: '2026-12-16' };
  assert.deepEqual(canGiftFreeze(base), { ok: true, after: 90 });
  assert.equal(canGiftFreeze({ ...base, recipient: { ...r, id: 'u_me' } }).ok, false);
  const why = (x: Parameters<typeof canGiftFreeze>[0]) => { const c = canGiftFreeze(x); return c.ok ? 'ok' : c.reason; };
  assert.equal(why({ ...base, recipient: { ...r, asked: false } }), 'not_asked');
  assert.equal(why({ ...base, recipient: { ...r, streak: 4 } }), 'too_short');
  assert.equal(why({ ...base, recipient: { ...r, freezes: 1 } }), 'has_freeze');
  const recent = canGiftFreeze({ ...base, recipient: { ...r, lastGiftReceivedOn: '2026-12-11' } });
  assert.ok(!recent.ok && recent.reason === 'recently_gifted' && recent.nextOn === '2027-01-10');
  assert.equal(why({ ...base, recipient: { ...r, lastGiftReceivedOn: '2026-11-16' } }), 'ok', 'exactly 30 days later is fine');
  assert.equal(why({ ...base, balance: 29 }), 'credits');
  assert.equal(why({ ...base, balance: -1 }), 'negative');
  assert.equal(settleGift({ giftedOn: '2026-12-16', today: '2026-12-16', snappedOnGiftDay: false }), 'waiting');
  assert.equal(settleGift({ giftedOn: '2026-12-16', today: '2026-12-17', snappedOnGiftDay: true }), 'refunded');
  assert.equal(settleGift({ giftedOn: '2026-12-16', today: '2026-12-17', snappedOnGiftDay: false }), 'used');
});

test('service: wallet, history pages, gifting once, and a correction that pauses spending', async () => {
  const s = createMockService({ latencyMs: 0, now: () => NOW });
  const w = await s.getWallet();
  assert.ok(w.ok);
  if (!w.ok) return;
  assert.equal(w.data.balance, 120);
  assert.equal(w.data.freezes.held, 1);
  const karthik = w.data.giftRequests.find((r) => r.growerId === 'u_karthik');
  const meena = w.data.giftRequests.find((r) => r.growerId === 'u_meena');
  assert.ok(karthik?.check.ok, 'Karthik can be gifted');
  assert.ok(meena && !meena.check.ok && meena.check.reason === 'recently_gifted', 'Meena got one 5 days ago');
  const page = await s.getLedgerPage({ filter: 'all', cursor: null, limit: 5 });
  assert.ok(page.ok && page.data.entries.length === 5 && page.data.next !== null);

  const g = await s.giftFreeze('u_karthik', 'g1');
  assert.ok(g.ok && g.data.credits === 90 && g.data.nickname === 'Karthik');
  const again = await s.giftFreeze('u_karthik', 'g1');
  assert.ok(again.ok && again.data.credits === 90, 'a retried gift never pays twice');
  const second = await s.giftFreeze('u_karthik', 'g2');
  assert.ok(!second.ok && second.error.code === 'not_asked', 'the ask is answered');
  const me = await s.getMe();
  assert.ok(me.ok && me.data.credits === 90);
  const ledger = await s.getLedger();
  assert.ok(ledger.ok && balance(ledger.data) === 90, 'balance equals the ledger sum');

  s.devAdjustCredits(-150, 'Reversed: test');
  const w2 = await s.getWallet();
  assert.ok(w2.ok && w2.data.negative && w2.data.balance === -60);
  const buy = await s.buyFreeze('f1');
  assert.ok(!buy.ok && buy.error.code === 'negative_balance', 'no spending while negative');

  const empty = createMockService({ latencyMs: 0, now: () => NOW, scenario: 'empty' });
  const we = await empty.getWallet();
  assert.ok(we.ok && we.data.balance === 0 && we.data.giftRequests.length === 0);
  const pe = await empty.getLedgerPage({ filter: 'all', cursor: null });
  assert.ok(pe.ok && pe.data.entries.length === 0 && pe.data.next === null);
});
