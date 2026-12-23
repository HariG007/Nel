import { test } from 'node:test';
import assert from 'node:assert/strict';
import { color } from '../src/theme/tokens.ts';

// Part 33 (PRD 16.10, 18.1): text colours on the surfaces they sit on meet WCAG AA (4.5:1 for normal text).

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = { bg: color.bg, shell: color.shell, surface: color.surface, bgRaised: color.bgRaised, surfaceMuted: color.surfaceMuted } as const;
const TEXT = { text: color.text, textMuted: color.textMuted, textFaint: color.textFaint, accentText: color.accentText, warningText: color.warningText, danger: color.danger } as const;

test('every text tone reads on every page surface (4.5:1)', () => {
  const low: string[] = [];
  for (const [tn, tc] of Object.entries(TEXT)) {
    for (const [sn, sc] of Object.entries(SURFACES)) {
      const r = contrast(tc, sc);
      if (r < 4.5) low.push(`${tn} on ${sn}: ${r.toFixed(2)}`);
    }
  }
  assert.deepEqual(low, []);
});

test('tinted pairs: pills, banners and buttons (4.5:1)', () => {
  const pairs: Array<[string, string, string]> = [
    ['accentText on accentSoft', color.accentText, color.accentSoft],
    ['warningText on warningSoft', color.warningText, color.warningSoft],
    ['danger on dangerSoft', color.danger, color.dangerSoft],
    ['text on today', color.text, color.today],
    ['textOnAccent on accent', color.textOnAccent, color.accent],
    ['textOnPrimary on primary', color.textOnPrimary, color.primary],
    ['white on danger', color.textOnPrimary, color.danger],
    ['goldInk on goldSoft', color.goldInk, color.goldSoft],
    ['silverInk on silverSoft', color.silverInk, color.silverSoft],
    ['bronzeInk on bronzeSoft', color.bronzeInk, color.bronzeSoft],
  ];
  const low = pairs.filter(([, a, b]) => contrast(a, b) < 4.5).map(([n, a, b]) => `${n}: ${contrast(a, b).toFixed(2)}`);
  assert.deepEqual(low, []);
});

test('streak splash backgrounds: white words read on every daily colour', async () => {
  const { celebrate } = await import('../src/theme/tokens.ts');
  for (const th of celebrate.themes) {
    assert.ok(contrast('#FFFFFF', th.deep) >= 7, `${th.key}: white on the deep edge ${contrast('#FFFFFF', th.deep).toFixed(2)}`);
    assert.ok(contrast('#FFFFFF', th.mid) >= 3, `${th.key}: the big title on the lit centre ${contrast('#FFFFFF', th.mid).toFixed(2)}`);
  }
  assert.ok(contrast(celebrate.frostInk, celebrate.frost) >= 4.5);
});
