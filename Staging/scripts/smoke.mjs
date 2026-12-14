// Smoke test of the web build in a phone-sized headless browser.
// Taps through every tab and staging tool, flips preview states, takes screenshots and fails on any crash.
// Run from a folder where `playwright` is installed: BASE=http://localhost:8081 SHOTS=/tmp/shots node smoke.mjs
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:8081';
const OUT = process.env.SHOTS ?? 'shots';
mkdirSync(OUT, { recursive: true });

const errors = [];
const notes = [];
const browser = await chromium.launch();
// A Koramangala fix, so the area step can be checked end to end (it must come out as just "Bengaluru").
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, geolocation: { latitude: 12.9352, longitude: 77.6245 }, permissions: ['geolocation'] });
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

async function tap(label, role) {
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

async function scenario(label) {
  await tap('Profile', 'tab');
  await tap('Preview controls');
  await tap(label);
  await page.goBack();
  await page.waitForTimeout(300);
}

try {
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  // First launch (S01, S02): language, phone number, code
  await shot('onb-language');
  await tap('தமிழ், Tamil', 'radio');
  await expectText('உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்', 'screen switches to Tamil at once');
  await shot('onb-language-tamil');
  await tap('English', 'radio');
  await tap('Continue', 'button');
  await shot('onb-phone');
  await fill('Mobile number', '5845012210');
  await tap('Send code', 'button');
  await expectText('Enter a 10-digit Indian mobile number', 'invalid number is refused');
  await shot('onb-phone-invalid');
  await fill('Mobile number', '9845012210');
  await tap('Send code', 'button');
  await page.waitForTimeout(800);
  await expectText('+91 98••• ••210', 'code screen shows the masked number');
  await shot('onb-otp');
  await fill('6-digit code', '111111');
  await page.waitForTimeout(900);
  await expectText('4 tries left', 'wrong code counts down');
  await shot('onb-otp-wrong');
  await fill('6-digit code', '123456');
  await page.waitForTimeout(1500);
  // S03: about you (age gate, nickname, terms) and permissions
  await shot('onb-about');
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
  await expectText('Unlocks at 500 XP or 1 harvest', 'locked plant explains how it unlocks');
  await shot('onb-plants-locked');
  await tap('Got it', 'button');
  await tap('Continue (2)', 'button');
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
  await tap('Evening misting reminder', 'switch');
  await shot('onb-reminders-set');
  await tap('Finish setup', 'button');
  // S08: first-snap intro
  await page.getByText('Take your Day 6 snap').first().waitFor({ timeout: 10000 }).catch(() => errors.push('expected the first-snap intro for Day 6'));
  await shot('onb-first-snap');
  await tap('I will do it later today', 'button');
  await page.getByText('Day 6 of').first().waitFor({ timeout: 10000 }).catch(() => errors.push('expected to see "Day 6 of" (already-growing plant starts mid-cycle)'));
  await expectText('Day 1 of', 'the other plant starts today');
  await shot('garden');
  await scrollShot('garden', 1);
  await tap('Care', 'tab');
  await expectSelected('Care');
  await shot('home-care');
  await scrollShot('home-care', 1);
  await tap('My garden', 'tab');
  await expectSelected('My garden');
  await tap('Growing now', 'button');
  await shot('grow-next');
  await scrollShot('grow-next', 2);
  await page.goBack();
  await page.waitForTimeout(500);
  await shot('home-back');
  await tap('Watch', 'tab');
  await page.getByText('Growers to follow').first().waitFor({ timeout: 6000 }).catch(async () => {
    const txt = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 1500);
    errors.push(`expected "Growers to follow" (cold-start suggestions). Page text: ${txt}`);
  });
  await tap('Follow: Karthik', 'button');
  await page.waitForTimeout(800);
  await expectText('Following', 'follow button turns to Following');
  await shot('watch');
  await tap('Mist it', 'button');
  {
    const sel = await page.getByRole('button', { name: 'Mist it', exact: true }).first().getAttribute('aria-selected').catch(() => null);
    if (sel !== 'true') errors.push(`cheer "Mist it" should be selected after tapping, aria-selected=${sel}`);
  }
  await shot('watch-cheered');
  await scrollShot('watch', 2);
  await tap('Discover', 'tab');
  await expectSelected('Discover');
  await shot('watch-discover');
  await tap('Nearby', 'tab');
  await shot('watch-nearby');
  await swipeTo(0);
  await shot('watch-swiped-back');
  await expectSelected('Today');
  await tap('Play', 'tab');
  await shot('play');
  await tap('Profile', 'tab');
  await shot('profile');
  await tap('Component gallery');
  await shot('gallery');
  await scrollShot('gallery', 8);
  await page.goBack();
  await tap('Snap', 'button');
  await shot('camera');
  await tap('Camera denied');
  await shot('camera-denied');
  await tap('Close');
  for (const s of ['Loading', 'Empty', 'Error', 'Offline', 'Account paused']) {
    await scenario(s);
    await tap('Garden', 'tab');
    await shot(`garden-${s.toLowerCase().replace(' ', '-')}`);
  }
  await scenario('Normal');
  await tap('Profile', 'tab');
  await tap('Preview controls');
  await tap('தமிழ்');
  await tap('Large text');
  await page.goBack();
  await tap('தோட்டம்', 'tab');
  await shot('garden-tamil-large');
  await tap('பார்க்க', 'tab');
  await shot('watch-tamil-large');
} catch (e) {
  errors.push(`smoke run stopped: ${e.message}`);
}

await browser.close();
writeFileSync(`${OUT}/RESULT.txt`, [`errors: ${errors.length}`, ...errors, '', `console errors (not failing): ${notes.length}`, ...notes.slice(0, 40)].join('\n'));
console.log(errors.length ? `SMOKE FAILED\n${errors.join('\n')}` : 'SMOKE OK');
process.exit(errors.length ? 1 : 0);
