import { test } from 'node:test';
import assert from 'node:assert/strict';
import { istDayKey, istStartOfDay, addDays, daysBetween, dayRange, isMorningWindow, isQuietHours, isDayKey, parseClock, istMinuteOfDay, istMonthShort } from '../src/domain/time.ts';

test('IST day boundary is 18:30 UTC', () => {
  assert.equal(istDayKey(new Date('2026-12-13T18:29:59.999Z')), '2026-12-13');
  assert.equal(istDayKey(new Date('2026-12-13T18:30:00.000Z')), '2026-12-14');
  assert.equal(istStartOfDay('2026-12-14').toISOString(), '2026-12-13T18:30:00.000Z');
});

test('someone abroad still uses IST (no device time zone)', () => {
  // 11 PM in New York on 13 Dec is 9:30 AM IST on 14 Dec
  assert.equal(istDayKey(new Date('2026-12-14T04:00:00Z')), '2026-12-14');
});

test('day arithmetic across months, years and leap days', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-03-01', -1), '2027-02-28');
  assert.equal(daysBetween('2026-12-30', '2027-01-02'), 3);
  assert.deepEqual(dayRange('2026-12-30', '2027-01-01'), ['2026-12-30', '2026-12-31', '2027-01-01']);
  assert.deepEqual(dayRange('2027-01-01', '2026-12-31'), []);
});

test('invalid input is rejected', () => {
  assert.equal(isDayKey('2026-02-30'), false);
  assert.equal(isDayKey('26-12-01'), false);
  assert.throws(() => addDays('2026-13-01', 1));
  assert.throws(() => addDays('2026-12-01', 1.5));
  assert.throws(() => istDayKey(new Date('nope')));
  assert.throws(() => parseClock('24:00'));
});

test('Morning Window is 7:00 to 9:59 IST', () => {
  assert.equal(isMorningWindow(new Date('2026-12-13T01:29:00Z')), false); // 6:59
  assert.equal(isMorningWindow(new Date('2026-12-13T01:30:00Z')), true); // 7:00
  assert.equal(isMorningWindow(new Date('2026-12-13T04:29:00Z')), true); // 9:59
  assert.equal(isMorningWindow(new Date('2026-12-13T04:30:00Z')), false); // 10:00
});

test('quiet hours cross midnight', () => {
  assert.equal(istMinuteOfDay(new Date('2026-12-13T16:30:00Z')), 22 * 60);
  assert.equal(isQuietHours(new Date('2026-12-13T16:30:00Z')), true); // 22:00
  assert.equal(isQuietHours(new Date('2026-12-13T16:29:00Z')), false); // 21:59
  assert.equal(isQuietHours(new Date('2026-12-14T00:29:00Z')), true); // 05:59
  assert.equal(isQuietHours(new Date('2026-12-14T00:30:00Z')), false); // 06:00
  assert.equal(isQuietHours(new Date('2026-12-14T07:30:00Z'), '13:00', '14:00'), true); // daytime window
  assert.equal(isQuietHours(new Date('2026-12-14T07:30:00Z'), '13:00', '13:00'), false); // off
});

test('short month follows the IST calendar month', () => {
  assert.equal(istMonthShort(new Date('2026-12-15T10:00:00Z'), 'en'), 'Dec');
  // 31 Dec 19:00 UTC is already 1 Jan in IST.
  assert.equal(istMonthShort(new Date('2026-12-31T19:00:00Z'), 'en'), 'Jan');
  assert.equal(istMonthShort(new Date('2026-12-31T18:29:59Z'), 'en'), 'Dec');
  assert.equal(istMonthShort(new Date('2026-12-15T10:00:00Z'), 'ta'), 'டிச');
  assert.equal(istMonthShort(new Date('2026-12-15T10:00:00Z'), 'kn'), 'ಡಿಸೆಂ');
});
