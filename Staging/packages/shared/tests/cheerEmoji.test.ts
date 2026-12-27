import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHEER_EMOJI, CHEER_REACTIONS, cheerEmoji, cheerTotal, customCheer, DEFAULT_CHEER, firstEmoji, isCheerReaction, isSingleEmoji, SUGGESTED_EMOJI } from '../src/index.ts';

// The cheers (founder, 27 Dec 2026): five presets and any one emoji through "+".

test('five presets, the green heart first and the plain tap', () => {
  assert.deepEqual([...CHEER_REACTIONS], ['heart', 'adore', 'amazing', 'bravo', 'aww']);
  assert.equal(DEFAULT_CHEER, 'heart');
  assert.equal(CHEER_EMOJI.heart, '💚');
  assert.deepEqual(CHEER_REACTIONS.map((k) => CHEER_EMOJI[k]), ['💚', '😍', '🤩', '👏', '😢']);
  assert.ok(SUGGESTED_EMOJI.every(isSingleEmoji));
});

test('one emoji is one, whatever it is made of', () => {
  for (const e of ['🌱', '❤️', '☀️', '👍🏽', '👩‍🌾', '👨‍👩‍👧', '🏳️‍🌈', '🇮🇳', '1️⃣', '#️⃣', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', '✨', '🫶', '🥳', '©️', '⭐']) {
    assert.ok(isSingleEmoji(e), `${e} is one emoji`);
  }
});

test('text, two emojis, spaces, lone joiners and lone skin tones are refused', () => {
  for (const x of ['', 'a', 'hi', 'ok 👍', '👍 ', ' 👍', '🌱🌱', '👍👍🏽', '\u200d', '🏽', '\uFE0F', '1', '#', '🇮', '<script>', '💚'.repeat(3), 'e', '👩\u200d', 'x'.repeat(40)]) {
    assert.equal(isSingleEmoji(x), false, `${JSON.stringify(x)} is not one emoji`);
  }
});

test('a cheer is a preset or "e:" with exactly one emoji', () => {
  assert.ok(isCheerReaction('heart'));
  assert.ok(isCheerReaction('e:🌻'));
  assert.ok(!isCheerReaction('sprout'));
  assert.ok(!isCheerReaction('e:'));
  assert.ok(!isCheerReaction('e:hello'));
  assert.ok(!isCheerReaction('e:🌻🌻'));
  assert.ok(!isCheerReaction(null));
  assert.ok(!isCheerReaction(42));
  assert.equal(customCheer('🌻'), 'e:🌻');
  assert.equal(customCheer('nice'), null);
  assert.equal(cheerEmoji('e:🌻'), '🌻');
  assert.equal(cheerEmoji('bravo'), '👏');
});

test('the first emoji in what the keyboard typed', () => {
  assert.equal(firstEmoji('🌻'), '🌻');
  assert.equal(firstEmoji('wow 🌻 nice'), '🌻');
  assert.equal(firstEmoji('👩‍🌾🌱'), '👩‍🌾');
  assert.equal(firstEmoji('👍🏽'), '👍🏽');
  assert.equal(firstEmoji('hello'), null);
  assert.equal(firstEmoji(''), null);
  assert.equal(firstEmoji('🇮🇳!'), '🇮🇳');
});

test('the total counts presets and custom emojis, and ignores nonsense', () => {
  assert.equal(cheerTotal({ heart: 3, adore: 1, 'e:🌻': 2 }), 6);
  assert.equal(cheerTotal({ heart: -4, adore: Number.NaN, bravo: 2 }), 2);
  assert.equal(cheerTotal({}), 0);
});
