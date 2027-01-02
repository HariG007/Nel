// Smoke test of the web build in a phone-sized headless browser.
// Taps through every tab and staging tool, flips preview states, takes screenshots and fails on any crash.
// Run from a folder where `playwright` is installed: BASE=http://localhost:8081 SHOTS=/tmp/shots node smoke.mjs
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';


// Hall of Fame texts follow the real clock (IST): last month's certificate, issued on the 1st of this month.
const HOF = (() => {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const ist = new Date(Date.now() + 5.5 * 3600e3);
  const y = ist.getUTCFullYear(); const m = ist.getUTCMonth();
  const last = new Date(Date.UTC(y, m - 1, 1));
  const ly = last.getUTCFullYear(); const lm = last.getUTCMonth();
  return {
    now: `${MONTHS[m]} ${y}`,
    month: `${MONTHS[lm]} ${ly}`,
    issued: `Issued 1 ${MONTHS[m]} ${y}`,
    number: `NEL-HOF-${String(ly).slice(2)}${String(lm + 1).padStart(2, '0')}-G2-`,
  };
})();

const BASE = process.env.BASE ?? 'http://localhost:8081';
const OUT = process.env.SHOTS ?? 'shots';
mkdirSync(OUT, { recursive: true });

const errors = [];
const notes = [];
// The camera sees a looping clip of real microgreens (scripts/fixtures/tray.mjpeg), so the capture checks run on
// realistic frames: good light, in focus, plant-coloured, a little sway between frames.
const FEED = fileURLToPath(new URL('./tray.mjpeg', import.meta.url));
const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(existsSync(FEED) ? [`--use-file-for-fake-video-capture=${FEED}`] : [])],
});
if (!existsSync(FEED)) notes.push('camera fixture missing: using the browser test pattern');
// A Koramangala fix, so the area step can be checked end to end (it must come out as just "Bengaluru").
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, geolocation: { latitude: 12.9352, longitude: 77.6245 }, permissions: ['geolocation', 'camera', 'notifications'] });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') notes.push(`console.error: ${m.text().slice(0, 300)}`); });

let n = 0;
async function shot(name) {
  await page.waitForTimeout(900);
  n += 1;
  await page.screenshot({ path: `${OUT}/${String(n).padStart(2, '0')}-${name}.png` });
  const broke = await page.getByText('Something broke on this screen').count();
  if (broke) errors.push(`error screen shown at ${name}: ${(await page.locator('body').innerText()).slice(0, 600)}`);
}

/** Move the home pager sideways to a fraction of a page (0, 0.5, 1, 2) to check the underline follows. */
async function swipeTo(pages) {
  await page.evaluate((p) => {
    const el = [...document.querySelectorAll('div')].find((d) => d.scrollWidth > d.clientWidth * 2.5 && getComputedStyle(d).overflowX !== 'visible' && d.clientWidth > 300);
    if (el) el.scrollTo({ left: el.clientWidth * p, behavior: 'instant' });
  }, pages);
}

/** Tap the control with this exact label that is really on top at its centre (the player covers the Watch tab). */
/** Text of the small titles showing in top bars (a large title collapsed into its bar, or a page without one). */
async function barTitles() {
  return page.evaluate(() => [...document.querySelectorAll('[data-testid="bar-title"]')].filter((el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const hit = document.elementFromPoint(r.left + Math.min(10, r.width / 2), r.top + r.height / 2);
    return !!hit && el.contains(hit);
  }).map((el) => el.innerText.trim()));
}
/** scrollTop of the main visible vertical scroll view. */
async function mainScrollTop() {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('div')].filter((x) => {
      const r = x.getBoundingClientRect();
      return x.scrollHeight > x.clientHeight + 40 && getComputedStyle(x).overflowY !== 'visible' && r.left > -5 && r.left < 60 && r.width > 300;
    });
    const el = els.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    return el ? Math.round(el.scrollTop) : -1;
  });
}
/** The page panel under a top bar: starts 8 pt (PANEL_GAP) under the bar, full width, 36 px round top corners, one subtle step
 * lighter than the shell behind it, content clipped inside it. */
async function expectFrame(why) {
  const f = await page.evaluate(() => {
    const el = [...document.querySelectorAll('[data-testid="page-frame"]')].find((d) => d.getBoundingClientRect().width > 0);
    if (!el) return null;
    const box = el.parentElement;
    const r = box.getBoundingClientRect();
    const cs = getComputedStyle(box);
    return { top: Math.round(r.top), left: Math.round(r.left), right: Math.round(innerWidth - r.right), radius: cs.borderTopLeftRadius, overflow: cs.overflow, panel: cs.backgroundColor, shell: getComputedStyle(box.parentElement).backgroundColor };
  });
  if (!f) { errors.push(`expected the page panel (${why})`); return; }
  const ok = f.top === 72 && f.left <= 0 && f.right <= 0 && f.radius === '36px' && f.overflow === 'hidden'
    && f.panel === 'rgb(241, 239, 234)' && f.shell === 'rgb(231, 227, 218)';
  if (!ok) errors.push(`the page panel should start under the bar, full width, 36 px round top corners, on the shell colour (${why}): ${JSON.stringify(f)}`);
}
async function expectBarTitle(text, shown, why) {
  let ok = false;
  for (let i = 0; i < 8 && !ok; i++) {
    if (i) await page.waitForTimeout(250);
    ok = (await barTitles()).includes(text) === shown;
  }
  if (!ok) errors.push(`the bar's small title "${text}" should be ${shown ? 'shown' : 'hidden'} (${why}); bars show ${JSON.stringify(await barTitles())}`);
}

async function tapTop(label) {
  // Only when nothing is tappable yet: a chip scrolled off the side of its row (or a row below the fold) is
  // brought into view, then tried again.
  let at = await topPoint(label);
  if (!at) {
    // Centred, so a floating bar at the bottom does not cover it.
    await page.evaluate((l) => {
      const all = [...document.querySelectorAll(`[aria-label="${l}"]`)].filter((el) => el.getBoundingClientRect().width > 0);
      all.at(-1)?.scrollIntoView({ block: 'center', inline: 'center' });
    }, label);
    await page.waitForTimeout(200);
  }
  // Retry for a few seconds: the control may still be re-rendering after the last action.
  for (let i = 0; i < 12 && !at; i++) {
    if (i) await page.waitForTimeout(250);
    at = await topPoint(label);
  }
  if (!at) {
    // Say why: not there, off screen, or what lies over it (the covering element and its test ids).
    const why = await page.evaluate((l) => {
      const els = [...document.querySelectorAll(`[aria-label="${l}"]`)];
      if (!els.length) return 'not on the page';
      return els.map((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0) return 'hidden';
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const ids = [];
        for (let e = hit; e && ids.length < 6; e = e.parentElement) { const id = e.getAttribute('data-testid') || e.getAttribute('aria-label'); if (id) ids.push(id.slice(0, 40)); }
        return `at ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} under ${hit ? hit.tagName.toLowerCase() : 'nothing'} [${ids.join(' < ')}]`;
      }).join('; ');
    }, label).catch(() => '?');
    errors.push(`could not tap "${label}" on top (${why})`);
    await page.screenshot({ path: `${OUT}/fail-${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png` }).catch(() => undefined);
    return;
  }
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(400);
}

async function topPoint(label) {
  return page.evaluate((l) => {
    for (const el of document.querySelectorAll(`[aria-label="${l}"]`)) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.left < 0 || r.right > innerWidth + 1) continue;
      const x = r.left + r.width / 2; const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (hit && (el === hit || el.contains(hit))) return { x, y };
    }
    return null;
  }, label);
}

/** Today's Sprouts player: the sprout on screen ("Sprout 3 of 9" -> 3), or 0 when none is. */
async function sproutAt() {
  return page.evaluate(() => {
    const el = [...document.querySelectorAll('[aria-label^="Sprout "]')].find((d) => { const r = d.getBoundingClientRect(); return r.width > 300 && Math.abs(r.left) < 4; });
    const m = el?.getAttribute('aria-label')?.match(/^Sprout (\d+) of (\d+)/);
    return m ? Number(m[1]) : 0;
  });
}

/** Scroll the player's pager by whole pages (a swipe), or to its end. */
async function sproutSwipe(pages) {
  const info = await page.evaluate((p) => {
    // The player's pager: the horizontal scroller that holds the sprouts.
    const slide = [...document.querySelectorAll('[aria-label^="Sprout "]')].find((d) => /^Sprout \d+ of \d+/.test(d.getAttribute('aria-label') ?? ''));
    let el = slide?.parentElement ?? null;
    while (el && !(el.scrollWidth > el.clientWidth + 10 && getComputedStyle(el).overflowX !== 'visible')) el = el.parentElement;
    if (!el) return 'no pager found';
    const before = el.scrollLeft;
    // Where a finger would leave it after a swipe.
    el.scrollLeft = p === 'end' ? el.scrollWidth : el.scrollLeft + el.clientWidth * p;
    window.__pager = el;
    return `pager ${el.clientWidth}/${el.scrollWidth}, page ${Math.round(slide.getBoundingClientRect().width)}, window ${innerWidth}, from ${before} to ${el.scrollLeft}`;
  }, pages);
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => window.__pager?.scrollLeft);
  return `${info}, then ${after}`;
}

async function expectSelected(label) {
  const sel = await page.getByRole('tab', { name: label, exact: true }).first().getAttribute('aria-selected').catch(() => null);
  if (sel !== 'true') errors.push(`category "${label}" should be selected, aria-selected=${sel}`);
}

/** Scroll the main scroll view by one screen and take another shot. */
async function scrollShot(name, times = 1) {
  for (let i = 1; i <= times; i++) {
    await page.evaluate(() => {
      // Only scroll views that are on screen (the home pager keeps its other pages off to the side).
      const els = [...document.querySelectorAll('div')].filter((d) => {
        const r = d.getBoundingClientRect();
        return d.scrollHeight > d.clientHeight + 40 && getComputedStyle(d).overflowY !== 'visible' && r.left > -5 && r.left < 60 && r.width > 300;
      });
      const el = els.sort((a, b) => b.clientHeight - a.clientHeight)[0];
      if (el) el.scrollBy(0, 640);
    });
    await shot(`${name}-scroll${i}`);
  }
}

/** Bars (tab bar, stack header, Watch header) are solid at the top of a page and glass once content scrolls under them. */
async function expectChrome(bar, state, why) {
  const ok = await page.locator(`[data-testid="${bar}-${state}"]:visible`).first().waitFor({ timeout: 3000 }).then(() => true).catch(() => false);
  if (!ok) errors.push(`${bar} should be ${state} (${why})`);
}
async function expectBar(state, why) { await expectChrome('tab-bar', state, why); }
async function clipShot(name, y, h) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-${name}.png`, clip: { x: 0, y, width: 390, height: h } });
}
async function scrollTop() {
  await page.evaluate(() => {
    for (const d of document.querySelectorAll('div')) {
      const r = d.getBoundingClientRect();
      if (d.scrollTop > 0 && r.left > -5 && r.left < 60 && r.width > 300) d.scrollTo({ top: 0, behavior: 'instant' });
    }
  });
  await page.waitForTimeout(500);
}

/** Today's date in IST, to spot a run that crosses midnight. */
function istDay() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

/** Scroll the main visible scroll view by dy pixels. */
async function scrollMain(dy) {
  await page.evaluate((d) => {
    const els = [...document.querySelectorAll('div')].filter((x) => {
      const r = x.getBoundingClientRect();
      return x.scrollHeight > x.clientHeight + 40 && getComputedStyle(x).overflowY !== 'visible' && r.left > -5 && r.left < 60 && r.width > 300;
    });
    const el = els.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    if (el) el.scrollBy(0, d);
  }, dy);
}

/** Where the main scroll view is: its offset and the largest offset its content allows. */
async function mainScroll() {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('div')].filter((x) => {
      const r = x.getBoundingClientRect();
      return x.scrollHeight > x.clientHeight + 40 && getComputedStyle(x).overflowY !== 'visible' && r.left > -5 && r.left < 60 && r.width > 300;
    });
    const el = els.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    return el ? { y: el.scrollTop, max: el.scrollHeight - el.clientHeight } : { y: 0, max: 0 };
  });
}

/** Watch tucks the tab bar away while scrolling down: a person scrolls up a little to bring it back. */
async function revealTabBar() {
  if (!(await page.locator('[data-testid="tab-bar-hidden"]').count())) return;
  await scrollMain(-60);
  await page.locator('[data-testid="tab-bar-shown"]').first().waitFor({ timeout: 3000 }).catch(() => undefined);
}

/** Close an insight sheet with its own Close button (the scrim is labelled Close too, but it sits under the panel). */
async function closeInsight() {
  const btn = page.locator('[data-testid="sheet-close"]:visible').last();
  try {
    await btn.click({ timeout: 4000 });
  } catch (e) {
    // Say what covers it, then press it anyway so the run can go on.
    const box = await btn.boundingBox().catch(() => null);
    const top = box ? await page.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      if (!el) return 'nothing';
      let a = el; const trail = [];
      while (a && trail.length < 6) { const id = a.getAttribute && a.getAttribute('data-testid'); if (id) trail.push(id); a = a.parentElement; }
      return `${el.tagName} label=${el.getAttribute('aria-label')} role=${el.getAttribute('role')} z=${getComputedStyle(el).zIndex} in [${trail.join(' < ')}]`;
    }, [box.x + box.width / 2, box.y + box.height / 2]) : 'no box';
    errors.push(`could not tap the insight's Close (${String(e.message).split('\n').slice(0, 6).join(' | ').slice(0, 600)}; on top: ${top})`);
    await btn.click({ timeout: 4000, force: true }).catch((x) => errors.push(`forced Close failed too: ${String(x.message).split('\n')[0]}`));
  }
  await page.waitForTimeout(900);
  const left = { panel: await page.locator('[data-testid="sheet-panel"]:visible').count(), route: await page.locator('[data-testid="insight-route"]').count() };
  if (left.panel || left.route) errors.push(`after Close the insight should be gone (panel ${left.panel}, route ${left.route})`);
}

async function tap(label, role) {
  if (role === 'tab') await revealTabBar();
  try {
    const loc = role ? page.getByRole(role, { name: label, exact: true }) : page.getByLabel(label, { exact: true });
    await loc.first().click({ timeout: 8000 });
    await page.waitForTimeout(400);
  } catch (e) {
    errors.push(`could not tap "${label}": ${String(e.message).split('\n')[0]}`);
  }
}

async function fill(label, value) {
  try {
    await page.getByLabel(label, { exact: true }).first().fill(value, { timeout: 8000 });
    await page.waitForTimeout(300);
  } catch (e) {
    errors.push(`could not fill "${label}": ${String(e.message).split('\n')[0]}`);
  }
}

/** Drag a SwipeButton's thumb by a share of its travel with the mouse, then let go. */
async function swipe(id, share) {
  try {
    const track = await page.locator(`[data-testid="${id}"]`).first().boundingBox();
    const thumb = await page.locator(`[data-testid="${id}-thumb"]`).first().boundingBox();
    if (!track || !thumb) throw new Error('no swipe button');
    const x = thumb.x + thumb.width / 2, y = thumb.y + thumb.height / 2;
    const travel = track.width - thumb.width - 8;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + travel * share, y, { steps: 14 });
    await page.mouse.up();
    await page.waitForTimeout(500);
  } catch (e) {
    errors.push(`could not swipe ${id}: ${String(e.message).split('\n')[0]}`);
  }
}

async function tapRx(role, rx) {
  try {
    await page.getByRole(role, { name: rx }).first().click({ timeout: 8000 });
    await page.waitForTimeout(350);
  } catch (e) {
    errors.push(`could not tap ${role} ${rx}: ${String(e.message).split('\n')[0]}`);
  }
}

async function expectText(text, why) {
  const n = await page.getByText(text, { exact: false }).count();
  if (!n) errors.push(`expected to see "${text}" (${why})`);
}

/** Taps the topmost visible element matching a CSS selector (tab screens stay mounted behind each other). */
async function tapTopSel(sel, why) {
  let at = null;
  for (let i = 0; i < 12 && !at; i++) {
    if (i) await page.waitForTimeout(250);
    at = await page.evaluate((q) => {
      const all = [...document.querySelectorAll(q)];
      for (const el of all) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.left < 0 || r.right > innerWidth + 1) continue;
        const x = r.left + r.width / 2; const y = r.top + r.height / 2;
        if (y < 0 || y > innerHeight) continue;
        const hit = document.elementFromPoint(x, y);
        if (hit && (el === hit || el.contains(hit))) return { x, y };
      }
      // Nothing matching is on screen: scroll the first one on the page into the middle, as a person would, and look
      // again (a match already in view always wins, so this never changes which one is tapped).
      const off = all.find((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth + 1; });
      if (off) off.scrollIntoView({ block: 'center' });
      return null;
    }, sel);
  }
  if (!at) { errors.push(`could not tap ${why}`); return; }
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(400);
}

/** The side drawer, from the menu button of the tab on screen. */
async function openMenu() {
  await tapTopSel('[data-testid="menu-button"]', 'the menu button');
  await page.locator('[data-testid="side-panel"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the menu should open the side drawer'));
  await page.waitForTimeout(350);
}

/** Care is a sheet behind the info button in the Profile header (founder, 30 Dec 2026). */
async function openCare() {
  await openProfile();
  await tapTopSel('[data-testid="profile-care"]', 'the Care button in the Profile header');
  await page.locator('[data-testid="care-feed"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the Profile info button should open Care'));
  await page.waitForTimeout(400);
}

/** Profile lives in the side drawer (the card at its top). Back returns to the tab. */
async function openProfile() {
  await openMenu();
  await tapTopSel('[data-testid="drawer-profile"]', 'the profile card in the drawer');
  await page.waitForTimeout(500);
}

/** Preview controls, from the drawer's staging group. Back returns to the tab. */
/** Closes every toast on screen (they stay 5 to 6 s now and can sit over a button the next step needs). */
async function clearToasts() {
  for (let i = 0; i < 6; i++) {
    const x = page.locator('[data-testid="toast"] [aria-label="Close"]:visible').first();
    if (!(await x.count())) break;
    await x.click({ timeout: 2000 }).catch(() => undefined);
    await page.waitForTimeout(320);
  }
}

async function openDev() {
  await openMenu();
  // Preview controls sit at the foot of the drawer, below the fold since the profile card leads it (27 Dec 2026):
  // scroll it in and let the list settle first, since a press during a scroll is cancelled (as on a phone). Then make
  // sure the page opened, and try once more if not.
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.locator('[aria-label="Preview controls"]:visible').first().scrollIntoViewIfNeeded({ timeout: 4000 }).catch(() => undefined);
    await page.waitForTimeout(500);
    await tapTop('Preview controls');
    const ok = await page.getByText('Streak splash (next snap)').first().waitFor({ timeout: 4000 }).then(() => true, () => false);
    if (ok) return;
    if (!(await page.locator('[data-testid="side-panel"]:visible').count())) await openMenu();
  }
  errors.push('Preview controls should open from the drawer');
}

/** Opens an Accordion by its testID ("acc-days"), unless it is open already. */
async function openAcc(testID, why) {
  const head = page.locator(`[data-testid="${testID}-head"]:visible`).first();
  try {
    await head.scrollIntoViewIfNeeded({ timeout: 6000 });
    if ((await head.getAttribute('aria-expanded')) !== 'true') {
      await head.click({ timeout: 5000 });
      await page.waitForTimeout(550);
    }
    if ((await head.getAttribute('aria-expanded')) !== 'true') errors.push(`${why} should open when tapped`);
  } catch (e) {
    errors.push(`could not open ${why}: ${String(e.message).split('\n')[0]}`);
  }
}

async function scenario(label) {
  await openDev();
  await tap(label);
  await page.goBack();
  await page.waitForTimeout(300);
}

const RUN_THEME = process.env.SMOKE_THEME === 'dark' ? 'dark' : 'light';

try {
  // The run starts in the day theme whatever the hour in Bengaluru (the night theme has its own check at the end).
  // SMOKE_THEME=dark runs every screen in the night theme instead, for a full review of it.
  await page.addInitScript((theme) => {
    try { if (!localStorage.getItem('nel.themeHint.v1')) localStorage.setItem('nel.themeHint.v1', JSON.stringify({ city: 'Bengaluru', force: theme })); } catch { /* private mode */ }
  }, RUN_THEME);
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // The opening moment ("Rise"): the letters rise into the pill, the leaf opens, the tagline settles, a glint runs up
  // the l and flares at its tip; then it lifts away by itself. Watched from the moment it mounts: mid-rise, the leaf
  // opening, the glint, the flare.
  {
    const splash = page.locator('[data-testid="launch-splash"]').first();
    await splash.waitFor({ state: 'attached', timeout: 45000 }).catch(() => undefined);
    if (await splash.count()) {
      for (const [i, ms] of [[1, 380], [2, 520], [3, 260], [4, 220]]) {
        await page.waitForTimeout(ms);
        await page.screenshot({ path: `${OUT}/00-launch-splash-${i}.png` }).catch(() => undefined);
      }
      await splash.waitFor({ state: 'detached', timeout: 6000 }).catch(() => errors.push('the opening splash should lift away by itself'));
    }
  }
  // First launch: Welcome (founder's picks, 26 Dec 2026: the reference layout, W3 watermark, Glass & Ink swipe), then sign-in.
  await page.locator('[data-testid="welcome-pager"]').first().waitFor({ timeout: 10000 }).catch(() => errors.push('first launch should open on Welcome'));
  await page.locator('[data-testid="welcome-watermark-0"]').first().waitFor({ timeout: 4000 }).catch(() => errors.push('Welcome should show its rising watermark'));
  await page.locator('[data-testid="welcome-phone"]').first().waitFor({ timeout: 6000 }).catch(() => errors.push('Welcome should show the phone'));
  await expectText('Grow', 'the first page\'s watermark word');
  // The phone hides 18% of itself behind the card (founder, 26 Dec 2026: a little lower than the reference's 15%).
  {
    const fit = await page.evaluate(() => {
      const ph = document.querySelector('[data-testid="welcome-phone"]')?.getBoundingClientRect();
      const card = document.querySelector('[data-testid="welcome-card"]')?.getBoundingClientRect();
      return ph && card ? (ph.bottom - card.top) / ph.height : -1;
    });
    if (Math.abs(fit - 0.18) > 0.03) errors.push(`the phone should hide 18% behind the card (${fit.toFixed(3)})`);
  }
  // Titles come into focus word by word; the whole title is one heading for screen readers.
  await page.getByLabel('Grow food in 7 days', { exact: true }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('the first welcome slide should say its title'));
  await page.waitForTimeout(900);
  await shot('onb-welcome-1');
  // The logo is drawn as vectors: "ne" and the green l with its leaf.
  {
    const logo = await page.evaluate(() => {
      const svgs = [...document.querySelectorAll('svg')].filter((s) => s.querySelector('path[fill="#1CA144"]') && s.getBoundingClientRect().width > 30);
      return svgs.map((s) => ({ w: Math.round(s.getBoundingClientRect().width), h: Math.round(s.getBoundingClientRect().height), paths: s.querySelectorAll('path').length, pill: !!s.querySelector('rect') }));
    });
    // The wordmark alone, no pill behind it (founder, 26 Dec 2026).
    if (!logo.length || logo[0].pill || logo[0].paths < 3) errors.push(`the first screen should show the logo without its pill (${JSON.stringify(logo)})`);
  }
  // The first screen is quiet: the logo and the tagline, no plant and no greeting.
  {
    const plant = await page.evaluate(() => [...document.querySelectorAll('div')].some((e) => (e.style.backgroundImage || '').includes('scenes/pot') && e.getBoundingClientRect().width > 0));
    if (plant) errors.push('the sign-in screens should not show the plant');
    if (await page.locator('text="Hello" >> visible=true').count()) errors.push('the first screen should not say Hello');
  }
  // The language sits on Welcome from the first second: its sheet switches the screen at once.
  await tapTopSel('[data-testid="welcome-lang"]', 'the language pill');
  await tap('தமிழ், Tamil', 'radio');
  await expectText('உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்', 'screen switches to Tamil at once');
  await shot('onb-language-tamil');
  await tap('English', 'radio');
  await tap('Done', 'button');
  await page.waitForTimeout(500);
  // Primary buttons press like water: the body squashes and tilts toward the finger and rings spread from the
  // touch; the hit area stays where it is. (Releasing here also moves on to the second slide.)
  {
    const btn = page.getByRole('button', { name: 'Continue', exact: true }).first();
    const box = await btn.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.45);
      await page.mouse.down();
      await page.waitForTimeout(160);
      const fx = await btn.evaluate((b) => {
        // Large main actions draw the reference engine on a GL surface once it is ready; otherwise the native water.
        const glRoot = b.querySelector('.ui-water-btn');
        const gl = glRoot?.getAttribute('data-gl') ?? null;
        if (gl === 'on' || gl === 'lit') {
          const body = b.querySelector('.ui-water-btn__body');
          return { gl, moved: !!body && body.style.transform !== '', rings: b.querySelector('canvas.ui-water-btn__canvas') ? 1 : 0 };
        }
        const kids = [...b.querySelectorAll('div')];
        const moved = kids.some((k) => { const t = getComputedStyle(k).transform; return t !== 'none' && t !== 'matrix(1, 0, 0, 1, 0, 0)'; });
        const rings = kids.filter((k) => getComputedStyle(k).borderTopWidth !== '0px' && Number(getComputedStyle(k).opacity) > 0.05 && k.getBoundingClientRect().width > 0).length;
        return { gl, moved, rings };
      });
      console.log(`water press: ${JSON.stringify(fx)}`);
      const after = await btn.boundingBox();
      await shot('water-press');
      await page.waitForTimeout(220);
      await shot('water-rings');
      await page.mouse.up();
      await page.waitForTimeout(180);
      await shot('water-release');
      if (!fx.moved) errors.push('a primary button should squash when pressed (water press)');
      if (fx.rings < 1) errors.push('pressing a primary button should send out rings');
      if (after && (Math.abs(after.width - box.width) > 0.5 || Math.abs(after.x - box.x) > 0.5)) errors.push('the hit area of a water button should not move');
      await page.waitForTimeout(400);
    }
    if (!(await page.getByLabel('One photo a day', { exact: true }).first().isVisible().catch(() => false))) await tap('Continue', 'button');
  }
  // Page 2: the camera lines the plant up with yesterday's outline.
  await page.getByLabel('One photo a day', { exact: true }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('Continue should open the second page'));
  await expectText('Snap', 'the second page has its own watermark word');
  await page.waitForTimeout(900);
  await shot('onb-welcome-2');
  await tap('Continue', 'button');
  await page.getByLabel('Neighbours cheer you on', { exact: true }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('Continue should open the third page'));
  await page.waitForTimeout(2600);
  await shot('onb-welcome-3');
  await tap('Continue', 'button');
  await page.getByLabel('Make the Hall of Fame', { exact: true }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('Continue should open the fourth page'));
  await page.waitForTimeout(2200);
  await shot('onb-welcome-4');
  if (!(await page.locator('[data-testid="welcome-login"]').count())) errors.push('the last page offers Log in where Skip was');
  if (await page.locator('[data-testid="welcome-skip"]:visible').count()) errors.push('Skip goes once the last slide is reached');
  // The last slide starts with a swipe: half way is not enough, all the way is.
  await swipe('welcome-start', 0.3);
  if (await page.getByLabel('Mobile number', { exact: true }).count()) errors.push('a short swipe should spring back, not start');
  await swipe('welcome-start', 1);
  await page.getByLabel('Mobile number', { exact: true }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('swiping to the end should open sign-in'));
  await shot('onb-phone');
  // The watermark belongs to the four welcome pages only, never to sign-in or the steps after it.
  if (await page.locator('[data-testid="flow-watermark"]').count()) errors.push('sign-in should have no watermark');
  // Back from sign-in: the swipe is new again (founder, 26 Dec 2026), thumb at the start, and it works a second time.
  await page.goBack();
  await page.locator('[data-testid="welcome-start"]').first().waitFor({ timeout: 6000 }).catch(() => errors.push('Back from sign-in should return to the last welcome page'));
  await page.waitForTimeout(1400);
  {
    const track = await page.locator('[data-testid="welcome-start"]').first().boundingBox().catch(() => null);
    const thumb = await page.locator('[data-testid="welcome-start-thumb"]').first().boundingBox().catch(() => null);
    if (!track || !thumb || thumb.x - track.x > 12) errors.push(`after Back the swipe thumb should be home (${JSON.stringify({ track, thumb })})`);
  }
  await shot('onb-welcome-back');
  await swipe('welcome-start', 1);
  await page.getByLabel('Mobile number', { exact: true }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('a second swipe after Back should open sign-in'));
  await fill('Mobile number', '5845012210');
  await tap('Send code', 'button');
  await expectText('Enter a 10-digit Indian mobile number', 'invalid number is refused');
  await shot('onb-phone-invalid');
  await fill('Mobile number', '9845012210');
  await tap('Send code', 'button');
  await page.waitForTimeout(800);
  await expectText('+91 98••• ••210', 'code screen shows the masked number');
  // One screen (pick A): the number folds into a card with Edit, the code checks itself (no Verify button).
  if (await page.getByRole('button', { name: 'Verify', exact: true }).count()) errors.push('the code should check itself, with no Verify button');
  await shot('onb-otp');
  await tapTopSel('[data-testid="onb-edit-number"]', 'Edit on the code card');
  await page.getByLabel('Mobile number', { exact: true }).first().waitFor({ timeout: 4000 }).catch(() => errors.push('Edit should open the number again'));
  if ((await page.getByLabel('Mobile number', { exact: true }).first().inputValue().catch(() => '')).replace(/\D/g, '') !== '9845012210') errors.push('Edit should keep the number typed');
  if (!(await page.locator('[data-testid="onb-invite-link"]').count())) errors.push('the invite code waits behind a small link');
  await tap('Send code', 'button');
  await page.waitForTimeout(600);
  await expectText('+91 98••• ••210', 'the same number goes straight back to its code');
  await fill('6-digit code', '111111');
  await page.waitForTimeout(900);
  await expectText('4 tries left', 'wrong code counts down');
  await shot('onb-otp-wrong');
  await fill('6-digit code', '123456');
  await page.waitForTimeout(1500);
  // S03: about you (age gate, nickname, terms) and permissions
  await shot('onb-about');
  // The steps start here (sign-in is not counted): the ring says 1 of 7, the line above the title names the step.
  await page.getByLabel('Step 1 of 7', { exact: true }).first().waitFor({ timeout: 4000 }).catch(() => errors.push('About you should be step 1 of 7 on the ring'));
  await expectText('Step 1 · About you', 'the step name above the title');
  // Your character, one tap: it is what others see instead of a photo (sent with the rest of first launch).
  await tapTopSel('[data-testid="onb-mascot-hedgehog"]', 'a character on About you');
  if ((await page.locator('[data-testid="onb-mascot-hedgehog"]').first().getAttribute('aria-checked')) !== 'true') errors.push('the picked character should be ringed');
  await fill('Date of birth', '01012012');
  await fill('Nickname', 'Suresh');
  await tap('Continue', 'button');
  await expectText('Nel is for adults for now', 'under-18 stop screen');
  await shot('onb-too-young');
  await tap('I typed the wrong date', 'button');
  await fill('Date of birth', '31021995');
  await tap('Continue', 'button');
  await expectText('Enter a real date', 'impossible date is refused');
  await expectText('Please accept to continue', 'terms are required');
  await shot('onb-about-errors');
  await fill('Date of birth', '05081995');
  await tap('I accept the Terms and the Privacy Policy', 'checkbox');
  await tap('Read the short version', 'button');
  await shot('onb-terms-sheet');
  await tap('Done', 'button');
  await tap('Continue', 'button');
  await page.waitForTimeout(400);
  await shot('onb-permissions');
  for (const name of ['Camera', 'Location (area only)', 'Notifications', 'Photos and videos', 'Let watchers see my plant photos']) await tap(name, 'switch');
  await shot('onb-permissions-on');
  await tap('Continue', 'button');
  await page.waitForTimeout(400);
  // S04: area
  await shot('onb-area');
  await fill('Or type your pincode', '012345');
  await expectText('Enter a 6-digit pincode', 'bad pincode is refused');
  await fill('Or type your pincode', '600042');
  await expectText('Chennai · Only your city is kept', 'pincode becomes a city label');
  await shot('onb-area-pincode');
  await fill('Or type your pincode', '110001');
  await expectText('Nel is starting in Karnataka and Tamil Nadu', 'outside the pilot is explained');
  await tap('Mysuru', 'button');
  await tap('Browse only, no location', 'button');
  await expectText('Continue without an area?', 'browse-only asks first');
  await shot('onb-area-browse-sheet');
  await tap('Add my area', 'button');
  await tap('Use my approximate location', 'button');
  await page.waitForTimeout(1500);
  await expectText('From your location', 'GPS becomes a city label');
  await shot('onb-area-gps');
  {
    const body = await page.locator('body').innerText();
    if (/12\.9|77\.6|Koramangala/.test(body)) errors.push('area screen shows something finer than the city');
  }
  await tap('Continue', 'button');
  await page.waitForTimeout(400);
  // S05: what will you grow?
  await shot('onb-plants');
  await tapRx('checkbox', /^Mustard microgreens\./);
  await tapRx('checkbox', /^Coriander\./);
  await tapRx('checkbox', /^Radish microgreens\./);
  await expectText('You can start 2 plants now', 'a third pick is refused kindly');
  await expectText('Continue (2)', 'button counts the picks');
  await shot('onb-plants-picked');
  await tapRx('button', /^Tulsi/);
  await expectText('Unlocks at 800 XP or your first harvest', 'locked plant explains how it unlocks');
  await shot('onb-plants-locked');
  await tap('Got it', 'button');
  await tap('Continue (2)', 'button');
  // Say hello (step 5): two taps, no typing; the card shows the story exactly as people will see it.
  await page.getByText('Say hello to your neighbours').first().waitFor({ timeout: 6000 }).catch(() => errors.push('growers should say hello after picking plants'));
  await expectText('Pick one above and it appears here.', 'the empty preview says what to do');
  await expectText('Mustard microgreens, Coriander', 'what you grow comes from your plants');
  await tap('Student', 'button');
  await tap('Fresh food at home', 'button');
  await expectText('Student in Bengaluru', 'who you are takes your city');
  await expectText('Fresh food at home.', 'why you grow');
  await shot('onb-story');
  await tap('Continue', 'button');
  // S06: plant guides, one per pick
  await page.waitForTimeout(400);
  await expectText('No fertiliser needed', 'microgreens get no feeding choice');
  await expectText('Shallow tray with drainage holes', 'what you need list');
  await shot('onb-guide-mustard');
  await tap('Already growing', 'tab');
  await tap('One day more', 'button');
  await tap('One day more', 'button');
  await expectText('I planted it 5 days ago', 'days-ago stepper');
  await expectText('Your plant starts on Day 6', 'mid-cycle day');
  await shot('onb-guide-already');
  await tap('Next plant', 'button');
  await page.waitForTimeout(400);
  await expectText('How will you feed it?', 'coriander offers a feeding choice');
  await tapRx('radio', /^Natural/);
  await shot('onb-guide-coriander');
  await scrollShot('onb-guide-coriander', 1);
  await tap('Continue', 'button');
  // S07: reminders and quiet hours
  await page.waitForTimeout(400);
  await expectText('When should we nudge you?', 'reminder step');
  await shot('onb-reminders');
  await tap('9:00 pm – 7:00 am', 'button');
  {
    const dis = await page.getByRole('button', { name: '6:30 am', exact: true }).first().getAttribute('aria-disabled').catch(() => null);
    if (dis !== 'true') errors.push(`6:30 am should be disabled inside 9 pm to 7 am quiet hours, aria-disabled=${dis}`);
  }
  await tap('8:00 am · Double XP', 'button');
  await page.waitForTimeout(700);
  if (!(await page.locator('[aria-label="8:00 am"]').count())) errors.push('the sun arc should follow the reminder time (8:00 am)');
  await tap('Evening misting reminder', 'switch');
  await shot('onb-reminders-set');
  await tap('Finish setup', 'button');
  // S08: first-snap intro
  await page.getByText('Take your Day 6 snap').first().waitFor({ timeout: 10000 }).catch(() => errors.push('expected the first-snap intro for Day 6'));
  await shot('onb-first-snap');
  await tap('I will do it later today', 'button');
  // Garden cards show the day as "6/14" with "Day 6 of 14" in the card's label.
  await page.locator('[aria-label*="Day 6 of"]').first().waitFor({ timeout: 10000 }).catch(() => errors.push('expected a card on "Day 6 of" (already-growing plant starts mid-cycle)'));
  if (!(await page.locator('[aria-label*="Day 1 of"]').count())) errors.push('expected a card on "Day 1 of" (the other plant starts today)');
  if (!(await page.getByRole('button', { name: 'Snap now: Mustard microgreens', exact: true }).count())) errors.push('a due garden card should have a Snap now text button');
  await shot('garden');
  // Today's word on the streak sits first, above the banners (founder's pick S2, 24 Dec 2026).
  {
    const order = await page.evaluate(() => {
      const n = document.querySelector('[data-testid="streak-nudge"]'), b = document.querySelector('[data-testid="garden-promos"]');
      return n && b ? n.getBoundingClientRect().top < b.getBoundingClientRect().top : null;
    });
    if (order === null) errors.push('the Garden should show the streak nudge and the banners');
    else if (!order) errors.push('the streak nudge should sit above the banners');
    await page.locator('[data-testid="streak-nudge"]').first().screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-streak-nudge.png` }).catch(() => undefined);
  }
  // Banners under the search bar: they swipe, move on by themselves, and dots follow (founder, 24 Dec 2026).
  {
    const slides = await page.locator('[data-testid^="promo-"]').count();
    if (slides < 3) errors.push(`the Garden should show its banners (${slides})`);
    const pos = () => page.evaluate(() => {
      const sc = [...document.querySelectorAll('[data-testid="garden-promos"] div')].find((d) => d.scrollWidth > d.clientWidth + 40 && /auto|scroll/.test(getComputedStyle(d).overflowX));
      return sc ? sc.scrollLeft : -1;
    });
    const before = await pos();
    await page.waitForTimeout(6200);
    const after = await pos();
    if (!(after > before)) errors.push(`the banners should move on by themselves (${before} -> ${after})`);
    await page.locator('[data-testid="garden-promos"]').first().screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-garden-promos.png` }).catch(() => undefined);
  }
  // Cards draw smooth (continuous) corners off iOS: one squircle path behind each garden row, with its 24-point arcs.
  {
    const smooth = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="garden-card-"] path')].filter((p) => /a24 24 0 0 1/.test(p.getAttribute('d') ?? '')).length);
    if (!smooth) errors.push('garden cards should draw smooth corners');
  }
  // A quiet dot on Snap while a plant still needs today's snap.
  if (!(await page.locator('[data-testid="tab-dot-snap"]:visible').count())) errors.push('Snap should carry a dot while a plant needs today’s snap');
  // Every icon draws from the current icon font: a glyph drawn in any other font shows as a stray character.
  {
    const bad = await page.evaluate(() => [...document.querySelectorAll('div, span')].filter((el) => {
      if (el.children.length) return false;
      const ch = el.textContent ?? '';
      if (ch.length !== 1 || ch.codePointAt(0) < 0xe000 || ch.codePointAt(0) > 0xf8ff) return false;
      return !/NelSymbols(Fill)?_[0-9a-f]{8}/.test(getComputedStyle(el).fontFamily);
    }).length);
    if (bad) errors.push(`${bad} icons are not drawn from the icon font`);
    const menu = await page.evaluate(() => {
      const b = [...document.querySelectorAll('[aria-label="Menu"]')].find((x) => x.getBoundingClientRect().width > 0);
      return b ? { text: b.innerText.trim(), ok: document.fonts.check('24px ' + getComputedStyle(b.querySelector('div,span') ?? b).fontFamily) } : null;
    });
    if (!menu || menu.text !== String.fromCodePoint(0xe5d2)) errors.push(`the menu button should draw the menu icon: ${JSON.stringify(menu)}`);
  }
  await expectBar('solid', 'garden at the top');
  await expectChrome('appbar', 'solid', 'garden top bar at the top');
  await expectBarTitle('My Garden', true, 'the title lives in the top bar from the start');
  await scrollShot('garden', 1);
  await expectBar('glass', 'garden scrolled under the bar');
  await expectFrame('garden scrolled inside its frame');
  await expectBarTitle('My Garden', true, 'the title stays in the bar while scrolling');
  await clipShot('appbar-collapsed', 0, 140);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-tabbar-glass.png`, clip: { x: 0, y: 700, width: 390, height: 144 } });
  // The fact of the day is the quote card (F1), with no Draft tag.
  {
    const card = page.locator('[data-testid="fact-card"]:visible').first();
    if (!(await card.count())) errors.push('the Garden should show the fact of the day');
    else {
      await card.scrollIntoViewIfNeeded().catch(() => undefined);
      await page.waitForTimeout(300);
      if (/Draft/.test((await card.innerText().catch(() => '')) ?? '')) errors.push('the fact card should not say Draft');
      await card.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-fact-card.png` }).catch(() => undefined);
    }
  }
  // The Garden signs off with the wordmark, a short line and a lawn that grows up from behind the tab bar.
  await page.evaluate(() => {
    const els = [...document.querySelectorAll('div')].filter((d) => d.scrollHeight > d.clientHeight + 40 && getComputedStyle(d).overflowY !== 'visible' && d.getBoundingClientRect().width > 300);
    const el = els.sort((a, b) => b.clientHeight - a.clientHeight)[0];
    if (el) el.scrollTop = el.scrollHeight;
  });
  await page.waitForTimeout(900);
  await expectText('Tiny plants. Big streaks.', 'the Garden footer line');
  {
    const lawn = await page.evaluate(() => {
      const l = [...document.querySelectorAll('[data-testid="lawn"]')].find((x) => x.getBoundingClientRect().height > 0);
      return l ? { top: Math.round(l.getBoundingClientRect().top), bottom: Math.round(l.getBoundingClientRect().bottom), h: innerHeight } : null;
    });
    if (!lawn) errors.push('the Garden should end with the lawn');
    if (!(await page.locator('[data-testid="lawn-grass"]').count())) errors.push('the lawn should show its grass once its layers load');
    else if (Math.abs(lawn.bottom - lawn.h) > 2 || lawn.top > lawn.h - 180) errors.push(`the lawn should fill the bottom of the screen, under the tab bar: ${JSON.stringify(lawn)}`);
  }
  await shot('garden-foot');
  await page.waitForTimeout(1300);
  await clipShot('garden-lawn-sway', 600, 244);
  await scrollTop();
  await expectBar('solid', 'garden back at the top');
  await expectBarTitle('My Garden', true, 'back at the top the title is still in the bar');
  if (await page.locator('[data-testid="page-frame"] [role="heading"]:visible', { hasText: /^My Garden$/ }).count()) errors.push('Garden should have no large title in the page any more');
  // The page panel sits PANEL_GAP (8) under the 64 pt top bar (founder, 27 Dec 2026: a little more air).
  {
    const top = await page.evaluate(() => { const el = [...document.querySelectorAll('[data-testid="page-frame"]')].find((d) => d.getBoundingClientRect().width > 0); return el ? Math.round(el.getBoundingClientRect().top) : null; });
    if (top === null || Math.abs(top - 72) > 2) errors.push(`the page panel should sit 8 pt under the top bar (top ${top}, want 72)`);
  }
  if (await page.locator('[data-testid="watch-search"]').count()) errors.push('Watch should have no search button (it lives in the Garden)');
  // The side drawer (menu button): extras that do not earn a tab. Unbuilt places are listed, disabled, with Soon.
  await tapTop('Menu');
  await page.locator('[data-testid="side-panel"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the menu button should open the side drawer'));
  for (const l of ['Inbox', 'Settings', 'Help']) {
    if (!(await page.getByRole('button', { name: l, exact: true }).count())) errors.push(`the drawer should open ${l}`);
  }
  if (!(await page.getByRole('button', { name: 'Inbox', exact: true }).count())) errors.push('the drawer should open the inbox');
  if (!(await page.getByRole('button', { name: /^Your climb/ }).count())) errors.push('the drawer should open Your climb');
  // No subscription anywhere (founder, 29 Dec 2026).
  if (await page.getByRole('button', { name: /Sprout\+/ }).count()) errors.push('the drawer should have no Sprout+');
  if (!(await page.locator('[data-testid="drawer-profile"]:visible').count())) errors.push('the drawer should open your profile from its top card');
  await page.waitForTimeout(400);
  {
    // You come first (founder, 27 Dec 2026): the profile card sits right under the close button, above Inbox, and
    // scrolls with the list (nothing pinned at the bottom).
    const me = await page.locator('[data-testid="drawer-profile"]:visible').first().boundingBox();
    const inboxRow = await page.getByRole('button', { name: /^Inbox/ }).first().boundingBox();
    if (me && inboxRow && !(me.y + me.height <= inboxRow.y + 1)) errors.push(`the profile card should be the first item, above Inbox (${Math.round(me.y)} vs ${Math.round(inboxRow.y)})`);
    if (me && me.y > 200) errors.push(`the profile card should sit at the top of the drawer (y ${Math.round(me.y)})`);
    await clipShot('drawer-top', 0, 420);
  }
  {
    // Behind the open drawer the app scene zooms out and slides right with round corners.
    const scene = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="app-scene"]');
      if (!el) return null;
      const cs = getComputedStyle(el);
      const m = cs.transform.match(/^matrix\(([^,]+),[^,]+,[^,]+,[^,]+,([^,]+),/);
      return { scale: m ? Number(m[1]) : 1, x: m ? Number(m[2]) : 0, radius: cs.borderTopLeftRadius };
    });
    if (!scene || scene.scale > 0.93 || scene.scale < 0.91 || scene.x < 20 || scene.radius !== '36px') errors.push(`the app should zoom out behind the open drawer: ${JSON.stringify(scene)}`);
  }
  {
    // The drawer takes 88% of the width (a strip stays visible to tap closed).
    const share = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="side-panel"]');
      return el ? el.getBoundingClientRect().width / window.innerWidth : 0;
    });
    if (share < 0.86 || share > 0.9) errors.push(`the drawer should take about 88% of the width (${share.toFixed(2)})`);
  }
  await shot('drawer');
  await tapTop('Close menu');
  await page.waitForTimeout(500);
  if (await page.locator('[data-testid="side-panel"]').count()) errors.push('Close menu should close the drawer');
  {
    const t = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="app-scene"]')).transform);
    if (t !== 'none' && !/^matrix\(1, 0, 0, 1, 0, 0\)$/.test(t)) errors.push(`the app should be back to full size after closing the drawer: ${t}`);
  }
  await tapTop('Menu');
  await tapTop('Streak and freezes');
  await page.waitForTimeout(600);
  if (await page.locator('[data-testid="side-panel"]').count()) errors.push('opening a page from the drawer should close it');
  await expectChrome('header', 'solid', 'the drawer opens Streak and freezes under the stack header');
  await expectBarTitle('Streak and freezes', true, 'an inner page shows its title in the bar from the start');
  await shot('drawer-streak');
  await page.goBack();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-tabbar-solid.png`, clip: { x: 0, y: 700, width: 390, height: 144 } });
  // No Garden / Care toggle any more; Growing near you is gone from the Garden.
  if (await page.getByRole('tab', { name: 'My garden', exact: true }).count()) errors.push('the Garden / Care toggle should be gone');
  if (await page.getByText('Growing near you').count()) errors.push('Growing near you should be gone from the Garden');
  // The Garden header carries the streak now (founder, 27 Dec 2026): no Care button; the pill names the streak and
  // what today needs, and opens the streak calendar.
  if (await page.locator('[data-testid="garden-care"]').count()) errors.push('Care should be gone from the Garden header');
  {
    const pill = page.locator('[data-testid="garden-streak"]:visible').first();
    await pill.waitFor({ timeout: 8000 }).catch(() => errors.push('the Garden header should show the streak pill'));
    const label = (await pill.getAttribute('aria-label').catch(() => '')) ?? '';
    if (!/(\d+ day streak\. (Snapped today|Snap today to keep it|A Freeze covers today)\.|\d+ day streak, resting today\.|No streak yet\.)/.test(label)) errors.push(`the streak pill should say the streak and today (${label})`);
    const icons = await page.locator('[data-testid^="garden-streak-icon-"]').count();
    if (!icons) errors.push('the streak pill should show its icon');
    await shot('garden-streak-pill');
    await pill.click({ timeout: 5000 }).catch(() => errors.push('could not tap the streak pill'));
    await page.locator('[data-testid="streak-calendar"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the streak pill should open the streak calendar'));
    const month = (await page.locator('[data-testid="streak-month"]:visible').first().textContent().catch(() => '')) ?? '';
    if (!/^[A-Z][a-z]+ \d{4}$/.test(month.trim())) errors.push(`the calendar should be titled with the month (${month})`);
    // The fire is a real flame now (founder, 27 Dec 2026): a sprite sheet stepped on the native thread. When it burns or
    // waits, its sheet decodes and its frames move on by themselves.
    {
      const hero = page.locator('[data-testid^="streak-hero-"]:visible').first();
      const id = (await hero.getAttribute('data-testid').catch(() => '')) ?? '';
      if (/-(lit|waiting)$/.test(id)) {
        const probe = () => page.evaluate((tid) => {
          const root = document.querySelector(`[data-testid="${tid}"]`);
          if (!root) return null;
          const imgs = [...root.querySelectorAll('img')].filter((i) => /\/(lit|low)-[sl]\b[^/]*\.webp/.test(i.src));
          const moving = [...root.querySelectorAll('div')].map((d) => getComputedStyle(d).transform).filter((t) => t && t !== 'none');
          return { sheets: imgs.length, decoded: imgs.every((i) => i.complete && i.naturalWidth > 0), moves: moving.join('|') };
        }, id);
        await page.waitForTimeout(400);
        const a = await probe();
        await page.waitForTimeout(370);
        const b = await probe();
        if (!a || !a.sheets) errors.push(`the streak fire should draw its flame from a sprite sheet (${id})`);
        else {
          if (!a.decoded) errors.push('the flame sheet should decode');
          if (a.moves === b?.moves) errors.push('the flame should move on frame by frame');
        }
        await clipShot('streak-hero-fire', 0, 260);
      }
    }
    // The hero is simpler (founder, 27 Dec 2026): no week strip.
    if (await page.locator('[data-testid="streak-week"]').count()) errors.push('the streak hero should have no week strip');
    for (const k of ['done', 'frozen', 'paused', 'missed']) if (!(await page.locator(`[data-testid="streak-total-${k}"]:visible`).count())) errors.push(`the calendar should total ${k}`);
    // Days are not tappable and no words appear under the calendar; each still tells a screen reader how it went.
    {
      const day = page.locator('[data-testid^="streak-day-"]:visible').first();
      const said = (await day.getAttribute('aria-label').catch(() => '')) ?? '';
      if (!/: (Snapped|A Freeze covered it|Repaired with videos|Paused, the streak was safe|Missed|Not snapped yet|Still to come|Before your first snap)$/.test(said)) errors.push(`a calendar day should tell a screen reader how it went (${said})`);
      if ((await day.getAttribute('role').catch(() => null)) === 'button') errors.push('calendar days should not be buttons');
    }
    // The next month is never in reach from this month.
    if ((await page.locator('[data-testid="streak-next"]:visible').first().getAttribute('aria-disabled').catch(() => null)) !== 'true') errors.push('the calendar should not go past this month');
    const prev = page.locator('[data-testid="streak-prev"]:visible').first();
    if ((await prev.getAttribute('aria-disabled').catch(() => 'true')) !== 'true') {
      await prev.click({ timeout: 4000 }).catch(() => errors.push('could not go to the previous month'));
      await page.waitForTimeout(300);
      const before = (await page.locator('[data-testid="streak-month"]:visible').first().textContent().catch(() => '')) ?? '';
      if (before.trim() === month.trim()) errors.push('the previous month arrow should change the month');
      await page.locator('[data-testid="streak-next"]:visible').first().click({ timeout: 4000 }).catch(() => undefined);
    }
    await shot('streak-calendar');
    await page.goBack();
    await page.waitForTimeout(500);
  }
  // Care left the side panel (30 Dec 2026): the Profile header's info button opens it as a sheet.
  await openMenu();
  if (await page.locator('[data-testid="side-panel"] [aria-label="Care"]').count()) errors.push('Care should no longer be a side-panel item');
  await tapTopSel('[data-testid="drawer-profile"]', 'the profile card in the drawer');
  await page.waitForTimeout(500);
  await tapTopSel('[data-testid="profile-care"]', 'the Care button in the Profile header');
  await page.locator('[data-testid="care-feed"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the Profile info button should open Care'));
  await expectText('Feeding plan', 'Care lists feeding');
  await expectText('Freezes ready', 'Care shows the Freezes');
  await shot('home-care');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  // Your intro (30 Dec 2026): an accordion, closed by default; a few lines each, no links, numbers or markup.
  await page.locator('[data-testid="profile-intro"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Profile should show your intro'));
  if ((await page.locator('[data-testid="profile-intro-head"]').first().getAttribute('aria-expanded').catch(() => null)) !== 'false') errors.push('Your intro should start closed');
  await openAcc('profile-intro', 'Your intro');
  if (await page.locator('[data-testid="intro-edit"]:visible').count()) await tapTopSel('[data-testid="intro-edit"]', 'Edit intro');
  else await tapTopSel('[data-testid="intro-write"]', 'Write your intro');
  await page.locator('[data-testid="intro-who"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the intro editor should open'));
  await page.locator('[data-testid="intro-who"]:visible').first().fill('Student in Bengaluru, see nel.app');
  await page.getByText("Links can't go in your intro.").first().waitFor({ timeout: 4000 }).catch(() => errors.push('a link in the intro should be refused'));
  if (/nel\.app/.test((await page.locator('[data-testid="intro-who"]:visible').first().inputValue().catch(() => '')) ?? '')) errors.push('a refused link should not stay in the field');
  await page.locator('[data-testid="intro-who"]:visible').first().fill('Student in Bengaluru. I grow on a small balcony before college.');
  await page.locator('[data-testid="intro-why"]:visible').first().fill('Calm mornings\nand fresh greens for my family');
  await shot('intro-edit');
  await tapTopSel('[data-testid="intro-save"]', 'Save intro');
  await page.getByText('Intro saved').first().waitFor({ timeout: 6000 }).catch(() => errors.push('the intro should save'));
  await expectText('I grow on a small balcony before college.', 'the saved intro shows on Profile');
  await clearToasts();
  await shot('profile-intro');
  await page.goBack();
  await page.waitForTimeout(500);
  await tapRx('button', /^Growing now\./);
  await shot('grow-next');
  await expectChrome('header', 'solid', 'Grow next at the top');
  await expectBarTitle('Grow next', true, 'Grow next shows its title in the bar from the start');
  await scrollShot('grow-next', 2);
  await expectChrome('header', 'solid', 'Grow next: the header stays calm, the content scrolls in its frame');
  await expectFrame('Grow next scrolled inside its frame');
  await expectBarTitle('Grow next', true, 'the title stays in the header while scrolling');
  await clipShot('header-frame', 0, 140);
  await page.goBack();
  await page.waitForTimeout(500);
  await shot('home-back');
  // Step by step (founder, 2 Jan 2027): a new grower sees every section; cheer, follow, spend, Play and the board
  // each open one simple sheet (checked here, after the Garden's own checks, as Watch is first opened) (a badge, a title, one short line, Snap a plant, Not now) until they open.
  {
    const stepSheet = async (action, why, badge, title) => {
      const el = page.locator(`[data-testid="step-sheet-${action}"]`).first();
      const open = await el.waitFor({ timeout: 5000 }).then(() => true, () => false);
      if (!open) { errors.push(`${why} should open the step sheet for ${action}`); return; }
      await page.waitForTimeout(500);
      if (!(await page.getByText(badge, { exact: true }).count())) errors.push(`the ${action} sheet badge should say "${badge}"`);
      if (!(await page.getByText(title, { exact: true }).count())) errors.push(`the ${action} sheet should be titled "${title}"`);
      for (const b of ['Snap a plant', 'Not now']) if (!(await page.getByRole('button', { name: b, exact: true }).count())) errors.push(`the ${action} sheet should offer ${b}`);
      // One short line: never more than two lines of body text.
      const lines = await el.evaluate((n) => {
        const t = [...n.querySelectorAll('div')].find((d) => d.children.length === 0 && d.textContent.length > 10);
        if (!t) return 0;
        const lh = parseFloat(getComputedStyle(t).lineHeight) || 20;
        return Math.round(t.getBoundingClientRect().height / lh);
      }).catch(() => 0);
      if (lines < 1 || lines > 2) errors.push(`the ${action} sheet line should be short (${lines} lines)`);
      await shot(`step-sheet-${action}`);
      await page.getByRole('button', { name: 'Not now', exact: true }).last().click({ timeout: 4000 }).catch(() => errors.push(`Not now should close the ${action} sheet`));
      await page.waitForTimeout(600);
      if (await page.locator(`[data-testid="step-sheet-${action}"]`).count()) errors.push(`the ${action} sheet should close on Not now`);
    };
    // Watch: a new cheer waits for the first snap; nothing is sent.
    await tap('Watch', 'tab');
    await page.waitForTimeout(800);
    const cheer = page.locator('[data-testid="cheer-button"]:visible').first();
    if (await cheer.count()) {
      await cheer.click({ timeout: 5000 }).catch(() => errors.push('could not press a cheer as a new grower'));
      await stepSheet('cheer', 'a cheer before the first snap', 'After your first snap', 'Cheer other growers');
      if (await page.locator('[data-testid="cheer-tray"]').count()) errors.push('a locked cheer should not open the cheer tray');
    } else errors.push('Watch should show plants to cheer for a new grower');
    // Play: the Splash card counts the snaps left, and a tap explains.
    await tap('Play', 'tab');
    await page.waitForTimeout(800);
    const hero = page.locator('[data-testid="splash-hero"]:visible').first();
    if (await hero.count()) {
      const label = (await hero.getAttribute('aria-label')) ?? '';
      if (!label.includes('5 more snaps')) errors.push(`the Splash card should say 5 more snaps for a new grower (${label})`);
      await hero.click({ timeout: 5000 }).catch(() => errors.push('could not press the Splash card'));
      await stepSheet('play', 'Splash before the fifth snap', '5 more snaps', 'Play Splash');
      if (page.url().includes('/splash')) errors.push('a locked Splash should not open the game');
    } else errors.push('Play should show the Splash card');
    // Sprout Credits: Use credits waits for the third snap (the balance itself is always there).
    await openMenu();
    await tapTop('Sprout Credits');
    await page.locator('[data-testid="credit-card"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a new grower should still see the credits card'));
    await page.waitForTimeout(1200);
    await page.getByRole('button', { name: 'Use credits', exact: true }).first().click({ timeout: 5000 }).catch(() => errors.push('could not press Use credits'));
    await stepSheet('spend', 'Use credits before the third snap', '3 more snaps', 'Spend your credits');
    if (await page.getByText('Unlock plants early').count()) errors.push('a locked Use credits should not list what credits buy');
    // The sheet closes from its backdrop too.
    await page.getByRole('button', { name: 'Use credits', exact: true }).first().click({ timeout: 5000 }).catch(() => undefined);
    await page.locator('[data-testid="step-sheet-spend"]').first().waitFor({ timeout: 4000 }).catch(() => undefined);
    await page.waitForTimeout(500);
    await page.mouse.click(20, 60);
    await page.waitForTimeout(700);
    if (await page.locator('[data-testid="step-sheet-spend"]').count()) errors.push('the step sheet should close from its backdrop');
    await page.goBack();
    await page.waitForTimeout(300);
    // The first snap opens cheer and follow: the "now open" card drops in at the top, opens, and tucks away.
    await openDev();
    await tapTop('Steps: 1 snaps');
    await page.goBack();
    const up = page.locator('[data-testid="step-up-social"]').first();
    if (!(await up.waitFor({ timeout: 6000 }).then(() => true, () => false))) errors.push('opening cheer and follow should drop in the now-open card');
    else {
      await page.waitForTimeout(1300);
      const label = (await up.getAttribute('aria-label')) ?? '';
      if (label !== 'Cheer and Follow are open. Your first snap did it.') errors.push(`the now-open card should say what opened (${label})`);
      const box = await up.boundingBox();
      if (!box || box.y < 0 || box.y > 140) errors.push(`the now-open card should sit at the top (${JSON.stringify(box)})`);
      await shot('step-up-card');
      await page.waitForTimeout(4200);
      if (await page.locator('[data-testid="step-up-social"]').count()) errors.push('the now-open card should tuck itself away');
    }
    // Every step open for the rest of the run (it checks each feature in full).
    await openDev();
    await tapTop('Steps: all open');
    await page.goBack();
    await page.waitForTimeout(300);
    await tap('Garden', 'tab');
    await page.waitForTimeout(800);
    await scrollTop();
  }
  await tap('Watch', 'tab');
  await expectChrome('pager-header', 'solid', 'Watch at the top');
  // The title stays in the bar like every tab (founder, 27 Dec 2026); today's cheer goal sits beside it.
  await expectBarTitle('Watch', true, 'Watch keeps its title in the header at the top');
  await page.waitForTimeout(300);
  if (await page.locator('[data-testid="pager-sub"]').count()) errors.push('Watch should have no line under the header any more');
  {
    const goal = page.locator('[data-testid="watch-goal"]:visible').first();
    if (!(await goal.count())) errors.push('the cheer goal should sit in the Watch header');
    else {
      const gl = await goal.getAttribute('aria-label');
      if (!/^Cheer 3 growers today to keep your watcher streak · 0\/3$/.test(gl ?? '')) errors.push(`the cheer goal should say the whole sentence (${gl})`);
      if (!(await page.locator('[data-testid="watch-goal-0-of-3"]').count())) errors.push('the cheer goal should start with no dots filled');
      const gb = await goal.boundingBox();
      const bar = await page.locator('[data-testid="menu-button"]:visible').first().boundingBox();
      if (gb && bar && Math.abs((gb.y + gb.height / 2) - (bar.y + bar.height / 2)) > 2) errors.push('the cheer goal should sit in the header row');
      if (gb && bar && (Math.abs(gb.width - bar.width) > 1 || Math.abs(gb.height - bar.height) > 1)) errors.push(`the cheer goal should be the size of the round buttons (${gb.width}x${gb.height})`);
      await goal.click();
      await page.getByText('Cheer 3 growers today to keep your watcher streak', { exact: false }).first().waitFor({ timeout: 3000 }).catch(() => errors.push('a tap on the cheer goal should say what it means'));
      await clipShot('watch-header-goal', 0, 160);
    }
  }
  await page.getByText('Growers to follow').first().waitFor({ timeout: 6000 }).catch(async () => {
    const txt = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1500);
    errors.push(`expected "Growers to follow" (cold-start suggestions). Page text: ${txt}`);
  });
  await expectText('Welcome Crew', 'Welcome Crew growers are marked in the suggestions');
  // Growers to follow, one at a time (founder, 1 Jan 2027): a Welcome Crew grower first, 5 a session, Skip and Follow.
  {
    const cards = await page.locator('[data-testid="grower-pick"]:visible').count();
    if (cards !== 1) errors.push(`growers to follow should show one card at a time (${cards})`);
    if (!(await page.getByText(/^1 of [1-5]$/).count())) errors.push('the suggestions should count "1 of 5" at most');
    if (!(await page.getByRole('button', { name: /^Divya, Welcome Crew/ }).count())) errors.push('the first suggestion should be the Welcome Crew grower');
    if (!(await page.getByRole('button', { name: 'Skip: Divya' }).count())) errors.push('the card should offer Skip');
    const pick = await page.locator('[data-testid="grower-pick"]:visible').first().boundingBox().catch(() => null);
    if (pick && pick.height > 190) errors.push(`the suggestion card should stay short (${pick.height} dp)`);
    await page.locator('[data-testid="grower-picks"]').first().scrollIntoViewIfNeeded().catch(() => undefined);
    await shot('watch-grower-pick');
  }
  // S13 Grower profile (PRD 6.2, 6.3, 7.9, 16.6): intro story, Wall of cheers, follow, mute, report, block.
  await tapRx('button', /^Divya, Welcome Crew/);
  await page.locator('[data-testid="grower-featured"]').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a suggestion should open the grower profile, marked Featured'));
  // The intro story (pick I7): the first answer in her card; Read Divya's story opens all of it.
  await expectText('Teacher in Coimbatore. My kitchen window is my farm.', 'the first answer of the intro story in her card');
  if (await page.getByText('Why I grow', { exact: true }).count()) errors.push('the rest of the story waits in its sheet');
  await tapTopSel('[data-testid="grower-intro"]', 'the intro story');
  await page.getByText('Why I grow', { exact: true }).first().waitFor({ timeout: 5000 }).catch(() => errors.push("Read Divya's story should open the whole story"));
  await expectText('Featured this week', 'the story sheet says it is featured');
  await shot('grower-story');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await expectText('Coimbatore area', 'city label only');
  await page.locator('[data-testid="grower-hero"]').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the grower profile should use the profile card'));
  await shot('grower');
  await scrollShot('grower', 2);
  // Cheers received opens the Wall of cheers with the opted-in top cheerers; Badges opens them all.
  await tapTopSel('[data-testid="grower-cheers"]', 'the cheers row');
  await page.getByText('Top cheerers: Karthik, Priya').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the cheers row should open the Wall of cheers with top cheerers'));
  await shot('grower-wall');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await tapTopSel('[data-testid="grower-badges"]', 'the badges row');
  await page.getByText('Sprout Scout').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the badges row should open the badges'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await scrollTop();
  await tapTop('Follow');
  await page.getByText('You follow Divya').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Follow should follow'));
  await tapTop('Following');
  await tapTop('Unfollow');
  await page.getByRole('button', { name: 'Follow', exact: true }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('Unfollow should go back to Follow'));
  await tapTop('More options');
  await tapRx('button', /^Mute\./);
  await page.getByText('Muted. Divya is hidden from your feeds.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('mute should say so on the profile'));
  await tapTop('More options');
  await tapRx('button', /^Unmute\./);
  await tapTop('More options');
  await tapRx('button', /^Report\./);
  await tapRx('radio', /^Someone may be at risk/);
  await expectText('call 14416', 'the risk reason shows who to call');
  await shot('grower-report');
  await tapTop('Send report');
  await page.getByText('Thanks. We review reports within 24 hours.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('a report should be confirmed'));
  await tapTop('More options');
  await tapRx('button', /^Block\./);
  await tapTop('Block');
  await page.getByText('You blocked Divya').first().waitFor({ timeout: 5000 }).catch(() => errors.push('block should hide the profile'));
  await shot('grower-blocked');
  await tapTop('Unblock');
  await page.locator('[data-testid="grower-intro"]').first().waitFor({ timeout: 5000 }).catch(() => errors.push('unblock should show the profile again'));
  await page.goBack();
  await page.waitForTimeout(500);
  // Back on Watch: skip Divya and Farhan, then follow Karthik from his card (Following shows for a beat, then the
  // next one comes up).
  for (let i = 0; i < 5; i++) {
    const card = page.locator('[data-testid="grower-pick"]:visible').first();
    const who = ((await card.getByRole('button').first().getAttribute('aria-label').catch(() => '')) ?? '').split(',')[0];
    if (!who) break;
    if (who === 'Karthik') {
      await card.getByRole('button', { name: `Follow: ${who}` }).click({ timeout: 4000 }).catch(() => errors.push(`could not follow ${who} from the card`));
      await page.getByLabel(`Following: ${who}`, { exact: true }).first().waitFor({ timeout: 600 }).catch(() => errors.push('the follow button should turn into Following'));
      await page.waitForTimeout(1100);
      const next = ((await page.locator('[data-testid="grower-pick"]:visible').first().getByRole('button').first().getAttribute('aria-label').catch(() => '')) ?? '').split(',')[0];
      if (next === who) errors.push(`after Follow the next grower should come up (${who})`);
      if (who === 'Karthik') break;
      continue;
    }
    await card.getByRole('button', { name: `Skip: ${who}` }).click({ timeout: 4000 }).catch(() => errors.push(`could not skip ${who}`));
    await page.waitForTimeout(500);
  }
  await shot('watch');

  // S18 Harvest reveal (PRD 7.2): plants you follow that ended this week. Guessing is gone (23 Dec 2026).
  await expectText('Reveals', 'reveal rows on Today');
  await tapRx('button', /^Karthik’s Radish microgreens is ready\./);
  await page.getByText('Wall of cheers').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the harvest reveal should open with the wall of cheers'));
  if (await page.getByText('Your guesses').count()) errors.push('the reveal should have no guesses section');
  await expectBarTitle('Harvest reveal', true, 'the reveal title');
  await shot('reveal');
  // PRD 7.6: "Buy from neighbours" is not built yet; a tap counts interest once.
  await tapTopSel('[data-testid="buy-nearby"]', 'Buy from neighbours');
  await page.getByText('Interest like yours decides what comes next', { exact: false }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('Buy from neighbours should note the interest'));
  await scrollShot('reveal', 2);
  await page.goBack();
  await page.waitForTimeout(600);
  // Meena isn't followed by a new grower, so her Learning reveal isn't listed (reveals are for followers).
  if (await page.getByRole('button', { name: /^What Meena’s Sunflower microgreens taught\./ }).count()) errors.push('a reveal should be listed only for growers you follow');
  // Cheers (founder's pick A + B, 24 Dec 2026; the five and "+" 27 Dec): hold Cheer for the tray, slide and let go;
  // "+" takes any one emoji; double-tap a photo for the green heart; a second cheer on the same plant only says so.
  {
    const btn = page.locator('[data-testid="cheer-button"]').first();
    await btn.evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => undefined);
    await page.waitForTimeout(300);
    const b = await btn.boundingBox();
    if (!b) errors.push('every post should have a Cheer button');
    else {
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(650);
      const tray = page.locator('[data-testid="cheer-tray"]').first();
      if (!(await tray.count())) errors.push('holding Cheer should open the tray');
      for (const k of ['heart', 'adore', 'amazing', 'bravo', 'aww', '__more']) if (!(await page.locator(`[data-testid="cheer-opt-${k}"]`).count())) errors.push(`the tray should offer ${k}`);
      await shot('cheer-tray');
      const o = await page.locator('[data-testid="cheer-opt-adore"]').first().boundingBox();
      if (o) await page.mouse.move(o.x + o.width / 2, o.y + o.height / 2, { steps: 8 });
      await page.waitForTimeout(250);
      await page.mouse.up();
      await page.waitForTimeout(1000);
      const label = await btn.getAttribute('aria-label').catch(() => '');
      if (label !== 'Cheered: Adore') errors.push(`sliding to Adore and letting go should send it (button: ${label})`);
      if (await page.locator('[data-testid="cheer-tray"]').count()) errors.push('the tray should close after a pick');
      await shot('watch-cheered');
      // Like LinkedIn: hold again to change it; a tap takes it back; a tap then gives the default again.
      const b2 = await btn.boundingBox();
      if (b2) {
        await page.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(650);
        const c = await page.locator('[data-testid="cheer-opt-bravo"]').first().boundingBox();
        if (c) await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2, { steps: 8 });
        await page.waitForTimeout(250);
        await page.mouse.up();
        await page.waitForTimeout(1000);
        const changed = await btn.getAttribute('aria-label').catch(() => '');
        if (changed !== 'Cheered: Bravo') errors.push(`holding a cheered button should let you change it (button: ${changed})`);
      }
      // "+": hold, slide to it, let go: the emoji sheet. Words are refused; one emoji is sent at once.
      const holdTo = async (key) => {
        const bb = await btn.boundingBox();
        if (!bb) return false;
        await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(650);
        const m = await page.locator(`[data-testid="cheer-opt-${key}"]`).first().boundingBox();
        if (m) await page.mouse.move(m.x + m.width / 2, m.y + m.height / 2, { steps: 8 });
        await page.waitForTimeout(250);
        await page.mouse.up();
        await page.waitForTimeout(700);
        return !!m;
      };
      if (!(await holdTo('__more'))) errors.push('the tray should end with "+"');
      const any = page.locator('[data-testid="cheer-any-input"]');
      if (!(await any.count())) errors.push('"+" should open the emoji sheet');
      else {
        await shot('cheer-any');
        await any.fill('nice');
        await page.waitForTimeout(200);
        if (!(await page.getByText('Only one emoji, no words').count())) errors.push('the emoji sheet should refuse words');
        if ((await btn.getAttribute('aria-label').catch(() => '')) !== 'Cheered: Bravo') errors.push('words should not change the cheer');
        await any.fill('\u{1F33B}');
        await page.waitForTimeout(900);
        const sun = await btn.getAttribute('aria-label').catch(() => '');
        if (sun !== 'Cheered: \u{1F33B}') errors.push(`typing one emoji should send it (button: ${sun})`);
        if (await page.locator('[data-testid="cheer-any-input"]').count()) errors.push('the emoji sheet should close once an emoji is sent');
        await shot('cheer-any-sent');
        // Again: the last one waits under Recent; a garden favourite is one tap.
        await holdTo('__more');
        if (!(await page.locator('[data-testid="cheer-any-recent-\u{1F33B}"]').count())) errors.push('the emoji sheet should list your recent emoji');
        await page.locator('[data-testid="cheer-any-suggested-\u{1F331}"]').first().click().catch(() => errors.push('could not tap a suggested emoji'));
        await page.waitForTimeout(900);
        const seed = await btn.getAttribute('aria-label').catch(() => '');
        if (seed !== 'Cheered: \u{1F331}') errors.push(`a suggested emoji should send it (button: ${seed})`);
      }
      await btn.click();
      await page.waitForTimeout(900);
      const back = await btn.getAttribute('aria-label').catch(() => '');
      if (back !== 'Cheer') errors.push(`a tap on a cheered button should take it back (button: ${back})`);
      await btn.click();
      await page.waitForTimeout(900);
      const again = await btn.getAttribute('aria-label').catch(() => '');
      if (again !== 'Cheered: Love') errors.push(`a tap after taking it back should cheer the green heart (button: ${again})`);
    }
    // The third shared post (snap days are photo-free cards since 29 Dec 2026), so the sprouts player later still
    // has fresh plants to cheer.
    const photo = page.locator('[data-testid="cheer-photo"]').nth(2);
    await photo.evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => undefined);
    await page.waitForTimeout(300);
    await photo.dblclick().catch(() => errors.push('could not double-tap a post photo'));
    await page.waitForTimeout(250);
    await shot('cheer-double-tap');
    await page.waitForTimeout(900);
    // The Cheer button of that same post: the nearest one above the photo in the page.
    const second = await photo.evaluate((el) => {
      for (let n = el.parentElement; n; n = n.parentElement) {
        const b = n.querySelector('[data-testid="cheer-button"]');
        if (b) return b.getAttribute('aria-label');
      }
      return '';
    }).catch(() => '');
    if (second !== 'Cheered: Love') errors.push(`double-tapping a photo should send the green heart (button: ${second})`);
  }
  // Guessing is gone from the product (23 Dec 2026): no Guess on posts.
  if (await page.getByRole('button', { name: 'Guess', exact: true }).count()) errors.push('posts should have no Guess button');
  await scrollTop();
  await page.waitForTimeout(300);
  await scrollShot('watch', 2);
  await expectChrome('pager-header', 'glass', 'Watch tabs turn to glass once posts scroll under them');
  await expectBarTitle('Watch', true, 'the Watch title stays in the bar while scrolling down');
  await clipShot('watch-header-panel', 0, 220);
  // Watch only: scrolling the feed down tucks the tab bar below the screen; half a second of scrolling up brings
  // it back; turning down before that keeps it away (founder, 31 Dec 2026; the rule is tested in barScroll.test.ts).
  {
    await scrollTop();
    await page.waitForTimeout(300);
    const { max } = await mainScroll();
    if (max < 900) errors.push(`the Watch feed should be long enough to test the tab bar (${max} px of scroll)`);
    else {
      await scrollMain(400);
      await page.waitForTimeout(450);
      if (!(await page.locator('[data-testid="tab-bar-hidden"]').count())) errors.push('scrolling the Watch feed down should hide the tab bar');
      const box = await page.locator('[data-testid="tab-bar-hidden"]').first().boundingBox().catch(() => null);
      if (box && box.y < 844) errors.push(`the hidden tab bar should sit below the screen (top ${Math.round(box.y)})`);
      const pe = await page.locator('[data-testid="tab-bar-hidden"]').first().evaluate((el) => getComputedStyle(el).pointerEvents).catch(() => '');
      if (pe !== 'none') errors.push(`a hidden tab bar should take no taps (pointer-events ${pe})`);
      await shot('watch-bar-hidden');
      // Up, then down again within half a second: it stays away.
      await scrollMain(-80);
      await page.waitForTimeout(200);
      await scrollMain(120);
      await page.waitForTimeout(700);
      if (!(await page.locator('[data-testid="tab-bar-hidden"]').count())) errors.push('turning down within half a second should keep the tab bar hidden');
      // Up for less than half a second: not yet; after it: back.
      await scrollMain(-80);
      await page.waitForTimeout(250);
      if (!(await page.locator('[data-testid="tab-bar-hidden"]').count())) errors.push('the tab bar should wait half a second of scrolling up');
      await page.locator('[data-testid="tab-bar-shown"]').first().waitFor({ timeout: 2000 }).catch(() => errors.push('half a second of scrolling up should bring the tab bar back'));
      await expectBar('glass', 'Watch scrolled under the tab bar');
      await clipShot('watch-tabbar-glass', 700, 144);
      // Down again hides it; the top always shows it.
      await scrollMain(300);
      await page.waitForTimeout(450);
      if (!(await page.locator('[data-testid="tab-bar-hidden"]').count())) errors.push('scrolling down again should hide the tab bar');
      await scrollTop();
      await page.locator('[data-testid="tab-bar-shown"]').first().waitFor({ timeout: 2000 }).catch(() => errors.push('the top of the feed should show the tab bar at once'));
    }
  }
  // After the cheers above, the goal counts them (growers cheered today, up to 3).
  {
    const gl = await page.locator('[data-testid="watch-goal"]:visible').first().getAttribute('aria-label').catch(() => '');
    if (!/^(Watcher streak kept for today|Cheer 3 growers today to keep your watcher streak · [12]\/3)$/.test(gl ?? '')) errors.push(`the cheer goal should count today's cheers (${gl})`);
  }
  await scrollTop();
  await page.waitForTimeout(450);
  // Feed extras (PRD 6.1 cold start, 6.7, 6.9, 6.10).
  await expectText('Invite a friend to grow', 'the cold-start invite');
  // The weather question cards are gone from Watch (founder, 30 Dec 2026).
  if (await page.getByRole('radio', { name: 'Survive', exact: true }).count()) errors.push('Watch should have no weather question cards');
  await page.locator('[data-testid="fact-card"]').first().scrollIntoViewIfNeeded().catch(() => errors.push('the plant fact of the day should sit under the feed'));
  await page.waitForTimeout(300);
  await shot('watch-fact');
  await scrollTop();
  await page.waitForTimeout(400);

  // Skip moves through the picks to Arjun (a followers-only grower) and counts along.
  for (let i = 0; i < 5; i++) {
    const card = page.locator('[data-testid="grower-pick"]:visible').first();
    const who = ((await card.getByRole('button').first().getAttribute('aria-label').catch(() => '')) ?? '').split(',')[0];
    if (!who || who === 'Arjun') break;
    const before = await page.getByText(/^\d of \d$/).first().innerText().catch(() => '');
    await card.getByRole('button', { name: `Skip: ${who}` }).click({ timeout: 4000 }).catch(() => errors.push(`could not skip ${who}`));
    await page.waitForTimeout(500);
    const now = await page.getByText(/^\d of \d$/).first().innerText().catch(() => '');
    if (before && now && Number(now[0]) !== Number(before[0]) + 1) errors.push(`Skip should move on one (${before} → ${now})`);
  }
  // A followers-only grower: request, then cancel.
  await tapRx('button', /^Arjun, /);
  await page.getByText("Only approved followers see Arjun's plants").first().waitFor({ timeout: 8000 }).catch(() => errors.push('a followers-only profile should show the gate'));
  await tapTop('Request to follow');
  await page.getByText('Your request is waiting for Arjun.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('a request should wait for approval'));
  await shot('grower-requested');
  await tapTop('Requested');
  await tapTop('Cancel request');
  await page.getByRole('button', { name: 'Request to follow', exact: true }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('cancelling should go back to Request to follow'));
  await page.goBack();
  await page.waitForTimeout(500);
  // Skip the rest: with all picks done the whole block goes, title included; the invite stays.
  for (let i = 0; i < 5 && (await page.locator('[data-testid="grower-pick"]:visible').count()); i++) {
    const card = page.locator('[data-testid="grower-pick"]:visible').first();
    const who = ((await card.getByRole('button').first().getAttribute('aria-label').catch(() => '')) ?? '').split(',')[0];
    await card.getByRole('button', { name: `Skip: ${who}` }).click({ timeout: 4000 }).catch(() => undefined);
    await page.waitForTimeout(500);
  }
  if (await page.getByText('Growers to follow', { exact: true }).count()) errors.push('with every pick done, "Growers to follow" should go too');
  await expectText('Invite a friend to grow', 'the invite stays when the picks are done');

  // S14 Plant page (PRD 6.6, 6.8): from a post's photo; Grow this too keeps the link to the grower.
  await tapRx('button', /^Divya, Methi microgreens$/);
  await page.getByText('Grown by Divya').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a post photo should open the plant page'));
  if (await page.getByText("The plant's voice today").count()) errors.push("the plant's voice is gone: no voice box on a plant page");
  await expectText('Day by day', 'the day list');
  // Pick 11 (founder, 31 Dec 2026): the grower card holds a round cheer and a round open; Grow this too is pinned below.
  if (!(await page.locator('[data-testid="grower-card"] [data-testid="cheer"]:visible').count())) errors.push('the grower card should hold the cheer button');
  if (!(await page.locator('[data-testid="grower-open"]:visible').count())) errors.push('the grower card should have a round open button');
  if (await page.getByText(/^\d+ cheers$/).locator('visible=true').count()) errors.push('the separate cheers line under the grower should be gone');
  {
    const b = await page.locator('[aria-label="Grow this too"]:visible').last().boundingBox().catch(() => null);
    if (!b || b.y + b.height < 844 - 120) errors.push(`Grow this too should be pinned at the bottom (${b ? Math.round(b.y) : 'none'})`);
  }
  await shot('plant-page');
  await scrollShot('plant-page', 2);
  // Day compare is gone from the product (23 Dec 2026).
  if (await page.getByText('Compare days').count()) errors.push('the plant page should have no Compare days');
  await page.locator('[aria-label="Grow this too"]:visible').last().scrollIntoViewIfNeeded().catch(() => undefined);
  await page.waitForTimeout(300);
  await tapTop('Grow this too');
  await page.getByText('Inspired by Divya.', { exact: false }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('Grow this too should open the guide with "Inspired by Divya"'));
  await shot('start-inspired');
  // Start a plant, the founder's V4: the guide as a journey, three rows that open their sheets.
  {
    if (!(await page.locator('[data-testid="journey"]:visible').count())) errors.push('a plant with a guide should show its journey');
    await tapTopSel('[data-testid="start-row-started"]', 'the Started row');
    await page.getByRole('tab', { name: 'Already growing' }).last().click().catch(() => errors.push('the Started sheet should offer Already growing'));
    await page.waitForTimeout(400);
    await tap('One day more', 'button');
    await page.waitForTimeout(300);
    await page.getByText(/^Your plant starts on Day \d+ of \d+/).first().waitFor({ timeout: 4000 }).catch(() => errors.push('the Started sheet should say which day the plant is on'));
    await shot('start-started-sheet');
    await tapRx('button', /^Done$/);
    await page.waitForTimeout(500);
    if (!(await page.locator('[data-testid="journey-here"]:visible').count())) errors.push('an already-growing plant should be marked on the journey');
    const row = await page.locator('[data-testid="start-row-started"]').first().getAttribute('aria-label').catch(() => '');
    if (!/^Started: .* · Day \d+$/.test(row ?? '')) errors.push(`the Started row should show the day (${row})`);
    await scrollShot('start-journey', 1);
  }
  for (let i = 0; i < 3 && !(await page.locator('[role="tab"][aria-label="Watch"]:visible').count()); i++) {
    await page.goBack();
    await page.waitForTimeout(500);
  }
  await tapRx('button', /^Arjun, [^.]+\. Keerai/);
  await page.getByText('Only approved followers see this plant.').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a followers-only plant should show the gate'));
  await page.goBack();
  await page.waitForTimeout(500);
  await tap('Discover', 'tab');
  await expectSelected('Discover');
  await shot('watch-discover');
  // S12 Discover (PRD 6.1): narrow by plant, stage and language; choices only lead to posts; Clear filters.
  {
    const countOf = async () => {
      const txt = await page.getByText(/^[0-9]+ plants?$/).first().innerText().catch(() => '');
      return Number(txt.split(' ')[0] || NaN);
    };
    await expectText('Find growers by plant, stage and language.', 'the Discover lead');
    const all = await countOf();
    if (!(await page.locator('[data-testid="local-glass"]').count())) errors.push('the Filters button should sit on its frosted patch');
    // The quick row: busiest plants; every filter in the sheet behind the fixed Filters button.
    await tapTop('Filters, none on');
    await tap('ಕನ್ನಡ', 'button');
    await tap('First leaves', 'button');
    await shot('watch-discover-sheet');
    await tapRx('button', /^Show [0-9]+ plants?$/);
    await page.waitForTimeout(400);
    const narrowed = await countOf();
    if (!(narrowed >= 1 && narrowed < all)) errors.push(`Kannada and First leaves should narrow Discover (all ${all}, narrowed ${narrowed})`);
    if (!(await page.getByLabel('Filters, 2 on', { exact: true }).count())) errors.push('the Filters button should count the filters that are on');
    await shot('watch-discover-filtered');
    await tapTop('Remove First leaves');
    const widened = await countOf();
    if (!(widened > narrowed)) errors.push(`removing a quick filter chip should widen the list (${narrowed} to ${widened})`);
    // Filters on: the Filters button splits, and its close half clears everything (no separate Clear row).
    if ((await page.getByLabel('Clear filters', { exact: true }).count()) !== 1) errors.push('Clear filters should live only in the split Filters button');
    await clipShot('watch-discover-split', 150, 260);
    await tapTop('Clear filters');
    await page.waitForTimeout(300);
    if (await page.getByLabel('Clear filters', { exact: true }).count()) errors.push('with no filters on the Filters button should be whole again');
    if ((await countOf()) !== all) errors.push('Clear filters should bring every post back');
    // Closing the sheet without Show keeps what was there.
    await tapTop('Filters, none on');
    await tap('ಕನ್ನಡ', 'button');
    // Escape is Android Back on the web: it closes the sheet (onRequestClose).
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    if ((await countOf()) !== all) errors.push('closing the filter sheet should not apply its draft');
  }
  await tap('Nearby', 'tab');
  await shot('watch-nearby');
  // S11 Nearby (PRD 6.1, 15.7): your city only, nearest band first, a city and a band and nothing finer.
  // A one-time banner explains the city-and-band rule; Dismiss closes it for good.
  await page.getByText(/^Growers near Bengaluru\. We show only a city and a distance band/).first().waitFor({ timeout: 5000 }).catch(() => errors.push('Nearby should open with its privacy banner'));
  await shot('watch-nearby-tip');
  await tapTop('Dismiss');
  await page.waitForTimeout(300);
  if (await page.getByText(/^Growers near Bengaluru\. We show only/).count()) errors.push('Dismiss should close the Nearby banner');
  await tapRx('button', /^Over 5 km · [0-9]+$/);
  await page.waitForTimeout(300);
  {
    // Only what is on screen: the other Watch pages sit beside this one.
    const onScreen = (text) => page.evaluate((t) => [...document.querySelectorAll('div')].filter((d) => {
      if (d.children.length || d.textContent !== t) return false;
      const r = d.getBoundingClientRect();
      if (!(r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight)) return false;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && (hit === d || d.contains(hit));
    }).length, text);
    if (await onScreen('Bengaluru · Under 1 km')) errors.push('the Over 5 km band should hide nearer growers');
    if (!(await onScreen('Bengaluru · Over 5 km'))) errors.push('the Over 5 km band should show its growers');
  }
  await shot('watch-nearby-band');
  // S10 Following (PRD 6.2): follow requests to a followers-only account; approve or decline (silently).
  await openDev();
  await tap('Followers-only', 'button');
  await page.goBack();
  await page.waitForTimeout(400);
  await tap('Watch', 'tab');
  // Following is its own page behind the people button; the button counts waiting requests.
  await page.getByLabel('Following, 2 follow requests', { exact: true }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('the people button should say 2 follow requests'));
  if ((await page.locator('[data-testid="round-badge"]:visible').first().innerText().catch(() => '')) !== '2') errors.push('the people button should show a 2 badge');
  await clipShot('watch-people-badge', 0, 140);
  await tapTop('Following, 2 follow requests');
  await page.getByText('2 follow requests').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the Following page should list the follow requests'));
  // Two quiet tabs and one search over both (founder, 30 Dec 2026); from Watch it opens on Following.
  await page.locator('[data-testid="conn-tab-following"]:visible').first().waitFor({ timeout: 8000 }).catch(() => undefined);
  await page.locator('[data-testid="conn-u_karthik"]:visible').first().waitFor({ timeout: 8000 }).catch(() => undefined);
  if (!(await page.locator('[data-testid="conn-tab-following"][aria-selected="true"]').count())) errors.push('from Watch, the page should open on Following');
  if (!(await page.locator('[data-testid^="conn-"][data-testid*="_"]:visible').count())) errors.push('Following should list the growers you follow');
  await shot('following-requests');
  await tap('Approve Suresh', 'button');
  await page.getByText('Suresh now follows you').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Approve should say Suresh now follows you'));
  await page.getByText('1 follow request', { exact: true }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('one request should be left'));
  await tap('Decline Kavya', 'button');
  await page.getByText('Declined. Kavya is not told.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Decline should be silent and say so'));
  await page.waitForTimeout(600);
  if (await page.getByText(/follow requests?$/).locator(':visible').count()) errors.push('the requests card should go once both are answered');
  await shot('following');
  await tapTopSel('[data-testid="conn-tab-followers"]', 'the Followers tab');
  await page.waitForTimeout(400);
  // This account is new: its only follower is the one it just approved (Suresh); Kavya was declined.
  if (!(await page.locator('[data-testid="conn-u_suresh"]:visible').count())) errors.push('Followers should list the approved follower');
  if (await page.locator('[data-testid="conn-u_kavya"]:visible').count()) errors.push('a declined request should not become a follower');
  // One search over both lists: a grower you follow shows up from the Followers tab.
  await page.locator('[data-testid="conn-search"]:visible').first().fill('karth');
  await page.waitForTimeout(400);
  await expectText('found', 'the search says how many it found');
  if (!(await page.locator('[data-testid="conn-u_karthik"]:visible').count())) errors.push('the search should look in Following too');
  if (await page.locator('[data-testid="conn-u_suresh"]:visible').count()) errors.push('the search should leave out people who do not match');
  await shot('following-search');
  await page.locator('[data-testid="conn-search"]:visible').first().fill('zzzz');
  await expectText('No one found', 'an empty search says so');
  await page.locator('[data-testid="conn-search"]:visible').first().fill('');
  await page.goBack();
  await page.waitForTimeout(500);
  await page.getByLabel('Following', { exact: true }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('with no requests left the people button should drop its badge'));
  // Watch's tabs change only from the tabs (no swiping between pages).
  {
    const locked = await page.evaluate(() => {
      const el = [...document.querySelectorAll('div')].find((d) => d.scrollWidth > d.clientWidth * 2.5 && d.clientWidth > 300);
      return el ? getComputedStyle(el).overflowX : 'none';
    });
    if (locked !== 'hidden') errors.push(`Watch pages should not swipe (overflow-x ${locked})`);
  }
  // The impact card moved to Profile.
  await openProfile();
  await tapTopSel('[data-testid="row-impact"]', 'the impact row');
  await page.getByText('you helped', { exact: true }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('the impact row should open your impact ("you helped")'));
  await shot('profile-impact');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.goBack();
  await page.waitForTimeout(400);
  await openDev();
  await tap('Public', 'button');
  await page.goBack();
  await page.waitForTimeout(400);
  await tap('Watch', 'tab');
  await tap('Today', 'tab');
  await shot('watch-today-again');
  await expectSelected('Today');

  // S09 Today's Sprouts player (PRD 6.1): opens at the tapped sprout, plays 3-second loops, pauses, swipes, ends.
  await tap('Karthik', 'button');
  await page.getByRole('button', { name: 'Close', exact: true }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('the sprout strip should open the player'));
  await page.waitForTimeout(400);
  const first = await sproutAt();
  const opened = Date.now();
  if (!first) errors.push('the player should show a sprout with its position');
  await shot('sprouts');
  await page.waitForTimeout(Math.max(0, 3500 - (Date.now() - opened)));
  if ((await sproutAt()) !== first + 1) errors.push(`the player should move on after 3 seconds (was ${first}, now ${await sproutAt()})`);
  await tapTop('Pause');
  await expectText('84 · lush', 'the vitality score with its word');
  await expectText('Grow this too', 'Grow this too on every sprout');
  await expectText('Paused. Tap to play.', 'a paused player says so');
  const held = await sproutAt();
  await page.waitForTimeout(3400);
  if ((await sproutAt()) !== held) errors.push('a paused player should stay on its sprout');
  await shot('sprouts-paused');
  await tapTop('Play');
  // The Cheer button on the sprout on screen (cheered already from the feed, it says so; otherwise it sends).
  {
    const at = await page.evaluate(() => {
      for (const el of document.querySelectorAll('[data-testid="cheer-button"]')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.left >= 0 && r.right <= innerWidth + 1) return { x: r.left + r.width / 2, y: r.top + r.height / 2, label: el.getAttribute('aria-label') ?? '' };
      }
      return null;
    });
    if (!at) errors.push('the sprout on screen should have a Cheer button');
    // Already cheered from the feed: a tap would take it back, so only an uncheered sprout is tapped.
    else if (!at.label.startsWith('Cheered: ')) await page.mouse.click(at.x, at.y);
  }
  // A cheer is quiet (30 Dec 2026): the button turns to "Cheered", and no toast says so.
  {
    // The button on the sprout on screen (the web keeps every sprout's page mounted).
    const onScreen = () => page.evaluate(() => {
      for (const el of document.querySelectorAll('[data-testid="cheer-button"]')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.left >= 0 && r.right <= innerWidth + 1) return el.getAttribute('aria-label') ?? '';
      }
      return '';
    });
    let label = await onScreen();
    for (let i = 0; i < 8 && !label.startsWith('Cheered: '); i++) { await page.waitForTimeout(250); label = await onScreen(); }
    if (!label.startsWith('Cheered: ')) errors.push(`cheering in the player should count (${label})`);
  }
  if (await page.getByText(/^(You cheered [A-Z]|Watcher streak: |Watcher streak started)/).count()) errors.push('a cheer should not raise a toast');
  // Holding the cheer button holds the sprout (30 Dec 2026, like Instagram): no next sprout until you let go.
  {
    const at = await page.evaluate(() => {
      for (const el of document.querySelectorAll('[data-testid="cheer-button"]')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.left >= 0 && r.right <= innerWidth + 1) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
      return null;
    });
    if (at) {
      const before = await sproutAt();
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await page.waitForTimeout(3800);
      const during = await sproutAt();
      await shot('sprouts-cheer-hold');
      await page.mouse.up();
      await page.waitForTimeout(300);
      if (during !== before) errors.push(`holding the cheer button should hold the sprout (${before} then ${during})`);
      // Let go on the button: the tray stays for a tap; a tap on the button closes it.
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(400);
    }
  }
  await shot('sprouts-cheered');
  {
    // Swipe while paused, so the 3-second clock cannot move the pager at the same moment.
    await tapTop('Pause');
    await page.waitForTimeout(800);
    const was = await sproutAt();
    const info = await sproutSwipe(1);
    if ((await sproutAt()) !== was + 1) errors.push(`a swipe should show the next sprout (was ${was}, now ${await sproutAt()}; ${info})`);
    const end = await sproutSwipe('end');
    await page.getByText('You are all caught up').first().waitFor({ timeout: 6000 }).catch(() => errors.push(`the player should end with an all-caught-up page (${end})`));
  }
  await shot('sprouts-end');
  await tapTop('Back to Watch');
  await page.waitForTimeout(600);
  // Data saver on mobile data: stills, and autoplay waits for wifi.
  await openDev();
  await tap('Data saver', 'button');
  await tap('On mobile data', 'button');
  await page.goBack();
  await page.waitForTimeout(400);
  await tap('Watch', 'tab');
  await tap('Karthik', 'button');
  await page.getByText('Data saver: autoplay waits for wifi.', { exact: false }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('data saver should say autoplay waits for wifi'));
  {
    const at = await sproutAt();
    await page.waitForTimeout(3400);
    if ((await sproutAt()) !== at) errors.push('data saver on mobile data should not autoplay');
  }
  await shot('sprouts-data-saver');
  await tapTop('Close');
  await page.waitForTimeout(500);
  await openDev();
  await tap('Data saver', 'button');
  await tap('On mobile data', 'button');
  await page.goBack();
  await page.waitForTimeout(400);
  // No poll card in My Garden (founder, 2 Jan 2027), even when one is due: polls live in Play only.
  {
    await openDev();
    await tapTop('Polls: My Garden card due');
    await page.goBack();
    await page.waitForTimeout(300);
    await tap('Garden', 'tab');
    await page.waitForTimeout(1200);
    if (await page.locator('[data-testid="garden-poll"]').count()) errors.push('My Garden should show no poll card');
    // Visible text only: Play (a mounted tab behind) has its own poll.
    const pollOnScreen = await page.evaluate(() => [...document.querySelectorAll('div')].some((d) => {
      if (d.children.length || d.textContent !== 'What should Nel add for your city?') return false;
      const r = d.getBoundingClientRect();
      if (r.width === 0 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!top && (top === d || d.contains(top));
    }));
    if (pollOnScreen) errors.push('My Garden should not ask the marketplace poll');
    await scrollTop();
  }
  // My Garden's sky (founder, 2 Jan 2027): the time of day at the city and the weather over it, behind the header.
  {
    const GARDEN_TITLE = 'My Garden';
    const skyState = async (chips, want, name) => {
      await openDev();
      // By role and name, waiting until nothing (a toast from the chip before) covers the next one.
      for (const c of chips) {
        const chip = page.getByRole('button', { name: c, exact: true }).first();
        await chip.scrollIntoViewIfNeeded().catch(() => undefined);
        await chip.click({ timeout: 8000 }).catch(() => errors.push(`could not press the preview chip ${c}`));
        await page.waitForTimeout(150);
      }
      await page.goBack();
      await page.waitForTimeout(300);
      await tap('Garden', 'tab');
      const el = page.locator(`[data-testid="${want}"]`).first();
      await el.waitFor({ state: 'attached', timeout: 8000 }).catch(() => errors.push(`My Garden's header should show the sky ${want}`));
      await page.waitForTimeout(1600);
      await shot(name);
    };
    await skyState(['Sky time: night', 'Sky: storm'], 'sky-night-storm', 'garden-sky-night-storm');
    {
      // Light title over the dark sky; the sky sits behind the bar (it never takes a tap).
      const tone = await page.evaluate((want) => { const el = [...document.querySelectorAll('[data-testid="bar-title"] *')].find((e) => e.children.length === 0 && (e.textContent ?? '').trim() === want && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().left >= 0 && e.getBoundingClientRect().left < innerWidth); return el ? getComputedStyle(el).color : ''; }, GARDEN_TITLE).catch(() => '');
      if (!/rgb\(255, 255, 255\)/.test(tone)) errors.push(`the Garden title should turn light over a night sky (${tone})`);
      const pe = await page.locator('[data-testid="sky-night-storm"]').first().evaluate((n) => getComputedStyle(n).pointerEvents).catch(() => '');
      if (pe && pe !== 'none') errors.push(`the sky should never take a tap (${pe})`);
      await page.locator('[data-testid="garden-search"]:visible').first().click({ timeout: 4000 }).catch(() => errors.push('the search button should still work over the sky'));
      await page.waitForTimeout(500);
      await page.goBack();
      await page.waitForTimeout(400);
    }
    await skyState(['Sky time: morning', 'Sky: rain'], 'sky-morning-rain', 'garden-sky-morning-rain');
    await skyState(['Sky time: evening', 'Sky: fog'], 'sky-evening-fog', 'garden-sky-evening-fog');
    await skyState(['Sky time: afternoon', 'Sky: clear'], 'sky-afternoon-clear', 'garden-sky-afternoon-clear');
    {
      const tone = await page.evaluate((want) => { const el = [...document.querySelectorAll('[data-testid="bar-title"] *')].find((e) => e.children.length === 0 && (e.textContent ?? '').trim() === want && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().left >= 0 && e.getBoundingClientRect().left < innerWidth); return el ? getComputedStyle(el).color : ''; }, GARDEN_TITLE).catch(() => '');
      if (/rgb\(255, 255, 255\)/.test(tone)) errors.push('the Garden title should be dark over a day sky');
    }
    // Back to the sample reading and the real sun.
    await openDev();
    await tapTop('Sky: sample');
    await tapTop('Sky time: the sun');
    await page.goBack();
    await page.waitForTimeout(300);
  }
  await tap('Play', 'tab');
  // Part 30 (S34): polls (results only after voting), Notify me, a growers-only question, closed results, the ideas board.
  {
    const card = page.locator('[data-testid="poll-p_market"]').first();
    await card.waitFor({ timeout: 8000 }).catch(() => errors.push('Play should show the open polls'));
    await page.waitForTimeout(400);
    await shot('play');
    if (await card.locator('text=/\\d+%/').count()) errors.push('results should stay hidden until you vote');
    await expectText('For growers', 'the grower-only question is marked');
    await expectText('Voting does not promise a launch.', 'the honest line on a build poll');
    // Splash now leads Play: bring the poll's Notify me to the middle, clear of the floating tab bar.
    await page.locator('[data-testid="poll-p_market-notify"]:visible').first().evaluate((el) => el.scrollIntoView({ block: 'center' })).catch(() => undefined);
    await page.waitForTimeout(300);
    await tapTopSel('[data-testid="poll-p_market-notify"]', 'Notify me when live');
    await page.getByText('We will tell you if it goes live.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Notify me should confirm'));
    await card.getByRole('radio', { name: 'Swap seeds and saplings', exact: true }).click({ timeout: 8000 }).catch((e) => errors.push(`could not vote: ${String(e.message).split('\n')[0]}`));
    await card.locator('text=/\\d+%/').first().waitFor({ timeout: 6000 }).catch(() => errors.push('voting should show the results'));
    await page.waitForTimeout(700);
    await expectText('1,010 votes', 'the total after voting');
    await expectText('Built only if 30% of active people in Bengaluru want it and 200 tap Notify me. Now 22% and 141.', 'the threshold and the city now');
    await shot('play-voted');
    await scrollShot('play', 3);
    await tapRx('button', /^Vote for Voice tips in Tamil and Kannada, 241$/);
    await page.waitForTimeout(500);
    if (!(await page.getByRole('button', { name: /^Vote for Voice tips in Tamil and Kannada, 242$/ }).count())) errors.push('an upvote should count once');
    await shot('play-ideas');
    await scrollTop();
  }
  // Part 34: Search from the Garden: plants by a typed-in-English kitchen name, problems for my plants, growers by nickname.
  {
    await tap('Garden', 'tab');
    await page.waitForTimeout(400);
    // Search is a round button in the bar beside the streak, like Watch's; no search bar row in the page (29 Dec 2026).
    {
      const sb = await page.locator('[data-testid="garden-search"]:visible').first().boundingBox();
      const menu = await page.locator('[data-testid="menu-button"]:visible').first().boundingBox();
      const pill = await page.locator('[data-testid="garden-streak"]:visible').first().boundingBox();
      if (!sb) errors.push('the Garden bar should have a search button');
      else {
        if (menu && Math.abs((sb.y + sb.height / 2) - (menu.y + menu.height / 2)) > 2) errors.push('the Garden search should sit in the header row');
        if (pill && !(sb.x + sb.width <= pill.x + 1 && pill.x - (sb.x + sb.width) < 16)) errors.push('the Garden search should sit just left of the streak pill');
      }
      if (await page.locator('[data-testid="page-frame"] [aria-label="Search plants and growers"]:visible').count()) errors.push('the Garden page should have no search bar row any more');
      await clipShot('garden-header-search', 0, 150);
    }
    await tapTopSel('[aria-label="Search plants and growers"]', 'the Garden search opens Search');
    const field = page.locator('[data-testid="search-field"]').first();
    await field.waitFor({ timeout: 6000 }).catch(() => errors.push('Search should open with its field'));
    const seen = (text) => page.locator(`text="${text}" >> visible=true`).first();
    await expectText('Try', 'empty Search suggests plants');
    await field.fill('kothamalli');
    await seen('Coriander').waitFor({ timeout: 5000 }).catch(() => errors.push('kothamalli should find Coriander'));
    await shot('search-plant');
    await field.fill('yellow');
    await seen('Yellow leaves').waitFor({ timeout: 5000 }).catch(() => errors.push('a symptom should show under Problems'));
    await field.fill('kar');
    await seen('Karthik').waitFor({ timeout: 6000 }).catch(() => errors.push('kar should find the grower Karthik'));
    await shot('search-grower');
    await field.fill('zzzz');
    await seen('Nothing for “zzzz”').waitFor({ timeout: 5000 }).catch(() => errors.push('no matches should say so'));
    await field.press('Enter');
    await field.fill('');
    await seen('Recent').waitFor({ timeout: 5000 }).catch(() => errors.push('a submitted search is remembered on the phone'));
    await shot('search-recent');
    await page.goBack();
    await page.waitForTimeout(400);
  }

  // Plant Medic and Plant SOS are descoped (founder, 29 Dec 2026): no teaser on Watch, no board in the drawer.
  {
    await tap('Watch', 'tab');
    await page.waitForTimeout(800);
    if (await page.getByRole('button', { name: /^Plants that need a tip/ }).count()) errors.push('Watch should show no Plant Medic teaser');
    await openMenu();
    if (await page.getByRole('button', { name: 'Plant Medic', exact: true }).count()) errors.push('the drawer should have no Plant Medic');
    await tapTop('Close menu');
    await page.waitForTimeout(500);
    // The Splash checks below start on Play.
    await tap('Play', 'tab');
    await page.waitForTimeout(400);
  }

  // Part 32 (S41, S42): Splash leads Play; a 30-second round scored on the server, a bonus once a day; games on the way.
  {
    await scrollTop();
    const hero = page.locator('[data-testid="splash-hero"]:visible').first();
    await hero.waitFor({ timeout: 8000 }).catch(() => errors.push('Play should lead with the Splash card'));
    await expectText("Today's bonus is ready", 'the Splash card says the bonus is open');
    await shot('play-splash-card');
    const notify = page.locator('[data-testid="soon-spot-notify"]:visible').first();
    await notify.scrollIntoViewIfNeeded().catch(() => undefined);
    await notify.click({ timeout: 5000 }).catch(() => errors.push('a coming game should have Notify me'));
    await page.locator('[data-testid="soon-spot"]:visible').getByText('We will tell you').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Notify me should turn into We will tell you'));
    await shot('play-soon');
    await scrollTop();
    await tapTopSel('[data-testid="splash-hero"]', 'the Splash card opens the game');
    await page.getByText('Slide the pot under the falling drops.', { exact: false }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('Splash should open on how to play'));
    await expectText('up to 25 XP and 5 credits', 'the intro says what the bonus is');
    await shot('splash-intro');
    await tapTopSel('[aria-label="Start Splash"]', 'Start');
    const area = page.locator('[data-testid="splash-area"]').first();
    await area.waitFor({ timeout: 8000 }).catch(() => errors.push('Start should open the play area'));
    const box = await area.boundingBox().catch(() => null);
    if (box) {
      const y = box.y + box.height - 40;
      await page.mouse.move(box.x + box.width / 2, y);
      await page.mouse.down();
      let shotTaken = false;
      const until = Date.now() + 45000;
      while (Date.now() < until) {
        if (await page.locator('[data-testid="splash-result"]').count()) break;
        // Follow the lowest drop that is still above the pot.
        const x = await page.evaluate((floor) => {
          let best = null; let low = -1;
          for (const el of document.querySelectorAll('[data-testid^="drop-"]')) {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.bottom > floor) continue;
            if (r.bottom > low) { low = r.bottom; best = r.left + r.width / 2; }
          }
          return best;
        }, box.y + box.height - 30);
        if (x !== null) await page.mouse.move(x, y, { steps: 2 });
        if (!shotTaken && Date.now() > until - 30000) { shotTaken = true; await shot('splash-play'); }
        await page.waitForTimeout(40);
      }
      await page.mouse.up();
    } else errors.push('the play area should have a size');
    const result = page.locator('[data-testid="splash-result"]').first();
    await result.waitFor({ timeout: 10000 }).catch(() => errors.push('a round should end on its result after 30 seconds'));
    await page.getByText(/^\+\d+ XP/).first().waitFor({ timeout: 6000 }).catch(() => errors.push('the first round with points should earn the daily bonus'));
    const pts = await result.locator('text=/^\\d+$/').first().textContent().catch(() => '0');
    console.log(`splash round: ${pts} points`);
    if (!Number(pts)) errors.push('the auto-catch should score some points');
    await shot('splash-result');
    await tapTopSel('[aria-label="Play again"]', 'Play again');
    await page.locator('[data-testid="splash-area"]').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Play again should start a new round'));
    await page.waitForTimeout(3200);
    await tapTopSel('[aria-label="Pause"]', 'Pause');
    await page.locator('[data-testid="splash-paused"]').first().waitFor({ timeout: 4000 }).catch(() => errors.push('Pause should stop the round'));
    await shot('splash-paused');
    await tapTopSel('[aria-label="End round"]', 'End round');
    await page.getByText('Bonus earned today. More rounds are for fun.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('after the bonus, the intro should say more rounds are for fun'));
    await tapTopSel('[aria-label="Done"]', 'close Splash');
    await page.waitForTimeout(600);
    await expectText('Bonus earned today', 'the Splash card shows the bonus was earned');
    await shot('play-splash-done');
  }
  // Profile moved from the tab bar into the drawer; Ranks took its tab.
  if (await page.getByRole('tab', { name: 'Profile', exact: true }).count()) errors.push('Profile should no longer be a tab');
  if (!(await page.getByRole('tab', { name: 'Ranks', exact: true }).count())) errors.push('the tab bar should have Ranks');
  await openProfile();
  await shot('profile');
  // S46 (founder's pick Q3 with P2's card, 24 Dec 2026): one card for you, then rows inside cards. Change the
  // character, then confirm an email to earn the green tick.
  {
    await page.locator('[data-testid="profile-hero"]').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Profile should open on the profile card'));
    await page.getByText(/^Bengaluru · Since /).first().waitFor({ timeout: 5000 }).catch(() => errors.push('the card should say the city and since when'));
    {
      const trust = await page.locator('[data-testid="profile-trust"]').first().getAttribute('aria-label').catch(() => '');
      if (!/Others see only your nickname and city/.test(trust ?? '')) errors.push(`the privacy pill should say what others see (${trust})`);
    }
    for (const r of ['follows', 'grower', 'watcher', 'level', 'badges', 'impact', 'verify']) {
      if (!(await page.locator(`[data-testid="row-${r}"]`).count())) errors.push(`the profile should have the ${r} row`);
    }
    if (await page.locator('[data-testid="profile-verified"]:visible').count()) errors.push('no green tick before the email is confirmed');
    {
      const v = await page.locator('[data-testid="row-verify"]').first().getAttribute('aria-label').catch(() => '');
      if (!/1 of 2 confirmed/.test(v ?? '')) errors.push(`Verification should say 1 of 2 confirmed (${v})`);
    }
    // A boop and a quick run of boops (dizzy) must never break the screen.
    const face = page.locator('[data-testid="profile-mascot"]').first();
    for (let i = 0; i < 5; i++) { await face.click({ timeout: 4000 }).catch(() => undefined); await page.waitForTimeout(120); }
    await shot('profile-mascot-boop');
    await tapTopSel('[data-testid="mascot-edit"]', 'the pencil on the mascot');
    await page.locator('[data-testid="mascot-bunny"]').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the pencil should open the three mascots'));
    await page.locator('[data-testid="mascot-bunny"]').first().click().catch(() => errors.push('could not pick the bunny'));
    await page.waitForTimeout(700);
    if ((await page.locator('[data-testid="mascot-bunny"]').first().getAttribute('aria-checked')) !== 'true') errors.push('the picked mascot should be ringed');
    await shot('profile-mascot-sheet');
    // Men and women too, three of each.
    await page.getByRole('tab', { name: 'Women' }).first().click().catch(() => errors.push('the picker should have a Women group'));
    await page.locator('[data-testid="mascot-woman-scarf"]').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the Women group should show its mascots'));
    await shot('profile-mascot-women');
    await page.getByRole('tab', { name: 'Animals' }).first().click().catch(() => errors.push('the picker should go back to Animals'));
    // Every sheet (founder, 27 Dec 2026; 1 Jan 2027): Edit profile is longer than its start height (85% of the screen), so
    // scrolling its content grows it to full height, filling the screen; a short pull on the handle takes it back.
    {
      const panel = page.locator('[data-testid="sheet-panel"]').last();
      const vh = page.viewportSize()?.height ?? 844;
      const box = await panel.boundingBox().catch(() => null);
      if (!box || box.y < vh * 0.12) errors.push(`Edit profile should open at its start height (${JSON.stringify(box)})`);
      else {
        await page.mouse.move(box.x + box.width / 2, box.y + 220);
        // Growing follows the scroll one way only: small steps never move the panel back down (no juggling).
        const ys = [box.y];
        for (let k = 0; k < 5; k++) {
          await page.mouse.wheel(0, 20);
          await page.waitForTimeout(120);
          const b = await panel.boundingBox().catch(() => null);
          if (b) ys.push(b.y);
        }
        if (ys.some((y, k) => k > 0 && y > ys[k - 1] + 1)) errors.push(`a growing sheet should only move up as it scrolls (${JSON.stringify(ys.map(Math.round))})`);
        await page.mouse.wheel(0, 240);
        await page.waitForTimeout(700);
        const full = await panel.boundingBox().catch(() => null);
        if (!full || full.y > 72) errors.push(`scrolling a long sheet should grow it to full height (${JSON.stringify({ box, full })})`);
        await shot('sheet-full');
        // Full height (1 Jan 2027, like LinkedIn's sheets): a sheet tall enough to reach the top fills the status bar and
        // squares its corners; a shorter one keeps its rounded corners.
        {
          const capped = await page.locator('[data-testid="sheet-cap"]').count();
          if (full && capped && full.y > 60) errors.push(`a sheet that fills the screen should reach its top (y ${full.y})`);
          if (full && !capped && full.y < 1) errors.push('a sheet at the very top should fill the status bar');
        }
        if (full) {
          await page.mouse.move(full.x + full.width / 2, full.y + 10);
          await page.mouse.down();
          for (let k = 1; k <= 8; k++) { await page.mouse.move(full.x + full.width / 2, full.y + 10 + k * 18); await page.waitForTimeout(16); }
          await page.mouse.up();
          await page.waitForTimeout(600);
          const back = await panel.boundingBox().catch(() => null);
          if (!back || Math.abs(back.y - box.y) > 24) errors.push(`a short pull on the handle should take a full sheet back to its start height (${JSON.stringify({ box, back })})`);
          await shot('sheet-back');
        }
      }
    }
    // Edit profile: the nickname and city too. A number for a name is refused; a good name and another city save.
    await fill('Nickname', '9876543210');
    await tapRx('button', /^Done$/);
    await page.getByText('A nickname cannot look like a phone number.').first().waitFor({ timeout: 4000 }).catch(() => errors.push('Edit profile should refuse a nickname like a phone number'));
    await fill('Nickname', 'Suresh K');
    // City is a dropdown grouped by state: closed it shows the city; open, the choices sit right under it.
    if (!(await page.getByRole('button', { name: 'City: Bengaluru' }).count())) errors.push('the city dropdown should show the current city');
    await tapTopSel('[data-testid="city-select"]', 'the city dropdown');
    await expectText('Tamil Nadu', 'the cities are grouped by state');
    await shot('profile-edit-city');
    await tap('Chennai', 'radio');
    if (await page.getByRole('radio', { name: 'Mysuru' }).count()) errors.push('picking a city should close the dropdown');
    if (!(await page.getByRole('button', { name: 'City: Chennai' }).count())) errors.push('the dropdown should show the picked city');
    await shot('profile-edit');
    await tapRx('button', /^Done$/);
    await page.waitForTimeout(600);
    await page.getByLabel('Your character, Bunny').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the hero should show the new mascot'));
    await page.getByText(/^Chennai · Since /).first().waitFor({ timeout: 5000 }).catch(() => errors.push('the card should show the new city'));
    await expectText('Suresh K', 'the card should show the new nickname');
    // Back to Suresh in Bengaluru, as the rest of the run expects.
    await tapTopSel('[data-testid="mascot-edit"]', 'the pencil again');
    await fill('Nickname', 'Suresh');
    await tapTopSel('[data-testid="city-select"]', 'the city dropdown again');
    await tap('Bengaluru', 'radio');
    await tapRx('button', /^Done$/);
    await page.getByText(/^Bengaluru · Since /).first().waitFor({ timeout: 5000 }).catch(() => errors.push('the card should go back to Bengaluru'));
    {
      const row = page.locator('[data-testid="row-verify"]').first();
      await row.scrollIntoViewIfNeeded().catch(() => undefined);
      await row.click({ timeout: 5000 }).catch(() => errors.push('could not open Verification'));
    }
    await tapTopSel('[data-testid="verify-email"]', 'the email row');
    await page.getByText('Add your email', { exact: true }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('the email row should open the email step'));
    await fill('Email address', 'taken@nel.in');
    await tap('Send code', 'button');
    await page.getByText('This is already used by another account.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('an email in use elsewhere should be refused'));
    await fill('Email address', 'Suresh.Grows@gmail.com');
    await tap('Send code', 'button');
    await page.getByText('Sent to s•••••s@gmail.com', { exact: false }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('the code step should show only the masked email'));
    await shot('verify-code');
    await fill('6-digit code', '111111');
    await page.waitForTimeout(900);
    await expectText('4 tries left', 'a wrong code counts down');
    await fill('6-digit code', '123456');
    await page.waitForTimeout(1800);
    await page.goBack();
    await page.waitForTimeout(600);
    await scrollTop();
    await page.locator('[data-testid="profile-verified"]').first().waitFor({ timeout: 6000 }).catch(() => errors.push('the green tick should show once both are confirmed'));
    await shot('profile-verified');
    await tapTopSel('[data-testid="profile-verified"]', 'the green tick');
    await page.getByText("You’re verified", { exact: true }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('the tick should open Verification'));
    await expectText('s•••••s@gmail.com', 'Verification shows the masked email');
    await shot('verify-hub');
    await page.goBack();
    await page.waitForTimeout(500);
  }
  // The progress rows: both streaks, the level (its sheet says how far Level 2 is), the badge book behind its row.
  {
    await expectText('Grower streak', 'the grower streak on Profile');
    await expectText('Watcher streak', 'the watcher streak on Profile');
    await expectText('Level 1', 'the level on Profile');
    await page.getByText(/^[0-9]+ of 10$/).first().waitFor({ timeout: 5000 }).catch(() => errors.push('the badges row should count earned badges'));
    await scrollShot('profile', 3);
    await scrollTop();
    // The level row opens Your climb (1 Jan 2027): brick steps, the vine, you as a pin above your step, one card.
    await tapTopSel('[data-testid="row-level"]', 'the level row');
    await page.locator('[data-testid="climb-scene"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the level row should open Your climb'));
    await page.waitForTimeout(1800); // the steps rise, the vine grows in, the pin drops
    {
      const steps = await page.locator('[data-testid^="climb-step-"]:visible').count();
      if (steps !== 6) errors.push(`the climb should draw six steps (saw ${steps})`);
      const pin = await page.locator('[data-testid="climb-pin"]').first().getAttribute('aria-label').catch(() => null);
      if (!/^You are on Level 1, [0-9]+% of the way to Level 2\.$/.test(pin ?? '')) errors.push(`the pin should say where you are (${pin})`);
      const art = await page.evaluate(() => [...document.querySelectorAll('img')].filter((i) => /step-[0-5]|plinth|medal-(done|now|ahead)/.test(i.src) && /climb/.test(i.src)).map((i) => i.naturalWidth));
      if (art.length < 13 || art.some((w) => !w)) errors.push(`the climb art should load: six steps, six medals and the plinth (${JSON.stringify(art)})`);
      await page.getByText(/^(\+[0-9,]+ credits|New plants|Plant slot [0-9]) at Level 2$/).first().waitFor({ timeout: 5000 }).catch(() => errors.push('the climb card should say what Level 2 gives'));
      await page.getByText(/^[0-9,]+ XP to go$/).first().waitFor({ timeout: 5000 }).catch(() => errors.push('the climb card should say how far Level 2 is'));
      // The pin floats a little above its step: its tip clears the step's top.
      const gap = await page.evaluate(() => {
        const pin = document.querySelector('[data-testid="climb-pin"]'); const step = document.querySelector('[data-testid="climb-step-1"]');
        return pin && step ? Math.round(step.getBoundingClientRect().top - pin.getBoundingClientRect().bottom) : null;
      });
      if (gap === null || gap < 0) errors.push(`the pin should float above its step, not sink into it (gap ${gap})`);
      await shot('climb');
      await page.locator('[data-testid="climb-step-4"]').first().click().catch(() => errors.push('a step should be tappable'));
      await page.waitForTimeout(600);
      if ((await page.locator('[data-testid="climb-step-4"]').first().getAttribute('aria-selected').catch(() => null)) !== 'true') errors.push('the tapped step should be the picked one');
      await page.getByText(/^At [0-9,]+ XP$/).first().waitFor({ timeout: 5000 }).catch(() => errors.push('a level ahead should say at how much XP it opens'));
      await shot('climb-step');
    }
    await page.goBack();
    await page.waitForTimeout(700);
    await tapTopSel('[data-testid="row-badges"]', 'the badges row');
    await page.waitForTimeout(600);
    const tiles = await page.locator('[data-testid="badge-tile"]:visible').count();
    if (tiles !== 10) errors.push(`See all should show all 10 badges (saw ${tiles})`);
    const first = await page.locator('[data-testid="badge-tile"]:visible').first().getAttribute('aria-label');
    if (!/, earned$/.test(first ?? '')) errors.push(`earned badges should come first (first is "${first}")`);
    await shot('profile-badges-all');
    await page.getByLabel(/^Garden Guardian, [0-6] of 7$/).first().click().catch(() => errors.push('Garden Guardian should show its progress toward 7'));
    await page.getByText('Keep your watcher streak for 7 days.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('a badge should open how to earn it'));
    await page.getByText(/^[0-6] of 7 · [1-7] to go$/).first().waitFor({ timeout: 5000 }).catch(() => errors.push('the badge sheet should show progress and what is left'));
    await shot('profile-badge-sheet');
    await tapRx('button', /^See all$/);
    await page.waitForTimeout(500);
    if (!(await page.locator('[data-testid="badge-tile"]:visible').count())) errors.push('the badge page should go back to all badges');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await scrollTop();
    await tapRx('button', /^Grower streak:/);
    await page.getByText('Streak and freezes').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the grower streak card should open Streak and freezes'));
    await page.goBack();
    await page.waitForTimeout(400);
  }
  // PRD 28a: suggest a feature, report a problem, log out and delete account, all from Profile.
  {
    await tapTop('Suggest a feature. Tell us what would make Nel better for you');
    await page.getByText('Nel grows with the people who use it', { exact: false }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('Profile should open the suggestion page'));
    await shot('feedback-idea');
    const off = await page.getByRole('button', { name: 'Send', exact: true }).first().getAttribute('aria-disabled');
    if (off !== 'true') errors.push(`Send should wait until a topic is picked (aria-disabled ${off})`);
    await tapTop('Ranks and rewards');
    await page.locator('[data-testid="feedback-comment"]').first().fill('A weekly board for my society would be lovely.');
    await tapTop('Report');
    await expectText('Where did it happen? (optional)', 'a problem report asks where');
    if ((await page.getByRole('button', { name: 'Send', exact: true }).first().getAttribute('aria-disabled')) !== 'true') errors.push('switching to a problem should clear the topic');
    await tapTop('A snap was not counted');
    await tapTop('Camera');
    await shot('feedback-problem');
    await tap('Send', 'button');
    await page.getByText(/^Thank you, /).first().waitFor({ timeout: 6000 }).catch(() => errors.push('sending feedback should thank the person'));
    await shot('feedback-sent');
    await tap('Done', 'button');
    await page.waitForTimeout(500);
    await tapTop('Log out');
    await page.getByText('Log out of Nel?').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Log out should ask first'));
    await shot('logout-sheet');
    await tap('Stay', 'button');
    await page.waitForTimeout(500);
    await tapTop('Delete account. Erased for good after 7 days');
    await page.getByText('Before you go').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Delete account should start with what leaves'));
    await shot('delete-1');
    await tap('Continue', 'button');
    await tapTop('I need a break');
    await page.getByText('Going away for a few days?').first().waitFor({ timeout: 5000 }).catch(() => errors.push('a reason should offer its gentler alternative'));
    await shot('delete-2');
    await tap('Continue', 'button');
    if ((await page.getByRole('button', { name: 'Continue', exact: true }).first().getAttribute('aria-disabled')) !== 'true') errors.push('step 3 should wait for DELETE');
    await page.locator('[data-testid="delete-word"]').first().fill('delete');
    await tap('Continue', 'button');
    await page.getByText('Delete your account?').first().waitFor({ timeout: 5000 }).catch(() => errors.push('step 4 should ask the last question'));
    await expectText('erased for good on', 'the last step names the day');
    await shot('delete-4');
    await tap('Keep my garden', 'button');
    await page.waitForTimeout(600);
    await expectText('Grower streak', 'Keep my garden returns to Profile');
  }
  // S47 Leaderboards (Part 25): the wooden podium, ranked rows with movement, your place pinned, scopes,
  // opt-in society board, how points work, and the Hall of Fame.
  await page.goBack(); // Profile, back to the tab
  await page.waitForTimeout(400);
  {
    await tap('Ranks', 'tab');
    // PRD 28a: the first visit in a session opens on the rank reveal: the light comes on, your sprout rises on a
    // pedestal finished for your rank and the number rolls to your place; then the board opens by itself.
    await page.locator('[data-testid="rank-reveal"]').first().waitFor({ timeout: 3000 }).catch(() => errors.push('the first visit to Ranks should open on the rank reveal'));
    await page.getByText('YOUR RANK THIS MONTH').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the reveal should show your rank'));
    // The sprout grows and opens its leaves, then the number settles; the reveal closes itself after a short hold,
    // so it is read while it is up (a slow runner must not miss it).
    {
      const read = () => page.evaluate(() => ({
        n: [...document.querySelectorAll('[data-testid="rank-reveal"] div')].map((d) => d.textContent).find((x) => /^#[0-9]+$/.test(x ?? '')) ?? null,
        art: [...document.querySelectorAll('img')].filter((i) => /pedestal-|spot|glow-|mist-|sprout-stem|sprout-leaf/.test(i.src)).map((i) => i.naturalWidth),
      }));
      let seen = await read();
      for (let i = 0; i < 24 && !(seen.n && seen.art.length >= 7 && seen.art.every((w) => w)); i++) {
        await page.waitForTimeout(120);
        seen = await read();
      }
      await shot('rank-reveal');
      if (!seen.n) errors.push('the reveal should settle on "#<rank>"');
      if (seen.art.length < 7 || seen.art.some((w) => !w)) errors.push(`the reveal art should load: pedestal, light, mist and the growing sprout (${JSON.stringify(seen.art)})`);
    }
    await page.locator('[data-testid="rank-reveal"]').first().waitFor({ state: 'detached', timeout: 6000 }).catch(() => errors.push('the reveal should open the board by itself'));
    await page.locator('[data-testid="podium"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Leaderboards should open with the podium'));
    await page.waitForTimeout(2600); // blocks rise, growers pop in, the crown lands
    // S47b: a new Hall of Fame certificate is nudged once, the first time it is seen (one sheet for all new ones).
    await page.getByText('You made the top 3!').first().waitFor({ timeout: 6000 }).catch(() => errors.push('a new certificate should be nudged on Leaderboards'));
    await expectText(`You finished second place among growers in ${HOF.month}.`, 'the nudge names the place and month');
    await shot('cert-nudge');
    await tap('Later', 'button');
    await page.waitForTimeout(700);
    await shot('leaderboards');
    const art = await page.evaluate(() => [...document.querySelectorAll('img')].filter((i) => /podium|block-|plinth|rays/.test(i.src)).map((i) => i.naturalWidth));
    if (art.length < 5 || art.some((w) => !w)) errors.push(`the podium art should load (${JSON.stringify(art)})`);
    const rows = await page.locator('[data-testid="board-row"]:visible').count();
    // Ranks 4 to 10 always list; rows around my place add more only when I am not last (month-end boards can put me last).
    if (rows < 7) errors.push(`the city board should list ranked rows under the podium (saw ${rows})`);
    const mine = await page.locator('[data-testid="board-mebar"] [aria-label^="Your place"]').first().getAttribute('aria-label', { timeout: 5000 }).catch(() => null);
    if (!/^Your place: [0-9]+\. [0-9]+ points\./.test(mine ?? '')) errors.push(`your place should be pinned at the bottom (${mine})`);
    if (!(await page.locator('[aria-label$="since yesterday"]').count())) errors.push('rows should show movement since yesterday');
    await expectText(HOF.now, 'the board month');
    await page.getByText(/^Resets in [0-9]+ (days|hours|day)$/).first().waitFor({ timeout: 3000 }).catch(() => errors.push('the board should say when it resets'));
    await scrollShot('leaderboards', 2);
    await scrollTop();
    await tapTop('State');
    await page.waitForTimeout(1200);
    if (!(await page.locator('[aria-label="Rows around your place"]').count())) errors.push('far down a board, the rows around you should follow a break');
    await scrollShot('leaderboards-state', 3);
    await scrollTop();
    await tapTop('Friends');
    await page.waitForTimeout(1200);
    if (!(await page.locator('[data-testid="board-me"]:visible, [data-testid="podium"] [aria-label*="You,"]').count())) errors.push('you should be on the Friends board');
    await page.getByRole('tab', { name: 'Watchers' }).first().click().catch(() => errors.push('the Watchers switch should be there'));
    await page.waitForTimeout(1500);
    await shot('leaderboards-watchers');
    await page.getByRole('tab', { name: 'Growers' }).first().click().catch(() => undefined);
    await tapTop('Society');
    await page.getByText('Join your society board').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the society board should ask you to join first'));
    await tap('Choose a society', 'button');
    await page.getByText('Green Acres, Tower B').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the society sheet should list nearby societies'));
    await expectText('3 so far · opens at 5', 'a society under 5 people says when its board opens (PRD 16.8)');
    await shot('leaderboards-join');
    await tapTop('Green Acres, Tower B. 28 people');
    await page.getByText('Your board: Green Acres, Tower B').first().waitFor({ timeout: 6000 }).catch(() => errors.push('joining should open the society board'));
    await page.waitForTimeout(1200);
    await shot('leaderboards-society');
    await tapTop('Per plant');
    await page.waitForTimeout(1200);
    await shot('leaderboards-plant');
    await tapTop('City');
    await page.waitForTimeout(800);
    await tap('How points work', 'button');
    await page.getByText('Boards reset at 12 am IST on the 1st. The top 10 join the Hall of Fame and earn a badge.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('How points work should explain the reset'));
    await shot('leaderboards-how');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    // A certificate not saved yet puts a dot on the Hall of Fame button.
    await tapTop('Hall of Fame. A certificate is waiting for you.');
    await page.getByText(HOF.month, { exact: true }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('the Hall of Fame should list last month'));
    // Your certificate (also last month) can show before the months do: wait for a winner card.
    await page.getByText('Winner', { exact: true }).first().waitFor({ timeout: 8000 }).catch(() => undefined);
    if ((await page.getByText('Winner', { exact: true }).count()) < 3) errors.push('each Hall of Fame month should show its winner');
    {
      // The winner leads the list: the gap under it is the gap between rows (founder, 29 Dec 2026). The rows slide in
      // one after another, so measure once they have settled (two reads 300 ms apart agree).
      const measure = () => page.evaluate(() => {
        const w = [...document.querySelectorAll('[data-testid="hall-winner"]')].find((e) => e.getBoundingClientRect().height > 0);
        if (!w || !w.parentElement) return null;
        const kids = [...w.parentElement.children].filter((e) => e.getBoundingClientRect().height > 0).slice(0, 4).map((e) => e.getBoundingClientRect());
        return kids.slice(1).map((r, i) => Math.round(r.top - kids[i].bottom));
      });
      let gaps = await measure();
      for (let i = 0; i < 10; i++) {
        await page.waitForTimeout(300);
        const again = await measure();
        if (JSON.stringify(again) === JSON.stringify(gaps)) break;
        gaps = again;
      }
      if (!gaps || gaps.length < 2) errors.push('the Hall of Fame winner should lead its month\'s list');
      else if (Math.max(...gaps) - Math.min(...gaps) > 1) errors.push(`the gap under the winner should match the rows' gaps (${gaps.join(', ')})`);
    }
    await page.waitForTimeout(1200);
    if (await page.getByText('You made the top 3!').count()) errors.push('the certificate nudge shows only once');
    await expectText('Your certificates', 'your top-3 certificates sit on top of the Hall of Fame');
    await shot('hall-of-fame');
    // The certificate exactly as it prints; on the web build Save as PDF opens the print window.
    await tapTopSel('[data-testid="cert-row-2"]', 'your certificate');
    await page.locator('[data-testid="certificate-frame"]').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the certificate should show as it prints'));
    {
      const cert = page.frameLocator('[data-testid="certificate-frame"]');
      await cert.getByText('Certificate of Achievement').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the certificate should say Certificate of Achievement'));
      for (const s of [`Second place · Growers · ${HOF.month}`, 'second place', 'Valid for life', 'Hariharan G.', HOF.issued, HOF.number]) {
        if (!(await cert.getByText(s, { exact: false }).count())) errors.push(`the certificate should say "${s}"`);
      }
    }
    await page.waitForTimeout(1200);
    await shot('certificate');
    await expectText('In the print window, choose Save as PDF.', 'the web build explains Save as PDF');
    if (!(await page.locator('[data-testid="certificate-number"]').count())) errors.push('the certificate number should be listed');
    await page.addInitScript(() => { window.print = () => { try { window.top.__nelPrinted = (window.top.__nelPrinted || 0) + 1; } catch { /* another origin */ } }; });
    await tap('Save as PDF', 'button');
    await page.waitForTimeout(1500);
    if (!(await page.evaluate(() => window.__nelPrinted ?? 0))) notes.push('Save as PDF: the print window could not be counted in this browser');
    await page.goBack();
    await page.waitForTimeout(700);
    if (await page.locator('[data-testid="cert-row-2"]').getByText('New', { exact: true }).count()) errors.push('a saved certificate should lose its New mark');
    await page.goBack();
    await page.waitForTimeout(400);
    // Share your rank: a quiet button at the end of your pinned place.
    if (!(await page.locator('[data-testid="board-share"]:visible').count())) errors.push('your place should offer to share your rank');
    await clipShot('leaderboards-mebar', 640, 204);
  }
  await openMenu();
  await tapTop('Component gallery');
  await shot('gallery');
  await scrollShot('gallery', 8);
  await page.goBack();
  // S30 camera and S31 result: two plants due (mustard Day 6, coriander Day 1), both first snaps.
  await tapRx('button', /^Snap(,|$)/);
  await page.getByText('Hold for 3 seconds').first().waitFor({ timeout: 12000 }).catch(() => errors.push('camera did not open (no "Hold for 3 seconds")'));
  await page.waitForTimeout(1500); // let the live preview start
  await expectText('Live camera only. Gallery is off.', 'live-only rule on the camera');
  await expectText('Day-1 anchor', 'first snap is the Day-1 anchor');
  await shot('camera');
  await tapRx('button', /^Plant to snap/);
  await shot('camera-pick');
  await page.getByRole('radio', { name: /Mustard/ }).first().click({ timeout: 5000 }).catch(() => errors.push('could not pick mustard in the plant sheet'));
  await page.waitForTimeout(500);
  await expectText('Day 6 of', 'mustard is on Day 6');
  const shutter = page.getByRole('button', { name: 'Hold to take your snap', exact: true }).first();
  async function hold(ms) {
    const box = await shutter.boundingBox();
    if (!box) { errors.push('shutter not found'); return; }
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
  }
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('[aria-label="Hold to take your snap"]')][0];
    return b && b.getAttribute('aria-disabled') !== 'true';
  }, null, { timeout: 15000 }).catch(() => errors.push('shutter never became ready (camera did not start)'));
  await hold(700);
  await page.getByText('Hold the button for the full 3 seconds.').first().waitFor({ timeout: 4000 }).catch(() => errors.push('a short hold should say "hold for the full 3 seconds"'));
  await clearToasts(); // the short-hold note would sit over the shutter
  {
    // A full hold, with a picture taken halfway through (the shutter turns green and the bar fills).
    const box = await shutter.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(500);
      n += 1;
      await page.screenshot({ path: `${OUT}/${String(n).padStart(2, '0')}-camera-holding.png` });
      await page.waitForTimeout(3200);
      await page.mouse.up();
    }
  }
  await page.getByText(/^Day \d+ counted$/).first().waitFor({ timeout: 15000 }).catch(async () => {
    errors.push(`check-in result did not show. Page: ${(await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 600)}`);
  });
  // The day's first counted snap opens the streak splash (the number in a glowing star, the week, confetti).
  await page.locator('[data-testid="streak-splash"]').first().waitFor({ timeout: 6000 }).catch(() => errors.push('the first counted snap of the day should open the streak splash'));
  await page.waitForTimeout(1500);
  await shot('streak-splash');
  await tapTopSel('[data-testid="splash-close"]', "Let's go!");
  await page.waitForTimeout(500);
  if (await page.locator('[data-testid="streak-splash"]').count()) errors.push("Let's go! should close the streak splash");
  await expectText('Day 6 counted', 'result shows the day that counted');
  await expectText('What stage is it?', 'optional stage tap after a snap');
  if (!(await page.getByText(/^\+\d+ XP/).count())) errors.push('the result card should say the XP earned');
  // Result layout (founder, 1 Jan 2027): a light badge on the photo, the Send bar on it, one result card.
  if (!(await page.locator('[data-testid="result-badge"]:visible').count())) errors.push('the photo should carry the result badge');
  if (!(await page.locator('[data-testid="result-card"]:visible').count())) errors.push('the result should sit in one card');
  await expectText('Send to watchers', 'the Send bar sits on the photo');
  {
    // The bar's title fits on one line next to the faces and the button (no "Send to watch…").
    const fits = await page.evaluate(() => [...document.querySelectorAll('div')].filter((d) => d.textContent === 'Send to watchers' && d.getBoundingClientRect().width > 0)
      .every((d) => d.scrollWidth <= d.clientWidth + 1));
    if (!fits) errors.push('Send to watchers should fit without being cut');
  }
  {
    const bar = await page.locator('[data-testid="send-snap"]:visible').first().boundingBox().catch(() => null);
    const pic = await page.locator('[data-testid="result-badge"]:visible').first().boundingBox().catch(() => null);
    if (!bar || bar.height < 43) errors.push(`Send should be a full 44 dp button (${bar?.height})`);
    if (bar && pic && bar.y < pic.y) errors.push('Send should sit below the badge, along the bottom of the photo');
  }
  await shot('check-in');
  // PRD 9.3: the notification ask comes after the first counted snap, once.
  await page.getByText('Get your daily reminder').first().waitFor({ timeout: 5000 }).catch(() => errors.push('notification ask should follow the first counted snap'));
  await tap('Turn on reminders', 'button');
  // Headless Chrome answers notification prompts with "denied", so either answer must lead somewhere clear.
  await page.getByText(/Reminders are on for|Reminders will wait in your inbox/).first().waitFor({ timeout: 5000 }).catch(() => errors.push('allowing reminders should confirm the time or explain the inbox'));
  await tap('First leaves', 'button');
  await page.getByText('Stage saved').first().waitFor({ timeout: 5000 }).catch(() => errors.push('stage tap was not saved'));
  await page.getByText('First true leaves').first().waitFor({ timeout: 5000 }).catch(() => errors.push('first leaves milestone should show after the stage tap'));
  await scrollShot('check-in-stage', 1);
  await expectText('Snap Coriander next', 'offers the next plant due');
  // PRD 7.14 (S61): send this snap to chosen followers; search; a second visit shows who already has it.
  {
    await scrollTop();
    await tapTopSel('[data-testid="send-snap"]', 'Send on the snap photo');
    await page.locator('[role="checkbox"][aria-label="Bala, Bengaluru"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Send should list your followers'));
    await expectText('Recent', 'people you sent to before come first');
    await page.waitForTimeout(400);
    await shot('send');
    await tapTopSel('[role="checkbox"][aria-label="Bala, Bengaluru"]', 'Bala in the list');
    await tapTopSel('[role="checkbox"][aria-label="Chitra, Coimbatore"]', 'Chitra in the list');
    if (!(await page.getByRole('button', { name: 'Send to 2' }).count())) errors.push('picking two people should offer Send to 2');
    await shot('send-picked');
    await page.locator('[data-testid="send-search"]').first().fill('mysuru');
    await page.waitForTimeout(400);
    if (!(await page.locator('[role="checkbox"][aria-label="Gowri, Mysuru"]:visible').count()) || (await page.locator('[role="checkbox"][aria-label="Karthik, Bengaluru"]:visible').count())) errors.push('searching a city should show only people there');
    await shot('send-search');
    await page.locator('[data-testid="send-search"]').first().fill('');
    await page.waitForTimeout(300);
    await page.locator('[data-testid="send-note"]').first().fill('Look, my mobile is 98450 12345');
    await tap('Send to 2', 'button');
    await page.getByText('Sent to Bala and Chitra').first().waitFor({ timeout: 6000 }).catch(() => errors.push('sending should say who got it'));
    await page.waitForTimeout(600);
    if (!(await page.locator('[data-testid="send-snap"][aria-label^="Sent to 2"]').count())) errors.push('the result card should say the snap was sent to 2');
    await tapTopSel('[data-testid="send-snap"]', 'Send again');
    await page.locator('[role="checkbox"][aria-label="Bala, Sent"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('people who already have this snap should show as Sent'));
    await shot('send-again');
    await page.goBack();
    await page.waitForTimeout(500);
  }
  await tap('Done', 'button');
  // Done after the day's first counted snap goes back to the Garden: the first visit after the streak went up plays the moment once (founder, 27 Dec 2026): the pill turns ink
  // with a warm halo while the flame lights and the number rolls, then settles back to the white pill.
  {
    const glow = () => page.evaluate(() => {
      const el = [...document.querySelectorAll('[data-testid="garden-streak-glow"]')].find((d) => d.getBoundingClientRect().width > 0);
      return el ? Number(getComputedStyle(el).opacity) : -1;
    });
    let peak = 0;
    for (let i = 0; i < 30 && peak < 0.6; i++) { peak = Math.max(peak, await glow()); await page.waitForTimeout(100); }
    if (peak < 0.6) errors.push(`the first Garden visit after a counted snap should play the streak moment (glow ${peak})`);
    else await shot('garden-streak-moment');
    let rest = 1;
    for (let i = 0; i < 60 && rest > 0.02; i++) { await page.waitForTimeout(100); rest = await glow(); }
    if (rest > 0.02) errors.push(`the streak pill should settle back to white after its moment (glow ${rest})`);
    const label = (await page.locator('[data-testid="garden-streak"]:visible').first().getAttribute('aria-label').catch(() => '')) ?? '';
    if (!/^\d+ day streak\. Snapped today\.$/.test(label)) errors.push(`after the snap the pill should say it is snapped (${label})`);
  }
  await page.waitForTimeout(300);

  // The streak journal (founder, 29 Dec 2026): today's snap was kept on this phone, not sent to the server. It shows
  // in My snaps; Share to feed posts a collage with this week's free share, and a second share waits for Monday.
  {
    await openMenu();
    await tapTop('My snaps');
    await page.locator('[data-testid="snaps-calendar"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('My snaps should open on its calendar'));
    // The green badge says where the snaps are, and opens what the page does and how they are kept (1 Jan 2027).
    await page.locator('[data-testid="snaps-safety"]:visible').first().click({ timeout: 5000 }).catch(() => errors.push('My snaps should have the On this phone badge'));
    await page.locator('[data-testid="snaps-safety-sheet"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the badge should open how snaps are kept'));
    for (const s of ['Your snaps stay with you', 'Saved on this phone', 'Leaves only when you share', 'Backed up to your Google', 'Removed with the app']) await expectText(s, `the safety sheet should say: ${s}`);
    await shot('snaps-safety');
    await page.locator('[data-testid="snaps-safety-sheet"]').getByRole('button', { name: 'Close', exact: true }).first().click({ timeout: 5000 }).catch(() => errors.push('the safety sheet should close from its button'));
    await page.locator('[data-testid="snaps-safety-sheet"]:visible').first().waitFor({ state: 'hidden', timeout: 5000 }).catch(() => errors.push('the safety sheet should close'));
    await page.waitForTimeout(300);
    const cell = page.locator('[data-testid^="snap-day-"][role="button"]:visible').first();
    await cell.waitFor({ timeout: 5000 }).catch(() => errors.push("today's snap should be on the calendar"));
    const cellLabel = (await cell.getAttribute('aria-label').catch(() => '')) ?? '';
    if (!/^Mustard microgreens, day 6, /.test(cellLabel)) errors.push(`a calendar day should name the plant and day (${cellLabel})`);
    // Pixel-true grid: every photo day is a square of one size, on the grid's columns and rows.
    {
      const boxes = await page.evaluate(() => [...document.querySelectorAll('[data-testid="snaps-calendar"] [data-testid^="snap-day-"]')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }));
      const cal = await page.locator('[data-testid="snaps-calendar"]').first().boundingBox().catch(() => null);
      if (!boxes.length || !cal) errors.push('the calendar should draw its snapped days');
      else {
        const w0 = boxes[0].w;
        if (boxes.some((b) => Math.abs(b.w - w0) > 0.5 || Math.abs(b.h - b.w) > 0.5)) errors.push(`calendar days should be equal squares (${JSON.stringify(boxes)})`);
        const gap = 4;
        const inner = cal.width - 32;
        const cols = boxes.map((b) => (b.x - (cal.x + 16) - (inner - (w0 * 7 + gap * 6)) / 2) / (w0 + gap));
        if (cols.some((c) => Math.abs(c - Math.round(c)) > 0.06)) errors.push(`calendar days should sit on the grid's columns (${JSON.stringify(cols.map((c) => c.toFixed(2)))})`);
      }
    }
    await shot('journal');
    await cell.click({ timeout: 4000 }).catch(() => undefined);
    await page.locator('[data-testid="journal-view"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('a journal snap should open large'));
    await shot('journal-view');
    await tap('Share to feed', 'button');
    await page.locator('[data-testid="share-collage"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Share to feed should show the collage'));
    await expectText('Weekly share', "with no milestone, this week's share is used");
    await expectText('Only this photo leaves your phone', 'the share says only the card leaves the phone');
    // The line is public: a link is caught as you type and Post waits (founder, 31 Dec 2026).
    await page.locator('[data-testid="share-caption"]').first().fill('see www.nel.app');
    await page.waitForTimeout(300);
    await expectText('Links can’t go in a post', 'a link in the line is caught as you type');
    await shot('share-line-error');
    await page.locator('[data-testid="share-caption"]').first().fill('Day 6 and going');
    await page.waitForTimeout(300);
    if (await page.getByText('Links can’t go in a post').count()) errors.push('the link warning should go once the link is gone');
    await shot('share');
    await tap('Post to feed', 'button');
    await page.getByText('Posted to the feed').first().waitFor({ timeout: 8000 }).catch(() => errors.push('posting should confirm'));
    await page.waitForTimeout(600);
    // Back on the journal, then Watch: my post leads Today, a collage with my line.
    await page.goBack().catch(() => undefined);
    await tap('Watch', 'tab');
    await page.waitForTimeout(800);
    await scrollTop();
    await page.getByText('Day 6 and going').first().waitFor({ timeout: 6000 }).catch(() => errors.push('my post should show on Watch with my line'));
    // Snap days of people I follow sit in one card at the top with Cheer all (founder, 30 Dec 2026); others' snap
    // days are photo-free rows; shared posts carry their milestone and swipe through their photos.
    await scrollTop();
    // This preview account follows only Karthik (a post today), so there is no digest yet. Arjun is private:
    // following him only asks.
    if (await page.locator('[data-testid="today-digest"]').count()) errors.push('no digest while nobody I follow has a snap day');
    // The pager keeps Nearby and Discover beside Today, so only a row on the Today page (on screen horizontally) counts.
    const onToday = (id) => page.evaluate((t) => [...document.querySelectorAll(`[data-testid="${t}"]`)].some((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth + 1; }), id);
    // Snap days come only from people I follow (founder, 31 Dec 2026): Farhan's appears once I follow him.
    if (await onToday('status-f_6')) errors.push("a stranger's snap day should not be on Today");
    // Farhan was skipped on Watch, so follow him from Search, then back to Today.
    await tap('Garden', 'tab');
    await page.waitForTimeout(500);
    await tapTopSel('[aria-label="Search plants and growers"]', 'the Garden search opens Search');
    await page.locator('[data-testid="search-field"]').first().fill('farhan').catch(() => errors.push('could not type in Search'));
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: 'Follow: Farhan', exact: true }).first().click({ timeout: 5000 }).catch(() => errors.push('could not follow Farhan from Search'));
    await page.waitForTimeout(800);
    await page.goBack().catch(() => undefined);
    await tap('Watch', 'tab');
    await page.waitForTimeout(1200);
    await scrollTop();
    // The snapped-today card needs more than three people I follow (founder, 31 Dec 2026): with Farhan alone his
    // snap day stays a row, and there is no card (the rule itself is tested in watch.test.ts).
    if (await page.locator('[data-testid="today-digest"]').count()) errors.push('no snapped-today card for one person I follow');
    {
      // The feeds refetch after a follow: give Today a moment to bring his snap day in.
      let row = false;
      for (let i = 0; i < 20 && !row; i++) { row = await onToday('status-f_6'); if (!row) await page.waitForTimeout(250); }
      for (let i = 0; i < 14 && !row; i++) { await page.mouse.move(195, 700); await page.mouse.wheel(0, 500); await page.waitForTimeout(250); row = await onToday('status-f_6'); }
      if (!row) errors.push("with fewer than four, a followed grower's snap day stays a row");
      else await page.locator('[data-testid="status-f_6"]').first().scrollIntoViewIfNeeded().catch(() => undefined);
    }
    await shot('watch-followed-row');
    await scrollTop();
    if (await onToday('status-f_2')) errors.push("Meena's snap day (not followed here) should not be on Today");
    await expectText('Snapped today · Day 11 of 25', "a followed grower's snap-day row says the day");
    // Today is ranked and capped: at most 20 posts, suggested ones say so.
    {
      const n = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="status-"], [data-testid="post-photos"]')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= window.innerWidth + 1; }).length);
      if (n > 20) errors.push(`Today should show at most 20 posts (${n})`);
    }
    await expectText('7-day streak', "Karthik's post carries its milestone");
    {
      const strip = page.locator('[data-testid="post-photos"]').first();
      await strip.scrollIntoViewIfNeeded().catch(() => errors.push("Karthik's post should swipe through its photos"));
      await expectText('1 / 3', 'the post counts its photos');
      await strip.evaluate((el) => { el.scrollLeft = el.clientWidth; el.dispatchEvent(new Event('scroll')); }).catch(() => undefined);
      await page.waitForTimeout(700);
      await expectText('2 / 3', 'a swipe moves to the next photo');
      await expectText('Day 3', 'each photo says its day (oldest first)');
      await shot('watch-post-swipe');
      // The post card (founder, 31 Dec 2026): the line folds to two lines with Read more; harvest is a chip, not a bar.
      await expectText('Harvest ·', 'days to harvest show as a chip with the date');
      const more = page.locator('[data-testid="post-more"]:visible').first();
      if (!(await more.count())) errors.push("Karthik's long line should fold with Read more");
      else {
        await more.scrollIntoViewIfNeeded().catch(() => undefined);
        await more.click({ timeout: 4000 }).catch(() => errors.push('Read more should be tappable'));
        await page.waitForTimeout(400);
        if ((await more.getAttribute('aria-label').catch(() => '')) !== 'Show less') errors.push('Read more should open the line and offer Show less');
        await shot('watch-post-more');
        await more.click({ timeout: 4000 }).catch(() => undefined);
      }
    }
    await shot('watch-status-cards');
    await tap('Garden', 'tab');
    await page.waitForTimeout(300);
  }

  // Offline: the camera still opens (same-day session), the snap waits in the queue (S55) and sends when online.
  await openDev();
  await tap('Offline');
  await page.goBack();
  await page.waitForTimeout(400);
  await tapRx('button', /^Snap(,|$)/);
  await page.getByText(/You are offline\. Your snap stays on this phone/).first().waitFor({ timeout: 12000 }).catch(() => errors.push('offline camera should open with the offline note'));
  await expectText('Day 1 of', 'only coriander is left to snap');
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('[aria-label="Hold to take your snap"]')][0];
    return b && b.getAttribute('aria-disabled') !== 'true';
  }, null, { timeout: 15000 }).catch(() => errors.push('shutter not ready offline'));
  await shot('camera-offline');
  await hold(3300);
  await page.getByText('Saved on this phone', { exact: true }).first().waitFor({ timeout: 12000 }).catch(() => errors.push('offline snap should be saved on the phone'));
  await shot('check-in-queued');
  await tap('See the queue', 'button');
  await page.getByText('1 snap waiting', { exact: true }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('queue should list the waiting snap'));
  await expectText('Waiting for network', 'queued row status');
  await shot('queue');
  await tap('Send now', 'button');
  await page.getByText('You are still offline.', { exact: false }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('send now while offline should say still offline'));
  await page.goBack();
  await page.waitForTimeout(600);
  await tap('Garden', 'tab');
  await page.getByText('1 snap waiting to send').first().waitFor({ timeout: 6000 }).catch(() => errors.push('garden should show the waiting snap'));
  await shot('garden-queued');
  // Let the "still offline" toast go first: it sits over the bottom of the menu, where Preview controls is.
  await clearToasts();
  await openDev();
  await page.getByLabel('Normal', { exact: true }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('Preview controls should open (Normal)'));
  await tap('Normal');
  await page.getByText('Your offline snap was sent and counted.').first().waitFor({ timeout: 10000 }).catch(() => errors.push('back online, the queued snap should send by itself'));
  {
    // Toasts (founder's pick "Title and line", 30 Dec 2026): several at once stack, newest in front with a count;
    // a tap opens them as a list with Clear all.
    await tap('Weather pause: off');
    await page.waitForTimeout(250);
    await tap('Update: none');
    await page.waitForTimeout(700);
    if ((await page.locator('[data-testid="toast"]:visible').count()) !== 1) errors.push('stacked toasts should show one card in front');
    await expectText('This version is the latest', 'the newest toast is in front');
    if (!(await page.getByText(/^\+[1-9]$/).count())) errors.push('the front toast should count the ones behind it');
    await shot('toast-stack');
    await page.getByRole('alert', { name: /^This version is the latest/ }).first().click({ timeout: 4000 }).catch(() => errors.push('tapping the stack should open it'));
    await page.waitForTimeout(500);
    if ((await page.locator('[data-testid="toast"]:visible').count()) < 2) errors.push('the open stack should list every toast');
    await shot('toast-list');
    await tap('Clear all');
    await page.waitForTimeout(500);
    if (await page.locator('[data-testid="toast"]:visible').count()) errors.push('Clear all should remove every toast');
  }
  await page.goBack();
  await tap('Garden', 'tab');
  await page.waitForTimeout(800);
  if (await page.getByText('1 snap waiting to send').count()) errors.push('garden banner should go once the queue is sent');
  await tapRx('button', /^Snap(,|$)/);
  await page.getByText('All snapped for today').first().waitFor({ timeout: 10000 }).catch(() => errors.push('camera should say all snapped for today'));
  await shot('camera-all-done');
  await tap('Done', 'button');

  // S21 plant hub: mustard (no feeding), then coriander (natural, switch to artificial).
  await tap('Garden', 'tab');
  // Later visits show the white pill at rest: the moment never replays for the same streak.
  {
    let peak = 0;
    for (let k = 0; k < 12; k++) {
      peak = Math.max(peak, await page.evaluate(() => {
        const el = [...document.querySelectorAll('[data-testid="garden-streak-glow"]')].find((d) => d.getBoundingClientRect().width > 0);
        return el ? Number(getComputedStyle(el).opacity) : 0;
      }));
      await page.waitForTimeout(100);
    }
    if (peak > 0.02) errors.push(`the streak moment should not replay on a later visit (glow ${peak})`);
  }
  if (await page.getByRole('button', { name: 'Snap now: Mustard microgreens', exact: true }).count()) errors.push('a snapped plant should not offer Snap now on its card');
  await page.getByRole('button', { name: /^Mustard microgreens\./ }).first().click({ timeout: 8000 }).catch(() => errors.push('could not open the mustard plant hub from the garden'));
  await page.getByText("Today's care").first().waitFor({ timeout: 10000 }).catch(() => errors.push('plant hub should show today\'s care'));
  await expectText('Day by day', 'plant hub timeline');
  // Grow it with (founder, 29 Dec 2026): the plant's Grow shop picks sit at the end of its page.
  {
    const picks = page.locator('[data-testid="shop-k_micro"]').first();
    await picks.scrollIntoViewIfNeeded({ timeout: 8000 }).catch(() => errors.push('the plant page should end with Grow it with'));
    for (const id of ['k_micro', 's_mustard', 'so_coco']) if (!(await page.locator(`[data-testid="shop-${id}"]`).count())) errors.push(`mustard's picks should include ${id}`);
    if (await page.locator('[data-testid="shop-s_methi"]').count()) errors.push("mustard's picks should not hold another plant's seeds");
    await page.waitForTimeout(400);
    await shot('plant-shop-picks');
    await scrollTop();
  }
  // Day by day and Ask a grower fold away. Closed, Day by day still says the run and Day N of M.
  {
    const head = page.locator('[data-testid="acc-days-head"]:visible').first();
    await head.scrollIntoViewIfNeeded({ timeout: 6000 }).catch(() => errors.push('Day by day should be on the plant page'));
    const label = (await head.getAttribute('aria-label').catch(() => '')) ?? '';
    if (!/Day by day\. .*in a row · Day \d+ of \d+/.test(label)) errors.push(`closed Day by day should say the run and Day N of M (got "${label}")`);
    if ((await head.getAttribute('aria-expanded').catch(() => null)) === 'true') errors.push('Day by day should start closed');
    await page.waitForTimeout(300);
    await shot('hub-accordions-closed');
  }
  await openAcc('acc-days', 'Day by day');
  await shot('hub-days-open');
  // A burst of taps can't break it: five quick taps leave it closed (the content gone from reach), one more opens it.
  {
    const head = page.locator('[data-testid="acc-days-head"]:visible').first();
    for (let i = 0; i < 5; i++) await head.click({ timeout: 3000, delay: 0 }).catch(() => undefined);
    await page.waitForTimeout(400);
    if ((await head.getAttribute('aria-expanded').catch(() => null)) !== 'false') errors.push('five quick taps should leave Day by day closed');
    if (await page.getByRole('button', { name: /^Day 5, / }).count()) errors.push('a closed Day by day should hide its calendar');
    await head.click({ timeout: 3000 }).catch(() => undefined);
    await page.waitForTimeout(450);
    if ((await head.getAttribute('aria-expanded').catch(() => null)) !== 'true') errors.push('one more tap should open Day by day');
    if (!(await page.getByRole('button', { name: /^Day 5, / }).count())) errors.push('an open Day by day should show its calendar');
  }
  await expectText('Snap counted', 'today\'s counted snap in the timeline');
  // Day by day is a calendar now (no photos): a tap on a past day says how it went under the grid.
  await page.getByRole('button', { name: /^Day 5, / }).first().click({ timeout: 5000 }).catch(() => errors.push('a past day in the calendar should be tappable'));
  await page.waitForTimeout(300);
  if (!(await page.getByText(/^Day 5 · /).count())) errors.push('picking a day should say how that day went');
  await shot('hub-mustard');
  // The plant page redesign: the hero (illustration, four numbers, snaps), today's card with who got today's snap.
  if (!(await page.locator('[data-testid="plant-hero"]:visible').count())) errors.push('the plant page should open with its hero');
  // The plant stands in soil (grains, not a black disc) and talks now and then: a node on a leaf, a line, a bubble
  // that types its words out of a blur.
  {
    await scrollTop();
    if (!(await page.locator('[data-testid="stage-soil"]:visible').count())) errors.push('the plant should stand in its soil bed');
    const lines = /^(Snap me today!|Thanks for today!|Ready for you!|Hey, sunshine!|Missed you!|Growing for you!|Thanks for caring!|Feeling fresh today!|Look, I grew!|You're the best!|Hey, grower!|Sip of water\?|Proud of us!|Hello, friend!|Little by little!)$/;
    const said = async () => page.evaluate((src) => {
      const rx = new RegExp(src);
      // The typed line is one letter per text node, grouped in words: read the sharp copy of each letter back.
      for (const box of document.querySelectorAll('[data-testid^="talk-words"]')) {
        const text = [...box.querySelectorAll(':scope > div > div')].map((u) => u.children[1]?.textContent ?? '').join('');
        if (rx.test(text)) return text;
      }
      return null;
    }, lines.source);
    // Catch a fresh line from its start: wait for a quiet moment (no bubble), then for the next bubble.
    let heard = null;
    for (let i = 0; i < 80 && (await said()); i++) await page.waitForTimeout(100);
    for (let i = 0; i < 100 && !heard; i++) { await page.waitForTimeout(100); heard = await said(); }
    if (!heard) errors.push('the plant should say a short line on its page');
    // Each line reads on one line, in a pill above the plant.
    {
      const one = await page.evaluate(() => {
        const b = [...document.querySelectorAll('[data-testid^="talk-words"]')].find((x) => x.getBoundingClientRect().width > 0);
        return b ? { id: b.getAttribute('data-testid'), h: Math.round(b.getBoundingClientRect().height) } : null;
      });
      if (!one || one.id !== 'talk-words-one-line' || one.h > 26) errors.push(`the plant's line should sit on one line: ${JSON.stringify(one)}`);
    }
    await page.waitForTimeout(560);
    await clipShot('hub-talk-typing', 0, 520);
    await page.waitForTimeout(1200);
    await clipShot('hub-talk', 0, 520);
  }
  // A tap shakes the plant and a few grains fall off the soil with a little dust, then they are gone.
  {
    await page.locator('[data-testid="stage-art"]:visible').first().click({ timeout: 5000 }).catch(() => errors.push('the plant should answer a tap'));
    await page.waitForTimeout(330);
    if (!(await page.locator('[data-testid="sand-spill"]').count())) errors.push('a tap should shake a few grains off the soil');
    await clipShot('hub-sand-spill', 260, 260);
    await page.waitForTimeout(1500);
    if (await page.locator('[data-testid="sand-spill"]').count()) errors.push('fallen grains should clear away');
  }
  if (!(await page.locator('[data-testid="today-card"]:visible').count())) errors.push("the plant page should show today's card");
  {
    const sent = (await page.locator('[data-testid="sent-row"]:visible').count()) + (await page.getByRole('button', { name: "Send today's snap" }).count());
    if (!sent) errors.push("a snapped plant should say who got today's snap, or offer to send it");
  }
  // The hero is a carousel: the illustration first (no Day tag: it is not that day's picture), then the snaps.
  await scrollTop();
  await page.waitForTimeout(600);
  if (await page.locator('[data-testid="plant-hero"] >> text=/^Day \\d+$/').count()) errors.push('the illustration should not carry a Day tag');
  await clipShot('hub-hero-glow', 0, 620);
  const selectedThumb = () => page.locator('[data-testid="plant-hero"] [aria-selected="true"]').first().getAttribute('aria-label').catch(() => null);
  // A swipe (the strip scrolled sideways) moves the thumbnails with it.
  {
    const ok = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="stage-strip"]');
      if (!el) return false;
      el.scrollLeft = el.clientWidth;
      return true;
    });
    if (!ok) errors.push('the plant hero should be a swipeable strip');
    await page.waitForTimeout(700);
    const on = await selectedThumb();
    if (!/^Day \d+ snap, /.test(on ?? '')) errors.push(`swiping to the next page should pick the newest snap (picked "${on}")`);
    await clipShot('hub-snap-swiped', 0, 620);
  }
  // Back to the plant, then a tap on the oldest snap's thumbnail scrolls the hero all the way to it.
  await page.getByRole('button', { name: /illustration$/ }).first().click({ timeout: 5000 }).catch(() => errors.push('the illustration thumbnail should be tappable'));
  await page.waitForTimeout(900);
  {
    const snapThumbs = page.getByRole('button', { name: /^Day \d+ snap, / });
    const count = await snapThumbs.count();
    await snapThumbs.last().click({ timeout: 5000 }).catch(() => errors.push('a snap thumbnail should show that snap'));
    await page.waitForTimeout(900);
    const at = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="stage-strip"]');
      return el ? Math.round(el.scrollLeft / el.clientWidth) : -1;
    });
    if (at !== count) errors.push(`tapping the oldest snap's thumbnail should scroll the hero to page ${count} (page ${at})`);
  }
  await clipShot('hub-snap-view', 0, 620);
  await page.getByRole('button', { name: /illustration$/ }).first().click({ timeout: 5000 }).catch(() => errors.push('the illustration thumbnail should bring the plant back'));
  await page.waitForTimeout(900);
  {
    const at = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="stage-strip"]');
      return el ? Math.round(el.scrollLeft / el.clientWidth) : -1;
    });
    if (at !== 0) errors.push(`the illustration thumbnail should scroll the hero back to the plant (page ${at})`);
  }
  // Scrolled past its heading, the plant's name moves into the bar (smaller, one line); back at the top it leaves.
  await scrollTop();
  await page.waitForTimeout(300);
  await expectBarTitle('Mustard microgreens', false, 'the name stays in the page at the top');
  await scrollMain(220);
  await page.waitForTimeout(400);
  await expectBarTitle('Mustard microgreens', true, 'the name moves into the bar once its heading scrolls away');
  await clipShot('hub-bar-title', 0, 160);
  await scrollTop();
  await page.waitForTimeout(400);
  await expectBarTitle('Mustard microgreens', false, 'back at the top the name leaves the bar');
  // A tick shows at once (before the service answers), and quick taps land on the last one, without flicker.
  {
    const box = page.getByRole('checkbox', { name: /^Mist the tray/ }).first();
    await box.click({ timeout: 8000 }).catch(() => errors.push('could not tick Mist the tray'));
    await page.waitForTimeout(60);
    if ((await box.getAttribute('aria-checked').catch(() => null)) !== 'true') errors.push('a care tick should show at once, not after the service answers');
    await box.click({ timeout: 5000 }).catch(() => undefined);
    await box.click({ timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(1200);
  }
  const misted = await page.getByRole('checkbox', { name: /^Mist the tray/ }).first().getAttribute('aria-checked').catch(() => null);
  if (misted !== 'true') errors.push(`ticking a care step should stay ticked, aria-checked=${misted}`);
  await scrollShot('hub-mustard', 1);
  // Share to feed is the header's share button (founder, 31 Dec 2026), not a row in More for this plant.
  if (!(await page.locator('[data-testid="plant-share"]').count())) errors.push('the plant page header should have a Share to feed button');
  if (await page.getByRole('button', { name: /^Share to feed\. A collage/ }).count()) errors.push('Share to feed should no longer be a row on the plant page');
  // The rare actions sit in the header's ⋯ menu.
  await page.getByRole('button', { name: 'More options', exact: true }).first().click({ timeout: 8000 }).catch(() => errors.push('no ⋯ menu on the plant page'));
  {
    // Mid-open: the scrim already covers the whole screen from the top (it fades, it does not slide with the panel).
    await page.waitForTimeout(60);
    const scrimTop = await page.evaluate(() => {
      const el = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).backgroundColor === 'rgba(17, 17, 17, 0.4)' && d.getBoundingClientRect().height > 600);
      return el ? Math.round(el.getBoundingClientRect().top) : null;
    });
    if (scrimTop !== 0) errors.push(`the sheet scrim should sit still at the top while the panel opens (top=${scrimTop})`);
    await page.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-sheet-opening.png` });
  }
  await page.getByText('Move my plant').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the ⋯ menu should list Move my plant'));
  await expectText('My crop failed', 'crop failed in the ⋯ menu');
  await shot('hub-menu');
  // The plant's voice is gone (23 Dec 2026): not in the ⋯ menu.
  if (await page.getByRole('button', { name: /^Plant's voice\./ }).count()) errors.push("the ⋯ menu should have no Plant's voice");
  await tapTop('Close');
  await page.waitForTimeout(400);
  // S58 plant insights: mustard has a price (mature leaf), weather, pests and "no fertiliser" cards.
  for (const rx of [/^Market price: ₹\d+\/kg in Bengaluru/, /^Weather care: \d+°C today/, /^Pests and problems: /, /^Feeding: No fertiliser needed/]) {
    if (!(await page.getByRole('button', { name: rx }).count())) errors.push(`plant hub should show the insight card ${rx}`);
  }
  await tapRx('button', /^Weather care:/);
  await page.getByText(/^Updated .* · Bengaluru$/).first().waitFor({ timeout: 8000 }).catch(() => errors.push('weather sheet should say it is the Bengaluru forecast'));
  await expectText('Tomorrow', 'four forecast days');
  if (!(await page.getByText(/Sample data/).count())) errors.push('sample data is labelled');
  // Less text (founder, 1 Jan 2027): no separate city line or long notes; the small print sits on one line.
  for (const gone of ['Forecast for Bengaluru', 'These tips join your one daily reminder', 'Live data comes from']) {
    if (await page.getByText(gone, { exact: false }).count()) errors.push(`the weather sheet should not say "${gone}"`);
  }
  {
    // The one bottom sheet (founder, 1 Jan 2027): opens at half the screen; scrolling grows it to full height with
    // square corners (the cap), and the title row with Close stays on top.
    const vh = page.viewportSize()?.height ?? 844;
    await page.waitForTimeout(600);
    const start = await page.locator('[data-testid="sheet-panel"]:visible').last().boundingBox().catch(() => null);
    if (!start || start.y < vh * 0.45 || start.y > vh * 0.55) errors.push(`an insight should open at half the screen (top at ${start?.y} of ${vh})`);
    await page.mouse.move(195, vh - 120);
    for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(60); }
    await page.waitForTimeout(500);
    const head = await page.locator('[data-testid="sheet-head"]:visible').last().boundingBox().catch(() => null);
    if (!head || head.y > 24) errors.push(`scrolling should grow the insight to full height (title at ${head?.y})`);
    if (!(await page.locator('[data-testid="sheet-cap"]').count())) errors.push('at full height the insight should square its corners');
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(40); }
    const still = await page.locator('[data-testid="sheet-head"]:visible').last().boundingBox().catch(() => null);
    if (head && still && Math.abs(still.y - head.y) > 1) errors.push('the title row should stay on top while the content scrolls');
    if (!(await page.locator('[data-testid="sheet-close"]:visible').count())) errors.push('Close should stay in the title row');
    await shot('insight-weather-full');
    for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); }
    await page.waitForTimeout(400);
  }
  await shot('insight-weather');
  await closeInsight();
  await page.getByText("Today's care").first().waitFor({ timeout: 8000 }).catch(() => errors.push('closing the sheet should return to the hub'));
  await tapRx('button', /^Market price:/);
  await page.getByText('Microgreens are not sold at mandis', { exact: false }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('mustard price should say it is the mature leaf'));
  {
    // A tap on the dimmed area above a half-open sheet closes it (founder, 2 Jan 2027), also where the still
    // scroller reaches up over it.
    const vh = page.viewportSize()?.height ?? 844;
    await page.waitForTimeout(600);
    const box = await page.locator('[data-testid="sheet-panel"]:visible').last().boundingBox().catch(() => null);
    if (!box || box.y < vh * 0.4) errors.push(`the price sheet should open at half the screen (top at ${box?.y})`);
    const y = Math.round((box ? box.y : vh * 0.5) - 60);
    const hit = await page.evaluate(([x, yy]) => { const el = document.elementFromPoint(x, yy); let a = el; while (a && !(a.getAttribute && a.getAttribute('data-testid'))) a = a.parentElement; return a ? a.getAttribute('data-testid') : (el ? el.tagName : 'nothing'); }, [195, y]);
    await page.mouse.click(195, y);
    await page.waitForTimeout(900);
    if (await page.locator('[data-testid="sheet-panel"]:visible').count()) {
      errors.push(`a tap above a half-open sheet should close it (hit ${hit} at y=${y})`);
      await closeInsight();
    }
    await page.getByText("Today's care").first().waitFor({ timeout: 6000 }).catch(() => errors.push('tapping outside the price sheet should return to the hub'));
  }
  // Plant SOS is descoped (founder, 29 Dec 2026): the plant page has no Ask for help.
  if (await page.getByRole('button', { name: /^Ask for help\./ }).count()) errors.push('the plant page should have no Plant SOS');
  // Part 36: the mustard hub lists growers of the same plant; a chat that exists opens (Karthik, Priya's request).
  await openAcc('acc-ask', 'Ask a grower');
  // Closing folds it away again (and hides it from touch and screen readers); open again for the rest.
  await page.locator('[data-testid="acc-ask-head"]:visible').first().click({ timeout: 5000 }).catch(() => undefined);
  await page.waitForTimeout(550);
  if ((await page.locator('[data-testid="acc-ask-head"]:visible').first().getAttribute('aria-expanded').catch(() => null)) !== 'false') errors.push('a second tap should close Ask a grower');
  if (await page.getByRole('button', { name: /^Open: Karthik\. / }).count()) errors.push('a closed accordion should hide its rows from screen readers');
  await openAcc('acc-ask', 'Ask a grower again');
  await shot('hub-ask-open');
  await page.getByRole('button', { name: /^Open: Karthik\. / }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('the hub should offer Ask a grower'));
  if (await page.getByText('Growing Mustard microgreens too, near your day.').count()) errors.push('Ask a grower should have no lead line inside');
  {
    // Day by day comes first, then Ask a grower, as a pair.
    const y = async (id) => (await page.locator(`[data-testid="${id}-head"]:visible`).first().boundingBox().catch(() => null))?.y ?? -1;
    const days = await y('acc-days');
    const ask = await y('acc-ask');
    if (!(days >= 0 && ask > days)) errors.push(`Ask a grower should sit below Day by day (days ${days}, ask ${ask})`);
  }
  if (!(await page.getByRole('button', { name: /^Open: Karthik\. Day \d+ · Bengaluru/ }).count())) errors.push('Karthik should be listed with Open (a chat exists)');
  // S22 Plant Doctor from the hub: fuzz on the roots only is root hairs; yellow on soggy soil is too much water.
  await tapRx('button', /^Plant Doctor\./);
  await page.getByText('What do you see?').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Plant Doctor should open on What do you see?'));
  await shot('doctor-pick');
  await tap('White fuzz', 'button');
  await page.getByText(/only on the roots/).first().waitFor({ timeout: 5000 }).catch(() => errors.push('fuzz should ask whether it is only on the roots'));
  await tap('Yes', 'button');
  await page.getByText('Root hairs, not mold').first().waitFor({ timeout: 5000 }).catch(() => errors.push('roots-only fuzz should be root hairs'));
  await expectText('Nothing wrong', 'root hairs are normal');
  await shot('doctor-root-hairs');
  await tap('Still a problem', 'button');
  if (await page.getByText('Ask growers for tips').count()) errors.push('Still a problem should not offer Plant SOS');
  await expectText('Pests and problems for this plant', 'Plant Doctor links to the pests sheet');
  await tap('Start again', 'button');
  await tap('Yellow leaves', 'button');
  await tap('No', 'button');
  await tap('Yes', 'button');
  await page.getByText('Too much water').first().waitFor({ timeout: 5000 }).catch(() => errors.push('yellow leaves on soggy soil should be too much water'));
  // Result (variant 8): Now / Next time / Why tabs; Why shows the answers given and the linked sources.
  if (!(await page.locator('[data-testid="doctor-now"]:visible').count())) errors.push('the result should open on the Now tab');
  await expectText('Check again', 'the result says when to look again');
  await shot('doctor-result');
  await page.getByRole('tab', { name: 'Why' }).first().click({ timeout: 5000 }).catch(() => errors.push('could not open the Why tab'));
  await page.locator('[data-testid="doctor-why"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Why should show the reasons'));
  await expectText('Your answers', 'Why lists the answers given');
  await expectText('Based on', 'Why lists the sources');
  if (!(await page.getByRole('link', { name: /^Source: University of Maryland Extension/ }).count())) errors.push('too much water should link University of Maryland Extension');
  await shot('doctor-why');
  await page.getByRole('tab', { name: 'Next time' }).first().click({ timeout: 5000 }).catch(() => errors.push('could not open the Next time tab'));
  await page.locator('[data-testid="doctor-next"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Next time should show prevention'));
  await tap('This helped', 'button');
  // How much it helped: three emoji choices in a sheet; a pick is checked, Done thanks and goes back.
  const rate = page.locator('[data-testid="doctor-rate"]:visible').first();
  await rate.waitFor({ timeout: 5000 }).catch(() => errors.push('This helped should ask how much it helped'));
  await expectText('Did it solve the problem?', 'the rating sheet asks the question');
  if ((await rate.getByRole('radio').count()) !== 3) errors.push('the rating should offer three choices');
  for (const name of ['A little', 'Somewhat', 'Fully']) if (!(await rate.getByRole('radio', { name }).count())) errors.push(`the rating should offer ${name}`);
  await page.waitForTimeout(700); // let the emoji pop in
  await shot('doctor-rate');
  await rate.locator('[data-testid="doctor-rate-fully"]').click({ timeout: 5000 }).catch(() => errors.push('could not pick Fully'));
  await page.waitForTimeout(500);
  if ((await rate.locator('[data-testid="doctor-rate-fully"]').getAttribute('aria-checked').catch(() => null)) !== 'true') errors.push('Fully should be checked after a tap');
  if ((await rate.locator('[data-testid="doctor-rate-little"]').getAttribute('aria-checked').catch(() => null)) === 'true') errors.push('only one choice should be checked');
  await shot('doctor-rate-picked');
  await rate.getByRole('button', { name: 'Done' }).click({ timeout: 5000 }).catch(() => errors.push('could not tap Done in the rating'));
  await page.getByText('Glad it helped', { exact: false }).first().waitFor({ timeout: 5000 }).catch(() => errors.push('Done should thank the grower'));
  await page.getByText("Today's care").first().waitFor({ timeout: 8000 }).catch(() => errors.push('Done should return to the plant hub'));
  await page.goBack();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /^Coriander\./ }).first().click({ timeout: 8000 }).catch(() => errors.push('could not open the coriander plant hub'));
  // S58 for coriander: city price with a 4-week line, the monthly aphid note, and the Feeding sheet holding the plan.
  await page.getByText("Today's care").first().waitFor({ timeout: 10000 }).catch(() => errors.push('coriander hub should open'));
  // Part 36 Grower chat (PRD 7.13): a public coriander grower in the same city can be asked; a struggle tag and a
  // quick question go as a request, and the chat waits for them to accept.
  await tapRx('button', /^Ask: Farhan\. Day \d+ · Bengaluru/);
  await page.locator('text="Ask Farhan" >> visible=true').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Ask should open the request sheet'));
  await tapTop('Not sprouting');
  await tapTop('Did you cover the seeds?');
  await shot('chat-ask');
  await tapTop('Send request');
  await page.locator('text="Waiting for Farhan to accept." >> visible=true').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a sent request should open the chat, waiting'));
  await shot('chat-waiting');
  if (await page.locator('text="Waiting for Farhan to accept." >> visible=true').count()) {
    await page.goBack();
    await page.waitForTimeout(600);
  } else {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }
  await tapRx('button', /^Market price:/);
  await page.getByText('Last 4 weeks').first().waitFor({ timeout: 8000 }).catch(() => errors.push('price sheet should show the 4-week trend'));
  await expectText('Wholesale mandi price for Coriander (leaves)', 'honest wholesale label, tidy name');
  await page.waitForTimeout(700); // let the bars rise
  await shot('insight-price');
  {
    // Variant 3: the latest price with where it is from, four weekly bars, and a change that matches the bars.
    if (!(await page.getByText(/^Latest report, .* · Bengaluru mandi$/).count())) errors.push('the price should say it is the latest report and where');
    const txt = await page.locator('[data-testid="price-now"]').first().getAttribute('aria-label').catch(() => '');
    const bars = await page.getByRole('img', { name: /^3 wk ago: / }).first().getAttribute('aria-label').catch(() => '');
    const nums = [...(bars ?? '').matchAll(/₹(\d+(?:\.\d)?)\/kg/g)].map((m) => Number(m[1]));
    const pct = Number(((txt ?? '').match(/(up|down) (\d+)%/) ?? [])[2] ?? NaN);
    if (nums.length === 4 && Number.isFinite(pct)) {
      const want = Math.round(Math.abs((nums[3] - nums[2]) / nums[2]) * 100);
      if (want !== pct) errors.push(`the change (${pct}%) should match the weekly bars (${nums[2]} → ${nums[3]} is ${want}%)`);
    } else if (!/steady/.test(txt ?? '')) errors.push(`could not read the price and bars (${txt} | ${bars})`);
  }
  await closeInsight();
  await tapRx('button', /^Pests and problems:/);
  await page.getByText('This month near you').first().waitFor({ timeout: 8000 }).catch(() => errors.push('pests sheet should show the monthly note'));
  await expectText('KVK', 'no chemical doses, ask the KVK');
  if ((await page.getByRole('button', { name: 'Check with Plant Doctor' }).count()) !== 1) errors.push('the pests sheet should offer Plant Doctor once, not on every card');
  await shot('insight-pests');
  await closeInsight();
  // The sample coriander was fed 3 days ago: the card says so and does not nudge (there is no schedule yet).
  if (!(await page.getByText(/^Natural · fed /).count())) errors.push('the Feeding card should show the plan and when it was last fed');
  if (await page.getByRole('button', { name: /^Feeding: .*Needs a look/ }).count()) errors.push('a fed plan should not nudge');
  await tapRx('button', /^Feeding:/);
  await page.getByText('Feeding plan: Natural').first().waitFor({ timeout: 10000 }).catch(() => errors.push('the Feeding sheet should hold the natural plan'));
  await expectText('Panchagavya (balcony batch)', 'recipes under the plan');
  if (await page.getByText('Sponsored', { exact: true }).count()) errors.push('no sponsored card while the partner flag is off');
  await shot('insight-feeding');
  await tap('Mark as fed', 'button');
  await page.getByText('Marked as fed today').first().waitFor({ timeout: 5000 }).catch(() => errors.push('mark as fed should confirm'));
  await tap('Switch option', 'button');
  await tapRx('radio', /^Artificial/);
  await page.getByText('Feeding plan: Artificial').first().waitFor({ timeout: 8000 }).catch(() => errors.push('switching should show the artificial plan'));
  await closeInsight();
  await page.waitForTimeout(800);
  if (!(await page.getByText(/^Artificial · fed /).count())) errors.push('the Feeding card should follow the switch to artificial');
  if (await page.getByText('Feeding plan: Artificial').count()) errors.push('the plan should live in the sheet, not on the plant page');
  await scrollShot('hub-coriander', 1);
  await page.goBack();
  await page.waitForTimeout(500);
  // Sponsored card (PRD 4.5.6, 22.7): behind the feature flag, matches the artificial choice, and "Not interested" sticks.
  await openDev();
  await tap('Partner cards (feature flag)');
  await page.goBack();
  await page.waitForTimeout(300);
  await tap('Garden', 'tab');
  await page.getByRole('button', { name: /^Coriander\./ }).first().click({ timeout: 8000 }).catch(() => errors.push('could not reopen the coriander hub'));
  await tapRx('button', /^Feeding:/);
  await page.getByText('Sponsored', { exact: true }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('the sponsored card should show with the flag on'));
  await expectText('Water-soluble NPK 19:19:19, 500 g', 'artificial choice shows a matching product');
  await shot('insight-partner');
  await tap('Not interested', 'button');
  await page.getByText('You will not see this card for Coriander again.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('not interested should confirm'));
  await closeInsight();
  await tapRx('button', /^Feeding:/);
  await page.waitForTimeout(800);
  if (await page.getByText('Sponsored', { exact: true }).count()) errors.push('not interested should keep the card away');
  await closeInsight();
  await page.goBack();
  await page.waitForTimeout(500);

  // S19 live states: the sample garden (4-day streak, both plants last snapped yesterday) at 9:30 pm IST.
  await tap('Garden', 'tab');
  // Slots sit as a quiet "2/2" badge beside Growing now (founder, 24 Dec 2026); the old line under the garden is gone.
  {
    const head = page.locator('[role="button"][aria-label^="Growing now. Plant slots: 2 of 2 used."]').first();
    if (!(await head.count())) errors.push('Growing now should carry the slots badge (2 of 2 used) in its label');
    else if (!/(^|\D)2\/2$/.test((await page.locator('[data-testid="section-badge"]').first().textContent().catch(() => '') ?? '').trim())) errors.push('the slots badge should read 2/2');
    if (await page.getByText('Plant slots: 2 of 2 used.', { exact: false }).locator('visible=true').count()) errors.push('the slots line under the garden should be gone');
  }

  // S23 Harvest, S40 Share (PRD 5.4, 7.10, 7.11): mustard jumps to its harvest day (today's snap stays the final photo).
  await openDev();
  await tap('Plant to harvest day');
  await page.goBack();
  await page.waitForTimeout(400);
  await tap('Garden', 'tab');
  await page.getByRole('button', { name: /^Mustard microgreens\./ }).first().click({ timeout: 8000 }).catch(() => errors.push('could not open the mustard hub for harvest'));
  await tapRx('button', /^Harvest window is open/);
  await page.getByText('Mustard microgreens is ready to harvest').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the harvest screen should open from the ready banner'));
  await expectText("Today's snap is your final photo.", 'the counted snap is the final photo');
  await expectText('How to cut and store', 'cut and store tips');
  {
    const off = await page.getByRole('button', { name: 'Harvest now', exact: true }).first().getAttribute('aria-disabled').catch(() => null);
    if (off !== 'true') errors.push(`Harvest now should wait for the amount (aria-disabled=${off})`);
  }
  await shot('harvest');
  await tap('A good bowl', 'radio');
  await tap('Harvest now', 'button');
  await page.getByText('You grew Mustard microgreens!').first().waitFor({ timeout: 10000 }).catch(() => errors.push('harvest should open the reveal'));
  await expectText('First Harvest badge', 'first harvest badge');
  await expectText('Harvest certificate', 'certificate card');
  await expectText('+50 Sprout Credits', 'first-harvest credits');
  await shot('harvest-reveal');
  await scrollShot('harvest-reveal', 1);
  // How I used it: a real photo through the file picker, then one line.
  try {
    const frame = readFileSync(FEED);
    const end = frame.indexOf(Buffer.from([0xff, 0xd9]));
    const jpeg = end > 0 ? frame.subarray(0, end + 2) : frame;
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 8000 }),
      page.getByRole('button', { name: 'Add a dish photo', exact: true }).first().click({ timeout: 8000 }),
    ]);
    await chooser.setFiles({ name: 'dish.jpg', mimeType: 'image/jpeg', buffer: jpeg });
    await page.waitForTimeout(800);
  } catch (e) {
    errors.push(`could not add a dish photo: ${String(e).slice(0, 200)}`);
  }
  await tap('Post', 'button');
  await expectText('Add a line about your dish.', 'the caption is required');
  await fill('One line about your dish', 'Call 98450 12345');
  await tap('Post', 'button');
  await expectText('Leave out phone numbers, links and handles.', 'no contact details in a public caption');
  await fill('One line about your dish', 'Mustard greens on dosa');
  await tap('Post', 'button');
  await page.getByText('Posted. Watchers can vote for it this month.').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the dish should post'));
  await shot('harvest-dish');
  await tap('Share your glow-up', 'button');
  await page.getByText('Grow yours on Nel').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the share card should show'));
  await expectText('Grown in 7 days', 'days on the share card');
  if (await page.locator(':text("Bengaluru"):visible').count()) errors.push('the share card must never show a place');
  await tap('Show my nickname', 'switch');
  await shot('share');
  await page.goBack();
  await page.waitForTimeout(500);
  await tap('Back to my garden', 'button');
  await page.getByText('Past crops').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the harvested crop should be under Past crops'));
  await scrollShot('garden-past', 1);

  // S25 Move my plant, then S24 Crop failed and the learning log (PRD 5.5, 13, 16.2) on coriander.
  await page.getByRole('button', { name: /^Coriander\./ }).first().click({ timeout: 8000 }).catch(() => errors.push('could not open the coriander hub for Part 14'));
  await tap('More options', 'button');
  await tapRx('button', /^Move my plant/);
  await page.getByText('Growing somewhere else?').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Move my plant should open'));
  await expectText('2 of 2 moves left for this crop.', 'two moves per crop');
  await tapRx('radio', /^A different area/);
  await shot('move');
  await tap('Save the move', 'button');
  await page.getByText('Moved. Your next snap sets the new spot.').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the move should save'));
  await tap('More options', 'button');
  await tapRx('button', /^Move my plant/);
  await page.getByText('You can move it again in 7 days.').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a second move should wait 7 days'));
  await page.goBack();
  await page.waitForTimeout(500);
  await tap('More options', 'button');
  await tapRx('button', /^My crop failed/);
  await page.getByText('Every grower loses a crop sometimes').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Crop failed should open kindly'));
  {
    const off = await page.getByRole('button', { name: 'Mark as failed', exact: true }).first().getAttribute('aria-disabled').catch(() => null);
    if (off !== 'true') errors.push(`Mark as failed should wait for a reason (aria-disabled=${off})`);
  }
  await tap('I forgot to water', 'radio');
  await tap('Mark as failed', 'button');
  await page.getByText('End this crop?').first().waitFor({ timeout: 5000 }).catch(() => errors.push('ending a crop should ask first'));
  await shot('failed-confirm');
  await tap('Yes, end it', 'button');
  await page.getByText('Thank you for logging it honestly').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the learning log should open'));
  await expectText('Brave Sower badge', 'Brave Sower the first time');
  await expectText('Try next time', 'a tip for next time');
  await expectText('to keep your', 'the 48-hour restart window');
  await shot('learning-log');
  await tapRx('button', /^Try an easier one: Methi microgreens/);
  await page.getByText('Started. Take your first snap today.').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the one-tap restart should start methi'));
  await shot('restarted');
  for (let i = 0; i < 3 && !(await page.locator('[role="tab"][aria-label="Garden"]:visible').count()); i++) {
    await page.goBack();
    await page.waitForTimeout(500);
  }
  await tap('Garden', 'tab');
  await page.getByText(/learning log/).first().waitFor({ timeout: 8000 }).catch(() => errors.push('the failed crop should be a learning log under Past crops'));
  {
    // Methi's own art (founder, 27 Dec 2026), bundled: on the Garden at once, decoded, no stand-in sprout.
    await page.waitForTimeout(600);
    const art = await page.evaluate(() => [...document.querySelectorAll('img')].filter((i) => /\/methi(-thumb)?\b[^/]*\.webp/.test(i.src)).map((i) => i.complete && i.naturalWidth > 0));
    if (!art.length) errors.push('the restarted methi should show its own art on the Garden');
    else if (art.some((ok) => !ok)) errors.push('methi art should decode at once');
    await shot('garden-methi');
  }

  // S26 Streak and freezes (PRD 2.4, 5.2), the ice podium: the runs on ice, the month's free Freeze (founder,
  // 29 Dec 2026: one a month, never bought), the rules sheet, pause the garden from its sheet and end it early, then
  // repair a broken streak with two videos.
  await openCare();
  await tapRx('button', /^Pause for travel/);
  await page.locator('[data-testid="ice-podium"]').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the streak screen should open from Care with the ice podium'));
  await expectText('Freeze ready', "this month's free Freeze is held");
  await page.locator('[data-testid="ice-1"]').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the current streak should stand on the ice'));
  // Now vs Best (founder, 31 Dec 2026): two blocks, Now on the left, and one line on how far the best is.
  if (await page.locator('[data-testid="ice-3"]').count()) errors.push('the streak page should show only Now and Best, not a third block');
  {
    const line = await page.locator('[data-testid="ice-line"]').first().innerText({ timeout: 5000 }).catch(() => '');
    // Pick F: the line is the ice's heading, with dots to the new best.
    if (!/^(Record in \d+ days?|New record|First streak|Snap to start)$/.test(line)) errors.push(`the ice heading should say how far the best is (${line})`);
    const head = await page.locator('[data-testid="ice-line"]').first().boundingBox().catch(() => null);
    const ice = await page.locator('[data-testid="ice-podium"]').first().boundingBox().catch(() => null);
    if (!head || !ice || head.y < ice.y || head.y + head.height > ice.y + ice.height) errors.push('the ice heading should sit inside the ice panel');
    const order = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="ice-"]')].filter((e) => /^ice-[12]$/.test(e.getAttribute('data-testid'))).map((e) => [e.getAttribute('aria-label') ?? '', e.getBoundingClientRect().left]).sort((a, b) => a[1] - b[1]).map((x) => x[0]));
    if (!(order[0] ?? '').startsWith('Current streak:')) errors.push(`Now should stand on the left (${JSON.stringify(order)})`);
  }
  await expectText('Covers one missed day', 'the Freeze line says what it does');
  if (await page.getByRole('button', { name: /^Get a Freeze|credits$/ }).count()) errors.push('Freezes can no longer be bought');
  await shot('streak-ice');
  await tapTopSel('[data-testid="ice-1"]', 'an ice block');
  await page.waitForTimeout(600);
  await tapTopSel('[data-testid="freeze-line"]', 'the Freeze line');
  await expectText('One free Freeze arrives on the 1st of every month', 'the Freeze sheet says how Freezes come');
  await expectText('Repair the streak with 2 short videos within 48 hours', 'the Freeze sheet says how to repair');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  if (await page.getByText('Friends can save my streak').count()) errors.push('the rescue switch should be gone');
  await tapTopSel('[data-testid="row-rules"]', 'the rules row');
  await expectText('Missed day', 'the rules sheet');
  await expectText('can be repaired with 2 short videos within 48 hours', 'the rules sheet tells the repair');
  await shot('streak-rules');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await tapTopSel('[data-testid="row-pause"]', 'the pause row');
  await tap('Today', 'tab');
  await tap('2 days', 'tab');
  await page.getByText('Your streak and plants wait').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the pause sheet should show the trip dates'));
  await shot('streak');
  await tap('Pause my garden', 'button');
  await page.getByText(/^Garden paused until /).first().waitFor({ timeout: 8000 }).catch(() => errors.push('the pause should save and show on the card'));
  await shot('streak-paused');
  await clearToasts(); // "Paused. Enjoy the trip." sits over the pause row
  await tapTopSel('[data-testid="row-pause"]', 'the pause row while paused');
  await page.getByText('Your garden is paused').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the pause sheet should show the paused days'));
  await tap('End pause early', 'button');
  await page.getByText('Each crop can be paused once', { exact: false }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('ending the pause should leave it used for these crops'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.goBack();
  // Repair a broken streak (founder, 29 Dec 2026): yesterday was missed with no Freeze. The Garden says so; the streak
  // page shows two videos, each counted only once the server verified it; closing one early earns nothing.
  {
    await page.goBack().catch(() => undefined);
    await openDev();
    await tapTop('Streak breaks (repairable)');
    await page.goBack();
    await tap('Garden', 'tab');
    await scrollTop();
    const banner = page.getByRole('button', { name: /^Your [0-9]+-day streak broke/ }).first();
    await banner.waitFor({ timeout: 8000 }).catch(() => errors.push('the Garden should offer to repair a broken streak'));
    const lost = Number(((await banner.getAttribute('aria-label').catch(() => '')) ?? '').match(/Your ([0-9]+)-day/)?.[1] ?? NaN);
    await shot('garden-repair');
    await banner.click({ timeout: 5000 }).catch(() => errors.push('the repair banner should open the streak page'));
    const repairCard = page.locator('[data-testid="repair-card"]:visible').first();
    await repairCard.waitFor({ timeout: 8000 }).catch(() => errors.push('the streak page should lead with the repair card'));
    await expectText(`Repair your ${lost}-day streak`, 'the repair card names the streak');
    if (!(await page.locator('[data-testid="repair-card-progress-0"]').count())) errors.push('no video should be counted yet');
    await shot('streak-repair');
    // One tap plays the videos one after another; a video closed early stops there and the button offers the next.
    const tapWatch = async (n) => {
      await page.getByRole('button', { name: `Watch video ${n} of 2` }).first().click({ timeout: 5000 }).catch(() => errors.push(`the repair card should offer video ${n} of 2`));
    };
    const playAd = async (toEnd, what) => {
      await page.locator('[data-testid="staging-ad"]').first().waitFor({ timeout: 8000 }).catch(() => errors.push(`${what} should open`));
      if (toEnd) await page.waitForTimeout(5600);
      await page.locator('[data-testid="staging-ad-close"]').first().click({ timeout: 4000 }).catch(() => errors.push(`${what} should close`));
      await page.waitForTimeout(400);
    };
    await tapWatch(1);
    await playAd(true, 'video 1');
    await page.locator('[data-testid="repair-card-progress-1"]').first().waitFor({ timeout: 6000 }).catch(() => errors.push('a video watched to the end should count once verified'));
    // Video 2 follows by itself; close it early.
    await playAd(false, 'video 2 (closed early)');
    await page.getByText('Closed early, so it did not count', { exact: false }).first().waitFor({ timeout: 4000 }).catch(() => errors.push('a video closed early should say it did not count'));
    await page.waitForTimeout(600);
    if (!(await page.locator('[data-testid="repair-card-progress-1"]').count())) errors.push('a video closed early should not count');
    await tapWatch(2);
    await playAd(true, 'video 2');
    await page.getByText(/^Streak repaired: [0-9]+ days and going$/).first().waitFor({ timeout: 8000 }).catch(() => errors.push('two verified videos should repair the streak'));
    await page.waitForTimeout(800);
    if (await page.locator('[data-testid="repair-card"]').count()) errors.push('the repair card should go once the streak is repaired');
    const hero = (await page.locator('[data-testid="streak-hero"]').first().getAttribute('aria-label').catch(() => '')) ?? '';
    if (!hero.startsWith(`${lost}-day streak`)) errors.push(`the repaired streak should be whole again (${hero}, lost ${lost})`);
    // The repaired day is yesterday: on the 1st it sits in last month's page of the calendar.
    if (!istDay().endsWith('-01') && !(await page.locator('[aria-label$=": Repaired with videos"]').count())) errors.push('the calendar should mark the repaired day');
    await shot('streak-repaired');
    await page.goBack();
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(400);
  await page.goBack(); // and out of Care
  await page.waitForTimeout(400);

  // S20 Grow next, locked cards and the credits ticket (PRD 2.4, 4.3, 10.2). The first harvest opened slot 3 and Tier 1. No Sprout+.
  await tap('Garden', 'tab');
  await tapRx('button', /^Start a plant\./);
  await page.getByText('Start this week').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Grow next should open from the Start a plant card'));
  if (!/^Plant slots: [0-9] of 3\./.test((await page.locator('[data-testid="slot-meter"]').first().getAttribute('aria-label').catch(() => '')) ?? '')) errors.push('the first harvest should open a third plant slot');
  {
    const label = await page.locator('[role="button"][aria-label^="Tulsi (holy basil)."]:visible').first().getAttribute('aria-label').catch(() => '');
    if (!label || /Locked$/.test(label)) errors.push(`tulsi should be open after the first harvest (${label})`);
  }
  // Cards are the plant's art on a tile in its pot's colour (pick 12); a locked one carries a ring with the lock,
  // what is left on the free way in, and one credits button (pick L2). No second sheet.
  {
    if (!(await page.locator('[data-testid^="next-open-"]:visible').count())) errors.push('open plants should show as cards');
    if (!(await page.locator('[data-testid^="next-locked-"] [data-testid="locked-ring"]').count())) errors.push('locked plants should show the ring with the lock');
    if (await page.getByRole('button', { name: 'Sprout+: Okra (bhendi)', exact: true }).count()) errors.push('a locked card should not offer Sprout+');
    if (!(await page.getByRole('button', { name: /^Unlock · \d[\d,]* credits: Okra \(bhendi\)$/ }).count())) errors.push('a locked card should offer the credits unlock');
    await expectText('XP to go, or', 'what is left on the free way in');
    await page.locator('[data-testid^="next-locked-"]').first().scrollIntoViewIfNeeded().catch(() => undefined);
    await page.waitForTimeout(600);
    await shot('grow-next-cards');
  }
  // Short of credits: the ticket says what is missing and only closes (pick C6, no plant pictures).
  await tapRx('button', /^Okra \(bhendi\)\./);
  await page.locator('[data-testid="unlock-ticket"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a locked plant should open the ticket'));
  await expectText('more to unlock early', 'credits short of the tier price');
  if (await page.locator('[data-testid="unlock-yes"]:visible').count()) errors.push('short of credits, the ticket should offer no Unlock now');
  await page.waitForTimeout(700);
  await shot('locked-sheet');
  if (await page.getByRole('button', { name: /Sprout\+/ }).count()) errors.push('the locked sheet should offer no Sprout+');
  // Close the sheet by its backdrop (a tap above the panel).
  await page.getByRole('button', { name: 'Close', exact: true }).last().click({ position: { x: 20, y: 20 }, timeout: 5000 }).catch(() => errors.push('the locked sheet should close from its backdrop'));
  await page.waitForTimeout(500);
  await page.getByText('Start this week').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Back should go to Grow next'));
  await tapRx('button', /^Tulsi \(holy basil\)\./);
  await page.getByRole('button', { name: 'Start Tulsi (holy basil)', exact: true }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('an open plant should open its guide'));
  await shot('start-plant');
  await tap('Start Tulsi (holy basil)', 'button');
  await page.getByText('Tulsi (holy basil) is in your garden').first().waitFor({ timeout: 8000 }).catch(() => errors.push('starting tulsi should land on its page'));
  for (let i = 0; i < 3 && !(await page.locator('[role="tab"][aria-label="Garden"]:visible').count()); i++) {
    await page.goBack();
    await page.waitForTimeout(500);
  }
  await openDev();
  await tap('Reset');
  const resetDay = istDay();
  await tap('9:30 pm');
  await page.goBack();
  await tap('Garden', 'tab');
  await page.getByText('Your 4-day streak is at risk').first().waitFor({ timeout: 10000 }).catch(() => errors.push('evening garden should warn that the streak is at risk'));
  await expectText('At risk', 'mustard badge at 9:30 pm');
  await expectText('Optional today', 'coriander is a slow crop snapped yesterday');
  await expectText('Snap before 11:59 pm IST.', 'banner says when the day ends');
  await shot('garden-at-risk');
  // The streak pill waits for today's snap: low embers, and the words say so.
  {
    const label = (await page.locator('[data-testid="garden-streak"]:visible').first().getAttribute('aria-label').catch(() => '')) ?? '';
    if (label !== '4 day streak. Snap today to keep it.') errors.push(`the evening pill should ask for today's snap (${label})`);
    if (!(await page.locator('[data-testid="garden-streak-icon-waiting"]').count())) errors.push('the evening pill should show the embers');
  }
  await page.getByRole('button', { name: /^Your 4-day streak is at risk/ }).first().click({ timeout: 5000 }).catch(() => errors.push('could not tap the at-risk banner'));
  await page.getByRole('button', { name: /^Plant to snap: Mustard/ }).first().waitFor({ timeout: 10000 }).catch(() => errors.push('the at-risk banner should open the camera on mustard'));
  await shot('camera-from-banner');
  await tap('Close', 'button');
  await openDev();
  await tap('Now');
  await page.goBack();
  await tap('Garden', 'tab');
  await page.waitForTimeout(800);
  // The garden refetches for the new clock; give it a moment before judging.
  await page.locator(':text("Your 4-day streak is at risk"):visible').first().waitFor({ state: 'hidden', timeout: 4000 }).catch(() => undefined);
  if (await page.locator(':text("Your 4-day streak is at risk"):visible').count()) {
    // Before 9 pm the banner must go; after 9 pm IST in real time it rightly stays. A run that crosses midnight
    // IST after the reset sees the sample garden a day older (a missed day), so the check is skipped then.
    const h = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
    if (h < 21 && istDay() === resetDay) errors.push('at-risk banner should go when the preview clock is back to now');
  }
  await shot('garden-now');

  // Back on the sample garden (both slots in use, 120 credits): unlock Tier 1 early with credits; its guide then waits
  // for a free slot.
  await tapRx('button', /^Start a plant\./);
  await page.locator('[data-testid="slot-meter"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Grow next should show the slot meter'));
  {
    // The slots live in the header as a light pill (founder, 31 Dec 2026).
    const box = await page.locator('[data-testid="slot-meter"]:visible').first().boundingBox().catch(() => null);
    if (!box || box.y > 120) errors.push(`the slot pill should sit in the header (${box ? Math.round(box.y) : 'none'})`);
    if (!(await page.locator('[data-testid="slot-meter"]').getByText('2/2', { exact: true }).count())) errors.push('the slot pill should read 2/2');
  }
  if (!/2 of 2/.test((await page.locator('[data-testid="slot-meter"]').first().getAttribute('aria-label').catch(() => '')) ?? '')) errors.push('the slot meter should say every slot is in use');
  if (await page.getByText('All your plant slots are in use').count()) errors.push('the full-slots banner should be gone');
  await tapTopSel('[data-testid="next-unlock-tulsi"]', 'Unlock on the Tulsi card');
  await page.locator('[data-testid="unlock-ticket"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('spending credits should ask first'));
  {
    const bal = await page.locator('[data-testid="unlock-ticket"]').first().getAttribute('aria-label').catch(() => null);
    if (!/from 120 to 20/.test(bal ?? '')) errors.push(`the confirm step should show the balance before and after (${bal})`);
    // Only the plant tapped opens (founder, 31 Dec 2026): its small print on the ticket, and no tier partner.
    if (!/^Tulsi \(holy basil\) opens\./.test(bal ?? '')) errors.push(`the confirm step should name only the plant it opens (${bal})`);
    if (!(await page.locator('[data-testid="unlock-print"]:visible').count())) errors.push('the confirm step should show the plant as a small print');
    if (await page.locator('[data-testid="unlock-ticket"]').getByText('Wheatgrass', { exact: true }).count()) errors.push('the confirm step should not name the other plant of the tier');
    if (await page.getByText('Both open for good').count()) errors.push('the confirm step should not say both open');
  }
  await shot('unlock-confirm');
  await tapTopSel('[data-testid="unlock-yes"]', 'Unlock now');
  // Pick 17: the unlock celebration, "Added to your collection", over the page (founder, 31 Dec 2026).
  await page.locator('[data-testid="unlock-celebration"]').first().waitFor({ timeout: 8000 }).catch(() => errors.push('an unlock should open the celebration'));
  await page.waitForTimeout(1300); // the print lands, the confetti settles
  await expectText('Added to your collection', 'the celebration title');
  await expectText('Tulsi (holy basil) is yours for good.', 'the celebration names the plant');
  // Every slot is in use here: it offers the garden instead of Start, and says why.
  if (!(await page.locator('[data-testid="celebration-garden"]').count())) errors.push('with full slots the celebration should offer the garden');
  await expectText('Your plant slots are full. Harvest one to start it.', 'the celebration says why it cannot start now');
  await shot('unlock-celebration');
  await tapTopSel('[data-testid="celebration-print"]', 'the new print (a wiggle)');
  await page.waitForTimeout(500);
  await tapTopSel('[data-testid="celebration-later"] [role="button"]', 'Done on the celebration');
  await page.locator('[data-testid="unlock-celebration"]').first().waitFor({ state: 'detached', timeout: 5000 }).catch(() => errors.push('Done should close the celebration'));
  if (!(await page.locator('[data-testid="next-locked-wheatgrass"]').count())) errors.push('the other plant of the tier should stay locked');
  await page.waitForTimeout(600);
  await tapRx('button', /^Tulsi \(holy basil\)\./);
  await page.getByRole('button', { name: 'Start Tulsi (holy basil)', exact: true }).first().waitFor({ timeout: 8000 }).catch(() => errors.push('an unlocked plant should open its guide'));
  if (!(await page.locator('[data-testid="start-full"]:visible').count())) errors.push('the guide should say every slot is in use, by the Start button');
  await expectText('All plant slots are in use', 'full slots on the guide');
  {
    const off = await page.getByRole('button', { name: 'Start Tulsi (holy basil)', exact: true }).first().getAttribute('aria-disabled').catch(() => null);
    if (off !== 'true') errors.push(`Start should wait for a free slot (aria-disabled=${off})`);
  }
  await scrollShot('start-full', 2);
  for (let i = 0; i < 3 && !(await page.locator('[role="tab"][aria-label="Garden"]:visible').count()); i++) {
    await page.goBack();
    await page.waitForTimeout(500);
  }
  // Part 26 (S48): the Sprout Credits wallet, from the drawer: the card, this month, history and what credits do.
  // Freezes are free, one a month: never bought or gifted (founder, 29 Dec 2026).
  {
    // Earlier steps spent credits (an early unlock); top the preview account up.
    await openDev();
    await tapTop('Wallet: clear it');
    await page.goBack();
    await page.waitForTimeout(300);
    await openMenu();
    await tapTop('Sprout Credits');
    await page.locator('[data-testid="credit-card"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the wallet should open on the credits card'));
    await page.waitForTimeout(1600); // the card lifts in and the balance counts up
    await shot('wallet');
    const card = async () => page.locator('[data-testid="credit-card"]').first().getAttribute('aria-label');
    const start = Number(((await card()) ?? '').match(/Balance (-?[0-9,]+) credits/)?.[1]?.replace(',', '') ?? NaN);
    if (!(start >= 60)) errors.push(`the card should show a balance of 60 or more after the top-up (says "${await card()}")`);
    const art = await page.evaluate(() => [...document.querySelectorAll('img')].filter((i) => /wallet\/|card|chip|sheen/.test(i.src)).map((i) => i.naturalWidth));
    if (art.length < 2 || art.some((w) => !w)) errors.push(`the card art should load (${JSON.stringify(art)})`);
    if (await page.getByText('Streaks you can save').count()) errors.push('the wallet should have no Freeze gifts');
    await expectText('Last 8 weeks', 'the weekly chart');
    await expectText('Spent this month', 'earned and spent sit in the pocket under the card');
    // Last 8 weeks folds away (founder, 2 Jan 2027): closed, its header still sums the weeks; it opens on a tap.
    {
      const head = page.locator('[data-testid="wallet-weeks-head"]:visible').first();
      const label = (await head.getAttribute('aria-label').catch(() => '')) ?? '';
      if (!/^Last 8 weeks\. .+ earned · .+ spent$/.test(label)) errors.push(`the 8 weeks header should sum earned and spent (${label})`);
      if (await page.getByRole('button', { name: /^Week of / }).count()) errors.push('the 8 weeks should start folded');
      await head.click({ timeout: 5000 }).catch(() => errors.push('could not open the 8 weeks'));
      await page.waitForTimeout(500);
      if ((await head.getAttribute('aria-expanded').catch(() => null)) !== 'true') errors.push('the 8 weeks header should say it is open');
      await shot('wallet-weeks-open');
    }
    // The chart reads one week at a time: tap an earlier week.
    await tapRx('button', /^Week of /);
    await page.waitForTimeout(400);
    if (!(await page.locator('[aria-selected="true"][aria-label^="Week of "], [aria-checked="true"][aria-label^="Week of "]').count())
      && !(await page.getByText(/^Week of /).count())) errors.push('tapping a week should show that week');
    await tapTopSel('[data-testid="wallet-info"]', 'the info button in the header');
    await page.getByText('Earn by growing well and helping others.').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the info button should explain credits briefly'));
    await shot('wallet-how');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await expectText('Welcome to Nel', 'the history goes back to the welcome credits');
    await scrollShot('wallet', 3);
    await scrollTop();
    // Ways to earn is its own card under the 8 weeks (founder, 2 Jan 2027); Use credits is the one button.
    if (await page.getByRole('button', { name: 'Ways to earn', exact: true }).count()) errors.push('Ways to earn should no longer be a button beside Use credits');
    await page.locator('[data-testid="wallet-earn"] [role="button"]:visible').first().click({ timeout: 5000 }).catch(() => errors.push('could not open Ways to earn from its card'));
    await page.getByText('Every harvest').first().waitFor({ timeout: 4000 }).catch(() => errors.push('Ways to earn should list what earns credits'));
    await shot('wallet-earn');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await tap('Use credits', 'button');
    await page.getByText('Unlock plants early').first().waitFor({ timeout: 4000 }).catch(() => errors.push('Use credits should list what credits buy'));
    await shot('wallet-use');
    await expectText('Free, one a month', 'Freezes are free in the wallet');
    if (await page.getByText(/Buy a Streak Freeze|Gift for/).count()) errors.push('Freezes cannot be bought or gifted');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    if (!(await card())?.includes(`Balance ${start} credits`)) errors.push(`nothing should be spent on Freezes (says "${await card()}")`);
    await tapTop('Spent');
    await page.waitForTimeout(800);
    if (await page.getByText('Welcome to Nel').count()) errors.push('Spent should hide credits that came in');
    await scrollShot('wallet-spent', 2);
    await page.goBack();
    await page.waitForTimeout(400);
  }
  // Part 31 (S57): My insights, free for every grower (founder, 29 Dec 2026): always the grower's own record, no
  // sample, no upgrade. No Sprout+ banner or card on My Garden either.
  {
    await openMenu();
    await tapTop('My insights');
    await page.locator('[data-testid="mi-score"]').first().waitFor({ timeout: 8000 }).catch(() => errors.push('My insights should open on the garden score'));
    await page.waitForTimeout(500);
    if (await page.locator('[data-testid="mi-sample"]').count()) errors.push('My insights should be your own numbers, never a sample');
    if (await page.getByRole('button', { name: /Sprout\+/ }).count()) errors.push('My insights should offer no Sprout+');
    await expectText('Garden score', 'the page opens on the garden score');
    await expectText('Needs attention', 'what needs the grower now');
    await expectText('This week', 'the week card');
    await expectText('care done', 'the care ring says what it counts');
    await expectText('Snap health by day', 'snap health by day this week');
    await expectText('My plants', 'when each plant is ready');
    await expectText('Only your own data. Never your exact location.', 'the privacy line');
    if (await page.getByText('Export my data').count()) errors.push('My insights has a screenshot, not a data export (founder, 31 Dec 2026)');
    if (!(await page.locator('[data-testid="mi-shot"]').count())) errors.push('My insights should have a screenshot button');
    await shot('insights-own');
    // The range drives the score; the chosen range is marked.
    await tap('7 days', 'tab');
    await page.waitForTimeout(900);
    if (!(await page.locator('[role="tab"][aria-selected="true"][aria-label="7 days"], [role="tab"][aria-selected="true"]:has-text("7 days")').count())) errors.push('7 days should be the chosen range');
    await shot('insights-own-7d');
    await tap('30 days', 'tab');
    await page.waitForTimeout(900);
    // Picking a day in the strip picks it in the chart below: both mark it selected. Days to come cannot be picked.
    {
      const pickable = page.locator('[data-testid^="mi-day-"]:not([aria-disabled="true"])');
      const n = await pickable.count();
      if (!n) errors.push('the week strip should have days to pick');
      else {
        // A snapped day has a bar to pick in the chart too (a missed day has none, whatever the weekday).
        const snapped = page.locator('[data-testid^="mi-day-"]:not([aria-disabled="true"])[aria-label*="snapped"]');
        const first = (await snapped.count()) ? snapped.first() : pickable.first();
        await first.evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => undefined);
        await first.click({ timeout: 4000 }).catch(() => errors.push('a day in the week strip should be tappable'));
        await page.waitForTimeout(400);
        if ((await first.getAttribute('aria-selected').catch(() => null)) !== 'true') errors.push('the tapped day should be the picked one');
        const bars = page.locator('[data-testid="mi-health-week"] [role="button"][aria-selected="true"]');
        if (!(await bars.count())) errors.push('the chart should pick the same day');
        await shot('insights-day-pick');
      }
      const future = await page.locator('[data-testid^="mi-day-"][aria-disabled="true"]').count();
      const todayIdx = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="mi-day-"]')].findIndex((e) => /today/.test(e.getAttribute('aria-label') ?? '')));
      if (todayIdx >= 0 && future !== 6 - todayIdx) errors.push(`only the days after today should be disabled (${future} for today at ${todayIdx})`);
    }
    // A plant chip shows that plant alone.
    {
      const chips = page.locator('[data-testid^="mi-plant-"]:not([data-testid="mi-plant-all"]):not([data-testid^="mi-plant-row-"])');
      if (await chips.count()) {
        const before = await page.locator('[data-testid^="mi-plant-row-"]').count();
        await chips.first().evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => undefined);
        await chips.first().click({ timeout: 4000 }).catch(() => errors.push('a plant chip should be tappable'));
        await page.waitForTimeout(400);
        const after = await page.locator('[data-testid^="mi-plant-row-"]').count();
        if (before > 1 && after !== 1) errors.push(`a plant chip should show one plant (${before} → ${after})`);
        await shot('insights-plant-chip');
        await page.locator('[data-testid="mi-plant-all"]').first().click({ timeout: 4000 }).catch(() => undefined);
      }
    }
    // On the web preview there is no screenshot module: the button says to use the phone's own.
    await scrollTop();
    await page.locator('[data-testid="mi-shot"]').first().click({ timeout: 4000 }).catch(() => errors.push('the screenshot button should be tappable'));
    await page.waitForTimeout(500);
    await expectText('Use your phone’s screenshot here', 'the web preview explains the screenshot');
    await scrollShot('insights-own', 6);
    await scrollTop();
    await page.goBack();
    await page.waitForTimeout(400);
    await tap('Garden', 'tab');
    await scrollTop();
    await page.waitForTimeout(600);
    if (await page.locator('[data-testid="promo-plus"]').count()) errors.push('My Garden should have no Sprout+ banner');
  }
  // Part 27 (S49): the inbox (a card per day, the next digest on top) and notification settings.
  {
    await openMenu();
    await expectText('6 new', 'the drawer counts unread updates and chats waiting on me');
    await tapTop('Inbox');
    await page.getByText('Mist your mustard today').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the inbox should list messages'));
    await expectText('Next digest', 'the inbox says when the next digest goes out');
    await expectText('Your week in Nel', 'older messages stay in the inbox');
    await page.waitForTimeout(500);
    await shot('inbox');
    await scrollShot('inbox', 2);
    await scrollTop();
    await tapTop('Unread · 4');
    await page.waitForTimeout(500);
    if (await page.getByText('Your week in Nel').count()) errors.push('Unread should hide messages already read');
    await shot('inbox-unread');
    // Opening a message marks it read and goes where it points.
    await tapTopSel('[data-testid="inbox-i_3"]', "the month's Freeze");
    await page.locator('[data-testid="ice-podium"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push("the month's Freeze message should open the streak page"));
    await page.goBack();
    await page.waitForTimeout(600);
    await expectText('Unread · 3', 'an opened message is read');
    // A snap a follower sent you (S62): one photo, their note, a cheer back.
    await tapTopSel('[data-testid="inbox-i_9"]', "Meena's snap");
    await page.locator('text="Meena sent you a snap" >> visible=true').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a received snap should open'));
    await page.waitForTimeout(500);
    await shot('snap-received');
    await tapRx('button', /^Cheer$/);
    await page.locator('text="You cheered" >> visible=true').first().waitFor({ timeout: 5000 }).catch(() => errors.push('cheering back should show'));
    await shot('snap-cheered');
    await page.goBack();
    await page.waitForTimeout(600);
    await tapTopSel('[data-testid="inbox-read-all"]', 'Mark all read');
    await page.getByText('No unread messages').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Mark all read should leave nothing unread'));
    await shot('inbox-read');
    await tapTopSel('[data-testid="inbox-settings"]', 'notification settings');
    await page.getByText('What the digest includes').first().waitFor({ timeout: 6000 }).catch(() => errors.push('notification settings should open'));
    await expectText('Daily digest', 'the digest time');
    await shot('notifications');
    // One calm list (founder, 30 Dec 2026): each row shows its value and opens a short sheet of choices.
    if (await page.getByRole('radio', { name: '6:00 pm', exact: true }).count()) errors.push('times should sit in a sheet, not on the page');
    await tapTopSel('[data-testid="nt-digest"]', 'the digest row');
    await page.getByRole('radio', { name: '6:00 pm', exact: true }).first().click({ timeout: 5000 }).catch(() => errors.push('the digest sheet should list 6:00 pm'));
    await page.waitForTimeout(700);
    if (!/6:00 pm/.test((await page.locator('[data-testid="nt-digest"]').first().getAttribute('aria-label').catch(() => '')) ?? '')) errors.push('picking 6:00 pm should move the digest');
    // Wider quiet hours move a reminder they would swallow (7:30 am) to the next time outside them.
    await tapTopSel('[data-testid="nt-quiet"]', 'the quiet hours row');
    await page.getByRole('radio', { name: '10:00 pm – 8:00 am', exact: true }).first().click({ timeout: 5000 }).catch(() => errors.push('the quiet hours sheet should list 10 pm to 8 am'));
    await page.waitForTimeout(700);
    if (!/8:00 am/.test((await page.locator('[data-testid="nt-care"]').first().getAttribute('aria-label').catch(() => '')) ?? '')) errors.push('quiet hours until 8 am should move the 7:30 am reminder to 8:00 am');
    await tapTopSel('[data-testid="nt-care"]', 'the care reminder row');
    await page.waitForTimeout(500);
    if (await page.getByRole('radio', { name: /^7:00 am/ }).count()) errors.push('times inside quiet hours should be left out of the sheet');
    await expectText('Times inside your quiet hours are left out.', 'the sheet says why some times are missing');
    await shot('notifications-care-sheet');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await scrollShot('notifications', 2);
    await tapRx('button', /^Notifications arriving late/);
    await page.getByText('Under Battery').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the battery guide should open'));
    await shot('notifications-battery');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.goBack();
    await page.waitForTimeout(300);
    await page.goBack();
    await page.waitForTimeout(400);
  }
  // Part 36 (S49, S60): Messages in the Inbox; accept a request; a reply that helped; masking; a quick question; mute.
  {
    await openMenu();
    await tapTop('Inbox');
    await page.getByText('Mist your mustard today').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the inbox should open'));
    await tapTop('Messages · 2');
    await page.locator('[data-testid="chat-c_priya"]:visible').first().waitFor({ timeout: 6000 }).catch(() => errors.push('Messages should list the chats'));
    await shot('messages');
    await tapTopSel('[data-testid="chat-c_priya"]', "Priya's request");
    await page.locator('text="Priya wants to ask about Mustard microgreens." >> visible=true').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a request should show Accept and Decline'));
    await shot('chat-request');
    await tapTop('Accept');
    await page.locator('[data-testid="chat-input"]:visible').first().waitFor({ timeout: 6000 }).catch(() => errors.push('accepting should open the composer'));
    await page.goBack();
    await page.waitForTimeout(600);
    await tapTopSel('[data-testid="chat-c_karthik"]', "Karthik's chat");
    await page.locator('text=/^You · Day \\d+$/ >> visible=true').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the chat should pin both Day N counters'));
    await page.getByRole('button', { name: /^That helped: / }).first().click({ timeout: 5000 }).catch(() => errors.push('their reply should have That helped'));
    await page.locator('text="Helped" >> visible=true').first().waitFor({ timeout: 5000 }).catch(() => errors.push('That helped should mark the reply'));
    await page.locator('[data-testid="chat-input"]:visible').first().fill('Call me on 98450 12345 tomorrow?').catch(() => errors.push('the chat should take text'));
    await tapTopSel('[data-testid="chat-send"]', 'Send');
    await page.locator('text="Contact hidden" >> visible=true').first().waitFor({ timeout: 6000 }).catch(() => errors.push('a phone number should be hidden'));
    if (await page.getByText('98450 12345').count()) errors.push('the phone number should never show');
    await tapTop('How often do you water?');
    await page.waitForTimeout(800);
    await shot('chat-open');
    await tapTopSel('[data-testid="chat-menu"]', 'chat options');
    await tapRx('button', /^Mute\./);
    await page.getByText('Chat muted').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Mute should confirm'));
    await page.goBack();
    await page.waitForTimeout(500);
    await page.goBack();
    await page.waitForTimeout(400);
  }
  // Part 37 (PRD 7.8): Learning Hub (an item, save) and Ask a farmer v1 (answer, me too, duplicate, ask, edit, take back).
  {
    await openMenu();
    await tapTop('Learning Hub');
    // Three quiet tabs (30 Dec 2026): Learn, Ask a farmer, Grow Talk; no side-menu item for Grow Talk any more.
    if (!(await page.locator('[data-testid="hub-tab-learn"][aria-selected="true"]').count())) errors.push('the Learning Hub should open on Learn');
    if (!(await page.locator('[data-testid="hub-tab-ask"]').count()) || !(await page.locator('[data-testid="hub-tab-talk"]').count())) errors.push('the Hub should have Ask a farmer and Grow Talk tabs');
    {
      const ws = await page.evaluate(() => ['learn', 'ask', 'talk'].map((k) => { const el = [...document.querySelectorAll(`[data-testid="hub-tab-${k}"]`)].find((x) => x.getBoundingClientRect().width > 0); return el ? Math.round(el.getBoundingClientRect().width) : 0; }));
      if (ws.some((w) => !w) || Math.max(...ws) - Math.min(...ws) > 2) errors.push(`the Hub's three tabs should share the width equally: ${ws.join(', ')}`);
    }
    await page.locator('[data-testid="learn-l_mold"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the pinned item should be listed'));
    await shot('learn-hub');
    // No heading and no filters on Learn (founder, 30 Dec 2026): just the list under the tabs.
    if (await page.locator('[data-testid="learn-filters"]').count()) errors.push('Learn should have no filter button');
    if (await page.getByText('For you', { exact: true }).count()) errors.push('Learn should have no For you heading');
    await tapTopSel('[data-testid="learn-l_mold"]', 'the mold item');
    await page.locator('text="Mold or root hairs? The 20-second check" >> visible=true').first().waitFor({ timeout: 8000 }).catch(() => errors.push('an item should open'));
    await expectText('In Kannada, with subtitles', 'the spoken language and subtitles');
    // The text reads as cards, one idea each (founder's pick F3).
    if (!(await page.locator('[data-testid="learn-steps"]').count())) errors.push('an item should show its text as step cards');
    await expectText('1 of 3', 'each card says where it is');
    await tapTopSel('[data-testid="learn-save"]', 'Save');
    await page.getByText('Saved. It stays at the top of Learn.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Save should confirm'));
    await shot('learn-item');
    await page.goBack();
    await page.waitForTimeout(600);
    // Saved items lead the list.
    {
      const ids = await page.evaluate(() => [...document.querySelectorAll('[data-testid^="learn-l_"]')].filter((x) => x.getBoundingClientRect().width > 0).map((x) => x.getAttribute('data-testid')));
      if (!ids.slice(0, 2).includes('learn-l_mold')) errors.push(`a saved item should come first: ${ids.slice(0, 3).join(', ')}`);
    }
    await tapTopSel('[data-testid="hub-tab-ask"]', 'the Ask a farmer tab');
    // Ask a farmer v1 (founder, 30 Dec 2026): one question at a time; asked, a farmer is looking, answered.
    // The sample opens on an earlier answer (A2): the question with the farmer's reply under it.
    await page.locator('[data-testid="ask-answered"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Ask a farmer should open on the earlier answer'));
    await expectText('Murugan K.', 'the farmer who answered');
    await tapTopSel('[data-testid="ask-helped"]', 'That helped');
    await page.waitForTimeout(400);
    if (!/^You said this answer helped/.test((await page.locator('[data-testid="ask-helped"]').first().getAttribute('aria-label').catch(() => '')) ?? '')) errors.push('That helped should turn on');
    await tapTopSel('[data-testid="ask-a-a_moong-metoo"]', 'Me too on an answer');
    await page.waitForTimeout(400);
    if (!/^You have this too/.test((await page.locator('[data-testid="ask-a-a_moong-metoo"]').first().getAttribute('aria-label').catch(() => '')) ?? '')) errors.push('Me too should turn on');
    await shot('ask-answered');
    // Ask another: a near-copy of an answered question shows that answer first.
    await tapTopSel('[data-testid="ask-another"]', 'Ask another');
    await page.locator('[data-testid="ask-text"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Ask another should open the ask sheet'));
    await page.locator('[data-testid="ask-text"]:visible').first().fill('How do I stop my moong sprouts smelling sour?');
    await tapTopSel('[data-testid="ask-send"]', 'Ask');
    await page.locator('[data-testid="ask-dup"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('a near-copy should show the answer already there'));
    await shot('ask-dup');
    await page.locator('[data-testid="ask-text"]:visible').first().fill('My radish shoots fall over by day 5. Too little light?');
    await tapTopSel('[data-testid="ask-send"]', 'Ask');
    await page.locator('[data-testid="ask-waiting"]:visible').first().waitFor({ timeout: 6000 }).catch(() => errors.push('a new question should show as waiting'));
    if (!(await page.locator('[data-testid="ask-steps"]').count())) errors.push('a waiting question should show its three steps');
    await clearToasts();
    await shot('ask-farmer');
    await tapTopSel('[data-testid="ask-edit"]', 'Edit');
    await page.locator('[data-testid="ask-edit-text"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Edit should open'));
    await page.locator('[data-testid="ask-edit-text"]:visible').first().fill('My radish shoots fall over by day 5. Is it too little light or too much water?');
    await tapTopSel('[data-testid="ask-edit-save"]', 'Save');
    await page.getByText('Question updated').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Edit should save'));
    await expectText('too much water?', 'the edited question');
    await clearToasts();
    await tapTopSel('[data-testid="ask-withdraw"]', 'Take back');
    await tapTopSel('[data-testid="ask-withdraw-yes"]', 'Take back (confirm)');
    await page.locator('[data-testid="ask-start"]:visible').first().waitFor({ timeout: 6000 }).catch(() => errors.push('after taking it back the page should invite a new question'));
    await expectText('more answer growers here', 'who answers');
    await clearToasts();
    await shot('ask-start');
    await page.goBack();
    await page.waitForTimeout(400);
  }
  // Grow Talk (founder, 30 Dec 2026): ten rooms per plant, a room with its picture, summary, thread and expert notes,
  // helped, a post, a report, and the Paati says myth cards.
  {
    await openMenu();
    if (await page.locator('[data-testid="side-panel"] [aria-label="Grow Talk"]').count()) errors.push('Grow Talk should no longer be its own side-menu item');
    await tapTop('Learning Hub');
    await tapTopSel('[data-testid="hub-tab-talk"]', 'the Grow Talk tab');
    await page.locator('[data-testid^="talk-room-"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the Grow Talk tab should list rooms'));
    await tapTop('Mustard microgreens');
    await page.waitForTimeout(700);
    const roomsN = await page.locator('[data-testid^="talk-room-mustard_"]').count();
    if (roomsN !== 10) errors.push(`mustard should have 10 rooms (${roomsN})`);
    const day3 = (await page.locator('[data-testid="talk-room-mustard_normal"]').first().getAttribute('aria-label').catch(() => '')) ?? '';
    if (!/^Question 5, What is normal, day by day: Day 3/.test(day3)) errors.push(`the Day 3 room should read as question 5 (${day3})`);
    if (!/new$/.test(day3)) errors.push('a room with posts since the last visit should say how many are new');
    await shot('talk-home');
    await tapTopSel('[data-testid="talk-room-mustard_normal"]', 'the Day 3 room');
    await page.locator('[data-testid="talk-picture"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a room should show its reference picture'));
    await expectText('Short answer', 'the checked short answer');
    if (!(await page.locator('[data-testid="talk-sort-newest"]').count())) errors.push('a room should sort with quiet tabs');
    if (!(await page.locator('[data-testid="talk-note"]').count())) errors.push('a Paati says post should carry the expert note');
    await expectText('Expert note', 'the note is titled');
    await shot('talk-room');
    await tapTopSel('[data-testid="talk-help-tp2"]', 'Helped on a post');
    await page.waitForTimeout(500);
    if (!/^You found this helpful/.test((await page.locator('[data-testid="talk-help-tp2"]').first().getAttribute('aria-label').catch(() => '')) ?? '')) errors.push('Helped should turn on');
    await tapTop('Write in this room');
    await page.locator('[data-testid="talk-text"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('Write should open the composer'));
    await tapTop('White fuzz');
    await tapTop('Worked for me');
    await page.locator('[data-testid="talk-text"]:visible').first().fill('Misting from the side cleared it by evening.');
    await shot('talk-compose');
    await tap('Post', 'button');
    await page.getByText('Posted', { exact: true }).first().waitFor({ timeout: 6000 }).catch(() => errors.push('a post should go up'));
    await page.getByText('Misting from the side cleared it by evening.').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the new post should show in the room'));
    await clearToasts();
    await tapTopSel('[data-testid="talk-report-tp4"]', 'Report on a post');
    await tapTop('Spam or fake cheers');
    await page.getByRole('button', { name: 'Report', exact: true }).last().click({ timeout: 4000 }).catch(() => errors.push('the report sheet should have a Report button'));
    await page.waitForTimeout(700);
    if (await page.locator('[data-testid="talk-post-tp4"]').count()) errors.push('a reported post should leave the view');
    await clearToasts();
    await page.goBack();
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: /^Paati says: myth or fact\?/ }).first().click({ timeout: 6000 }).catch(() => errors.push('Grow Talk should lead to the myth cards'));
    await page.locator('[data-testid="myth-card"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a myth card should show'));
    await expectText('Soaking seeds in rice water makes them sprout faster.', "the plant's own card comes first");
    await tapTopSel('[data-testid="myth-guess-myth"]', 'guess Myth');
    await page.getByText('You got it').first().waitFor({ timeout: 5000 }).catch(() => errors.push('a right guess should say so'));
    await shot('talk-myths');
    await tap('Next card', 'button');
    await page.waitForTimeout(500);
    if (!(await page.locator('[data-testid="myth-guess-works"]:visible').count())) errors.push('the next card should wait for a guess');
    await page.goBack();
    await page.waitForTimeout(500);
    await page.goBack();
    await page.waitForTimeout(400);
  }
  // Part 28 (S50, S51): Settings, then Privacy and data: modes, what others see, people, download my data, history.
  {
    await openMenu();
    await tapTop('Settings');
    await page.getByText('Display and data').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Settings should open'));
    await expectText('Digest at', 'Settings sums up the notification choices');
    {
      // "Dark theme at night" (founder, 2 Jan 2027): on by default; turning it off is kept for the next start. The run
      // pins the day theme, so the switch never restarts the app here.
      const sw = page.getByRole('switch', { name: 'Dark theme at night', exact: true }).first();
      await sw.scrollIntoViewIfNeeded().catch(() => errors.push('Settings should offer Dark theme at night'));
      if ((await sw.getAttribute('aria-checked').catch(() => null)) !== 'true') errors.push('Dark theme at night should be on by default');
      await sw.click({ timeout: 5000 }).catch(() => errors.push('could not switch Dark theme at night'));
      await page.waitForTimeout(700);
      const off = await page.evaluate(() => JSON.parse(localStorage.getItem('nel.themeHint.v1') ?? '{}').nightDark);
      if (off !== false) errors.push(`turning off Dark theme at night should be kept for the next start (${off})`);
      if ((await sw.getAttribute('aria-checked').catch(() => null)) !== 'false') errors.push('the switch should show off');
      await sw.click({ timeout: 5000 }).catch(() => undefined);
      await page.waitForTimeout(500);
      const on = await page.evaluate(() => JSON.parse(localStorage.getItem('nel.themeHint.v1') ?? '{}').nightDark);
      if (on !== true) errors.push(`turning it back on should be kept (${on})`);
      await shot('settings-night-dark');
    }
    await page.waitForTimeout(400);
    await shot('settings');
    await scrollShot('settings', 3);
    await scrollTop();
    await tapTop('Language');
    await page.locator('[role="radio"][aria-label^="ಕನ್ನಡ"]:visible').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the language sheet should list the three languages'));
    await shot('settings-language');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    // Withdrawing camera consent asks first, because check-ins need it; keeping it changes nothing.
    await tapRx('switch', /^Camera$/);
    await page.getByText('Turn off the camera?').first().waitFor({ timeout: 4000 }).catch(() => errors.push('turning the camera off should ask first'));
    await shot('settings-camera-off');
    await tap('Keep it on', 'button');
    await page.waitForTimeout(500);
    if (!(await page.locator('[role="switch"][aria-label="Camera"][aria-checked="true"]').count())) errors.push('keeping the camera on should leave it on');
    await scrollTop();
    await tapRx('button', /^Privacy and data/);
    await page.locator('[role="radio"][aria-label^="Public,"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Privacy and data should open on the three modes'));
    await expectText('Never shown to anyone', 'the promise about location and phone number');
    await page.waitForTimeout(400);
    await shot('privacy');
    await tapRx('radio', /^Private,/);
    await page.getByText('Now Private').first().waitFor({ timeout: 5000 }).catch(() => errors.push('picking Private should save'));
    await page.waitForTimeout(400);
    if (!(await page.locator('[role="switch"][aria-label="Show me on public leaderboards"][aria-checked="false"]').count())) errors.push('a private garden is off public boards');
    await shot('privacy-private');
    await tapRx('radio', /^Public,/);
    await page.getByText('Now Public').first().waitFor({ timeout: 5000 }).catch(() => errors.push('picking Public should save'));
    await tapRx('button', /^Blocked/);
    await page.waitForTimeout(600);
    await shot('privacy-blocked');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await scrollShot('privacy', 2);
    await tap('Prepare my file', 'button');
    await page.getByText(/^Preparing · ready by/).first().waitFor({ timeout: 5000 }).catch(() => errors.push('asking for the data file should show it is being prepared'));
    await shot('privacy-export-preparing');
    await tapRx('button', /^Clear watch history/);
    await page.getByText('Clear your watch history?').first().waitFor({ timeout: 4000 }).catch(() => errors.push('clearing history should ask first'));
    await shot('privacy-clear');
    await tap('Clear history', 'button');
    await page.getByText('Nothing to clear.').first().waitFor({ timeout: 5000 }).catch(() => errors.push('history should be empty after clearing'));
    await page.goBack();
    await page.waitForTimeout(300);
    await page.goBack();
    await page.waitForTimeout(300);
    // The file finishes preparing (preview control), then downloads from a sheet that lists what it holds.
    await openDev();
    await tapTop('Data export: make it ready');
    await page.goBack();
    await page.waitForTimeout(300);
    await openMenu();
    await tapTop('Settings');
    await tapRx('button', /^Privacy and data/);
    await page.getByText(/^Ready · download until/).first().waitFor({ timeout: 8000 }).catch(() => errors.push('a ready export should offer the download'));
    await scrollShot('privacy-export-ready', 2);
    await tap('Download', 'button');
    await page.getByText('What it holds').first().waitFor({ timeout: 4000 }).catch(() => errors.push('Download should list what the file holds'));
    await shot('privacy-download');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await page.goBack();
    await page.waitForTimeout(300);
    await page.goBack();
    await page.waitForTimeout(400);
  }
  // Sponsor banners (founder, 29 Dec 2026): one verified brand in the Watch feed and one in the Garden banners, always
  // marked; the sheet shows the brand's checked paperwork, and a grower can hide the brand.
  {
    await tap('Watch', 'tab');
    await page.waitForTimeout(800);
    const card = page.locator('[data-testid="watch-sponsor"]').first();
    await card.scrollIntoViewIfNeeded({ timeout: 8000 }).catch(() => errors.push('the Watch feed should hold one sponsor card'));
    if ((await page.locator('[data-testid="watch-sponsor"]').count()) > 1) errors.push('the Watch feed shows at most one sponsor card');
    const watchLabel = (await card.getByRole('button').first().getAttribute('aria-label').catch(() => '')) ?? '';
    if (!/^Sponsored · /.test(watchLabel)) errors.push(`a sponsor card should be marked Sponsored (${watchLabel})`);
    await page.waitForTimeout(300);
    await shot('watch-sponsor');
    await scrollTop();
    await tap('Garden', 'tab');
    await scrollTop();
    const slide = page.locator('[data-testid="garden-promos"] [role="button"][aria-label^="Sponsored · "]').first();
    await slide.waitFor({ timeout: 8000 }).catch(() => errors.push('the Garden banners should hold one sponsor banner'));
    const label = (await slide.getAttribute('aria-label').catch(() => '')) ?? '';
    const brand = label.match(/^Sponsored · ([^.]+)\./)?.[1] ?? '';
    const brands = new Set((await page.locator('[data-testid="garden-promos"] [role="button"][aria-label^="Sponsored · "]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))));
    if (brands.size > 1) errors.push(`the Garden banners hold one sponsor (${[...brands].join(' | ')})`);
    await slide.click({ timeout: 5000 }).catch(() => errors.push('a sponsor banner should open its sheet'));
    await page.locator('[data-testid="sponsor-sheet"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the sponsor sheet should open'));
    await expectText('Checked by Nel', 'the sheet shows the checked paperwork');
    await expectText('No harmful chemicals', 'the sheet says no harmful chemicals');
    await expectText("The brand's page opens on the Nel website soon.", 'the website is a placeholder for now');
    await shot('sponsor-sheet');
    await tap('Hide this brand', 'button');
    await page.getByText(`You won't see ${brand} again.`).first().waitFor({ timeout: 5000 }).catch(() => errors.push(`hiding should confirm (${brand})`));
    await page.waitForTimeout(1200);
    if (brand && (await page.locator(`[data-testid="garden-promos"] [aria-label^="Sponsored · ${brand}."]`).count())) errors.push('a hidden brand should leave the banners');
    await shot('garden-sponsor-hidden');
  }
  // Grow shop (founder, 29 Dec 2026; variant 9): search first, two quiet tabs (products, kits), a plant filter and
  // categories in one sideways row, one card of products that open Amazon. No prices and no affiliate line here.
  {
    await openMenu();
    await tapTop('Grow shop');
    await page.locator('[data-testid="shop-search"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the drawer should open the Grow shop'));
    await expectText('Popular in Bengaluru', 'the shop says what is popular in the city');
    await page.locator('[data-testid="shop-so_coco"]:visible').first().waitFor({ timeout: 5000 }).catch(() => errors.push('the shop should list products'));
    if (await page.locator('[data-testid="shop-k_micro"]:visible').count()) errors.push('kits should sit in their own tab');
    if (await page.getByText(/₹|Rs\.? ?[0-9]|earn from|commission/i).locator('visible=true').count()) errors.push('the shop screen shows no price and no affiliate line');
    await shot('shop');
    // The category row scrolls sideways.
    const row = page.locator('[aria-label="Categories"]').first();
    const sw = await row.evaluate((el) => ({ w: el.scrollWidth, c: el.clientWidth })).catch(() => ({ w: 0, c: 0 }));
    if (!(sw.w > sw.c)) errors.push(`the filter row should scroll sideways (${sw.w} / ${sw.c})`);
    await tapTop('Seeds');
    await page.waitForTimeout(400);
    if (await page.locator('[data-testid="shop-so_coco"]:visible').count()) errors.push('the Seeds chip should leave only seeds');
    await page.locator('[data-testid="shop-s_mustard"]:visible').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the Seeds chip should list seeds'));
    await tapTop('All');
    // Kits tab.
    await page.getByRole('tab', { name: 'Kits' }).first().click({ timeout: 5000 }).catch(() => errors.push('the shop should have a Kits tab'));
    await page.waitForTimeout(500);
    await page.locator('[data-testid="shop-k_micro"]:visible').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the Kits tab should list kits'));
    if (await page.locator('[data-testid="shop-so_coco"]:visible').count()) errors.push('the Kits tab should list kits only');
    if (await page.getByRole('button', { name: 'Seeds', exact: true }).locator('visible=true').count()) errors.push('the Kits tab has no category chips');
    await shot('shop-kits');
    // Plant filter: a sheet of plants; the kits for that plant stay.
    await page.locator('[data-testid="shop-plant-filter"][aria-label="Filter by plant"]').first().click({ timeout: 5000 }).catch(() => errors.push('the search field should end with the plant filter icon'));
    await page.getByText('Show things for').first().waitFor({ timeout: 4000 }).catch(() => errors.push('the plant filter should open its sheet'));
    await shot('shop-plant-sheet');
    await page.getByRole('radio', { name: /^Coriander/ }).first().click({ timeout: 4000 }).catch(() => errors.push('the plant sheet should list Coriander'));
    await page.waitForTimeout(600);
    await page.locator('[data-testid="shop-k_herb"]:visible').first().waitFor({ timeout: 4000 }).catch(() => errors.push('coriander should keep the herb kit'));
    await expectText('For Coriander', 'the line says which plant the shop is narrowed to');
    if (!(await page.locator('[data-testid="shop-plant-filter"][aria-label^="Plant: Coriander"]').count())) errors.push('the filter icon should say the plant chosen');
    if (await page.locator('[data-testid="shop-k_micro"]:visible').count()) errors.push('coriander should leave out the microgreens kit');
    await page.getByRole('tab', { name: 'Products' }).first().click({ timeout: 5000 }).catch(() => errors.push('the shop should have a Products tab'));
    await page.waitForTimeout(500);
    await page.locator('[data-testid="shop-s_coriander"]:visible').first().waitFor({ timeout: 4000 }).catch(() => errors.push('coriander should show its seeds'));
    if (await page.locator('[data-testid="shop-s_mustard"]:visible').count()) errors.push('coriander should leave out mustard seeds');
    await shot('shop-coriander');
    // Every product row is the same height; long names end in an ellipsis (the full name is in the label).
    {
      const hs = await page.locator('[data-testid^="shop-"][role="button"]:visible').evaluateAll((els) => els.filter((e) => /^shop-[a-z]+_/.test(e.getAttribute('data-testid') ?? '')).map((e) => Math.round(e.getBoundingClientRect().height)));
      if (hs.length < 2 || new Set(hs).size !== 1) errors.push(`product rows should share one height (${hs.join(', ')})`);
    }
    await page.locator('[data-testid="shop-plant-clear"]').first().click({ timeout: 4000 }).catch(() => errors.push('a chosen plant should have a Clear'));
    await page.waitForTimeout(500);
    await expectText('Popular in Bengaluru', 'Clear goes back to the popular list');
    // Search by a plant's Tamil word in English letters, then nothing found.
    await page.locator('[data-testid="shop-search"]').first().fill('kothamalli');
    await page.waitForTimeout(700);
    await page.locator('[data-testid="shop-s_coriander"]:visible').first().waitFor({ timeout: 4000 }).catch(() => errors.push('"kothamalli" should find coriander seeds'));
    await expectText('Results for "kothamalli"', 'the line says what was searched');
    await page.locator('[data-testid="shop-search"]').first().fill('zzqx');
    await page.waitForTimeout(700);
    await expectText('Nothing for "zzqx"', 'a search with no products says so');
    await page.locator('[data-testid="shop-search"]').first().fill('');
    await page.waitForTimeout(500);
    // A product opens Amazon India with Nel's tag, in a new tab here (the Amazon app or browser on a phone).
    {
      // Never reach Amazon from CI: answer its pages here, so the tab keeps the address it was opened at.
      await page.context().route(/^https:\/\/(www\.)?amazon\.in\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>amazon</p>' }));
      const popup = page.context().waitForEvent('page', { timeout: 6000 }).catch(() => null);
      await page.locator('[data-testid="shop-so_coco"]:visible').first().click({ timeout: 4000 }).catch(() => errors.push('a product row should be tappable'));
      const tab = await popup;
      await tab?.waitForURL(/amazon\.in/, { timeout: 5000 }).catch(() => undefined);
      const url = tab ? tab.url() : '';
      if (!/^https:\/\/www\.amazon\.in\/s\?k=cocopeat%20block%205%20kg&tag=nelgrows-21$/.test(url)) errors.push(`a product should open Amazon with Nel's tag (${url || 'nothing opened'})`);
      await tab?.close().catch(() => undefined);
      await page.bringToFront().catch(() => undefined);
    }
    await page.goBack();
    await page.waitForTimeout(400);
  }
  // Part 29 (S52 to S54): Help with search, the legal pages, a problem report with a screenshot, then the update
  // nudge, a required update and a maintenance window.
  {
    await openMenu();
    await tapTop('Help');
    await page.locator('[data-testid="faq-counts"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('Help should list questions by topic'));
    await page.waitForTimeout(300);
    await shot('help');
    await tapTopSel('[data-testid="faq-missed"]', 'a question');
    await page.getByText('One free Streak Freeze arrives each month', { exact: false }).first().waitFor({ timeout: 4000 }).catch(() => errors.push('a question should open its answer'));
    await shot('help-open');
    await page.locator('[data-testid="help-search"]').first().fill('freeze');
    await page.waitForTimeout(400);
    if (!(await page.locator('[data-testid="faq-missed"]:visible').count())) errors.push('searching "freeze" should find the missed-day answer');
    if (await page.locator('[data-testid="faq-live"]:visible').count()) errors.push('searching "freeze" should hide unrelated questions');
    await shot('help-search');
    await page.locator('[data-testid="help-search"]').first().fill('zzqx');
    await page.waitForTimeout(400);
    await expectText('Nothing matches', 'a search with no answers says so');
    await shot('help-none');
    await page.locator('[data-testid="help-search"]').first().fill('');
    await page.waitForTimeout(300);
    await scrollShot('help', 3);
    await page.locator('[data-testid="help-search"]').first().fill('amazon');
    await page.waitForTimeout(400);
    await tapTopSel('[data-testid="faq-shop"]', 'the Grow shop question');
    await expectText('As an Amazon Associate I earn from qualifying purchases', 'Help carries the Associates statement');
    await page.locator('[data-testid="help-search"]').first().fill('');
    await page.waitForTimeout(300);
    await tapRx('button', /^Legal and policies/);
    await page.getByText('Grievance Officer').first().waitFor({ timeout: 6000 }).catch(() => errors.push('Legal should name the grievance contact'));
    await shot('legal');
    await tapRx('button', /^Privacy Policy/);
    await page.getByText(/^Draft summary/).first().waitFor({ timeout: 6000 }).catch(() => errors.push('a legal page should show its dated summary'));
    await shot('legal-privacy');
    await page.goBack();
    await page.waitForTimeout(300);
    await tapRx('button', /^Terms of Service/);
    await expectText('As an Amazon Associate I earn from qualifying purchases', 'the Terms carry the Associates statement');
    await page.goBack();
    await page.waitForTimeout(400);
    await tapRx('button', /^Third-party notices/);
    await page.getByText('Material Symbols Rounded (icons)').first().waitFor({ timeout: 6000 }).catch(() => errors.push('third-party notices should list the licences'));
    await shot('legal-notices');
    await page.goBack();
    await page.waitForTimeout(400);
    await page.goBack();
    await page.waitForTimeout(400);
    await scrollTop();
    await tapRx('button', /^Report a problem/);
    await page.locator('[role="button"][aria-label="Add a screenshot"]:visible').first().waitFor({ timeout: 6000 }).catch(() => errors.push('a problem report should offer a screenshot'));
    await shot('help-report');
    await page.goBack();
    await page.waitForTimeout(400);
    await page.goBack();
    await page.waitForTimeout(400);
  }
  {
    await openDev();
    await tapTop('Update: optional');
    await page.goBack();
    await page.waitForTimeout(300);
    await tap('Garden', 'tab');
    await scrollTop();
    await page.locator('[data-testid="update-nudge"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a newer version should nudge on the tab pages'));
    await shot('update-nudge');
    await tapTopSel('[data-testid="update-nudge-close"]', 'Not now');
    await page.waitForTimeout(500);
    if (await page.locator('[data-testid="update-nudge"]:visible').count()) errors.push('Not now should hide the nudge for this version');
    await openDev();
    await tapTop('Update: required');
    await page.locator('[data-testid="force-update"]').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a version below the minimum should ask for an update'));
    await page.waitForTimeout(800);
    await shot('update-required');
    await tap('Preview: clear the required update', 'button');
    await page.locator('[data-testid="force-update"]').first().waitFor({ state: 'detached', timeout: 8000 }).catch(() => errors.push('clearing the required update should let the app through'));
    await page.goBack();
    await page.waitForTimeout(300);
    await scenario('Maintenance');
    await tap('Garden', 'tab');
    await scrollTop();
    await page.locator('[data-testid="maintenance-banner"]:visible').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a maintenance window should show its banner'));
    await page.waitForTimeout(600);
    await shot('maintenance-garden');
    await openMenu();
    await tapTop('Inbox');
    await page.locator('text="A quick tune-up" >> visible=true').first().waitFor({ timeout: 8000 }).catch(() => errors.push('a page that cannot load in maintenance should say so calmly'));
    await shot('maintenance-inbox');
    await page.goBack();
    await page.waitForTimeout(300);
    await scenario('Normal');
  }
  // Feedback written offline waits on the phone and goes by itself once the app is back online.
  await scenario('Offline');
  await openProfile();
  await tapTop('Report a problem. Something not working? We will look into it');
  await tapTop('Something broke or crashed');
  await tap('Send', 'button');
  await page.getByText('Saved. It will send when you are back online.').first().waitFor({ timeout: 6000 }).catch(() => errors.push('offline feedback should be kept for later'));
  await shot('feedback-offline');
  await tap('Done', 'button');
  await page.waitForTimeout(400);
  await page.goBack();
  await page.waitForTimeout(300);
  await scenario('Normal');
  await page.getByText('Your note to the Nel team has been sent.').first().waitFor({ timeout: 8000 }).catch(() => errors.push('kept feedback should send once online'));
  for (const s of ['Loading', 'Empty', 'Error', 'Offline', 'Account paused']) {
    await scenario(s);
    await tap('Garden', 'tab');
    await shot(`garden-${s.toLowerCase().replace(' ', '-')}`);
    await openProfile();
    await shot(`profile-${s.toLowerCase().replace(' ', '-')}`);
    await page.goBack();
    await page.waitForTimeout(300);
    await openMenu();
    await tapTop('Sprout Credits');
    await page.waitForTimeout(1400);
    await shot(`wallet-${s.toLowerCase().replace(' ', '-')}`);
    await page.goBack();
    await page.waitForTimeout(300);
    await openMenu();
    await tapTop('Inbox');
    await page.waitForTimeout(1000);
    await shot(`inbox-${s.toLowerCase().replace(' ', '-')}`);
    await page.goBack();
    await page.waitForTimeout(300);
    await openMenu();
    await tapTop('Settings');
    await page.waitForTimeout(900);
    await shot(`settings-${s.toLowerCase().replace(' ', '-')}`);
    await tapRx('button', /^Privacy and data/);
    await page.waitForTimeout(1000);
    await shot(`privacy-${s.toLowerCase().replace(' ', '-')}`);
    await page.goBack();
    await page.waitForTimeout(300);
    await page.goBack();
    await page.waitForTimeout(300);
  }
  await scenario('Normal');
  // Pull to refresh (all pages): a leaf comes in with the pull, leaves fall while it refreshes, then "Refreshed".
  {
    await tap('Garden', 'tab');
    await scrollTop();
    await page.waitForTimeout(500);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    const x = 200, y0 = 320, steps = 14, dist = 260;
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', y0);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', y0 + (dist * i) / steps); await page.waitForTimeout(16); }
    await page.waitForTimeout(120);
    await shot('refresh-pull');
    await touch('touchEnd', y0 + dist);
    await page.waitForTimeout(450);
    await shot('refresh-leaves');
    await page.locator('[data-testid="refreshed"]').first().waitFor({ timeout: 6000 }).catch(() => errors.push('a pull at the top of a page should refresh it and say Refreshed'));
    await page.waitForTimeout(150);
    await shot('refresh-done');
    // A short pull that is let go early springs back and does not refresh.
    await page.waitForTimeout(1800);
    await touch('touchStart', y0);
    for (let i = 1; i <= 4; i++) { await touch('touchMove', y0 + 10 * i); await page.waitForTimeout(16); }
    await touch('touchEnd', y0 + 40);
    await page.waitForTimeout(1200);
    if (await page.locator('[data-testid="refreshed"]').count()) errors.push('a short pull should not refresh');
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await cdp.detach();
  }
  // The streak splash tells what each snap did to the streak: a freeze that saved a missed day, a streak that ended
  // (kind words, a fresh start) and a return from a pause. Preview controls set up the day before each snap.
  for (const [chip, title, line, name] of [
    ['Freeze saves a day', /day streak!/, /A freeze saved/, 'splash-freeze'],
    ['Streak ends', /^A fresh start$/, /day streak ended on/, 'splash-restart'],
    ['Back from a pause', /^Welcome back!$/, /Paused for 2 days/, 'splash-back'],
  ]) {
    await openDev();
    await tapTop(chip);
    await page.waitForTimeout(400);
    await tapTop('Next splash colour'); // each shot in a different colour
    await page.goBack();
    await tap('Garden', 'tab');
    await page.waitForTimeout(600);
    await tapRx('button', /^Snap(,|$)/);
    await page.waitForFunction(() => {
      const b = [...document.querySelectorAll('[aria-label="Hold to take your snap"]')][0];
      return b && b.getAttribute('aria-disabled') !== 'true';
    }, null, { timeout: 15000 }).catch(() => errors.push(`${chip}: the shutter never became ready`));
    const btn = page.getByRole('button', { name: 'Hold to take your snap', exact: true }).first();
    const box = await btn.boundingBox().catch(() => null);
    if (!box) { errors.push(`${chip}: shutter not found`); continue; }
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(3700);
    await page.mouse.up();
    const opened = await page.locator('[data-testid="streak-splash"]').first().waitFor({ timeout: 15000 }).then(() => true, () => false);
    if (!opened) { errors.push(`${chip}: every counted snap should open the streak splash`); continue; }
    await page.waitForTimeout(1600);
    if (!(await page.getByText(title).count())) errors.push(`${chip}: the splash should say ${title}`);
    if (!(await page.getByText(line).count())) errors.push(`${chip}: the splash should say ${line}`);
    await shot(name);
    await tapTopSel('[data-testid="splash-close"]', "Let's go!");
    await page.waitForTimeout(400);
    if (await page.getByRole('button', { name: 'Done', exact: true }).count()) await tap('Done', 'button');
    await page.waitForTimeout(400);
  }
  // Step by step on the board (founder, 2 Jan 2027), late in the run so the first visit to Ranks keeps its reveal (before the Tamil pass).
  {
    await openDev();
    await tapTop('Steps: new grower');
    await page.goBack();
    await page.waitForTimeout(300);
    await tap('Ranks', 'tab');
    await page.waitForTimeout(1200);
    const bar = page.locator('[data-testid="board-mebar-open"]:visible').first();
    if (await bar.count()) {
      if (!(await page.getByText('Harvest once or keep a 7-day streak', { exact: true }).count())) errors.push('Your place should say how a new grower gets ranked');
      await bar.click({ timeout: 5000 }).catch(() => errors.push('could not press Your place'));
      const el = page.locator('[data-testid="step-sheet-board"]').first();
      if (!(await el.waitFor({ timeout: 5000 }).then(() => true, () => false))) errors.push('Your place before the first harvest should open the step sheet');
      else {
        await page.waitForTimeout(500);
        if (!(await page.getByText('At your first harvest', { exact: true }).count())) errors.push('the board sheet badge should say At your first harvest');
        await shot('step-sheet-board');
        await page.getByRole('button', { name: 'Not now', exact: true }).last().click({ timeout: 4000 }).catch(() => errors.push('Not now should close the board sheet'));
        await page.waitForTimeout(600);
      }
    } else errors.push('Your place should be a button for a grower not yet ranked');
    await openDev();
    await tapTop('Steps: all open');
    await page.goBack();
    await page.waitForTimeout(300);
    await tap('Garden', 'tab');
    await page.waitForTimeout(600);
  }
  // Care nudges (founder, 2 Jan 2027): a subtle weather line only when the sky asks for something, closed for the
  // day with its ×; and "Is this normal?" on a plant's card on Days 2 to 4, which opens the answer sheet.
  {
    const chips = async (...labels) => {
      await openDev();
      for (const c of labels) {
        const chip = page.getByRole('button', { name: c, exact: true }).first();
        await chip.scrollIntoViewIfNeeded().catch(() => undefined);
        await chip.click({ timeout: 8000 }).catch(() => errors.push(`could not press the preview chip ${c}`));
        await page.waitForTimeout(200);
      }
      await page.goBack();
      await page.waitForTimeout(300);
      await tap('Garden', 'tab');
      await page.waitForTimeout(1200);
      await scrollTop();
    };
    await chips('Care: show tips again', 'Sky: clear');
    if (await page.locator('[data-testid^="care-alert-"]').count()) errors.push('a clear sky should show no weather line');
    await chips('Sky: rain');
    if (await page.locator('[data-testid^="care-alert-"]').count()) errors.push('ordinary rain should show no weather line');
    await chips('Sky: heavy');
    const heavy = page.locator('[data-testid="care-alert-heavy"]').first();
    if (!(await heavy.waitFor({ timeout: 6000 }).then(() => true, () => false))) errors.push('heavy rain should show the weather line');
    else {
      if (!(await page.getByText('Heavy rain now · keep your trays under cover', { exact: true }).count())) errors.push('the heavy-rain line should say what to do');
      await heavy.screenshot({ path: `${OUT}/${String(++n).padStart(2, '0')}-care-alert-heavy.png` }).catch(() => undefined);
      await shot('garden-care-alert');
      await page.locator('[data-testid="care-alert-heavy-close"]').first().click({ timeout: 4000 }).catch(() => errors.push('could not close the weather line'));
      await page.waitForTimeout(500);
      if (await page.locator('[data-testid="care-alert-heavy"]').count()) errors.push('the weather line should go when closed');
    }
    await chips('Sky: storm');
    if (!(await page.locator('[data-testid="care-alert-storm"]').count())) errors.push('a storm should still show its line after heavy rain was closed');
    await page.locator('[data-testid="care-alert-storm-close"]').first().click({ timeout: 4000 }).catch(() => undefined);
    await chips('Sky: clear', 'Care: heat 38°');
    if (!(await page.getByText('Hot today, 38° · keep trays out of direct sun', { exact: true }).count())) errors.push('38° should show the heat line');
    await chips('Care: sample heat', 'Sky: sample', 'Care: a plant on Day 3');
    const note = page.locator('[data-testid^="garden-card-"][data-testid$="-note"]:visible').first();
    const noteId = await note.getAttribute('data-testid', { timeout: 6000 }).catch(() => null);
    if (!(await note.waitFor({ timeout: 6000 }).then(() => true, () => false))) errors.push('a plant on Day 3 should carry the Is this normal line');
    else {
      if (!(await page.getByText('White fuzz on roots? Usually normal', { exact: true }).count())) errors.push('the card line should ask about the white fuzz');
      await shot('garden-root-hairs-note');
      await note.click({ timeout: 4000 }).catch(() => errors.push('could not open the Is this normal line'));
      const sh = page.locator('[data-testid="root-hairs-sheet"]').first();
      if (!(await sh.waitFor({ timeout: 5000 }).then(() => true, () => false))) errors.push('the card line should open the root hairs answer');
      else {
        await page.waitForTimeout(500);
        if (!(await page.getByText('Root hairs. All good.', { exact: true }).count())) errors.push('the answer should say Root hairs. All good.');
        if (!(await page.getByRole('button', { name: 'Grey web or musty smell? Check it', exact: true }).count())) errors.push('the answer should offer the mould check');
        await shot('root-hairs-sheet');
        await page.locator('[data-testid="sheet-close"]').last().click({ timeout: 4000 }).catch(() => errors.push('the answer sheet should close with its ×'));
        await page.waitForTimeout(700);
        if (await page.locator('[data-testid="root-hairs-sheet"]').count()) errors.push('the answer sheet should close');
      }
      // Another plant on Days 2 to 4 keeps its own line; the one read is gone for good.
      if (noteId && (await page.locator(`[data-testid="${noteId}"]:visible`).count())) errors.push('once read, the card line should not come back');
    }
  }
  // Meena's Learning reveal by its link (in the app, no reload). Done late: the jump re-creates the tabs.
  await page.evaluate(() => { history.pushState({}, '', '/reveal/pg_old_meena'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await page.getByText('What probably happened').first().waitFor({ timeout: 8000 }).catch(() => errors.push('the learning reveal should explain what probably happened'));
  await expectBarTitle('Learning reveal', true, 'a failed crop gets the learning reveal');
  await shot('reveal-learning');
  await page.goBack();
  await page.waitForTimeout(800);
  await openDev();
  // tapTop: Discover's language chips (mounted behind, on Watch) carry the same names.
  await tapTop('தமிழ்');
  await tapTop('Large text');
  await page.goBack();
  await tap('தோட்டம்', 'tab');
  // A tab left scrolled keeps its glass bar and collapsed title after visiting other tabs and pages.
  await page.waitForTimeout(900);
  {
    const y = await mainScrollTop();
    const titles = await barTitles();
    if (y > 120 && !titles.includes('என் தோட்டம்')) {
      const state = await page.evaluate(() => (window.__nelChrome ? window.__nelChrome() : null));
      errors.push(`garden left scrolled (${y}) should keep its small title; bars show ${JSON.stringify(titles)}; chrome ${JSON.stringify(state)}`);
    }
  }
  await shot('garden-tamil-large');
  await tap('பார்க்க', 'tab');
  await shot('watch-tamil-large');
  await openMenu();
  await shot('drawer-tamil-large');
  await tapTopSel('[data-testid="drawer-profile"]', 'the profile card in the drawer');
  await page.waitForTimeout(500);
  await scrollShot('profile-tamil-large', 2);
  await page.goBack();
  await page.waitForTimeout(400);
  await tap('தரவரிசை', 'tab');
  await page.waitForTimeout(2600);
  await shot('leaderboards-tamil-large');
  await scrollShot('leaderboards-tamil-large', 2);
  // The night theme (founder, 2 Jan 2027, variant B): picked as the app starts, before any screen builds its styles.
  // Forced here through the preview hint, then the app reloads; every page, card and text follows.
  {
    const GARDEN_TITLE = 'என் தோட்டம்';
    // A returning grower with a snap due opens on the camera, with My Garden under it: close it to land there.
    const landOnGarden = async () => {
      const tab = page.getByRole('tab', { name: 'தோட்டம்' }).first();
      for (let i = 0; i < 30; i++) {
        if (await tab.isVisible().catch(() => false)) break;
        const close = page.getByRole('button', { name: 'மூடு', exact: true }).first();
        if (await close.isVisible().catch(() => false)) await close.click({ timeout: 3000 }).catch(() => undefined);
        await page.waitForTimeout(1000);
      }
      if (!(await tab.isVisible().catch(() => false))) errors.push('the app should come back to My Garden after the theme reload');
      else await tab.click({ timeout: 4000 }).catch(() => undefined);
      await page.waitForTimeout(1500);
    };
    await page.evaluate(() => localStorage.setItem('nel.themeHint.v1', JSON.stringify({ city: 'Bengaluru', force: 'dark' })));
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await landOnGarden();
    await page.waitForTimeout(2500);
    const frame = await page.locator('[data-testid="page-frame"]:visible').first().evaluate((n) => getComputedStyle(n.parentElement ?? n).backgroundColor).catch(() => '');
    if (frame !== 'rgb(18, 21, 27)') errors.push(`at night the page should be dark (${frame})`);
    const ink = await page.evaluate((want) => { const el = [...document.querySelectorAll('[data-testid="bar-title"] *')].find((e) => e.children.length === 0 && (e.textContent ?? '').trim() === want && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().left >= 0 && e.getBoundingClientRect().left < innerWidth); return el ? getComputedStyle(el).color : ''; }, GARDEN_TITLE).catch(() => '');
    if (ink !== 'rgb(255, 255, 255)') errors.push(`at night the title should be white on the night sky (${ink})`);
    if (!(await page.locator('[data-testid^="sky-night-"]').count())) errors.push('in the night theme the header should show the night sky');
    await shot('night-garden');
    await scrollShot('night-garden', 2);
    await tap('பார்க்க', 'tab');
    await page.waitForTimeout(1500);
    await shot('night-watch');
    await openMenu();
    await shot('night-drawer');
    await page.keyboard.press('Escape').catch(() => undefined);
    await page.waitForTimeout(600);
    // Back to the day theme for whatever runs after.
    await page.evaluate(() => localStorage.setItem('nel.themeHint.v1', JSON.stringify({ city: 'Bengaluru', force: 'light' })));
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await landOnGarden();
    await page.waitForTimeout(1500);
    const day = await page.locator('[data-testid="page-frame"]:visible').first().evaluate((n) => getComputedStyle(n.parentElement ?? n).backgroundColor).catch(() => '');
    if (day !== 'rgb(241, 239, 234)') errors.push(`by day the page should be beige again (${day})`);
  }
} catch (e) {
  errors.push(`smoke run stopped: ${e.message}`);
}

await browser.close();
writeFileSync(`${OUT}/RESULT.txt`, [`errors: ${errors.length}`, ...errors, '', `console errors (not failing): ${notes.length}`, ...notes.slice(0, 40)].join('\n'));
console.log(errors.length ? `SMOKE FAILED\n${errors.join('\n')}` : 'SMOKE OK');
process.exit(errors.length ? 1 : 0);
