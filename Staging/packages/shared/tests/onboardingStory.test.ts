import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMockService } from '../src/services/mock/mockService.ts';

// Onboarding (founder, 25 Dec 2026): the character from About you and the two-tap intro story from Say hello are
// sent with the rest of first launch, checked on the server, and show on the profile.

const base = { locale: 'en' as const, nickname: 'Asha', dob: '1990-01-01', reminderTime: '07:30', role: 'grower' as const, consents: { camera: true, location: true, notifications: true, storage: true } };

test('the character and the intro story are saved with first launch', async () => {
  const s = createMockService({ latencyMs: 0, scenario: 'normal' });
  const r = await s.completeOnboarding({ ...base, mascot: 'hedgehog', intro: { who: 'Student in Bengaluru', why: 'Fresh food at home.', what: 'Mustard microgreens' } });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.data.mascot, 'hedgehog');
  assert.deepEqual(r.data.intro, { kind: 'cards', featured: false, cards: { who: 'Student in Bengaluru', why: 'Fresh food at home.', what: 'Mustard microgreens' } });
});

test('skipping Say hello leaves no story and keeps the given character', async () => {
  const s = createMockService({ latencyMs: 0, scenario: 'normal' });
  const r = await s.completeOnboarding({ ...base, intro: { who: '  ', why: '' } });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.data.intro, null);
  assert.equal(r.data.mascot, 'frog', 'the character the account was given');
});

test('a story with a phone number or a link, or a made-up character, is refused', async () => {
  const s = createMockService({ latencyMs: 0, scenario: 'normal' });
  const phone = await s.completeOnboarding({ ...base, intro: { who: 'Call me on 98450 12210' } });
  assert.ok(!phone.ok && phone.error.code === 'intro_contact');
  const link = await s.completeOnboarding({ ...base, intro: { why: 'See www.example.com' } });
  assert.ok(!link.ok && link.error.code === 'intro_contact');
  const long = await s.completeOnboarding({ ...base, intro: { who: 'x'.repeat(141) } });
  assert.ok(!long.ok && long.error.code === 'intro_too_long');
  const bad = await s.completeOnboarding({ ...base, mascot: 'dragon' as never });
  assert.ok(!bad.ok && bad.error.code === 'mascot');
});
