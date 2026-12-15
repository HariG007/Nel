import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkVoiceEdit, dailyVoice, plantVoice, QUIET_VITALITY, VOICE_LIBRARY, VOICE_SPECIAL } from '../src/domain/voice.ts';
import { INSPIRATION_DAY, inspirationEarned } from '../src/domain/profile.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

const STAGES = ['sown', 'sprouted', 'first_leaves', 'ready'] as const;

test('voice library: at least 8 lines a stage in every language, the same specials everywhere', () => {
  for (const l of ['en', 'ta', 'kn'] as const) {
    for (const s of STAGES) assert.ok(VOICE_LIBRARY[l][s].length >= 8, `${l} ${s}`);
    for (const k of ['day1', 'streak', 'quiet', 'hot', 'humid', 'cold'] as const) assert.equal(VOICE_SPECIAL[l][k].length, VOICE_SPECIAL.en[k].length, `${l} ${k}`);
    for (const line of VOICE_SPECIAL[l].streak) assert.ok(line.includes('{n}'), `${l} streak needs {n}`);
  }
});

test('voice: no health or medical claims anywhere in the English library', () => {
  const all = [...Object.values(VOICE_LIBRARY.en).flat(), ...Object.values(VOICE_SPECIAL.en).flat()].join(' ');
  assert.ok(!/cure|medicin|heal|disease|immun|vitamin|nutri|detox|safe to eat|sick|ill\b/i.test(all));
});

test('voice: 8 days in a row never repeat a line within a stage', () => {
  const seen = new Set<string>();
  for (let d = 0; d < 8; d++) seen.add(dailyVoice('en', 'first_leaves', d, 'g_x'));
  assert.equal(seen.size, 8);
});

test('voice: Day 1, a week of check-ins, weather on alternate days, a quiet day', () => {
  const base = { locale: 'en' as const, stage: 'sprouted' as const, seed: 'g1' };
  assert.ok(VOICE_SPECIAL.en.day1.includes(plantVoice({ ...base, day: 1 })));
  assert.match(plantVoice({ ...base, day: 5, streak: 14 }), /14 days/);
  const hotDays = [3, 4, 5, 6].map((day) => plantVoice({ ...base, day, weather: 'hot' })).filter((x) => VOICE_SPECIAL.en.hot.includes(x));
  assert.equal(hotDays.length, 2);
  assert.ok(VOICE_SPECIAL.en.quiet.includes(plantVoice({ ...base, day: 4, vitality: QUIET_VITALITY - 1 })) || VOICE_SPECIAL.en.quiet.includes(plantVoice({ ...base, day: 5, vitality: QUIET_VITALITY - 1 })));
  assert.ok(VOICE_LIBRARY.en.sprouted.includes(plantVoice({ ...base, day: 4, vitality: 80 })));
  assert.ok(plantVoice({ ...base, locale: 'ta', day: 7, streak: 7 }).includes('7'));
});

test('voice edit: short, trimmed, no contact details', () => {
  assert.deepEqual(checkVoiceEdit('  Watered   twice today!  '), { ok: true, text: 'Watered twice today!' });
  assert.deepEqual(checkVoiceEdit(' '), { ok: false, reason: 'empty' });
  assert.deepEqual(checkVoiceEdit('x'.repeat(81)), { ok: false, reason: 'too_long' });
  assert.deepEqual(checkVoiceEdit('WhatsApp 98450 12345'), { ok: false, reason: 'contact' });
});

test('Grow this too: Inspiration XP at Day 3, distinct accounts and devices, once', () => {
  const o = { inspirerId: 'u_divya', starterId: 'u_me', sameDevice: false, newPlantDay: INSPIRATION_DAY, alreadyPaid: false };
  assert.equal(inspirationEarned(o), true);
  assert.equal(inspirationEarned({ ...o, newPlantDay: 2 }), false);
  assert.equal(inspirationEarned({ ...o, starterId: 'u_divya' }), false);
  assert.equal(inspirationEarned({ ...o, sameDevice: true }), false);
  assert.equal(inspirationEarned({ ...o, alreadyPaid: true }), false);
});

const NOW = new Date('2026-12-13T06:30:00.000Z');
const svc = () => createMockService({ latencyMs: 0, now: () => NOW });

test('plant page: voice today, days, vitality; voice off hides every line', async () => {
  const s = svc();
  const p = await s.getPlantPage('pg_f_3');
  assert.ok(p.ok);
  if (!p.ok) return;
  assert.ok(p.data.voiceToday && p.data.days.length === p.data.grow.totalDays && p.data.vitality === 90);
  const off = await s.getPlantPage('pg_f_6');
  assert.ok(off.ok && off.data.voiceToday === null && off.data.days.every((d) => d.caption === null));
});

test('plant page: followers-only needs approval; blocked growers are gone; photos can be private', async () => {
  const s = svc();
  const locked = await s.getPlantPage('pg_f_4');
  assert.equal(!locked.ok && locked.error.code, 'followers_only');
  await s.block('u_divya', true);
  const gone = await s.getPlantPage('pg_f_3');
  assert.equal(!gone.ok && gone.error.kind, 'not_found');
  const ravi = await s.getPlantPage('pg_f_9');
  assert.ok(ravi.ok && ravi.data.photosHidden);
});

test('your plant voice: turn it off, write today’s line, go back to automatic', async () => {
  const s = svc();
  const g = await s.getGarden();
  assert.ok(g.ok);
  if (!g.ok) return;
  const id = g.data[0]!.id;
  const off = await s.setVoice(id, { on: false }, 'v1');
  assert.ok(off.ok && off.data.voice.on === false && off.data.days.every((d) => d.caption === null));
  const on = await s.setVoice(id, { on: true, today: 'Moved to the sunny window!' }, 'v2');
  assert.ok(on.ok && on.data.voice.today === 'Moved to the sunny window!');
  const bad = await s.setVoice(id, { today: 'call 98450 12345' }, 'v3');
  assert.equal(!bad.ok && bad.error.code, 'voice_contact');
  const auto = await s.setVoice(id, { today: null }, 'v4');
  assert.ok(auto.ok && auto.data.voice.today === null && auto.data.voice.on);
});

test('Grow this too: a start keeps the link and the grower’s count goes up', async () => {
  const s = svc();
  const before = await s.getPlantPage('pg_f_3');
  await s.failGrow((await s.getGarden() as { ok: true; data: Array<{ id: string }> }).data[0]!.id, 'forgot', 'f');
  const start = await s.startPlant({ plantId: 'methi', mode: 'today', inspiredBy: 'u_divya' }, 's1');
  assert.ok(start.ok);
  const after = await s.getPlantPage('pg_f_3');
  assert.ok(before.ok && after.ok && after.data.inspired === before.data.inspired + 1);
});
