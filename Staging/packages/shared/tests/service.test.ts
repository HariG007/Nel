import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMockService } from '../src/services/mock/mockService.ts';

const NOW = new Date('2026-12-13T02:00:00.000Z'); // 7:30 am IST, inside the Morning Window
const svc = () => createMockService({ latencyMs: 0, now: () => NOW });
const base = {
  capturedAt: NOW.toISOString(), offline: false, lightOk: true, sharpOk: true, plantFound: true, motionOk: true, clipOk: true, glare: false,
  anchorScore: 0.9, locationPass: 'pass' as const,
};
/** Opens the camera (a capture session) and returns a ready capture for it. */
async function opened(s: ReturnType<typeof svc>) {
  const ctx = await s.getCaptureContext();
  assert.ok(ctx.ok);
  return { ...base, session: ctx.ok ? ctx.data.session : '' };
}

test('sign-in: resend waits 30 s, wrong codes count down, 123456 signs in', async () => {
  const s = svc();
  assert.equal((await s.requestOtp('12345')).ok, false);
  const r = await s.requestOtp('98450 12210');
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.data.maskedPhone, '+91 98••• ••210');
  const again = await s.requestOtp('9845012210');
  assert.equal(!again.ok && again.error.code, 'resend_wait');
  const wrong = await s.verifyOtp(r.data.requestId, '111111');
  assert.equal(!wrong.ok && wrong.error.code, 'otp_wrong');
  assert.equal((await s.verifyOtp(r.data.requestId, '000000')).ok, false);
  const ok = await s.verifyOtp(r.data.requestId, '123456');
  assert.ok(ok.ok);
});

test('onboarding blocks under-18 and growing without the camera', async () => {
  const s = svc();
  const base = { locale: 'en' as const, nickname: 'Suresh', reminderTime: '07:30', consents: { camera: true, location: true, notifications: true, storage: true } };
  const young = await s.completeOnboarding({ ...base, dob: '2010-01-01', role: 'grower' });
  assert.equal(!young.ok && young.error.code, 'age_under_18');
  const noCam = await s.completeOnboarding({ ...base, dob: '1995-05-05', role: 'grower', consents: { ...base.consents, camera: false } });
  assert.equal(!noCam.ok && noCam.error.code, 'camera_needed');
  const watcher = await s.completeOnboarding({ ...base, dob: '1995-05-05', role: 'watcher', consents: { ...base.consents, camera: false } });
  assert.ok(watcher.ok);
  const area = await s.setArea({ kind: 'pincode', pincode: '600042' });
  assert.ok(area.ok && area.data.city === 'Chennai');
  const gps = await s.setArea({ kind: 'gps', city: 'Bengaluru' });
  assert.ok(gps.ok && gps.data.city === 'Bengaluru' && !gps.data.browseOnly);
  const bad = await s.setArea({ kind: 'city', city: '  ' });
  assert.equal(!bad.ok && bad.error.code, 'city_invalid');
  const skip = await s.setArea({ kind: 'skip' });
  assert.ok(skip.ok && skip.data.browseOnly);
  const nearby = await s.getFeed('nearby');
  assert.ok(nearby.ok && nearby.data.length === 0); // browse-only: no location features
});

test('starting plants respects slots, locks and fertiliser rules, and is idempotent', async () => {
  const s = svc();
  const locked = await s.startPlant({ plantId: 'tulsi', mode: 'today' }, 'k1');
  assert.equal(!locked.ok && locked.error.code, 'plant_locked');
  const full = await s.startPlant({ plantId: 'radish', mode: 'today' }, 'k2'); // 2 of 2 slots used in the sample
  assert.equal(!full.ok && full.error.code, 'slots_full');
  const g = await s.getGarden();
  assert.ok(g.ok);
  if (!g.ok) return;
  const fail = await s.failGrow(g.data[0]!.id, 'mold', 'f1');
  assert.ok(fail.ok && fail.data.badge === 'brave_sower' && fail.data.restartBy === new Date(NOW.getTime() + 48 * 3_600_000).toISOString());
  const noFeed = await s.startPlant({ plantId: 'radish', mode: 'today', fertiliser: 'artificial' }, 'k3');
  assert.equal(!noFeed.ok && noFeed.error.code, 'no_fertiliser');
  const a = await s.startPlant({ plantId: 'palak', mode: 'already', since: { stage: 'baby' } }, 'k4');
  const b = await s.startPlant({ plantId: 'palak', mode: 'already', since: { stage: 'baby' } }, 'k4');
  assert.ok(a.ok && b.ok && a.data.id === b.data.id && a.data.day === 14);
});

test('check-in: one per plant per day, morning XP, retries never double-count', async () => {
  const s = svc();
  const before = await s.getMe();
  assert.ok(before.ok);
  if (!before.ok) return;
  const capture = await opened(s);
  const r1 = await s.checkIn('g_1', capture, 'c1');
  assert.ok(r1.ok && r1.data.kind === 'pass' && r1.data.xp === 100 && r1.data.morning && r1.data.streak === before.data.streak.current + 1);
  const retry = await s.checkIn('g_1', capture, 'c1');
  assert.deepEqual(retry, r1);
  const again = await s.checkIn('g_1', capture, 'c2');
  assert.ok(again.ok && again.data.kind === 'rejected' && again.data.reason === 'already_today');
  const dark = await s.checkIn('g_1', { ...capture, lightOk: false }, 'c3');
  assert.ok(dark.ok && dark.data.kind === 'rejected');
  const after = await s.getMe();
  // the streak reaches 5, which also pays the Day-5 bonus
  assert.ok(r1.ok && r1.data.kind === 'pass' && r1.data.bonusXp === 50);
  assert.ok(after.ok && after.data.xp === before.data.xp + 150);
});

test('check-in results: weak match soft-passes, several weak layers go to review, no tray is a retake', async () => {
  const s = svc();
  const capture = await opened(s);
  const none = await s.checkIn('g_1', { ...capture, anchorScore: 0.1 }, 'n');
  assert.ok(none.ok && none.data.kind === 'rejected' && none.data.reason === 'no_plant');
  const blurry = await s.checkIn('g_1', { ...capture, sharpOk: false }, 'b');
  assert.ok(blurry.ok && blurry.data.kind === 'rejected' && blurry.data.reason === 'blurry');
  const review = await s.checkIn('g_1', { ...capture, anchorScore: 0.5, motionOk: false }, 'r');
  assert.ok(review.ok && review.data.kind === 'review' && /not lost/.test(review.data.message));
  const s2 = svc();
  const c2 = await opened(s2);
  const soft = await s2.checkIn('g_1', { ...c2, anchorScore: 0.5 }, 's');
  assert.ok(soft.ok && soft.data.kind === 'soft_pass' && soft.data.caption.length > 0 && soft.data.plantDay === 4);
  const s3 = svc();
  const c3 = await opened(s3);
  const noLocation = await s3.checkIn('g_1', { ...c3, locationPass: 'off' }, 'l');
  assert.ok(noLocation.ok && noLocation.data.kind === 'pass'); // location off is fewer perks, not a flag
});

test('offline queue: dated by session time plus elapsed, counts within 12 hours, refused after', async () => {
  let now = NOW;
  const s = createMockService({ latencyMs: 0, now: () => now });
  const ctx = await s.getCaptureContext();
  assert.ok(ctx.ok);
  if (!ctx.ok) return;
  // taken 20 minutes after the session (offline), sent 3 hours later: counts, marked late
  now = new Date(NOW.getTime() + 3 * 3_600_000);
  const late = await s.checkIn('g_1', { ...base, session: ctx.data.session, offline: true, elapsedMs: 20 * 60_000 }, 'q1');
  assert.ok(late.ok && late.data.kind === 'pass' && late.data.late && late.data.morning); // 7:50 IST: Morning Window
  const again = await s.checkIn('g_1', { ...base, session: ctx.data.session, offline: true, elapsedMs: 20 * 60_000 }, 'q1');
  assert.deepEqual(again, late); // a resend never counts twice
  const s2 = createMockService({ latencyMs: 0, now: () => now });
  now = NOW;
  const ctx2 = await s2.getCaptureContext();
  assert.ok(ctx2.ok);
  if (!ctx2.ok) return;
  now = new Date(NOW.getTime() + 13 * 3_600_000);
  const tooLate = await s2.checkIn('g_1', { ...base, session: ctx2.data.session, offline: true, elapsedMs: 0 }, 'q2');
  assert.ok(!tooLate.ok && tooLate.error.code === 'queue_expired');
  const future = await s2.checkIn('g_1', { ...base, session: ctx2.data.session, offline: true, elapsedMs: 20 * 3_600_000 }, 'q3');
  assert.ok(!future.ok && future.error.code === 'time_invalid');
  const unknown = await s2.checkIn('g_1', { ...base, session: 'nope', offline: true, elapsedMs: 0 }, 'q4');
  assert.ok(!unknown.ok && unknown.error.code === 'session_expired');
});

test('milestones: first sprout once with its badge and XP; first leaves from the stage tap', async () => {
  const s = svc();
  const done = await s.completeOnboarding({
    locale: 'en', nickname: 'Asha', dob: '1990-01-01', reminderTime: '07:30', role: 'grower',
    consents: { camera: true, location: true, notifications: true, storage: true },
  });
  assert.ok(done.ok);
  const g = await s.startPlant({ plantId: 'mustard', mode: 'already', since: { daysAgo: 1 } }, 'm'); // Day 2: sprout day
  assert.ok(g.ok);
  if (!g.ok) return;
  const c = await opened(s);
  const r = await s.checkIn(g.data.id, c, 'k');
  assert.ok(r.ok && r.data.kind === 'pass');
  if (!r.ok || r.data.kind !== 'pass') return;
  assert.equal(r.data.milestone, 'first_sprout');
  assert.equal(r.data.milestoneXp, 25);
  assert.equal(r.data.streak, 1);
  const me = await s.getMe();
  assert.ok(me.ok && me.data.badges.includes('first_sprout') && me.data.xp === r.data.xp + 25);
  const leaves = await s.setStage(g.data.id, 'first_leaves');
  assert.ok(leaves.ok && leaves.data.milestone === 'first_leaves');
  const again = await s.setStage(g.data.id, 'first_leaves');
  assert.ok(again.ok && again.data.milestone === null);
});

test('camera session: lists plants due today, expires, and a failed clip still counts with a soft flag', async () => {
  let now = NOW;
  const s = createMockService({ latencyMs: 0, now: () => now });
  const ctx = await s.getCaptureContext();
  assert.ok(ctx.ok);
  if (!ctx.ok) return;
  assert.deepEqual(ctx.data.targets.map((t) => t.growId), ['g_1', 'g_2']); // coriander is a slow crop: optional today, still offered
  assert.equal(ctx.data.doneToday, 0);
  assert.equal(ctx.data.morning, true);
  assert.equal(ctx.data.targets[0]?.firstSnap, false);
  const fake = await s.checkIn('g_1', { ...base, session: 'made_up' }, 'x');
  assert.ok(!fake.ok && fake.error.code === 'session_expired');
  now = new Date(NOW.getTime() + 11 * 60_000);
  const late = await s.checkIn('g_1', { ...base, session: ctx.data.session }, 'y');
  assert.ok(!late.ok && late.error.code === 'session_expired');
  const fresh = await opened(s);
  const clip = await s.checkIn('g_1', { ...fresh, clipOk: false, photoUri: 'file:///snap.jpg' }, 'z');
  assert.ok(clip.ok && clip.data.kind === 'soft_pass' && /photo/.test(clip.data.hint));
  const after = await s.getCaptureContext();
  assert.ok(after.ok && after.data.targets.map((t) => t.growId).join() === 'g_2' && after.data.doneToday === 1);
  const g = await s.getGrow('g_1');
  assert.ok(g.ok && g.data.photoUrl === 'file:///snap.jpg'); // tomorrow's ghost outline
});

test('a new plant needs its Day-1 anchor; seeds not up yet are not a retake', async () => {
  const s = svc();
  const done = await s.completeOnboarding({
    locale: 'en', nickname: 'Asha', dob: '1990-01-01', reminderTime: '07:30', role: 'grower',
    consents: { camera: true, location: true, notifications: true, storage: true },
  });
  assert.ok(done.ok);
  const g = await s.startPlant({ plantId: 'methi', mode: 'today' }, 'k1');
  assert.ok(g.ok);
  if (!g.ok) return;
  const ctx = await s.getCaptureContext();
  assert.ok(ctx.ok && ctx.data.targets.find((t) => t.growId === g.data.id)?.firstSnap === true);
  const capture = await opened(s);
  const day1 = await s.checkIn(g.data.id, { ...capture, plantFound: false }, 'd1');
  assert.ok(day1.ok && (day1.data.kind === 'pass' || day1.data.kind === 'soft_pass'));
  const again = await s.getCaptureContext();
  assert.ok(again.ok && !again.data.targets.some((t) => t.growId === g.data.id));
});

test('stage tap: only after today\'s snap, can be changed the same day', async () => {
  const s = svc();
  const early = await s.setStage('g_1', 'sprouted');
  assert.ok(!early.ok && early.error.code === 'no_snap');
  const capture = await opened(s);
  await s.checkIn('g_1', capture, 'c');
  const a = await s.setStage('g_1', 'sprouted');
  const b = await s.setStage('g_1', 'first_leaves');
  assert.ok(a.ok && b.ok && b.data.stage === 'first_leaves');
  const bad = await s.setStage('g_1', 'sown');
  assert.ok(!bad.ok && bad.error.code === 'bad_stage');
  const g = await s.getGrow('g_1');
  assert.ok(g.ok && g.data.stage === 'first_leaves' && g.data.days.find((d) => d.day === g.data.day)?.stage === 'first_leaves');
});

test('cheers: one per plant per day, idempotent by key', async () => {
  const s = svc();
  const c1 = await s.cheer('pg_f_1', 'mist', 'x1');
  assert.ok(c1.ok && c1.data.total === 19);
  assert.deepEqual(await s.cheer('pg_f_1', 'mist', 'x1'), c1);
  const c2 = await s.cheer('pg_f_1', 'crisp', 'x2');
  assert.equal(!c2.ok && c2.error.code, 'already_today');
  const page = await s.getPlantPage('pg_f_1');
  assert.ok(page.ok && page.data.myCheerToday === 'mist');
  const bad = await s.cheer('pg_f_2', 'hearts' as never, 'x3');
  assert.equal(!bad.ok && bad.error.code, 'bad_reaction');
});

test('cheers: three growers make the watcher-streak day, once; Wall of cheers grows', async () => {
  const s = svc();
  const before = await s.getCheerState();
  assert.ok(before.ok && before.data.progress.growers === 0 && before.data.progress.target === 3);
  const start = before.ok ? before.data.watcherStreak.current : 0;
  const a = await s.cheer('pg_f_1', 'mist', 'a');
  const b = await s.cheer('pg_f_2', 'sunshine', 'b');
  assert.ok(a.ok && a.data.countsForStreak && !a.data.streakDay && b.ok && !b.data.streakDay);
  const c = await s.cheer('pg_f_3', 'sprout', 'c');
  assert.ok(c.ok && c.data.streakDay && c.data.state.progress.done && c.data.state.watcherStreak.current === start + 1);
  const d = await s.cheer('pg_f_5', 'crisp', 'd');
  assert.ok(d.ok && !d.data.streakDay && !d.data.countsForStreak && d.data.state.watcherStreak.current === start + 1);
  const wall = await s.getGrower('u_divya');
  assert.ok(wall.ok && wall.data.wallOfCheers.sprout === 2 + 8 + 1);
});

test('polls: vote once, results after voting; predictions: one per plant, 3 a day', async () => {
  const s = svc();
  const v = await s.vote('p_festival', 'kolam');
  assert.ok(v.ok && v.data.myVote === 'kolam' && v.data.options[1]!.votes === 142);
  const twice = await s.vote('p_festival', 'harvest');
  assert.equal(!twice.ok && twice.error.code, 'already_voted');
  const first = (await s.getPredictions());
  // Sample: Karthik and Meena are followed; Karthik's earlier guess resolved right; Divya is not followed.
  assert.ok(first.ok && first.data.accuracy.made === 1 && first.data.accuracy.right === 1);
  assert.ok(first.ok && first.data.items.find((p) => p.growerId === 'u_divya')?.following === false);
  const pick = async (id: string, key: string) => {
    const day = await s.getPredictions();
    const p = (day.ok ? day.data.items : []).find((x) => x.id === id);
    return s.predict(id, p?.options[0]?.key ?? 'yes', key);
  };
  const notFollowed = await s.predict('pr_f_3', 'yes', 'n0');
  assert.equal(!notFollowed.ok && notFollowed.error.code, 'follow_first');
  for (const g of ['u_karthik', 'u_meena', 'u_divya', 'u_lakshmi']) await s.setFollow(g, true);
  const open = await s.getPredictions();
  assert.ok(open.ok && open.data.items.length >= 4 && open.data.used === 0 && open.data.cap === 3);
  for (const [i, id] of ['pr_f_1', 'pr_f_2', 'pr_f_3'].entries()) assert.ok((await pick(id, `k${i}`)).ok, id);
  const again = await pick('pr_f_1', 'k0');
  assert.ok(again.ok); // same key: the same answer back, not a second guess
  const fourth = await pick('pr_f_5', 'k4');
  assert.equal(!fourth.ok && fourth.error.code, 'daily_cap');
  const dup = await s.predict('pr_f_1', 'no', 'k5');
  assert.equal(!dup.ok && dup.error.code, 'one_per_plant');
  const after = await s.getPredictions();
  assert.ok(after.ok && after.data.used === 3);
});

test('follow: followers-only growers get a request; blocking hides them from the feed', async () => {
  const s = svc();
  const req = await s.setFollow('u_arjun', true);
  assert.ok(req.ok && req.data === 'requested');
  await s.block('u_karthik', true);
  const feed = await s.getFeed('today');
  assert.ok(feed.ok && !feed.data.some((f) => f.growerId === 'u_karthik'));
});

test('pause: 1 to 3 days, once per crop; deletion has a 7-day grace', async () => {
  const s = svc();
  assert.equal((await s.pause({ days: 4, start: 'tomorrow' }, 'p0')).ok, false);
  const p = await s.pause({ days: 2, start: 'tomorrow' }, 'p1');
  assert.ok(p.ok && p.data.days.join() === '2026-12-14,2026-12-15' && p.data.available === 'used');
  const again = await s.pause({ days: 1, start: 'tomorrow' }, 'p2');
  assert.equal(!again.ok && again.error.code, 'pause_used');
  const del = await s.requestData('delete');
  assert.ok(del.ok && del.data.dueOn === '2026-12-20');
  const cancel = await s.cancelDeletion(del.ok ? del.data.id : '');
  assert.ok(cancel.ok && cancel.data.status === 'cancelled');
});

test('scenarios: empty, error, offline and suspended reach every screen', async () => {
  const s = svc();
  s.options.scenario = 'empty';
  const g = await s.getGarden();
  assert.ok(g.ok && g.data.length === 0);
  s.options.scenario = 'suspended';
  const me = await s.getMe();
  assert.equal(!me.ok && me.error.kind, 'suspended');
  s.options.scenario = 'offline';
  const f = await s.getFeed('today');
  assert.equal(!f.ok && f.error.kind, 'offline');
});

test('first launch: a new account starts empty, picks start on Day 1, and a retried finish keeps them', async () => {
  const s = svc();
  const input = { locale: 'en' as const, dob: '1995-08-05', nickname: 'Suresh', reminderTime: '07:30', role: 'grower' as const, consents: { camera: true, location: true, notifications: false, storage: false } };
  assert.ok((await s.completeOnboarding(input)).ok);
  const empty = await s.getGarden();
  assert.ok(empty.ok && empty.data.length === 0);
  const a = await s.startPlant({ plantId: 'mustard', mode: 'today' }, 'onb:mustard');
  const b = await s.startPlant({ plantId: 'methi', mode: 'today' }, 'onb:methi');
  assert.ok(a.ok && b.ok && a.data.day === 1 && a.data.status === 'snap_today');
  const third = await s.startPlant({ plantId: 'radish', mode: 'today' }, 'onb:radish');
  assert.equal(!third.ok && third.error.code, 'slots_full'); // 2 slots at the start
  assert.ok((await s.completeOnboarding(input)).ok); // retry
  const again = await s.startPlant({ plantId: 'mustard', mode: 'today' }, 'onb:mustard');
  assert.ok(again.ok && a.ok && again.data.id === a.data.id);
  const g = await s.getGarden();
  assert.ok(g.ok && g.data.length === 2);
  const me = await s.getMe();
  assert.ok(me.ok && me.data.xp === 0 && me.data.streak.current === 0);
});

test('preview service: a call keeps the clock and scenario it started with, even if another call changes them', async () => {
  const evening = new Date('2026-12-15T16:00:00.000Z'); // 9:30 pm IST
  const morning = new Date('2026-12-15T03:30:00.000Z'); // 9:00 am IST
  const s = createMockService({ latencyMs: 20, now: () => morning });
  const first = s.getGarden(); // starts in the morning
  s.options.now = () => evening; // a second call switches the clock while the first one waits
  const second = s.getGarden();
  const [a, b] = await Promise.all([first, second]);
  assert.ok(a.ok && b.ok);
  assert.ok(!a.data.some((g) => g.status === 'at_risk'), 'the morning call never sees the evening clock');
  assert.ok(b.data.some((g) => g.status === 'at_risk'), 'the evening call does');
  s.options.scenario = 'normal';
  const c = s.getGarden();
  s.options.scenario = 'offline';
  const d = await c;
  assert.ok(d.ok, 'a call started online stays online');
});
