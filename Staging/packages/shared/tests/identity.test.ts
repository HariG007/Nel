import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultMascot, isMascot, MASCOT_GROUPS, mascotGroup, isVerified, verifiedCount, maskContact, maskEmail, MASCOTS, nextToVerify, normalizeContact, normalizeEmail, VERIFY } from '../src/domain/identity.ts';

test('mascots: a stable default for each account, spread over the three', () => {
  assert.equal(defaultMascot('u_me'), defaultMascot('u_me'));
  const seen = new Set(Array.from({ length: 60 }, (_, i) => defaultMascot(`u_${i}`)));
  // Defaults are animals only: the app never guesses a gender.
  assert.deepEqual([...seen].sort(), [...MASCOT_GROUPS.animals].sort());
  for (const m of MASCOTS) assert.ok(isMascot(m));
  assert.equal(MASCOTS.length, 9);
  assert.equal(mascotGroup('woman-scarf'), 'women');
  assert.equal(mascotGroup('man-cap'), 'men');
  assert.equal(mascotGroup('frog'), 'animals');
  assert.ok(!isMascot('kamran'));
  assert.ok(!isMascot(undefined));
});

test('the green tick needs both the phone and the email confirmed', () => {
  const base = { phone: '+919876543210', phoneVerified: true, email: 'hari@gmail.com', emailVerified: true };
  assert.ok(isVerified(base));
  assert.equal(nextToVerify(base), null);
  assert.ok(!isVerified({ ...base, emailVerified: false }));
  assert.equal(nextToVerify({ ...base, emailVerified: false }), 'email');
  assert.equal(nextToVerify({ ...base, email: null, emailVerified: false }), 'email');
  assert.equal(nextToVerify({ ...base, phoneVerified: false }), 'phone');
  // A flag without the value never counts (a bad record cannot show a tick).
  assert.ok(!isVerified({ ...base, email: null }));
  assert.equal(nextToVerify({ phone: null, phoneVerified: false, email: null, emailVerified: false }), 'phone');
});

test('emails: trimmed, lower case, sensible shape only', () => {
  assert.equal(normalizeEmail('  Hari.G+nel@Gmail.COM '), 'hari.g+nel@gmail.com');
  for (const bad of ['', 'hari', 'hari@', '@gmail.com', 'hari@gmail', 'ha ri@gmail.com', 'hari@@gmail.com', 'hari..g@gmail.com', 'hari@gmail..com', `${'a'.repeat(65)}@gmail.com`]) {
    assert.equal(normalizeEmail(bad), null, bad);
  }
  assert.equal(normalizeContact('email', 'A@b.in'), 'a@b.in');
  assert.equal(normalizeContact('phone', '98765 43210'), '+919876543210');
  assert.equal(normalizeContact('phone', '12345'), null);
});

test('contacts are masked for their owner', () => {
  assert.equal(maskEmail('hariguru@gmail.com'), 'h•••••u@gmail.com');
  assert.equal(maskEmail('ab@x.in'), 'a•@x.in');
  assert.equal(maskEmail('abc@x.in'), 'a•c@x.in');
  assert.equal(maskContact('phone', '+919876543210'), '+91 98••• ••210');
  assert.ok(!maskEmail('hariguru@gmail.com').includes('arigur'));
  assert.equal(VERIFY.length, 6);
  assert.equal(VERIFY.perDay, 5);
});

test('service: mascot and contact codes follow the rules', async () => {
  const { createMockService } = await import('../src/services/mock/mockService.ts');
  let now = new Date('2026-12-24T06:00:00Z');
  const s = createMockService({ latencyMs: 0, now: () => now });
  const me0 = await s.getMe();
  assert.ok(me0.ok && me0.data.mascot === 'frog' && !isVerified(me0.data.contact));
  assert.equal(me0.ok && nextToVerify(me0.data.contact), 'email');

  const m = await s.setMascot('bunny');
  assert.ok(m.ok && m.data.mascot === 'bunny');
  assert.ok(!(await s.setMascot('kamran' as never)).ok);

  assert.equal((await s.requestContactCode('email', 'not-an-email')).ok, false);
  const taken = await s.requestContactCode('email', 'taken@nel.in');
  assert.ok(!taken.ok && taken.error.code === 'contact_taken');
  const r = await s.requestContactCode('email', ' Hari.G@Gmail.com ');
  assert.ok(r.ok && r.data.masked === 'h••••g@gmail.com' && r.data.kind === 'email');
  // A second code inside 30 s waits.
  const again = await s.requestContactCode('email', 'hari.g@gmail.com');
  assert.ok(!again.ok && again.error.code === 'resend_wait');
  if (!r.ok) return;
  const wrong = await s.confirmContactCode(r.data.requestId, '111111');
  assert.ok(!wrong.ok && wrong.error.code === 'otp_wrong');
  assert.ok(!(await s.confirmContactCode(r.data.requestId, '12ab')).ok);
  const ok = await s.confirmContactCode(r.data.requestId, '123456');
  assert.ok(ok.ok && ok.data.contact.email === 'hari.g@gmail.com' && isVerified(ok.data.contact));
  // A used code cannot be used twice.
  assert.ok(!(await s.confirmContactCode(r.data.requestId, '123456')).ok);
  const dup = await s.requestContactCode('email', 'hari.g@gmail.com');
  assert.ok(!dup.ok && dup.error.code === 'already_verified');

  // Expiry after 5 minutes, lock after 5 wrong tries, and at most 5 codes a day.
  now = new Date(now.getTime() + 31_000);
  const p = await s.requestContactCode('phone', '98450 12345');
  assert.ok(p.ok);
  if (!p.ok) return;
  now = new Date(now.getTime() + VERIFY.expirySec * 1000 + 1000);
  const late = await s.confirmContactCode(p.data.requestId, '123456');
  assert.ok(!late.ok && late.error.code === 'otp_expired');
  for (let i = 0; i < 3; i++) { now = new Date(now.getTime() + 31_000); assert.ok((await s.requestContactCode('phone', '98450 12345')).ok, `code ${i + 3}`); }
  now = new Date(now.getTime() + 31_000);
  const cap = await s.requestContactCode('phone', '98450 12345');
  assert.ok(!cap.ok && cap.error.code === 'code_daily_cap');
});

test('public profiles carry the tick and the mascot, never contact details', async () => {
  const { sampleGrowers } = await import('../src/services/mock/data.ts');
  for (const g of sampleGrowers) {
    assert.ok(isMascot(g.mascot));
    assert.equal(typeof g.verified, 'boolean');
    assert.ok(!('contact' in g) && !('phone' in g) && !('email' in g));
  }
  assert.ok(sampleGrowers.some((g) => g.verified) && sampleGrowers.some((g) => !g.verified));
});

test('a missing contact record never shows a tick', () => {
  assert.ok(!isVerified(undefined) && !isVerified(null));
  assert.equal(nextToVerify(undefined), 'phone');
  assert.equal(verifiedCount(undefined), 0);
  assert.equal(verifiedCount({ phone: '+919876543210', phoneVerified: true, email: null, emailVerified: true }), 1);
  assert.equal(verifiedCount({ phone: '+919876543210', phoneVerified: true, email: 'a@b.in', emailVerified: true }), 2);
});

test('Edit profile: a valid nickname and a pilot city are saved; anything else is refused and nothing changes', async () => {
  const { createMockService } = await import('../src/services/mock/mockService.ts');
  const s = createMockService({ latencyMs: 0 });
  const ok = await s.updateProfile({ nickname: '  Suresh   K ', city: 'Chennai' });
  assert.ok(ok.ok);
  if (!ok.ok) return;
  assert.equal(ok.data.nickname, 'Suresh K');
  assert.equal(ok.data.city, 'Chennai');
  const badName = await s.updateProfile({ nickname: '98765 43210', city: 'Madurai' });
  assert.ok(!badName.ok);
  const badCity = await s.updateProfile({ city: 'Koramangala 4th Block' });
  assert.ok(!badCity.ok, 'only a hub city, never a finer place');
  const me = await s.getMe();
  assert.ok(me.ok && me.data.nickname === 'Suresh K' && me.data.city === 'Chennai', 'a refused edit changes nothing');
});
