import test from 'node:test';
import assert from 'node:assert/strict';
import { color } from '../src/theme/tokens.ts';
import { applyTheme, darkColor, themeForPhase, themeMode } from '../src/theme/dark.ts';
import { contrastRatio } from '../src/theme/contrast.ts';

test('the night theme switches every listed colour and goes back exactly', () => {
  const day = { ...color };
  applyTheme('dark');
  assert.equal(themeMode(), 'dark');
  for (const [k, v] of Object.entries(darkColor)) assert.equal((color as Record<string, string>)[k], v, k);
  // Pictures keep their colours.
  assert.equal(color.fireCore, day.fireCore);
  assert.equal(color.cameraBg, day.cameraBg);
  assert.equal(color.accent, day.accent);
  applyTheme('light');
  assert.deepEqual({ ...color }, day);
  applyTheme('light');
  assert.deepEqual({ ...color }, day, 'applying twice changes nothing');
});

test('every night name exists in the day theme', () => {
  for (const k of Object.keys(darkColor)) assert.ok(k in color, k);
});

test('night text stays readable (WCAG AA, 4.5:1) on the night page, shell and cards', () => {
  const d = darkColor as Record<string, string>;
  for (const fg of ['text', 'textMuted', 'textFaint', 'accentText', 'warningText', 'danger']) {
    for (const bg of ['bg', 'shell', 'surface', 'surfaceMuted', 'bgRaised']) {
      const r = contrastRatio(d[fg]!, d[bg]!);
      assert.ok(r >= 4.5, `${fg} on ${bg}: ${r.toFixed(2)}`);
    }
  }
  assert.ok(contrastRatio(d.textOnInk!, d.primary!) >= 4.5, 'text on the main button');
  assert.equal(d.textOnPrimary, undefined, 'white on photos and banners stays white at night');
  assert.ok(contrastRatio(d.accentText!, d.accentSoft!) >= 4.5, 'green text on the soft green');
  assert.ok(contrastRatio(d.warningText!, d.warningSoft!) >= 4.5);
  assert.ok(contrastRatio(d.danger!, d.dangerSoft!) >= 4.5);
  assert.ok(contrastRatio(d.iceNumber!, d.iceFace!) >= 4.5, 'streak numbers on the night ice');
  assert.ok(contrastRatio(d.winnerInk!, d.winnerRow!) >= 4.5, 'the Hall of Fame winner at night');
  assert.ok(contrastRatio(d.text!, d.gameSkyTop!) >= 4.5 && contrastRatio(d.text!, d.gameSkyBottom!) >= 4.5, 'the Splash game\'s words at night');
  assert.ok(contrastRatio(color.winnerInk, color.winnerRow) >= 4.5, 'the winner by day');
  assert.ok(contrastRatio(color.textOnAccent, color.accent) >= 4.5, 'black on Magic Green, both themes');
});

test('only night is dark', () => {
  assert.equal(themeForPhase('night'), 'dark');
  for (const p of ['morning', 'afternoon', 'evening'] as const) assert.equal(themeForPhase(p), 'light');
  // The Settings switch off: light at night too.
  assert.equal(themeForPhase('night', false), 'light');
  assert.equal(themeForPhase('night', true), 'dark');
});
