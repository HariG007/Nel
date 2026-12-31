import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  autoHidden, AUTO_HIDE_REPORTS, checkIntro, FOLLOW_REQUESTS_PER_DAY, followAction, introCards, INTRO_CARD_MAX, profileAccess, shownCheerers, wallSummary,
} from '../src/domain/profile.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

test('access: public is open, followers-only locks until approved, blocking hides both ways', () => {
  assert.equal(profileAccess({ privacy: 'public', follow: 'none', blocked: false }), 'full');
  assert.equal(profileAccess({ privacy: 'followers', follow: 'none', blocked: false }), 'locked');
  assert.equal(profileAccess({ privacy: 'followers', follow: 'requested', blocked: false }), 'locked');
  assert.equal(profileAccess({ privacy: 'followers', follow: 'following', blocked: false }), 'full');
  assert.equal(profileAccess({ privacy: 'private', follow: 'none', blocked: false }), 'locked');
  assert.equal(profileAccess({ privacy: 'public', follow: 'none', blocked: true }), 'blocked');
  assert.equal(profileAccess({ privacy: 'public', follow: 'none', blocked: false, blockedMe: true }), 'blocked');
});

test('follow button: Follow, Request, Requested, Following', () => {
  assert.equal(followAction({ privacy: 'public', follow: 'none' }), 'follow');
  assert.equal(followAction({ privacy: 'followers', follow: 'none' }), 'request');
  assert.equal(followAction({ privacy: 'followers', follow: 'requested' }), 'requested');
  assert.equal(followAction({ privacy: 'public', follow: 'following' }), 'following');
});

test('intro story: cards in order, empty ones skipped; no contact details; video 30 to 60 seconds', () => {
  const story = { kind: 'cards' as const, featured: false, cards: { what: 'Methi', who: 'A teacher', why: '  ' } };
  assert.deepEqual(introCards(story).map((c) => c.key), ['who', 'what']);
  assert.deepEqual(introCards(null), []);
  assert.deepEqual(checkIntro(story), { ok: true });
  assert.deepEqual(checkIntro({ kind: 'cards', featured: false, cards: { who: ' ' } }), { ok: false, reason: 'empty' });
  assert.deepEqual(checkIntro({ kind: 'cards', featured: false, cards: { why: 'x'.repeat(INTRO_CARD_MAX + 1) } }), { ok: false, reason: 'too_long', card: 'why' });
  for (const bad of ['Call me on 98450 12345', 'see www.mygarden.in', 'follow @karthik_grows', 'mail me: k@example.com']) {
    assert.equal(checkIntro({ kind: 'cards', featured: false, cards: { who: bad } }).ok, false, bad);
  }
  assert.deepEqual(checkIntro({ kind: 'video', url: 'v.mp4', seconds: 45, posterUrl: null, featured: false }), { ok: true });
  assert.deepEqual(checkIntro({ kind: 'video', url: 'v.mp4', seconds: 20, posterUrl: null, featured: false }), { ok: false, reason: 'video_length' });
  assert.deepEqual(checkIntro({ kind: 'video', url: 'v.mp4', seconds: 61, posterUrl: null, featured: false }), { ok: false, reason: 'video_length' });
});

test('Wall of cheers: total and stickers, most first; top cheerers only when opted in', () => {
  const w = wallSummary({ heart: 4, adore: 6, amazing: 9, bravo: 4, aww: 1, 'e:🌱': 3 });
  assert.equal(w.total, 27);
  // Most first; a tie keeps the presets' order; an emoji from "+" counts too.
  assert.deepEqual(w.stickers.map((x) => x.reaction), ['amazing', 'adore', 'heart', 'bravo', 'e:🌱', 'aww']);
  assert.deepEqual(shownCheerers(null, new Set()), []);
  assert.deepEqual(shownCheerers(['Divya', 'Arjun', 'Meena', 'Lakshmi'], new Set(['Arjun'])), ['Divya', 'Meena', 'Lakshmi']);
});

test('reports: hidden for review after 3 distinct reporters', () => {
  assert.equal(AUTO_HIDE_REPORTS, 3);
  assert.equal(autoHidden(new Set(['a', 'b'])), false);
  assert.equal(autoHidden(new Set(['a', 'b', 'c'])), true);
});

const NOW = new Date('2026-12-13T06:30:00.000Z');
const svc = () => createMockService({ latencyMs: 0, now: () => NOW });

test('profile: intro, wall, opted-in top cheerers and hidden photos come from the service', async () => {
  const s = svc();
  const k = await s.getGrower('u_karthik');
  assert.ok(k.ok && k.data.intro?.kind === 'cards' && k.data.topCheerers?.length === 4 && k.data.cheerers > 0);
  const r = await s.getGrower('u_ravi');
  assert.ok(r.ok && r.data.photosHidden && r.data.topCheerers === null);
});

test('follow requests: followers-only growers get a request, which can be cancelled; capped per day', async () => {
  const s = svc();
  const req = await s.setFollow('u_arjun', true);
  assert.ok(req.ok && req.data === 'requested');
  const cancel = await s.setFollow('u_arjun', false);
  assert.ok(cancel.ok && cancel.data === 'none');
  for (let i = 1; i < FOLLOW_REQUESTS_PER_DAY; i++) {
    await s.setFollow('u_arjun', true);
    await s.setFollow('u_arjun', false);
  }
  const over = await s.setFollow('u_arjun', true);
  assert.equal(!over.ok && over.error.code, 'request_cap');
});

test('mute: still followed, gone from feeds; block: unfollows, gone everywhere, cannot follow until unblocked', async () => {
  const s = svc();
  await s.setFollow('u_karthik', true);
  await s.mute('u_karthik', true);
  const feed = await s.getFeed('today');
  assert.ok(feed.ok && !feed.data.some((x) => x.growerId === 'u_karthik'));
  const k = await s.getGrower('u_karthik');
  assert.ok(k.ok && k.data.follow === 'following' && k.data.muted);
  await s.mute('u_karthik', false);
  await s.block('u_meena', true);
  const m = await s.getGrower('u_meena');
  assert.ok(m.ok && m.data.blocked && m.data.follow === 'none');
  const stakes = await s.getStakes();
  assert.ok(stakes.ok && !stakes.data.some((x) => x.growerId === 'u_meena'));
  const follow = await s.setFollow('u_meena', true);
  assert.equal(!follow.ok && follow.error.code, 'blocked');
  await s.block('u_meena', false);
  // Unblocked, she is a stranger again: her snap day shows on Today only once I follow her back.
  const stranger = await s.getFeed('today');
  assert.ok(stranger.ok && !stranger.data.some((x) => x.growerId === 'u_meena'));
  await s.setFollow('u_meena', true);
  const back = await s.getFeed('today');
  assert.ok(back.ok && back.data.some((x) => x.growerId === 'u_meena'));
});

test('report: one per target, a retry keeps the first; a bad reason is refused', async () => {
  const s = svc();
  const a = await s.report('u_ravi', 'spam', 'r1');
  const b = await s.report('u_ravi', 'unsafe', 'r2');
  assert.ok(a.ok && b.ok && a.data.id === b.data.id);
  const bad = await s.report('u_ravi', 'rude' as never, 'r3');
  assert.equal(!bad.ok && bad.error.code, 'bad_reason');
});
