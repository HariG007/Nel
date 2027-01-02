/**
 * The sky behind My Garden's header (founder, 2 Jan 2027): the city's weather now and the time of day there.
 *
 * Only the city is used, never a finer place (PRD 13.2). The time of day comes from the sun at the city, worked out
 * from the instant itself, so it is right whatever time zone the phone is set to: a December evening in Bengaluru
 * starts earlier than a May one. The rain is described in real terms (rate, drop sizes, falling speeds, wind) so
 * the app only has to draw it. Everything here is pure and allocation-light; the app calls it once per state change.
 */

import { seeded } from './celebrate.ts';

/** What the sky is doing now. */
export const SKY_WEATHERS = ['clear', 'cloudy', 'drizzle', 'rain', 'heavy', 'storm', 'fog'] as const;
export type SkyWeather = (typeof SKY_WEATHERS)[number];

/** The part of the day at the city. */
export const DAY_PHASES = ['morning', 'afternoon', 'evening', 'night'] as const;
export type DayPhase = (typeof DAY_PHASES)[number];

/** The city's sky as the server sends it. */
export interface SkyNow {
  city: string;
  weather: SkyWeather;
  /** When the reading was taken (ISO). */
  updatedAt: string;
  /** True for the sample feed. */
  sample: boolean;
  /** The temperature now, in °C, when the feed has it (the heat banner); null when it does not. */
  tempC?: number | null;
}

/** How often the app asks again for the sky (the server caches city readings for the same time). */
export const SKY_REFRESH_MS = 30 * 60 * 1000;
/** A reading older than this is ignored: the header shows the plain sky for the time of day. */
export const SKY_STALE_MS = 6 * 60 * 60 * 1000;

/** Reads a weather word from the server, tolerating case, spaces and a few older names. Unknown means clear. */
export function parseSkyWeather(raw: unknown): SkyWeather {
  if (typeof raw !== 'string') return 'clear';
  const k = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if ((SKY_WEATHERS as readonly string[]).includes(k)) return k as SkyWeather;
  const alias: Record<string, SkyWeather> = {
    sunny: 'clear', clear_sky: 'clear', partly_cloudy: 'cloudy', overcast: 'cloudy', clouds: 'cloudy',
    light_rain: 'drizzle', showers: 'rain', moderate_rain: 'rain', heavy_rain: 'heavy', thunderstorm: 'storm',
    thunder: 'storm', mist: 'fog', haze: 'fog',
  };
  return alias[k] ?? 'clear';
}

/** Reads the server's sky; anything missing or malformed gives null (the header then shows the plain sky). */
export function parseSkyNow(raw: unknown, now: Date): SkyNow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const city = typeof r.city === 'string' ? r.city.trim().slice(0, 60) : '';
  const at = typeof r.updatedAt === 'string' ? Date.parse(r.updatedAt) : NaN;
  if (!city || !Number.isFinite(at)) return null;
  // A reading from the future beyond a little clock skew, or too old, is not trusted.
  const age = now.getTime() - at;
  if (age > SKY_STALE_MS || age < -10 * 60 * 1000) return null;
  const t = typeof r.tempC === 'number' && Number.isFinite(r.tempC) && r.tempC > -30 && r.tempC < 60 ? Math.round(r.tempC * 10) / 10 : null;
  return { city, weather: parseSkyWeather(r.weather), updatedAt: new Date(at).toISOString(), sample: r.sample !== false, tempC: t };
}

/**
 * WMO weather code (as Open-Meteo sends it, CC BY 4.0) to our sky. For when the live feed replaces the sample.
 * 0 clear; 1–3 cloud; 45/48 fog; 51–57 drizzle; 61/63, 80/81 rain; 65, 82 heavy; 66/67 freezing rain as rain;
 * 71–77, 85/86 snow does not happen in the pilot cities, read as cloud; 95–99 thunderstorm.
 */
export function skyFromWmo(code: number): SkyWeather {
  if (!Number.isFinite(code)) return 'clear';
  const c = Math.round(code);
  if (c === 0) return 'clear';
  if (c >= 1 && c <= 3) return 'cloudy';
  if (c === 45 || c === 48) return 'fog';
  if (c >= 51 && c <= 57) return 'drizzle';
  if (c === 61 || c === 63 || c === 66 || c === 67 || c === 80 || c === 81) return 'rain';
  if (c === 65 || c === 82) return 'heavy';
  if (c >= 95 && c <= 99) return 'storm';
  if (c >= 71 && c <= 86) return 'cloudy';
  return 'clear';
}

// ——— The sun ———

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;

/**
 * Sunrise and sunset at a place on the UTC day of `at` shifted to the place's solar time (NOAA's equations, good to
 * about a minute in the tropics). Returns instants in ms, or null where the sun does not rise or set that day.
 */
export function sunTimes(at: Date, lat: number, lng: number): { rise: number; set: number } | null {
  if (![lat, lng].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  // The place's own calendar day, from its solar time, so a city east of Greenwich gets its morning's date.
  const local = new Date(at.getTime() + (lng / 15) * 3_600_000);
  const y = local.getUTCFullYear();
  const dayStart = Date.UTC(y, local.getUTCMonth(), local.getUTCDate());
  const n = Math.floor((dayStart - Date.UTC(y, 0, 0)) / DAY_MS);
  const g = ((2 * Math.PI) / 365) * (n - 1);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cosHa = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(dec)) - Math.tan(lat * RAD) * Math.tan(dec);
  if (cosHa > 1 || cosHa < -1) return null;
  const ha = Math.acos(cosHa) / RAD;
  // Minutes after UTC midnight of the place's day.
  const rise = 720 - 4 * (lng + ha) - eq;
  const set = 720 - 4 * (lng - ha) - eq;
  return { rise: dayStart + rise * 60_000, set: dayStart + set * 60_000 };
}

/** How the day is cut, in minutes around sunrise and sunset. */
export const DAY_CUTS = { dawnBefore: 30, morningAfter: 240, eveningBefore: 90, duskAfter: 40 } as const;

/**
 * The part of the day at the city: morning from half an hour before sunrise for four hours, afternoon until an hour
 * and a half before sunset, evening until 40 minutes after it, then night. Without coordinates it falls back to the
 * city clock (6:00, 11:00, 16:30, 18:45 in IST).
 */
export function dayPhase(at: Date, lat?: number, lng?: number): DayPhase {
  const t = at.getTime();
  const sun = lat === undefined || lng === undefined ? null : sunTimes(at, lat, lng);
  if (!sun) {
    const m = Math.floor(((t + 330 * 60_000) % DAY_MS + DAY_MS) % DAY_MS / 60_000);
    if (m >= 360 && m < 660) return 'morning';
    if (m >= 660 && m < 990) return 'afternoon';
    if (m >= 990 && m < 1125) return 'evening';
    return 'night';
  }
  const min = 60_000;
  if (t >= sun.rise - DAY_CUTS.dawnBefore * min && t < sun.rise + DAY_CUTS.morningAfter * min) return 'morning';
  if (t >= sun.rise + DAY_CUTS.morningAfter * min && t < sun.set - DAY_CUTS.eveningBefore * min) return 'afternoon';
  if (t >= sun.set - DAY_CUTS.eveningBefore * min && t < sun.set + DAY_CUTS.duskAfter * min) return 'evening';
  return 'night';
}

/** When the part of the day next changes (ms), so the app can wake exactly then instead of polling. */
export function nextPhaseChange(at: Date, lat?: number, lng?: number): number {
  const t = at.getTime();
  const min = 60_000;
  const cuts: number[] = [];
  for (const d of [-1, 0, 1]) {
    const day = new Date(t + d * DAY_MS);
    const sun = lat === undefined || lng === undefined ? null : sunTimes(day, lat, lng);
    if (sun) {
      cuts.push(sun.rise - DAY_CUTS.dawnBefore * min, sun.rise + DAY_CUTS.morningAfter * min, sun.set - DAY_CUTS.eveningBefore * min, sun.set + DAY_CUTS.duskAfter * min);
    } else {
      const mid = Math.floor((day.getTime() + 330 * min) / DAY_MS) * DAY_MS - 330 * min;
      cuts.push(mid + 360 * min, mid + 660 * min, mid + 990 * min, mid + 1125 * min);
    }
  }
  let best = t + 60 * min; // never more than an hour without a look
  for (const c of cuts) if (c > t + 1000 && c < best) best = c;
  return best;
}

// ——— The rain ———

/** Each rainy sky in real terms: rain rate (mm/h), mean wind (m/s), gust strength, and how many drops to draw. */
export interface RainPreset { rate: number; wind: number; gust: number; drops: number; liteDrops: number; drizzle: boolean }
export const RAIN_PRESETS: Readonly<Record<'drizzle' | 'rain' | 'heavy' | 'storm', RainPreset>> = {
  drizzle: { rate: 0.6, wind: 0.6, gust: 0.15, drops: 70, liteDrops: 24, drizzle: true },
  rain: { rate: 5, wind: 1.5, gust: 0.2, drops: 110, liteDrops: 36, drizzle: false },
  heavy: { rate: 30, wind: 2.8, gust: 0.35, drops: 160, liteDrops: 48, drizzle: false },
  storm: { rate: 50, wind: 3.4, gust: 0.5, drops: 150, liteDrops: 44, drizzle: false },
};

export function rainPreset(w: SkyWeather): RainPreset | null {
  return w === 'drizzle' || w === 'rain' || w === 'heavy' || w === 'storm' ? RAIN_PRESETS[w] : null;
}

/**
 * A drop's diameter (mm) for a uniform number `u` in [0, 1): Marshall–Palmer's exponential size spread
 * (Λ = 4.1 R^-0.21 per mm), cut to the sizes that really fall (drizzle 0.1–0.5 mm, rain 0.3–5.5 mm).
 * The inverse of the cut distribution, so one draw always lands in range: no loop, no retries.
 */
export function dropDiameter(u: number, rate: number, drizzle: boolean): number {
  const lam = 4.1 * Math.pow(Math.max(0.05, rate), -0.21);
  const lo = drizzle ? 0.1 : 0.3;
  const hi = drizzle ? 0.5 : 5.5;
  const a = Math.exp(-lam * lo);
  const b = Math.exp(-lam * hi);
  const x = Math.min(0.999999, Math.max(0, Number.isFinite(u) ? u : 0.5));
  return -Math.log(a - x * (a - b)) / lam;
}

/** A drop's falling speed (m/s) from its diameter (mm): Atlas, Srivastava and Sekhon 1973. */
export function terminalSpeed(d: number): number {
  return Math.max(0.3, 9.65 - 10.3 * Math.exp(-0.6 * Math.max(0, d)));
}

/** One drop, laid out once: where it starts, how it falls and where it lands. All in points and seconds. */
export interface DropPlan {
  x: number;
  /** 0 far, 1 middle, 2 near. */
  layer: 0 | 1 | 2;
  diameter: number;
  /** Falling speed on screen (pt/s), already scaled by depth. */
  vy: number;
  /** Sideways speed from the wind (pt/s), scaled by depth. */
  vx: number;
  /** Streak length and width (pt). */
  length: number;
  width: number;
  opacity: number;
  /** Where it stops: on the header (a hit) or past the bottom (it falls behind the page). */
  landY: number;
  hits: boolean;
  /** Seconds for one fall from above the top to landY, and where in that cycle it starts. */
  period: number;
  phase: number;
}

/** Points per metre for the nearest drops: keeps real speeds readable at phone scale. */
export const RAIN_PX_PER_M = 52;
const DEPTH = [0.42, 0.68, 1] as const;

/**
 * Lays out a sky's drops once (no work per frame): sizes from Marshall–Palmer, speeds from Atlas, slant from the
 * wind. About half the near drops land on the header itself (it is hit from above) and the rest on the page's top
 * edge; far and middle drops fall behind the page. `count` is already lowered for Lite mode.
 */
export function planRain(w: SkyWeather, width: number, edgeY: number, count: number, seed = 1): DropPlan[] {
  const preset = rainPreset(w);
  if (!preset || !(width > 0) || !(edgeY > 0)) return [];
  const n = Math.max(0, Math.min(400, Math.floor(count)));
  const rnd = seeded(seed);
  const out: DropPlan[] = new Array(n);
  const top = -24;
  for (let i = 0; i < n; i++) {
    const layer = (i % 3) as 0 | 1 | 2;
    const z = DEPTH[layer];
    const d = dropDiameter(rnd(), preset.rate, preset.drizzle);
    const v = terminalSpeed(d);
    const vy = v * RAIN_PX_PER_M * z;
    const vx = preset.wind * RAIN_PX_PER_M * z;
    const hits = layer === 2;
    const landY = hits ? (rnd() < 0.55 ? 18 + rnd() * (edgeY - 22) : edgeY + 1) : edgeY + 40;
    const fall = landY - top;
    const period = fall / vy;
    // Start far enough left that the wind carries it across the whole width.
    const x = rnd() * (width + (vx / vy) * fall + 20) - (vx / vy) * fall - 10;
    const length = Math.max(1.2, vy / 22);
    out[i] = {
      x, layer, diameter: d, vy, vx, length,
      width: (0.45 + d * 0.25) * z + 0.25,
      opacity: (0.22 + 0.5 * z) * Math.min(1, 0.6 + d * 0.25),
      landY, hits, period, phase: rnd() * period,
    };
  }
  return out;
}

/** Spray from a drop that lands: only drops over 0.8 mm splash, more specks the bigger the drop (at most 4 drawn). */
export function sprayCount(d: number): number {
  return d <= 0.8 ? 0 : Math.min(4, 1 + Math.round((d - 0.8) * 1.8));
}

/**
 * Points on a speck's gravity arc, for a piecewise-linear animation: launched at `speed` (m/s) at `angle` from the
 * vertical, it rises and falls back to where it started. Returns [time share 0..1, dx, dy] samples.
 */
export function sprayArc(speed: number, angle: number, samples = 6): Array<[number, number, number]> {
  const g = 9.8 * RAIN_PX_PER_M;
  const v = speed * RAIN_PX_PER_M;
  const vx = Math.sin(angle) * v;
  const vy = -Math.abs(Math.cos(angle)) * v;
  const T = Math.max(0.05, (-2 * vy) / g);
  const n = Math.max(2, Math.min(12, Math.floor(samples)));
  const pts: Array<[number, number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const t = s * T;
    pts.push([s, vx * t, vy * t + 0.5 * g * t * t]);
  }
  return pts;
}

/** How long a speck's arc lasts (s). */
export function sprayTime(speed: number, angle: number): number {
  return Math.max(0.05, (2 * Math.abs(Math.cos(angle)) * speed) / 9.8);
}

/** Lightning: three return strokes inside a third of a second, as share of full brightness over time (s). */
export const LIGHTNING_STROKES: ReadonlyArray<readonly [number, number]> = [[0, 0.95], [0.08, 0.7], [0.2, 0.5]];
/** Seconds between strikes: at least, and the extra spread on top. */
export const LIGHTNING_GAP = { min: 4, spread: 5 } as const;

/** A thin far bolt as an SVG path: a jagged trunk from the top and a branch or two, seeded so each strike differs. */
export function boltPath(x0: number, depth: number, seed: number): string {
  const rnd = seeded(seed);
  let x = x0;
  let y = -4;
  let main = `M ${x.toFixed(1)} ${y}`;
  const branches: string[] = [];
  let guard = 0;
  while (y < depth && guard++ < 40) {
    y += 5 + rnd() * 6;
    x += (rnd() - 0.5) * 14;
    main += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    if (branches.length < 2 && rnd() < 0.18) {
      let bx = x;
      let by = y;
      let b = `M ${bx.toFixed(1)} ${by.toFixed(1)}`;
      for (let i = 0; i < 4; i++) { by += 4 + rnd() * 4; bx += (rnd() - 0.5) * 18; b += ` L ${bx.toFixed(1)} ${by.toFixed(1)}`; }
      branches.push(b);
    }
  }
  return [main, ...branches].join(' ');
}

/** The header turns light-on-dark for these skies: night, and a storm by day. */
export function skyIsDark(phase: DayPhase, w: SkyWeather): boolean {
  return phase === 'night' || w === 'storm';
}
