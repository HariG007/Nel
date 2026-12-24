import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  certificateEligible, certificateFileBase, certificateHtml, certificateIssuedOn, certificateNameSize, certificateNumber,
  escapeHtml, isCertificateNumber, rayPaths, sealGeometry, type CertificateCopy,
} from '../src/domain/certificate.ts';
import { createMockService } from '../src/services/mock/mockService.ts';

// S47b Hall of Fame certificates (PRD 10.3, 10.4; founder's pick C9).

test('only the top 3 get a certificate', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 10, 2.5, -1].map(certificateEligible), [false, true, true, true, false, false, false, false]);
});

test('the number names the month, board and place, and is the same every time', () => {
  const a = certificateNumber({ month: '2026-11', who: 'grower', rank: 2, userId: 'u_me' });
  assert.match(a, /^NEL-HOF-2611-G2-[A-Z2-9]{4}$/);
  assert.equal(a, certificateNumber({ month: '2026-11', who: 'grower', rank: 2, userId: 'u_me' }));
  assert.ok(isCertificateNumber(a));
  assert.match(certificateNumber({ month: '2026-10', who: 'watcher', rank: 3, userId: 'u_me' }), /^NEL-HOF-2610-W3-/);
  // Different people, months or places get different codes.
  const codes = new Set<string>();
  for (const userId of ['u_a', 'u_b', 'u_c', 'u_d', 'u_e', 'u_f', 'u_g', 'u_h']) for (const month of ['2026-09', '2026-10', '2026-11']) codes.add(certificateNumber({ month, who: 'grower', rank: 1, userId }));
  assert.equal(codes.size, 24);
  // Never the look-alike letters.
  for (const c of codes) assert.doesNotMatch(c.slice(-4), /[01ILO]/);
  assert.throws(() => certificateNumber({ month: 'Nov', who: 'grower', rank: 1, userId: 'x' }));
});

test('a number from a link is checked before anything is looked up', () => {
  for (const bad of ['', 'NEL-HOF-2611-G4-ABCD', 'NEL-HOF-2611-G2-ABC', 'NEL-HOF-2611-X2-ABCD', 'NEL-HOF-2611-G2-ABC0', '../../etc', '<script>', 42, null]) {
    assert.equal(isCertificateNumber(bad), false, String(bad));
  }
});

test('issued on the 1st of the next month, across the year end', () => {
  assert.equal(certificateIssuedOn('2026-11'), '2026-12-01');
  assert.equal(certificateIssuedOn('2026-12'), '2027-01-01');
});

test('the file name is plain ASCII', () => {
  assert.equal(certificateFileBase({ month: '2026-11', who: 'grower', rank: 2 }), 'Nel-Certificate-2026-11-Grower-2nd');
  assert.equal(certificateFileBase({ month: '2026-10', who: 'watcher', rank: 3 }), 'Nel-Certificate-2026-10-Watcher-3rd');
});

test('long nicknames step down so the name stays on one line', () => {
  assert.equal(certificateNameSize('Meena'), 62);
  assert.equal(certificateNameSize('Nandini Subram'), 52);
  assert.equal(certificateNameSize('Nandini Subramaniam'), 44);
  // Tamil letters count as letters, not bytes.
  assert.equal(certificateNameSize('மீனா'), 62);
});

const COPY: CertificateCopy = {
  lang: 'en', title: 'Certificate of Achievement', kicker: 'Second place · Growers · November 2026', name: 'Suresh',
  line: 'for finishing {place} among growers in Bengaluru in November 2026', place: 'second place',
  stats: ['398 points', '3 harvests', '28-day streak'], passage: 'Nel is where small balconies grow big hearts.',
  signName: 'Hariharan G.', signRole: 'Founder, Nel', issued: 'Issued 1 December 2026', valid: 'Valid for life',
  number: 'NEL-HOF-2611-G2-M4XD', sealTop: 'HALL OF FAME', sealBottom: 'GROWER · SILVER', ordinal: 'nd', summary: 'Certificate',
};

test('the page says everything and escapes what people typed', () => {
  const html = certificateHtml({ ...COPY, name: '<img src=x onerror=alert(1)>' }, { rank: 2, fontCss: '', logoSvg: '<svg viewBox="0 0 1 1"></svg>' });
  assert.ok(!html.includes('<img'), 'a nickname never becomes markup');
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  for (const s of ['Certificate of Achievement', '<b>second place</b>', '398 points · 3 harvests · 28-day streak', 'Valid for life', 'NEL-HOF-2611-G2-M4XD', 'Issued 1 December 2026', 'Hariharan G.', 'class="logo"']) assert.ok(html.includes(s), s);
  assert.ok(html.includes('@page{size:A4 landscape;margin:0}'), 'one A4 landscape page');
  assert.ok(!/<script/i.test(html), 'no scripts on the page');
  // The logo sits in the bottom-right block, above the issue date (founder, 24 Dec 2026).
  assert.ok(html.indexOf('class="logo"') < html.indexOf('Issued 1 December 2026'));
  assert.ok(html.indexOf('class="sig"') < html.indexOf('class="logo"'));
});

test('each place has its own metal', () => {
  const pages = ([1, 2, 3] as const).map((rank) => certificateHtml(COPY, { rank, fontCss: '', logoSvg: '<svg></svg>' }));
  assert.equal(new Set(pages).size, 3);
});

test('the medal and the sunburst are closed shapes', () => {
  const g = sealGeometry(190);
  assert.match(g.rim, /^M[\d.]+,[\d.]+ L.*Z$/);
  assert.equal(g.ribbons.length, 2);
  assert.ok(Math.abs(g.height - 250.8) < 0.01);
  const rays = rayPaths(10, 10, 10, 12);
  assert.equal(rays.length, 12);
  for (const r of rays) assert.match(r, /Z$/);
});

test('the sample service gives you your top-3 places, and only yours', async () => {
  const s = createMockService({ latencyMs: 0, scenario: 'normal', now: () => new Date('2026-12-24T10:00:00+05:30') });
  const r = await s.getCertificates();
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.data.map((c) => [c.month, c.who, c.rank]), [['2026-11', 'grower', 2], ['2026-10', 'watcher', 3]]);
  const hall = await s.getHallOfFame('grower');
  assert.ok(hall.ok);
  if (!hall.ok) return;
  const nov = hall.data[0]!;
  const mine = nov.rows.find((x) => x.isMe)!;
  assert.equal(mine.rank, 2);
  assert.ok(nov.rows[0]!.score >= mine.score && mine.score > nov.rows[2]!.score, 'the score sits between its neighbours');
  assert.equal(nov.rows.length, 10);
  assert.deepEqual(nov.rows.map((x) => x.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].slice(0, nov.rows.length));
  const c = r.data[0]!;
  assert.equal(c.issuedOn, '2026-12-01');
  assert.equal(c.harvests, mine.harvests);
  assert.equal(r.data[1]!.harvests, null, 'watchers have no harvests line');
  const one = await s.getCertificate(c.id);
  assert.ok(one.ok && one.data.id === c.id);
  for (const id of ['NEL-HOF-2611-G1-AAAA', 'nope', '../x']) {
    const x = await s.getCertificate(id);
    assert.ok(!x.ok && x.error.kind === 'not_found', id);
  }
});

test('a paused account cannot open certificates; an empty one has none', async () => {
  const s = createMockService({ latencyMs: 0, scenario: 'suspended' });
  const r = await s.getCertificates();
  assert.ok(!r.ok && r.error.kind === 'suspended');
  s.options.scenario = 'empty';
  const e = await s.getCertificates();
  assert.ok(e.ok && e.data.length === 0);
});

test('escapeHtml covers the five characters', () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});

test('Tamil and Kannada pages keep their letters joined (no spaced capitals)', () => {
  const ta = certificateHtml({ ...COPY, lang: 'ta' }, { rank: 1, fontCss: '', logoSvg: '<svg></svg>' });
  assert.match(ta, /\.kicker\{[^}]*letter-spacing:normal/);
  assert.match(ta, /letter-spacing="0\.3"/);
  const en = certificateHtml(COPY, { rank: 1, fontCss: '', logoSvg: '<svg></svg>' });
  assert.doesNotMatch(en, /\.kicker\{[^}]*letter-spacing:normal/);
});
