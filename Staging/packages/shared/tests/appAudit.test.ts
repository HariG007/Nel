import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Part 33: repo-wide checks on the app's screens and components (CLAUDE.md rules, PRD 16.10).

const APP = new URL('../../../apps/mobile/', import.meta.url).pathname;
/** Preview tools and the verbatim reference engine are outside these rules. */
const SKIP = [/\/app\/gallery\.tsx$/, /\/app\/dev\.tsx$/, /\/src\/ui\/water\/engine\.ts$/, /\/src\/ui\/iconGlyphs\.ts$/];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) && !SKIP.some((r) => r.test(p)) ? [p] : [];
  });
}
const SOURCES = [...files(join(APP, 'app')), ...files(join(APP, 'src'))].map((p) => ({ p: p.slice(APP.length), s: readFileSync(p, 'utf8') }));

/** The attribute text of each <Name …> opening tag, braces and strings respected. */
function openTags(s: string, name: string): Array<{ line: number; attrs: string }> {
  const out: Array<{ line: number; attrs: string }> = [];
  for (const m of s.matchAll(new RegExp(`<${name}\\b`, 'g'))) {
    let i = m.index! + m[0].length;
    let depth = 0;
    let q: string | null = null;
    for (; i < s.length; i++) {
      const c = s[i]!;
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === '`') q = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    out.push({ line: s.slice(0, m.index).split('\n').length, attrs: s.slice(m.index! + m[0].length, i) });
  }
  return out;
}

test('no raw colours in screens and components: tokens only', () => {
  const bad = SOURCES.flatMap(({ p, s }) => [...s.matchAll(/['"]#[0-9a-f]{3,8}['"]|rgba?\(\s*\d/gi)].map((m) => `${p}: ${m[0]}`));
  assert.deepEqual(bad, []);
});

test('every Pressable has a role, and a label unless its text is the label', () => {
  const bad: string[] = [];
  for (const { p, s } of SOURCES) {
    for (const name of ['Pressable', 'TouchableOpacity']) {
      for (const { line, attrs } of openTags(s, name)) {
        if (attrs.includes('{...') || /accessible=\{false\}/.test(attrs)) continue;
        if (!/accessibilityRole|\brole=/.test(attrs)) bad.push(`${p}:${line} ${name} has no role`);
        if (!/accessibilityLabel|aria-label/.test(attrs) && !/accessibilityRole="alert"/.test(attrs)) bad.push(`${p}:${line} ${name} has no label`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('no English copy typed into screens: every label, title and body comes from t()', () => {
  const bad = SOURCES.flatMap(({ p, s }) => [
    ...[...s.matchAll(/\b(label|title|body|placeholder|accessibilityLabel|sub|actionLabel|text)="([A-Za-z][^"]{2,})"/g)]
      .filter((m) => !(m[1] === 'placeholder' && m[2] === 'DELETE')) // the word typed to confirm deletion stays English (PRD 28a)
      .map((m) => `${p}: ${m[1]}="${m[2]}"`),
    ...[...s.matchAll(/>\s*([A-Z][a-z][^<>{}\n]{2,}?)\s*<\//g)].map((m) => `${p}: >${m[1]}<`),
    // Toasts and labels built in code: `show('Saved')`, label: `Cheer ${name}`.
    ...[...s.matchAll(/show\(['`]([A-Z][a-z][^'`]*)/g)].map((m) => `${p}: show(${m[1]})`),
    ...[...s.matchAll(/\b(label|title|body|accessibilityLabel|a11yLabel): ?['`]([A-Z][a-z]+ [^'`]*)/g)].map((m) => `${p}: ${m[1]}: ${m[2]}`),
  ]);
  // Preview-only rows on Profile (Staging tools) and the TaskCard sample states are not user copy.
  const allowed = [/app\/profile\.tsx: (title|label|sub|accessibilityLabel)="(Staging tools|Component gallery|Preview controls|Every building|Switch sample)/, /AppGate\.tsx: label="Preview:/];
  assert.deepEqual(bad.filter((b) => !allowed.some((r) => r.test(b))), []);
});

test('every icon name written in a screen is in the icon map', () => {
  const map = JSON.parse(readFileSync(join(APP, 'assets/icons/icon-map.json'), 'utf8')) as { icons: Record<string, unknown> };
  const names = new Set(Object.keys(map.icons));
  const bad = SOURCES.flatMap(({ p, s }) => [
    ...s.matchAll(/<Icon[^>]*?\bname="([a-z][a-z0-9-]*)"/g),
    ...s.matchAll(/\b(?:icon|iconOn)=["']([a-z][a-z0-9-]*)["']/g),
    ...s.matchAll(/\bicon: '([a-z][a-z0-9-]*)'/g),
    ...s.matchAll(/['"]([a-z]+(?:-[a-z]+)*-outline)['"]/g),
  ].map((m) => m[1]!).filter((n) => !names.has(n)).map((n) => `${p}: ${n}`));
  assert.deepEqual([...new Set(bad)], []);
});

test('the launch splash draws the pill at the native launch image\'s width, so the hand-off is seamless', () => {
  const config = JSON.parse(readFileSync(join(APP, 'app.json'), 'utf8')) as { expo: { plugins: unknown[] } };
  const plugin = config.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [string, { imageWidth?: number; backgroundColor?: string }] | undefined;
  const geo = readFileSync(join(APP, 'src/ui/splashGeometry.ts'), 'utf8');
  const w = Number(/export const SPLASH_PILL_W = (\d+(?:\.\d+)?);/.exec(geo)?.[1]);
  assert.ok(plugin, 'expo-splash-screen is configured');
  assert.equal(plugin[1].imageWidth, w);
});

test('a sheet scrolls only through SheetScrollView, so every sheet grows to full height and pulls down to close', () => {
  // A horizontal strip inside a sheet is fine; a vertical ScrollView or list would scroll on its own, untied to the sheet.
  const bad = SOURCES.filter(({ s }) => /<Sheet\b/.test(s)).flatMap(({ p, s }) =>
    openTags(s, 'ScrollView').concat(openTags(s, 'FlatList'), openTags(s, 'FlashList'))
      .filter((tag) => !/\bhorizontal\b/.test(tag.attrs))
      .map((tag) => `${p}:${tag.line}`));
  assert.deepEqual(bad, []);
});
