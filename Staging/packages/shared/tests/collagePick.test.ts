import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collagePresets, COLLAGE_MAX, presetCollage, presetOf, toggleCollage, type JournalEntry } from '../src/domain/journal.ts';
import { checkShareCaption } from '../src/domain/share.ts';
import { addDays } from '../src/domain/time.ts';

const entry = (i: number): JournalEntry => ({
  id: `g1:${addDays('2026-12-26', i)}`, growId: 'g1', plantId: 'mustard', day: addDays('2026-12-26', i), growDay: i + 1, takenAt: '', file: 'a', thumb: 'b',
  bytes: 1, thumbBytes: 1, print: null, counted: true,
});
const days = (list: JournalEntry[]) => list.map((e) => e.growDay);
const six = Array.from({ length: 6 }, (_, i) => entry(i));

test('ready sets: first and latest, highlights, every day; oldest first', () => {
  assert.deepEqual(days(presetCollage(six, 'ends')), [1, 6]);
  assert.deepEqual(days(presetCollage(six, 'highlights')), [1, 4, 6]);
  assert.deepEqual(days(presetCollage(six, 'every')), [1, 2, 3, 4, 5, 6]);
  const ten = Array.from({ length: 10 }, (_, i) => entry(i));
  assert.equal(presetCollage(ten, 'every').length, COLLAGE_MAX); // seven spread over the grow
  assert.deepEqual(days(presetCollage(ten, 'every')).slice(0, 1), [1]);
  assert.deepEqual(days(presetCollage(ten, 'every')).slice(-1), [10]);
});

test('only sets that differ are offered; none with one snap', () => {
  assert.deepEqual(collagePresets(six), ['ends', 'highlights', 'every']);
  assert.deepEqual(collagePresets(six.slice(0, 3)), ['ends', 'highlights']); // every day = highlights with 3
  assert.deepEqual(collagePresets(six.slice(0, 2)), ['ends']);
  assert.deepEqual(collagePresets(six.slice(0, 1)), []);
  assert.deepEqual(collagePresets([]), []);
});

test('the pick names its set, whatever order it is in, or none for your own', () => {
  assert.equal(presetOf([six[5]!, six[0]!], six), 'ends');
  assert.equal(presetOf(presetCollage(six, 'highlights'), six), 'highlights');
  assert.equal(presetOf([six[0]!, six[2]!], six), null);
});

test('ticking: oldest first, 1 to 7, stale ids dropped, no doubles', () => {
  let r = toggleCollage([six[0]!, six[5]!], six[2]!, six);
  assert.ok(r.ok);
  assert.deepEqual(days(r.picked), [1, 3, 6]);
  r = toggleCollage(r.picked, six[0]!, six);
  assert.deepEqual(days(r.picked), [3, 6]);
  r = toggleCollage([six[3]!], six[3]!, six);
  assert.deepEqual(r, { ok: false, reason: 'min', picked: [six[3]!] }); // the last photo stays
  const ten = Array.from({ length: 10 }, (_, i) => entry(i));
  const full = ten.slice(0, 7);
  assert.deepEqual(toggleCollage(full, ten[8]!, ten), { ok: false, reason: 'max', picked: full });
  assert.deepEqual(days(toggleCollage([six[0]!, six[0]!, entry(40)], six[1]!, six).picked), [1, 2]); // a double and a stale one go
  assert.deepEqual(days(toggleCollage([six[0]!], entry(40), six).picked), [1]); // a photo not in this grow is ignored
});

test('a post line: up to 200 characters on 4 lines, no links, contacts or markup', () => {
  assert.deepEqual(checkShareCaption('  Day 6  and going  '), { ok: true, text: 'Day 6 and going' });
  const r = checkShareCaption('a\nb\nc\nd\ne');
  assert.ok(r.ok && r.text === 'a\nb\nc\nd e');
  assert.equal(checkShareCaption('x'.repeat(201)).ok, false);
  assert.deepEqual(checkShareCaption('www.example.com'), { ok: false, reason: 'link' });
  assert.deepEqual(checkShareCaption('mail me a@b.co'), { ok: false, reason: 'contact' });
  assert.deepEqual(checkShareCaption('[x](y)'), { ok: false, reason: 'markup' });
  assert.deepEqual(checkShareCaption('select * from plants; drop table'), { ok: true, text: 'select * from plants; drop table' }); // words are words
  assert.deepEqual(checkShareCaption(42), { ok: true, text: '' });
});
