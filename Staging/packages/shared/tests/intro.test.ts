import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkIntro, checkIntroField, cleanIntroText, INTRO_CARD_MAX, INTRO_MAX_LINES } from '../src/domain/profile.ts';
import { createMockService } from '../src/services/mock/mockService.ts';
import { localizeServerMessage } from '../src/i18n/server.ts';

test('an answer is cleaned: invisible characters out, spaces folded, at most 4 lines', () => {
  assert.equal(cleanIntroText('  I   grow\u200b on\u202e my balcony  '), 'I grow on my balcony');
  const many = cleanIntroText('a\nb\nc\nd\ne\nf');
  assert.equal(many.split('\n').length, INTRO_MAX_LINES);
  assert.equal(cleanIntroText(42), '');
  assert.equal(cleanIntroText(null), '');
});

test('links of every shape are refused', () => {
  for (const s of [
    'see https://nel.app', 'www.example.com', 'follow me on nel.app', 'bit.ly/abc', 'message me on wa.me', 't.me/grower',
    'my site: example dot com', 'example(dot)in', 'javascript:alert(1)', 'ftp://files.example.net', 'data: text',
  ]) {
    const c = checkIntroField(s);
    assert.equal(c.ok, false, s);
    if (!c.ok) assert.equal(c.reason, 'link', s);
  }
});

test('contacts and markup are refused; plain words, Tamil and Kannada pass', () => {
  for (const [s, reason] of [
    ['call 98765 43210', 'contact'], ['I am @green_thumb', 'contact'], ['mail me a@b.co', 'contact'],
    ['<script>x</script> hi', 'markup'], ['[click](here)', 'markup'], ['hello {{name}}', 'markup'],
  ] as const) {
    const c = checkIntroField(s);
    assert.equal(c.ok, false, s);
    if (!c.ok) assert.equal(c.reason, reason, s);
  }
  for (const s of [
    'Student in Bengaluru. I select seeds carefully and drop them in soil.', "Robert'); DROP TABLE growers; is just text here",
    'காலை அமைதிக்காக வளர்க்கிறேன்', 'ಬೆಂಗಳೂರಿನ ವಿದ್ಯಾರ್ಥಿ', 'Mustard, methi and moong', 'I grow 3 trays a week',
  ]) assert.equal(checkIntroField(s).ok, true, s);
});

test('length is counted in characters, and the story check uses the same rules', () => {
  assert.equal(checkIntroField('a'.repeat(INTRO_CARD_MAX)).ok, true);
  const long = checkIntroField('a'.repeat(INTRO_CARD_MAX + 1));
  assert.ok(!long.ok && long.reason === 'too_long');
  assert.deepEqual(checkIntro({ kind: 'cards', featured: false, cards: { who: 'see nel.app' } }), { ok: false, reason: 'contact', card: 'who' });
  assert.deepEqual(checkIntro({ kind: 'cards', featured: false, cards: { who: '   ' } }), { ok: false, reason: 'empty' });
  assert.deepEqual(checkIntro({ kind: 'cards', featured: false, cards: { why: 'Fresh food at home.' } }), { ok: true });
});

test('sample service: save, refuse a link, clear', async () => {
  const svc = createMockService({ latencyMs: 0 });
  const ok = await svc.saveIntro({ who: ' Student in Chennai ', why: 'Calm mornings.\n\n\n\n\nEvery day', what: '' });
  assert.ok(ok.ok);
  if (!ok.ok) return;
  assert.equal(ok.data.intro?.kind, 'cards');
  if (ok.data.intro?.kind === 'cards') {
    assert.equal(ok.data.intro.cards.who, 'Student in Chennai');
    assert.equal(ok.data.intro.cards.what, undefined);
  }
  const bad = await svc.saveIntro({ who: 'Student', why: 'visit nel.app' });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.error.code, 'intro_contact:why');
  const odd = await svc.saveIntro(null as unknown as { who?: string });
  assert.ok(odd.ok && odd.data.intro === null, 'nothing to save clears the story');
  assert.notEqual(localizeServerMessage('Keep each answer to 140 characters.', 'ta'), 'Keep each answer to 140 characters.');
});

test('people search: every word in name or city, names that start with it first, empty returns all', async () => {
  const { searchPeople } = await import('../src/domain/profile.ts');
  const ppl = [
    { nickname: 'Meena', city: 'Chennai' }, { nickname: 'Karthik', city: 'Bengaluru' }, { nickname: 'Ameen', city: 'Madurai' },
    { nickname: 'Ravi', city: 'Chennai' }, { nickname: 'Bala', city: null },
  ];
  assert.equal(searchPeople(ppl, '').length, 5);
  assert.equal(searchPeople(ppl, 42).length, 5);
  assert.deepEqual(searchPeople(ppl, 'mee').map((p) => p.nickname), ['Meena', 'Ameen']);
  assert.deepEqual(searchPeople(ppl, 'chennai').map((p) => p.nickname), ['Meena', 'Ravi']);
  assert.deepEqual(searchPeople(ppl, '  RAVI   chen ').map((p) => p.nickname), ['Ravi']);
  assert.deepEqual(searchPeople(ppl, 'zzz'), []);
});

test('sample service: followers and following, with who follows back', async () => {
  const svc = createMockService({ latencyMs: 0 });
  const c = await svc.getConnections();
  assert.ok(c.ok);
  if (!c.ok) return;
  assert.ok(c.data.followers.length > 0 && c.data.following.length > 0);
  assert.ok(c.data.followers.every((p) => p.followsYou));
  assert.ok(c.data.following.every((p) => p.follow === 'following'));
  const w = c.data.followers.find((p) => p.role === 'watcher');
  assert.ok(w && w.plant === null);
});
