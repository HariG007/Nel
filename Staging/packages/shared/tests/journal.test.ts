import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampMonth, shiftMonth, snapCalendar, snapMonths, snapReel,
  BACKUP_LIMIT_BYTES, collageRows, emptyJournal, fingerprintDistance, isJournalFile, isReusedPicture, journalAdd, journalFileNames,
  journalFor, journalLatest, journalMark, journalMonths, journalRemoveGrow, journalUse, parseJournal, pickCollage, pictureFingerprint,
  swapCollage, type JournalEntry,
} from '../src/domain/journal.ts';
import {
  canShare, nextMilestone, shareState, streakMilestoneFor, WEEKLY_SHARES, type ShareInput,
} from '../src/domain/share.ts';
import { createMockService } from '../src/services/mock/mockService.ts';
import { addDays } from '../src/domain/time.ts';

// The streak journal and the feed share (founder, 29 Dec 2026): daily photos stay on the phone.

const entry = (growId: string, day: string, o: Partial<JournalEntry> = {}): JournalEntry => {
  const takenAt = `${day}T03:00:00.000Z`;
  const n = journalFileNames(growId, day as JournalEntry['day'], takenAt);
  return { id: `${growId}:${day}`, growId, plantId: 'mustard', day: day as JournalEntry['day'], growDay: 1, takenAt, file: n.file, thumb: n.thumb, bytes: 150_000, thumbBytes: 30_000, print: 'a1b2c3d4e5f60718', counted: true, ...o };
};

test('file names can never leave the journal folder', () => {
  const n = journalFileNames('g_../../etc', '2026-12-29', '2026-12-29T03:00:00.000Z');
  assert.ok(isJournalFile(n.file) && isJournalFile(n.thumb));
  assert.ok(!n.file.includes('/') && !n.file.includes('..'));
  for (const bad of ['../x.jpg', 'a/b.jpg', 'x.png', '.jpg', 'X.JPG', 'a b.jpg', '', `${'a'.repeat(81)}.jpg`]) assert.equal(isJournalFile(bad), false, bad);
});

test('a broken or tampered index reads as a clean journal, never a crash', () => {
  assert.deepEqual(parseJournal(null), emptyJournal());
  assert.deepEqual(parseJournal('{not json'), emptyJournal());
  assert.deepEqual(parseJournal('{"entries": 5}'), emptyJournal());
  const good = entry('g1', '2026-12-28');
  const raw = JSON.stringify({ v: 1, entries: [good, { ...good, id: 'x', file: '../../secret.jpg' }, { ...good, id: 'y', day: 'soon' }, null, 7, { ...good, takenAt: '2026-12-28T09:00:00.000Z' }] });
  const j = parseJournal(raw);
  assert.equal(j.entries.length, 1);
  assert.equal(j.entries[0]!.takenAt, '2026-12-28T09:00:00.000Z');
});

test('one photo a plant a day: a retake replaces it and its files are returned for deleting', () => {
  let j = journalAdd(emptyJournal(), entry('g1', '2026-12-27')).index;
  j = journalAdd(j, entry('g1', '2026-12-28')).index;
  const first = j.entries.find((x) => x.day === '2026-12-28')!;
  const r = journalAdd(j, entry('g1', '2026-12-28', { takenAt: '2026-12-28T05:00:00.000Z', file: 'g1_20261228_9.jpg', thumb: 'g1_20261228_9_t.jpg' }));
  assert.equal(r.index.entries.length, 2);
  assert.deepEqual(r.drop, [first.file, first.thumb]);
  assert.equal(r.index.entries[0]!.day, '2026-12-28'); // newest first
  assert.deepEqual(journalFor(r.index, 'g1').map((x) => x.day), ['2026-12-27', '2026-12-28']);
  assert.equal(journalLatest(r.index, 'g1', '2026-12-28')!.day, '2026-12-27');
  assert.equal(journalAdd(j, { ...entry('g1', '2026-12-29'), file: '../x.jpg' }).index, j); // a bad row changes nothing
  const marked = journalMark(r.index, 'g1:2026-12-27', false);
  assert.equal(marked.entries.find((x) => x.id === 'g1:2026-12-27')!.counted, false);
  const gone = journalRemoveGrow(r.index, 'g1');
  assert.equal(gone.index.entries.length, 0);
  assert.equal(gone.drop.length, 4);
});

test('use and backup: thumbnails and the index are backed up; a warning well before 25 MB', () => {
  let j = emptyJournal();
  for (let i = 0; i < 10; i++) j = journalAdd(j, entry('g1', addDays('2026-12-01', i))).index;
  const u = journalUse(j);
  assert.equal(u.photos, 10);
  assert.equal(u.bytes, 10 * 180_000);
  assert.equal(u.backup, 'ok');
  const big = { ...j, entries: j.entries.map((x) => ({ ...x, thumbBytes: BACKUP_LIMIT_BYTES / 9 })) };
  assert.equal(journalUse(big).backup, 'full');
  assert.deepEqual(journalMonths(j.entries).map((m) => m.month), ['2026-12']);
});

test('collage: first and latest kept, the rest spread, turned-down snaps left out; swaps keep day order', () => {
  const days = Array.from({ length: 20 }, (_, i) => entry('g1', addDays('2026-12-01', i), { counted: i === 5 ? false : true }));
  const p = pickCollage(days, 7);
  assert.equal(p.length, 7);
  assert.equal(p[0]!.day, '2026-12-01');
  assert.equal(p[6]!.day, '2026-12-20');
  assert.ok(!p.some((x) => x.day === '2026-12-06'));
  assert.deepEqual(p.map((x) => x.day), [...p.map((x) => x.day)].sort());
  assert.equal(pickCollage(days.slice(0, 3), 7).length, 3);
  assert.deepEqual(pickCollage([], 7), []);
  const swapped = swapCollage(p, 1, days[19]!);
  assert.deepEqual(swapped, p); // already picked: no repeat
  const s2 = swapCollage(p, 6, days[2]!);
  assert.deepEqual(s2.map((x) => x.day), [...s2.map((x) => x.day)].sort());
  assert.deepEqual(collageRows(7), [3, 4]);
  assert.deepEqual(collageRows(0), [1]);
});

test('picture fingerprint: the same image matches, a different one does not', () => {
  const img = (f: (x: number, y: number) => number, w = 36, h = 32) => {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y); const i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255; }
    return { width: w, height: h, data };
  };
  const a = pictureFingerprint(img((x, y) => (x * 7 + y * 3) % 256))!;
  const b = pictureFingerprint(img((x, y) => 255 - ((x * 11 + y * 5) % 256)))!;
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.equal(fingerprintDistance(a, a), 0);
  assert.ok(fingerprintDistance(a, b) > 8);
  assert.equal(fingerprintDistance(a, null), 64);
  assert.equal(fingerprintDistance('zz', a), 64);
  assert.equal(pictureFingerprint({ width: 1, height: 1, data: [0, 0, 0, 0] }), null);
  assert.ok(isReusedPicture(a, [b, a]));
  assert.ok(!isReusedPicture(a, [b]));
  assert.ok(!isReusedPicture(null, [null]));
});

test('milestones at 7, 14, 30, 50 and 100 days; one weekly share; milestones wait 3 days', () => {
  assert.equal(streakMilestoneFor('g1', 6, '2026-12-29'), null);
  assert.equal(streakMilestoneFor('g1', 7, '2026-12-29')!.id, 'g1:streak:7');
  assert.equal(nextMilestone(7), 14);
  assert.equal(nextMilestone(100), null);
  const m = streakMilestoneFor('g1', 14, '2026-12-26')!;
  // Tuesday 29 Dec 2026: the week started Monday 28.
  const s = shareState({ today: '2026-12-29', weeklyUsedOn: ['2026-12-27'], reached: [m], posted: [] });
  assert.equal(s.weeklyLeft, WEEKLY_SHARES);
  assert.equal(s.milestones.length, 1);
  const used = shareState({ today: '2026-12-29', weeklyUsedOn: ['2026-12-28'], reached: [m], posted: [m.id] });
  assert.equal(used.weeklyLeft, 0);
  assert.equal(used.nextWeeklyOn, '2027-01-04');
  assert.equal(used.milestones.length, 0);
  assert.equal(shareState({ today: '2026-12-30', weeklyUsedOn: [], reached: [m], posted: [] }).milestones.length, 0); // 4 days on
});

test('a post holds 1 to 7 small photos from different days, under 200 KB, for my own plant', () => {
  const s = shareState({ today: '2026-12-29', weeklyUsedOn: [], reached: [streakMilestoneFor('g1', 7, '2026-12-29')!], posted: [] });
  const ph = (n: number, bytes = 20_000) => Array.from({ length: n }, (_, i) => ({ day: addDays('2026-12-01', i), bytes, width: 480, height: 360 }));
  const base: ShareInput = { growId: 'g1', kind: 'weekly', photos: ph(4), caption: '' };
  assert.deepEqual(canShare(base, s, ['g1']), { ok: true });
  assert.deepEqual(canShare({ ...base, kind: 'milestone', milestoneId: 'g1:streak:7' }, s, ['g1']), { ok: true });
  const no = (i: ShareInput, mine = ['g1']) => { const r = canShare(i, s, mine); return r.ok ? 'ok' : r.reason; };
  assert.equal(no(base, ['g2']), 'not_yours');
  assert.equal(no({ ...base, photos: [] }), 'bad_collage');
  assert.equal(no({ ...base, photos: ph(8) }), 'bad_collage');
  assert.equal(no({ ...base, photos: [...ph(2), ph(1)[0]!] }), 'bad_collage'); // the same day twice
  assert.equal(no({ ...base, photos: ph(2).map((p) => ({ ...p, width: 2000 })) }), 'bad_collage');
  assert.equal(no({ ...base, photos: ph(2, 70_000) }), 'too_big');
  assert.equal(no({ ...base, photos: ph(7, 58_000) }), 'too_big');
  assert.equal(no({ ...base, caption: 'x'.repeat(201) }), 'caption');
  assert.equal(no({ ...base, caption: 'x'.repeat(200) }), 'ok');
  assert.equal(no({ ...base, caption: 'a\nb\nc\nd\ne\nf' }), 'ok'); // lines past 4 fold into spaces
  assert.equal(no({ ...base, caption: 'see nel dot app' }), 'caption_link');
  assert.equal(no({ ...base, caption: 'call +91 98450 12345' }), 'caption_contact');
  assert.equal(no({ ...base, caption: '<b>hi</b>' }), 'caption_markup');
  assert.equal(no({ ...base, kind: 'milestone', milestoneId: 'g1:streak:30' }), 'milestone_gone');
  assert.equal(no(base, ['g1']), 'ok');
  assert.equal(canShare(base, { ...s, weeklyLeft: 0 }, ['g1']).ok, false);
});

test('service: post this week\'s share once (a retry posts once), then the next waits for Monday', async () => {
  const svc = createMockService({ latencyMs: 0, now: () => new Date('2026-12-29T05:00:00.000Z') });
  const st = await svc.getShareState();
  assert.ok(st.ok);
  assert.equal(st.data.weeklyLeft, 1);
  const g = (await svc.getGarden());
  assert.ok(g.ok);
  const growId = g.data[0]!.id;
  const input: ShareInput = { growId, kind: 'weekly', photos: [{ day: '2026-12-27', bytes: 20_000, width: 480, height: 480 }, { day: '2026-12-28', bytes: 22_000, width: 480, height: 480 }], caption: 'Look at it go' };
  const a = await svc.shareToFeed(input, ['file:///a.jpg', 'file:///b.jpg'], 'k1');
  const b = await svc.shareToFeed(input, ['file:///a.jpg', 'file:///b.jpg'], 'k1');
  assert.ok(a.ok && b.ok && a.data.id === b.data.id);
  assert.equal(a.data.kind, 'weekly');
  assert.deepEqual(a.data.photos, ['file:///a.jpg', 'file:///b.jpg']);
  const c = await svc.shareToFeed(input, ['file:///a.jpg', 'file:///b.jpg'], 'k2');
  assert.ok(!c.ok && c.error.message.includes('Monday'));
  const feed = await svc.getFeed('today');
  assert.ok(feed.ok && feed.data[0]!.id === a.data.id);
  assert.ok(feed.ok && feed.data.some((x) => x.kind === 'status' && x.photos.length === 0));
  const after = await svc.getShareState();
  assert.ok(after.ok && after.data.weeklyLeft === 0 && after.data.nextWeeklyOn === '2027-01-04');
});

test('service: the very same picture on a later day goes to review; turned off for the web preview only', async () => {
  const run = async (reuseCheck: boolean) => {
    let now = new Date('2026-12-29T04:00:00.000Z');
    const s = createMockService({ latencyMs: 0, now: () => now, reuseCheck });
    const g = await s.getGarden();
    assert.ok(g.ok);
    const id = g.data.find((x) => x.status !== 'done_today')?.id ?? g.data[0]!.id;
    const snap = async (key: string) => {
      const cap = await s.getCaptureContext();
      assert.ok(cap.ok);
      if (!cap.ok) throw new Error('no session');
      return s.checkIn(id, { session: cap.data.session, capturedAt: now.toISOString(), offline: false, lightOk: true, sharpOk: true, plantFound: true, motionOk: true, clipOk: true, glare: false, anchorScore: 0.9, locationPass: 'pass', print: '0f0f0f0f0f0f0f0f' }, key);
    };
    const first = await snap('a');
    assert.ok(first.ok);
    now = new Date('2026-12-30T04:00:00.000Z');
    return snap('b');
  };
  const on = await run(true);
  assert.ok(on.ok && on.data.kind === 'review', JSON.stringify(on));
  const off = await run(false);
  assert.ok(off.ok && off.data.kind !== 'review', JSON.stringify(off));
});

test('My snaps calendar: Monday-first weeks, days carry their snaps, today and the future marked', () => {
  const e = (growId: string, day: string, n: number) => entry(growId, day, { growDay: n });
  const list = [e('g_1', '2027-01-01', 6), e('g_2', '2027-01-01', 3), e('g_1', '2026-12-31', 5), e('g_1', '2026-12-29', 3)];
  const jan = snapCalendar(list, '2027-01', '2027-01-01');
  // 1 Jan 2027 is a Friday: four empty slots first (Mon to Thu).
  assert.deepEqual(jan[0]!.slice(0, 4), [null, null, null, null]);
  assert.equal(jan[0]![4]!.date, 1);
  assert.equal(jan[0]![4]!.entries.length, 2);
  assert.equal(jan[0]![4]!.today, true);
  assert.equal(jan[0]![5]!.future, true);
  assert.ok(jan.every((w) => w.length === 7));
  assert.equal(jan.flat().filter(Boolean).length, 31);
  const only = snapCalendar(list, '2027-01', '2027-01-01', 'g_2');
  assert.equal(only[0]![4]!.entries.length, 1);
  const dec = snapCalendar(list, '2026-12', '2027-01-01');
  assert.equal(dec.flat().filter((d) => d && d.entries.length).length, 2);
  assert.ok(dec.flat().every((d) => !d || !d.future));
  assert.deepEqual(snapCalendar(list, 'garbage', '2027-01-01'), []);
  // February in a leap year and not.
  assert.equal(snapCalendar([], '2028-02', '2028-03-01').flat().filter(Boolean).length, 29);
  assert.equal(snapCalendar([], '2027-02', '2027-03-01').flat().filter(Boolean).length, 28);
});

test('My snaps months: from the oldest snap to this month, clamped, shifted across years', () => {
  const list = [entry('g_1', '2026-11-20'), entry('g_1', '2027-01-01')];
  assert.deepEqual(snapMonths(list, '2027-01-01'), { first: '2026-11', last: '2027-01' });
  assert.deepEqual(snapMonths([], '2027-01-01'), { first: '2027-01', last: '2027-01' });
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2027-01', -13), '2025-12');
  assert.equal(shiftMonth('nope', 1), 'nope');
  const r = { first: '2026-11', last: '2027-01' };
  assert.equal(clampMonth('2027-05', r), '2027-01');
  assert.equal(clampMonth('2025-05', r), '2026-11');
  assert.equal(clampMonth('junk', r), '2027-01');
});

test('My snaps reel: oldest first, one plant or all', () => {
  const list = [entry('g_2', '2027-01-01'), entry('g_1', '2027-01-01'), entry('g_1', '2026-12-31')];
  assert.deepEqual(snapReel(list).map((x) => `${x.growId}:${x.day}`), ['g_1:2026-12-31', 'g_1:2027-01-01', 'g_2:2027-01-01']);
  assert.deepEqual(snapReel(list, 'g_2').map((x) => x.growId), ['g_2']);
});
