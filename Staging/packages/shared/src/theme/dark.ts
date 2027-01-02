/**
 * The night theme (founder, 2 Jan 2027: "dark theme only in night", variant B). The same semantic names as the day
 * theme with night values; anything not listed here (brand art, fire, ice, the wallet card, the camera) keeps its
 * day colour, because it is a picture, not the page.
 *
 * How it switches: the app picks the theme once, as it starts and before any screen builds its styles
 * (`applyTheme`), from the sun at the grower's city. Every style then reads the night values, with no cost per
 * render. My Garden's sky turns to night live; the rest follows the next time the app opens, or when it comes back
 * after a while away (the app reloads quietly then). Contrast pairs are checked in tests/dark.test.ts.
 */
import { color } from './tokens.ts';

export type ThemeMode = 'light' | 'dark';

type ColorKey = keyof typeof color;

export const darkColor: Readonly<Partial<Record<ColorKey, string>>> = {
  bg: '#12151B',
  shell: '#0D1015',
  panelEdge: '#262B35',
  backdrop: '#07090C',
  bgRaised: '#181C23',
  surface: '#1C2029',
  surfaceMuted: '#232833',
  border: '#2C323D',
  borderStrong: '#3A414E',
  well: '#15181F',
  wellLine: '#323946',
  text: '#F2EFE8',
  textMuted: '#B9B5AD',
  textFaint: '#9E9A92',
  textOnInk: '#111111', // the main button and picked chips turn light at night, with dark text on them
  primary: '#F2EFE8',
  accentText: '#5AD894',
  accentSoft: '#17301F',
  accentTint: '#1E3D29',
  tileBlue: '#1B2530',
  tileYellow: '#2B2616',
  tileSand: '#26221C',
  tileClay: '#2C211B',
  tileLocked: '#1F2128',
  warningSoft: '#33270F',
  warningText: '#F2C277',
  danger: '#EE7A71',
  dangerSoft: '#3A1E1C',
  overlay: 'rgba(0,0,0,0.55)',
  frost: 'rgba(28,32,41,0.72)',
  celebrateVeil: 'rgba(18,21,27,0.92)',
  header: '#181C23',
  glassVeil: 'rgba(18,21,27,0.62)',
  glassVeilNoBlur: 'rgba(18,21,27,0.92)',
  glassEdge: 'rgba(255,255,255,0.10)',
  textOnGlass: '#F2EFE8',
  pageVeil: 'rgba(18,21,27,0.72)',
  pageClear: 'rgba(18,21,27,0)',
  watermark: 'rgba(255,255,255,0.05)',
  snapMutedVeil: 'rgba(18,21,27,0.5)',
  shimmer: 'rgba(255,255,255,0.08)',
  notePill: 'rgba(28,32,41,0.72)',
  notePillEdge: 'rgba(255,255,255,0.08)',
  logoInk: '#F2EFE8',
  logoPill: '#232833',
  logoPillOnPage: '#232833',
  chartFill: '#1E4A30',
  chartGrid: 'rgba(255,255,255,0.08)',
  chartHatch: 'rgba(255,255,255,0.08)',
  chartEmpty: '#1C2029',
  factQuote: '#1E4A30',
  walletSpent: '#F2EFE8',
  cloudShade: 'rgba(255,255,255,0.05)',
  // The black main button's lit side and rings, for a light button.
  waterLit: '#FFFFFF',
  waterRing: 'rgba(17,17,17,0.22)',
  waterSplash: 'rgba(17,17,17,0.08)',
  cheerGlassOn: 'rgba(242,239,232,0.94)',
  // Full review of every screen at night (2 Jan 2027): the launch screen, the ice podium, the Splash game's sky and
  // the Hall of Fame's winner row were still day-coloured.
  splash: '#12151B',
  icePanelTop: '#1D252F',
  icePanel: '#18202A',
  iceFloor: '#22303C',
  iceFloorLow: '#1D2934',
  iceFace: '#2B3F4C',
  iceNumber: '#D6EAF2',
  iceNumberLight: 'rgba(255,255,255,0.16)',
  iceGhost: 'rgba(150,190,210,0.30)',
  iceShadow: 'rgba(0,0,0,0.35)',
  gameSkyTop: '#141A24',
  gameSkyBottom: '#12271C',
  cloud: '#3A4252',
  winnerRow: '#33290F',
  winnerInk: '#F6DE8D',
  unlockCard: '#2A2F39', // lifted off the night background so the card still reads as a card
};

/** The day values, kept so the theme can go back without a restart (the tests, and the preview). */
const lightColor: Readonly<Record<string, string>> = { ...color };

let mode: ThemeMode = 'light';

/** The theme now in use. */
export function themeMode(): ThemeMode {
  return mode;
}

/**
 * Switches every semantic colour at once. Call it before any screen builds its styles (the app does it first thing
 * at start-up); styles built earlier keep the old values until the app reloads.
 */
export function applyTheme(next: ThemeMode): void {
  const target = color as unknown as Record<string, string>;
  for (const k of Object.keys(lightColor)) target[k] = lightColor[k]!;
  if (next === 'dark') for (const [k, v] of Object.entries(darkColor)) if (typeof v === 'string') target[k] = v;
  mode = next;
}

/**
 * Night is dark, every other part of the day is light. With "Dark theme at night" off in Settings (on by default,
 * founder 2 Jan 2027), the app stays light all day and night.
 */
export function themeForPhase(phase: 'morning' | 'afternoon' | 'evening' | 'night', nightDark = true): ThemeMode {
  return nightDark && phase === 'night' ? 'dark' : 'light';
}
