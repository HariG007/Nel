import { test } from 'node:test';
import assert from 'node:assert/strict';
import { color, palette, scriptLineHeight, bodyFontFor, displayFontFor } from '../src/theme/tokens.ts';
import { blendOver, contrastRatio } from '../src/theme/contrast.ts';
import { messages, t, placeholders, LOCALES } from '../src/i18n/index.ts';
import { en } from '../src/i18n/en.ts';
import { PLANTS, LAUNCH_PLANT_IDS, getPlant, isSlowCrop, fertiliserOptions, typicalDays, isPlantId } from '../src/domain/plants.ts';

const AA = 4.5;

test('text colour pairs meet WCAG AA', () => {
  const pairs: Array<[string, string, string]> = [
    ['text on page', color.text, color.bg],
    ['text on the shell (top bar)', color.text, color.shell],
    ['muted text on the shell', color.textMuted, color.shell],
    ['text on card', color.text, color.surface],
    ['muted text on page', color.textMuted, color.bg],
    ['muted text on card', color.textMuted, color.surface],
    ['white on black button', color.textOnPrimary, color.primary],
    ['black on Magic Green', color.textOnAccent, color.accent],
    ['green text on page', color.accentText, color.bg],
    ['green text on card', color.accentText, color.surface],
    ['green text on green tint', color.accentText, color.accentSoft],
    ['black on lime', palette.black, color.today],
    ['amber text on amber tint', color.warningText, color.warningSoft],
    ['danger on card', color.danger, color.surface],
    ['banner: white on deep green', color.textOnPrimary, color.promoGreen],
    ['banner: soft text on deep green', color.promoGreenSoft, color.promoGreen],
    ['banner: white on ink', color.textOnPrimary, color.promoInk],
    ['banner: soft text on ink', color.promoInkSoft, color.promoInk],
    ['banner: white on clay', color.textOnPrimary, color.promoClay],
    ['banner: soft text on clay', color.promoClaySoft, color.promoClay],
    ['banner: white on dusk', color.textOnPrimary, color.promoDusk],
    ['banner: soft text on dusk', color.promoDuskSoft, color.promoDusk],
    ['ice podium: number on the ice', color.iceNumber, color.iceFace],
    ['ice podium: label on the panel', color.textMuted, color.icePanel],
    ['ice podium: now on the panel', color.accentText, color.icePanel],
  ];
  for (const [name, fg, bg] of pairs) {
    const r = contrastRatio(fg, bg);
    assert.ok(r >= AA, `${name}: ${r.toFixed(2)} is below ${AA}`);
  }
});

test('glass bars: text and icons on glass pass AA over any photo, even pure black', () => {
  for (const under of [palette.black, palette.white, palette.green900, palette.beige100, palette.red600]) {
    for (const veil of [color.glassVeil, color.glassVeilNoBlur]) {
      const bg = blendOver(veil, under);
      const r = contrastRatio(color.textOnGlass, bg);
      assert.ok(r >= AA, `text on ${veil} over ${under}: ${r.toFixed(2)}`);
    }
  }
  // The selected tab keeps its opaque green tint, so its green label is the ordinary pair.
  assert.ok(contrastRatio(color.accentText, color.accentSoft) >= AA);
  // The shell is a subtle step from the page panel: visible, never a second loud surface.
  const step = contrastRatio(color.bg, color.shell);
  assert.ok(step > 1.05 && step < 1.25, `shell step ${step.toFixed(2)}`);
  // The veil is no thicker than it needs to be, so the glass stays visibly glass.
  assert.ok(contrastRatio(color.textOnGlass, blendOver('rgba(255,255,255,0.45)', palette.black)) < AA + 0.6);
  assert.equal(blendOver('rgba(255,255,255,0.5)', '#000000'), '#808080');
});

test('white text is never placed on Magic Green (it fails AA)', () => {
  assert.ok(contrastRatio(palette.white, palette.green500) < AA);
  assert.equal(color.textOnAccent, palette.black);
});

test('fonts: serif only for English, Indic scripts get taller lines', () => {
  assert.equal(displayFontFor('en'), 'Jakarta-Bold');
  assert.equal(displayFontFor('ta'), 'NotoSansTamil');
  assert.equal(bodyFontFor('kn'), 'NotoSansKannada');
  assert.equal(scriptLineHeight(20, 'en'), 20);
  assert.equal(scriptLineHeight(20, 'ta'), 25);
});

test('every language has exactly the English keys, with the same placeholders, and no empty strings', () => {
  const keys = Object.keys(en).sort();
  for (const loc of LOCALES) {
    const m = messages[loc];
    assert.deepEqual(Object.keys(m).sort(), keys, `${loc} keys differ`);
    for (const k of keys) {
      const v = m[k as keyof typeof en];
      assert.ok(v.trim().length > 0, `${loc}.${k} is empty`);
      assert.deepEqual(placeholders(v), placeholders(en[k as keyof typeof en]), `${loc}.${k} placeholders differ`);
    }
  }
});

test('t() fills placeholders and keeps unknown ones visible', () => {
  assert.equal(t('en', 'common.dayOf', { n: 4, total: 8 }), 'Day 4 of 8');
  assert.equal(t('ta', 'common.day', { n: 3 }), 'நாள் 3');
  assert.equal(t('en', 'common.dayOf', { n: 4 }), 'Day 4 of {total}');
});

test('catalogue: 10 launch plants, 8 locked, unique ids, sane cycles', () => {
  assert.equal(LAUNCH_PLANT_IDS.length, 10);
  assert.equal(PLANTS.length, 18);
  assert.equal(new Set(PLANTS.map((p) => p.id)).size, 18);
  for (const p of PLANTS) {
    assert.ok(p.cycle.min > 0 && p.cycle.max >= p.cycle.min, p.id);
    assert.ok(p.name.ta && p.name.kn, `${p.id} missing local names`);
    if (p.tier === 0) assert.ok(p.guide, `${p.id} launch plant needs a guide`);
    else assert.equal(p.feeding, 'expert');
  }
  assert.ok(isPlantId('mustard'));
  assert.ok(!isPlantId('banana'));
  assert.throws(() => getPlant('banana' as never));
});

test('fertiliser rules follow PRD 4.4 exactly', () => {
  for (const id of ['mustard', 'sunflower', 'methi', 'radish', 'moong'] as const) {
    assert.deepEqual(fertiliserOptions(getPlant(id)), [], `${id} should need no fertiliser`);
  }
  assert.deepEqual(fertiliserOptions(getPlant('onion')), []);
  assert.deepEqual(fertiliserOptions(getPlant('onion'), true), ['natural', 'artificial', 'later']);
  for (const id of ['coriander', 'palak', 'keerai', 'pudina'] as const) {
    assert.deepEqual(fertiliserOptions(getPlant(id)), ['natural', 'artificial', 'later']);
  }
  assert.deepEqual(fertiliserOptions(getPlant('tulsi')), []);
});

test('slow crops are those over 21 days', () => {
  assert.equal(isSlowCrop(getPlant('mustard')), false);
  assert.equal(isSlowCrop(getPlant('keerai')), false); // exactly 21
  assert.equal(isSlowCrop(getPlant('coriander')), true);
  assert.equal(typicalDays(getPlant('palak')), 32);
});

test('page-colour veils are the page colour, only less opaque', () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
  const inner = (rgba: string) => rgba.replace(/^rgba\(|\)$/g, '').split(',').slice(0, 3).join(',');
  assert.equal(inner(color.pageVeil), rgb(color.bg));
  assert.equal(inner(color.pageClear), rgb(color.bg));
});
