/**
 * Hall of Fame certificates (PRD 10.3 and 10.4, S47b; founder's pick C9, 24 Dec 2026). The top 3 growers and the
 * top 3 watchers of each closed month get a certificate: valid for life, with a number that is theirs alone. Pure
 * rules and the printable page; the app turns the page into a PDF on the phone (nothing leaves it).
 *
 * The page is laid out in units of a thousandth of its width (`--u`), so it is the same on a phone screen, in a
 * browser and on an A4 landscape PDF, whatever pixel size each one uses.
 */
import { palette } from '../theme/tokens.ts';
import type { BoardWho } from './boards.ts';

export type CertRank = 1 | 2 | 3;
/** Only the top 3 of a month's Hall of Fame (PRD 10.4). */
export const CERT_TOP = 3;
export function certificateEligible(rank: number): rank is CertRank {
  return Number.isInteger(rank) && rank >= 1 && rank <= CERT_TOP;
}

/** No 0/O, 1/I/L: the code is read aloud and typed in. */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const NUMBER_RX = /^NEL-HOF-\d{4}-[GW][1-3]-[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{4}$/;

/**
 * "NEL-HOF-2611-G2-M4XD": month, growers or watchers, place, and a 4-letter code from the person and the month.
 * The server issues it once at month close and keeps it; this sample makes the same one every time.
 */
export function certificateNumber(p: { month: string; who: BoardWho; rank: CertRank; userId: string }): string {
  const m = /^(\d{4})-(\d{2})$/.exec(p.month);
  if (!m) throw new Error(`bad month ${p.month}`);
  let h = 0x811c9dc5;
  for (const ch of `${p.userId}|${p.month}|${p.who}|${p.rank}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let code = '';
  for (let i = 0; i < 4; i++) {
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    code += CODE_CHARS[h % CODE_CHARS.length];
  }
  return `NEL-HOF-${m[1]!.slice(2)}${m[2]}-${p.who === 'grower' ? 'G' : 'W'}${p.rank}-${code}`;
}

/** A certificate number as the app takes it from a link or a route: anything else is refused before any lookup. */
export function isCertificateNumber(v: unknown): v is string {
  return typeof v === 'string' && NUMBER_RX.test(v);
}

/** The day it is issued: the 1st of the month after (boards close at 00:00 IST on the 1st). */
export function certificateIssuedOn(month: string): string {
  const [y, mo] = month.split('-').map(Number) as [number, number];
  const k = y * 12 + mo; // the next month, 0-based
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}-01`;
}

/** "Nel-Certificate-2026-11-Grower-2nd": ASCII only, so it saves the same on every phone and folder. */
export function certificateFileBase(c: { month: string; who: BoardWho; rank: CertRank }): string {
  const ord = ['', '1st', '2nd', '3rd'][c.rank];
  return `Nel-Certificate-${c.month}-${c.who === 'grower' ? 'Grower' : 'Watcher'}-${ord}`;
}

/** Text for an HTML page: never markup. */
export function escapeHtml(v: string): string {
  return v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

// ── The medal ───────────────────────────────────────────────────────────────────────────────────────────────

/** Light, base, shadow and ink of each place's metal. */
export const CERT_METAL: Record<CertRank, { hi: string; mid: string; lo: string; ink: string; soft: string }> = {
  1: { hi: palette.gold300, mid: palette.gold500, lo: palette.gold700, ink: palette.gold900, soft: palette.gold100 },
  2: { hi: palette.silver50, mid: palette.silver400, lo: palette.silver600, ink: palette.silver900, soft: palette.silver100 },
  3: { hi: palette.bronze300, mid: palette.bronze500, lo: palette.bronze700, ink: palette.bronze900, soft: palette.bronze100 },
};

const f = (n: number) => (Math.round(n * 100) / 100).toString();

/**
 * The rosette in a box of `size` (and 1.32 x size tall with its ribbons): a scalloped rim, a disc, a fine inner
 * ring, two arcs for the words, and two ribbon tails. Shared by the page and the app's medal.
 */
export function sealGeometry(size: number) {
  const c = size / 2;
  const R = size * 0.47;
  const bumps = 22;
  const depth = size * 0.035;
  const pts: string[] = [];
  const steps = bumps * 8;
  for (let i = 0; i <= steps; i++) {
    const a = (2 * Math.PI * i) / steps;
    const rr = R - depth * (0.5 - 0.5 * Math.cos(bumps * a));
    pts.push(`${f(c + rr * Math.cos(a))},${f(c + rr * Math.sin(a))}`);
  }
  const height = size * 1.32;
  const ribbons = [-1, 1].map((sx) => {
    const x = c + sx * size * 0.16;
    const w = size * 0.11;
    return {
      rotate: sx < 0 ? 14 : -14, cx: x, cy: c,
      body: `M${f(x - w)} ${f(c)} L${f(x + w)} ${f(c)} L${f(x + w)} ${f(height - 2)} L${f(x)} ${f(height - size * 0.09)} L${f(x - w)} ${f(height - 2)}Z`,
      shade: `M${f(x - w)} ${f(c)} L${f(x - size * 0.04)} ${f(c)} L${f(x - size * 0.04)} ${f(height - size * 0.05)} L${f(x - w)} ${f(height - 2)}Z`,
    };
  });
  const tr = R * 0.7;
  const br = tr + size * 0.055;
  return {
    size, height, c,
    rim: `M${pts.join(' L')}Z`,
    disc: R * 0.84,
    ring: R * 0.58,
    /** The top words read left to right over the top; the bottom ones under it, upright. */
    topArc: `M${f(c - tr)} ${f(c)} A${f(tr)} ${f(tr)} 0 0 1 ${f(c + tr)} ${f(c)}`,
    bottomArc: `M${f(c - br)} ${f(c)} A${f(br)} ${f(br)} 0 0 0 ${f(c + br)} ${f(c)}`,
    ribbons,
  };
}

/** The sunburst behind the medal: `n` thin wedges round a centre. */
export function rayPaths(cx: number, cy: number, r: number, n = 36): string[] {
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const a = (2 * Math.PI * k) / n;
    const b = a + Math.PI / n;
    out.push(`M${f(cx)} ${f(cy)} L${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))} L${f(cx + r * Math.cos(b))} ${f(cy + r * Math.sin(b))}Z`);
  }
  return out;
}

// ── The page ────────────────────────────────────────────────────────────────────────────────────────────────

/** What the page says, already in the chosen language (the app builds it from its translations). */
export interface CertificateCopy {
  lang: string;
  /** "Certificate of Achievement" */
  title: string;
  /** "Second place · Growers · November 2026" (shown in capitals where the script has them) */
  kicker: string;
  name: string;
  /** "for finishing {place} among growers in Bengaluru in November 2026": {place} is set in bold. */
  line: string;
  place: string;
  /** "398 points", "3 harvests", "28-day streak" */
  stats: string[];
  passage: string;
  signName: string;
  signRole: string;
  issued: string;
  valid: string;
  number: string;
  sealTop: string;
  sealBottom: string;
  ordinal: string;
  /** Said by a screen reader for the whole page. */
  summary: string;
}

export interface CertificatePageOptions {
  rank: CertRank;
  /** @font-face rules for NelSans, NelSerif, NelSign and (when needed) NelTa / NelKn. Built by the app. */
  fontCss: string;
  /** The Nel logo as an <svg> element (built by the app from its logo geometry). */
  logoSvg: string;
}

const SANS = "'NelSans','NelTa','NelKn',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
const SERIF = "'NelSerif','NelTa','NelKn',Georgia,'Times New Roman',serif";
const SIGN = "'NelSign','NelSerif',Georgia,serif";
const u = (n: number) => `calc(var(--u) * ${n})`;

/** The name's size steps down for long nicknames (up to 20 letters), so it always sits on one line. */
export function certificateNameSize(name: string): number {
  const n = [...name].length;
  return n <= 10 ? 62 : n <= 15 ? 52 : 44;
}

/**
 * The certificate (C9): the medal in a sunburst of its own metal, the place and month, the name, "Certificate of
 * Achievement", the line, the record and a few words about Nel; the founder's signature bottom left; the logo above
 * the issue date, lifetime validity and the number bottom right. One A4 landscape page. Every text is escaped.
 */
export function certificateHtml(copy: CertificateCopy, o: CertificatePageOptions): string {
  const m = CERT_METAL[o.rank];
  const e = escapeHtml;
  const g = sealGeometry(190);
  const rays = rayPaths(310, 310, 310).map((d) => `<path d="${d}"/>`).join('');
  // Spaced capitals suit Latin only: spacing breaks Tamil and Kannada letters apart.
  const latin = copy.lang === 'en';
  const ls = latin ? 2.6 : 0.3;
  const line = e(copy.line).replace(e('{place}'), `<b>${e(copy.place)}</b>`);
  const seal = `<svg class="seal" viewBox="0 0 ${g.size} ${f(g.height)}" aria-hidden="true">
<defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m.hi}"/><stop offset=".5" stop-color="${m.mid}"/><stop offset="1" stop-color="${m.lo}"/></linearGradient>
<radialGradient id="sd" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${m.hi}"/><stop offset=".7" stop-color="${m.mid}"/><stop offset="1" stop-color="${m.lo}"/></radialGradient>
<path id="ta" d="${g.topArc}"/><path id="ba" d="${g.bottomArc}"/></defs>
${g.ribbons.map((r) => `<g transform="rotate(${r.rotate} ${f(r.cx)} ${f(r.cy)})"><path d="${r.body}" fill="${m.lo}"/><path d="${r.shade}" fill="${m.mid}" opacity=".55"/></g>`).join('')}
<path d="${g.rim}" fill="url(#sg)"/>
<circle cx="${g.c}" cy="${g.c}" r="${f(g.disc)}" fill="url(#sd)" stroke="${m.hi}" stroke-width="1.2" stroke-opacity=".8"/>
<circle cx="${g.c}" cy="${g.c}" r="${f(g.ring)}" fill="none" stroke="${m.ink}" stroke-opacity=".35" stroke-width="1"/>
<text font-family="${SANS}" font-weight="700" font-size="${latin ? 12.9 : 12}" letter-spacing="${ls}" fill="${m.ink}" text-anchor="middle"><textPath href="#ta" startOffset="50%">${e(copy.sealTop)}</textPath></text>
<text font-family="${SANS}" font-weight="700" font-size="${latin ? 11.8 : 11}" letter-spacing="${ls}" fill="${m.ink}" text-anchor="middle"><textPath href="#ba" startOffset="50%">${e(copy.sealBottom)}</textPath></text>
<text x="${g.c}" y="${f(g.c + 17)}" text-anchor="middle" font-family="${SERIF}" font-weight="600" font-size="57" fill="${m.ink}">${o.rank}<tspan font-size="${copy.ordinal.length > 2 ? 15 : 23}" dy="-25">${e(copy.ordinal)}</tspan></text>
</svg>`;
  return `<!DOCTYPE html><html lang="${e(copy.lang)}" dir="ltr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(copy.title)} · ${e(copy.name)}</title>
<style>
${o.fontCss}
@page{size:A4 landscape;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:${palette.white};-webkit-print-color-adjust:exact;print-color-adjust:exact;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{--u:calc(100vw / 1000);overflow:hidden}
.page{position:relative;width:100vw;height:${u(706)};overflow:hidden;background:${palette.white};color:${palette.black};font-family:${SANS};break-inside:avoid;page-break-after:avoid}
.frame{position:absolute;left:${u(20)};top:${u(20)};right:${u(20)};bottom:${u(20)};border:${u(2)} solid ${palette.beige200};border-radius:${u(18)}}
.rays{position:absolute;left:${u(190)};top:${u(-110)};width:${u(620)};height:${u(620)};fill:${m.soft};opacity:.9}
.fade{position:absolute;left:${u(190)};top:${u(-110)};width:${u(620)};height:${u(620)};border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,0) 0,rgba(255,255,255,0) 22%,${palette.white} 70%)}
.body{position:absolute;left:${u(90)};right:${u(90)};top:${u(40)};display:flex;flex-direction:column;align-items:center;text-align:center}
.seal{width:${u(190)};height:${u(250.8)};display:block}
.kicker{margin-top:${u(14)};font:700 ${u(latin ? 12 : 13)}/1.3 ${SANS};letter-spacing:${latin ? u(4.6) : 'normal'};text-transform:uppercase;color:${palette.grey600}}
.name{margin-top:${u(8)};font-weight:700;letter-spacing:${latin ? u(-2) : 'normal'};line-height:1.04;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.title{margin-top:${u(10)};font:600 ${u(24)}/1.25 ${SERIF}}
.line{margin-top:${u(6)};font:400 ${u(16)}/1.45 ${SANS};color:${palette.grey700};max-width:${u(780)}}
.line b{font-weight:700;color:${palette.black}}
.stats{margin-top:${u(8)};font:600 ${u(14)}/1.4 ${SANS};color:${palette.green700}}
.passage{margin-top:${u(10)};font:400 ${u(13.5)}/1.5 ${SANS};color:${palette.grey600};max-width:${u(580)}}
.foot{position:absolute;left:${u(70)};right:${u(70)};bottom:${u(44)};display:flex;justify-content:space-between;align-items:flex-end}
.sig{display:flex;flex-direction:column;align-items:center;width:${u(250)}}
.sigName{font:italic 500 ${u(30)}/1 ${SIGN};margin-bottom:${u(4)};white-space:nowrap}
.sigLine{height:1px;width:100%;background:${palette.black};opacity:.7}
.sigRole{margin-top:${u(6)};font:500 ${u(11.5)}/1.35 ${SANS};color:${palette.grey600};white-space:nowrap}
.meta{display:flex;flex-direction:column;align-items:flex-end;text-align:right}
.logo{height:${u(34)};width:${u(63.7)};display:block;margin-bottom:${u(10)}}
.metaLine{font:500 ${u(11.5)}/1.6 ${SANS};color:${palette.grey600}}
.num{font-weight:700;color:${palette.black};letter-spacing:${u(0.4)}}
</style></head><body>
<main class="page" role="img" aria-label="${e(copy.summary)}">
<svg class="rays" viewBox="0 0 620 620" aria-hidden="true">${rays}</svg><div class="fade"></div>
<div class="frame"></div>
<div class="body">
${seal}
<div class="kicker">${e(copy.kicker)}</div>
<div class="name" style="font-size:${u(certificateNameSize(copy.name))}">${e(copy.name)}</div>
<div class="title">${e(copy.title)}</div>
<div class="line">${line}</div>
<div class="stats">${copy.stats.map(e).join(' · ')}</div>
<div class="passage">${e(copy.passage)}</div>
</div>
<div class="foot">
<div class="sig"><div class="sigName">${e(copy.signName)}</div><div class="sigLine"></div><div class="sigRole">${e(copy.signRole)}</div></div>
<div class="meta">${o.logoSvg.replace('<svg', '<svg class="logo"')}<div class="metaLine">${e(copy.issued)}</div><div class="metaLine">${e(copy.valid)} · <span class="num">${e(copy.number)}</span></div></div>
</div>
</main></body></html>`;
}
