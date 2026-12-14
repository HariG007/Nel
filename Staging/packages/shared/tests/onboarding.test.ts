import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ageOn, canGrow, checkAge, checkNickname, checkReminderTime, cityForPincode, isOtpCode, isPincode, maskPhone, midCycleDay,
  normalizeIndianMobile,
} from '../src/domain/onboarding.ts';

test('Indian mobile numbers normalise to +91, anything else is refused', () => {
  assert.equal(normalizeIndianMobile('98450 12210'), '+919845012210');
  assert.equal(normalizeIndianMobile('+91-98450-12210'), '+919845012210');
  assert.equal(normalizeIndianMobile('919845012210'), '+919845012210');
  assert.equal(normalizeIndianMobile('09845012210'), '+919845012210');
  assert.equal(normalizeIndianMobile('5845012210'), null); // landline-style start
  assert.equal(normalizeIndianMobile('98450'), null);
  assert.equal(normalizeIndianMobile('abcdefghij'), null);
  assert.equal(maskPhone('+919845012210'), '+91 98••• ••210');
});

test('OTP codes are exactly 6 digits', () => {
  assert.equal(isOtpCode('123456'), true);
  assert.equal(isOtpCode('12345'), false);
  assert.equal(isOtpCode('12345a'), false);
});

test('18+ age gate on IST days, including leap-day birthdays', () => {
  assert.equal(ageOn('2008-12-13', '2026-12-13'), 18);
  assert.deepEqual(checkAge('2008-12-13', '2026-12-13'), { ok: true });
  assert.deepEqual(checkAge('2008-12-14', '2026-12-13'), { ok: false, reason: 'under_18' });
  assert.deepEqual(checkAge('2008-02-29', '2026-02-28'), { ok: false, reason: 'under_18' });
  assert.deepEqual(checkAge('2008-02-29', '2026-03-01'), { ok: true });
  assert.deepEqual(checkAge('2027-01-01', '2026-12-13'), { ok: false, reason: 'future' });
  assert.deepEqual(checkAge('2001-02-30', '2026-12-13'), { ok: false, reason: 'invalid' });
  assert.deepEqual(checkAge('13-12-2001', '2026-12-13'), { ok: false, reason: 'invalid' });
});

test('pincodes map to a city hub label only', () => {
  assert.equal(isPincode('560034'), true);
  assert.equal(isPincode('060034'), false);
  assert.deepEqual(cityForPincode('560034'), { city: 'Bengaluru', state: 'Karnataka' });
  assert.deepEqual(cityForPincode('600042'), { city: 'Chennai', state: 'Tamil Nadu' });
  assert.deepEqual(cityForPincode('641004'), { city: 'Coimbatore', state: 'Tamil Nadu' });
  assert.deepEqual(cityForPincode('110001'), { city: 'Other', state: 'Other' });
  assert.equal(cityForPincode('5600'), null);
});

test('nicknames: 3 to 20 characters, any script, never a phone number', () => {
  assert.deepEqual(checkNickname('  Suresh  K '), { ok: true, value: 'Suresh K' });
  assert.deepEqual(checkNickname('சுரேஷ்'), { ok: true, value: 'சுரேஷ்' });
  assert.deepEqual(checkNickname('ಸುರೇಶ್'), { ok: true, value: 'ಸುರೇಶ್' });
  assert.deepEqual(checkNickname('ab'), { ok: false, reason: 'too_short' });
  assert.deepEqual(checkNickname('a'.repeat(21)), { ok: false, reason: 'too_long' });
  assert.deepEqual(checkNickname('call 9845012210'), { ok: false, reason: 'looks_like_phone' });
  assert.deepEqual(checkNickname('<script>'), { ok: false, reason: 'characters' });
});

test('camera consent is needed only to grow', () => {
  assert.equal(canGrow({ camera: true }), true);
  assert.equal(canGrow({ camera: false, location: true }), false);
});

test('mid-cycle joins start at the right Day N and never past the cycle', () => {
  assert.equal(midCycleDay(10, { daysAgo: 0 }), 1);
  assert.equal(midCycleDay(10, { daysAgo: 4 }), 5);
  assert.equal(midCycleDay(10, { daysAgo: 40 }), 10);
  assert.equal(midCycleDay(10, { stage: 'sprout' }), 2);
  assert.equal(midCycleDay(28, { stage: 'lush' }), 20);
});

test('reminder time stays outside quiet hours', () => {
  assert.deepEqual(checkReminderTime('07:30'), { ok: true });
  assert.deepEqual(checkReminderTime('21:59'), { ok: true });
  assert.deepEqual(checkReminderTime('22:00'), { ok: false, reason: 'quiet_hours' });
  assert.deepEqual(checkReminderTime('05:59'), { ok: false, reason: 'quiet_hours' });
  assert.deepEqual(checkReminderTime('7:30'), { ok: false, reason: 'invalid' });
});

test('date of birth typing mask and conversion', async () => {
  const { maskDob, dobToDayKey } = await import('../src/domain/onboarding.ts');
  assert.equal(maskDob('0'), '0');
  assert.equal(maskDob('050'), '05 / 0');
  assert.equal(maskDob('05081995'), '05 / 08 / 1995');
  assert.equal(maskDob('05/08/19951234'), '05 / 08 / 1995');
  assert.equal(dobToDayKey('05 / 08 / 1995'), '1995-08-05');
  assert.equal(dobToDayKey('05 / 08 / 19'), null);
});

test('quiet hours cross midnight and gate the reminder time', async () => {
  const { inQuietHours, checkReminderTime, inMorningWindow, formatClock } = await import('../src/domain/onboarding.ts');
  assert.equal(inQuietHours('23:00'), true);
  assert.equal(inQuietHours('05:59'), true);
  assert.equal(inQuietHours('06:00'), false);
  assert.equal(inQuietHours('21:59'), false);
  const late = { start: '21:00', end: '07:00' };
  assert.deepEqual(checkReminderTime('06:30', late), { ok: false, reason: 'quiet_hours' });
  assert.deepEqual(checkReminderTime('07:00', late), { ok: true });
  assert.deepEqual(checkReminderTime('13:00', { start: '12:00', end: '14:00' }), { ok: false, reason: 'quiet_hours' });
  assert.deepEqual(checkReminderTime('07:30', { start: '25:00', end: '06:00' }), { ok: false, reason: 'invalid' });
  assert.equal(inMorningWindow('07:00'), true);
  assert.equal(inMorningWindow('09:59'), true);
  assert.equal(inMorningWindow('10:00'), false);
  assert.equal(formatClock('07:30'), '7:30 am');
  assert.equal(formatClock('12:00'), '12:00 pm');
  assert.equal(formatClock('00:15'), '12:15 am');
  assert.equal(formatClock('18:00'), '6:00 pm');
});
