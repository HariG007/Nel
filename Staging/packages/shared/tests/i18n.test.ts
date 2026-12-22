import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { knowsServerMessage, localizeServerMessage } from '../src/i18n/server.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

// Part 33 (PRD 14.4, 18.1 localisation): what the service says reads in the app language.

const source = readFileSync(new URL('../src/services/mock/mockService.ts', import.meta.url), 'utf8');

/** Every message the sample service can send: fail(...) texts and message fields, templates with sample numbers. */
function serviceMessages(): string[] {
  const out = new Set<string>();
  for (const m of source.matchAll(/fail\('[a-z_]+',\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`)/g)) {
    out.add((m[1] ?? m[2] ?? m[3] ?? '').replace(/\\'/g, "'").replace(/\$\{[^}]+\}/g, '7'));
  }
  for (const m of source.matchAll(/message: '((?:[^'\\]|\\.)*)'/g)) out.add(m[1]!.replace(/\\'/g, "'"));
  return [...out].filter(Boolean);
}

test('every message the service sends has a Tamil and a Kannada version', () => {
  const msgs = serviceMessages();
  assert.ok(msgs.length > 80, `found ${msgs.length}`);
  const unknown = msgs.filter((m) => !knowsServerMessage(m));
  assert.deepEqual(unknown, [], 'add these to src/i18n/server.ts');
  for (const m of msgs) {
    for (const loc of ['ta', 'kn'] as const) {
      const v = localizeServerMessage(m, loc);
      assert.notEqual(v, m, `${loc}: ${m}`);
      assert.ok(!/\{1\}/.test(v), `${loc} template not filled: ${v}`);
    }
  }
});

test('templates keep their numbers; English and unknown text pass through', () => {
  assert.match(localizeServerMessage('You can move it again in 5 days.', 'ta'), /5/);
  assert.match(localizeServerMessage('Harvest opens on Day 12.', 'kn'), /12/);
  assert.equal(localizeServerMessage('You are offline.', 'en'), 'You are offline.');
  assert.equal(localizeServerMessage('Something new', 'ta'), 'Something new');
});

test('the service answers in the language it is asked in', async () => {
  const s = createMockService({ latencyMs: 0, scenario: 'offline', locale: 'ta' });
  const r = await s.getMe();
  assert.ok(!r.ok && r.error.message === localizeServerMessage('You are offline.', 'ta'));
  s.options.locale = 'kn';
  s.options.scenario = 'normal';
  const v = await s.changePlant('nope', 'mustard', 'k');
  assert.ok(!v.ok && v.error.message === localizeServerMessage('This plant was not found.', 'kn'));
});
