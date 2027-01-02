/**
 * Nel design tokens: "a calm field journal".
 * Pale beige page, white cards, black for primary actions and text,
 * Magic Green as the single accent for life, progress and the active state.
 * Contrast pairs are checked in tests/theme.test.ts (WCAG AA, 4.5:1 for text).
 */

export const palette = {
  beige50: '#F8F7F4',
  beige100: '#F1EFEA', // page background: pale warm grey-beige, close to the reference's light grey
  beige150: '#E7E3DA', // the app shell behind the page: status area and top bar, one subtle step darker
  beige200: '#E6DFD2', // dividers, input borders
  beige300: '#D5CCBC',
  white: '#FFFFFF',
  black: '#111111',
  grey700: '#3D3C39',
  grey600: '#5C5B57', // secondary text
  grey500: '#66645E', // faint text: 4.5:1 or more on the page, the shell and white (WCAG AA)
  grey400: '#9A988F', // hairlines, hatching and disabled icons, never text
  green50: '#E7F6EC',
  green100: '#C9EDD5',
  green500: '#2DBE6C', // Magic Green: fills, always with black text
  green700: '#13713D', // green text and icons: 4.5:1 or more on beige, the shell, white and the soft fills
  green900: '#0E3D26',
  lime300: '#D6F36B', // "today" highlight, used sparingly
  amber500: '#E8A33D',
  amber100: '#FBEBCF',
  amber800: '#7A4A06',
  red600: '#B3362F', // danger text and fills: 4.5:1 on the page and its soft fill; white on it 6:1
  red100: '#F8DEDC',
  // Leaderboard medals (S47): the colours of the podium's gold, silver and bronze medallions.
  gold500: '#D9A21B',
  gold100: '#FBEFC8',
  gold900: '#5A3F05',
  silver400: '#A3ABB4',
  silver100: '#ECEFF2',
  silver900: '#363B41',
  bronze500: '#B8713A',
  bronze100: '#F3E0CE',
  bronze900: '#4E2A10',
  // The certificate medal's light and shadow (S47b): its metal runs light, base, shadow.
  gold300: '#F6DE8D',
  gold700: '#8A6410',
  silver50: '#F1F3F6',
  silver600: '#6B737C',
  bronze300: '#F0C29B',
  bronze700: '#7A4520',
  // Plant tiles (Grow next, founder's pick 12, 30 Dec 2026): a soft wash of each pot's own colour behind its art.
  tileBlue: '#E3EDF5',
  tileYellow: '#FAEFD3',
  tileSand: '#F3EDE3',
  tileClay: '#F8E7DD',
  tileLocked: '#EFECE5',
} as const;

export type ColorName = keyof typeof palette;

/** Semantic colours: screens use these, never raw palette values. */
export const color = {
  bg: palette.beige100,
  shell: palette.beige150, // behind the page panel: status area and top bar
  panelEdge: palette.white, // hairline highlight along the page panel's rounded top edge
  backdrop: palette.beige300, // behind the app scene while it zooms out for the side drawer
  bgRaised: palette.beige50,
  surface: palette.white,
  surfaceMuted: palette.beige50,
  border: palette.beige200,
  borderStrong: palette.beige300,
  well: palette.beige150, // the sunken tray behind a group of choices; the picked one rises out of it in white
  wellLine: palette.beige300, // the soft rule between two choices in that tray
  text: palette.black,
  textMuted: palette.grey600,
  textFaint: palette.grey500,
  textOnPrimary: palette.white, // white on dark fills: photos, banners, green and danger fills (both themes)
  textOnInk: palette.white, // text on the ink fill (main buttons, picked chips); dark at night, when the ink is light
  textOnAccent: palette.black,
  primary: palette.black, // main buttons
  accent: palette.green500, // streaks, success, active tab, Snap button
  accentText: palette.green700,
  accentSoft: palette.green50,
  tileBlue: palette.tileBlue,
  tileYellow: palette.tileYellow,
  tileSand: palette.tileSand,
  tileClay: palette.tileClay,
  tileLocked: palette.tileLocked,
  accentTint: palette.green100, // a picked choice's mark: soft green behind a green tick
  today: palette.lime300,
  warning: palette.amber500,
  warningSoft: palette.amber100,
  warningText: palette.amber800,
  danger: palette.red600,
  dangerSoft: palette.red100,
  overlay: 'rgba(17,17,17,0.40)',
  frost: 'rgba(255,255,255,0.72)', // frosted card over a plant photo
  celebrateVeil: 'rgba(246,244,239,0.92)', // the see-through splash over the page after an unlock: the page shows faintly
  scrim: 'rgba(17,17,17,0.34)', // round buttons and locks sitting on a photo
  photoGlass: 'rgba(255,255,255,0.18)', // a pill on a photo hero
  photoGlassEdge: 'rgba(255,255,255,0.35)',
  photoVeil: 'rgba(10,20,12,0.42)', // the green-black veil under text on a photo hero
  header: palette.beige50, // fixed header band above paged content
  // Camera (S30): the only dark surface in the app, so the live picture reads true.
  cameraBg: palette.black,
  onCamera: palette.white,
  onCameraMuted: 'rgba(255,255,255,0.78)',
  cheerOnBorder: 'rgba(45,190,108,0.28)', // the Cheer button's edge once you have cheered
  cheerTrayCamera: 'rgba(17,17,17,0.84)', // the cheer tray over the live picture
  cameraControl: 'rgba(17,17,17,0.46)', // round buttons and pills over the live picture: dark, so white reads on bright leaves
  cameraScrim: 'rgba(17,17,17,0.56)', // behind text that sits on the picture
  cameraScrimStrong: 'rgba(17,17,17,0.72)', // the dark end of the fades at the top and bottom of a full-screen picture
  cameraScrimClear: 'rgba(17,17,17,0)', // the clear end of those fades
  // Glass bars (tab bar, headers, status strip): shown only once content scrolls under them. The veil sits
  // over the blur and is as thin as AA allows for black text over a black photo (checked in foundation.test.ts);
  // without a real blur (old Android, or no blur target yet) it is thicker so unblurred text never shows through.
  glassVeil: 'rgba(255,255,255,0.6)',
  // Onboarding watermark (founder's pick W3, 26 Dec 2026): big words rising behind the page, ink at 6%.
  watermark: 'rgba(17,17,17,0.06)',
  // The phone frame on Welcome: natural titanium rim (light to shade), black bezel, the Dynamic Island's lens and the glass.
  phoneRimHi: '#F2F0EC',
  phoneRim: '#C9C6C0',
  phoneRimMid: '#B9B6B0',
  phoneRimLo: '#A7A49E',
  phoneRimDeep: '#9A9792',
  phoneButton: '#BDB9B3',
  phoneBezel: '#0A0A0A',
  phoneIsland: '#000000',
  phoneLens: '#1B2236',
  phoneLensGlow: 'rgba(160,190,255,0.55)',
  phoneRimLine: 'rgba(255,255,255,0.75)',
  phoneEdge: 'rgba(255,255,255,0.08)',
  phoneGlare: 'rgba(255,255,255,0.16)',
  phoneGlareEnd: 'rgba(255,255,255,0.05)',
  phoneGlint: 'rgba(255,255,255,0.24)',
  clear: 'rgba(255,255,255,0)',
  splashGlint: 'rgba(255,255,255,0.72)', // the launch splash's glint up the l, and its flare's halo
  // The streak flame (founder, 27 Dec 2026): natural fire, deep red at the rim to a pale core; ash while it waits.
  fireRim: '#E8431C',
  fireOuter: '#FF6A1A',
  fireMid: '#FF9A1F',
  fireInner: '#FFC93C',
  fireCore: '#FFF1B8',
  fireGlow: 'rgba(255,122,26,0.22)',
  fireGlowEdge: 'rgba(255,122,26,0)',
  fireRing: 'rgba(255,138,40,0.55)',
  fireSoft: '#FFF1E4',
  ashOuter: '#BDB7AC',
  ashInner: '#D8D3C9',
  ashCore: '#ECE8E1',
  emberBed: '#A3300F', // the glowing coals under a flame that waits for today's snap
  fireHot: '#FFFBEA', // the white-hot heart of the core
  fireBed: '#FFB13B', // the coals' bright middle
  barkLight: '#9A5428', // the campfire's logs (founder, 27 Dec 2026: real wood): bark, top to underside
  barkMid: '#6E3517',
  barkDark: '#3F1C0B',
  char: '#1F0F06', // where the fire has burnt the bark
  woodEnd: '#E2B07C', // a sawn end: pale wood, darker growth rings
  woodRing: '#B07A48',
  emberCrack: '#FF8A2A', // cracks in the logs glowing with the coals
  glint: '#FFF6D6', // the tiny glitters on and above the flame
  ashLog: '#BDB7AC', // cold logs: no streak yet
  ashLogEnd: '#D8D3C9',
  smoke: 'rgba(200,195,188,0.5)',
  fireBand: '#FFE6D0', // the calendar's band joining days that kept the streak
  iceDeep: '#4E9BE0', // a Freeze-covered day: the flame turned to ice
  iceMid: '#9CCFF7',
  iceLight: '#E6F5FF',
  iceSoft: '#EAF3FB',
  iceText: '#2E6DA4',
  dropTop: '#BFE6FF', // a paused day: a drop of water, the garden resting
  dropBottom: '#3E9BEA',
  dropRipple: 'rgba(62,155,234,0.45)',
  ring: 'rgba(255,255,255,0.85)',
  onDarkFaint: 'rgba(255,255,255,0.55)',
  onDarkVeil: 'rgba(255,255,255,0.14)',
  pageVeil: 'rgba(241,239,234,0.72)', // the page colour over a local blur (a button fixed over scrolling chips)
  pageClear: 'rgba(241,239,234,0)', // the clear end of a fade into the page colour
  glassVeilNoBlur: 'rgba(255,255,255,0.92)',
  glassEdge: 'rgba(17,17,17,0.10)', // hairline around the glass
  textOnGlass: palette.black, // grey text and icons turn black on glass, so the veil can stay thin
  // Leaderboards (S47): medal rings, crowns and the numbers engraved on the podium's medallions.
  gold: palette.gold500,
  goldSoft: palette.gold100,
  goldInk: palette.gold900,
  winnerRow: palette.gold100, // the Hall of Fame's winner row (a deep gold at night)
  winnerInk: palette.gold900, // its words and points (a light gold at night); coins and medals keep goldInk
  silver: palette.silver400,
  silverSoft: palette.silver100,
  silverInk: palette.silver900,
  bronze: palette.bronze500,
  bronzeSoft: palette.bronze100,
  bronzeInk: palette.bronze900,
  engraveLight: 'rgba(255,255,255,0.55)', // the lit lower lip of an engraved number
  stageLight: 'rgba(255,251,240,0.9)', // warm light behind the podium
  stageClear: 'rgba(255,251,240,0)',
  // Your climb (founder's picks, 1 Jan 2027): the vine on the brick steps, the pin and the light that crosses the bricks.
  vineStemBase: '#4E6B2E', // old growth at the vine's root: olive
  vineStemMid: '#1F8A4C',
  vineStemTip: '#36C776', // new growth: fresh green
  vineLeafDeep: palette.green700,
  vineLeafMid: '#25A85E',
  vineLeafLight: '#3FCF7E',
  vineLeafYoung: '#A8E86B', // the unfurling leaf at the tip
  vineVein: 'rgba(201,242,214,0.55)',
  vineEdge: 'rgba(14,61,38,0.25)',
  vineHighlight: 'rgba(155,227,181,0.45)', // the lit side of the stem
  vineShadow: 'rgba(58,42,20,0.22)', // the vine's shadow on the bricks
  leafShine: 'rgba(255,255,255,0.32)',
  leafShineClear: 'rgba(255,255,255,0)',
  pinShadow: 'rgba(40,20,10,0.30)', // the pin's shadow on its step, breathing as it floats
  brickShine: 'rgba(255,240,226,0.20)', // the soft light that crosses the bricks once
  brickShineClear: 'rgba(255,240,226,0)',
  nextGlow: 'rgba(45,190,108,0.55)', // the ring around the next level's medallion
  medalGreenInk: palette.green900, // a number engraved on a green medallion
  snapMutedVeil: 'rgba(241,239,234,0.5)', // a snap still waiting or turned down, in My snaps
  photoTextShadow: 'rgba(0,0,0,0.55)', // the shadow under a small date on a photo
  shimmer: 'rgba(255,255,255,0.55)', // the light that sweeps across loading placeholders
  shimmerClear: 'rgba(255,255,255,0)',
  // Rank reveal (PRD 28a): a dark stage for a moment, lit from above.
  revealBg: '#0B0C0D',
  revealText: palette.white,
  revealMuted: 'rgba(255,255,255,0.64)',
  revealFaint: 'rgba(255,255,255,0.36)',
  soilCrumb: '#4B3122', // the soil that breaks as a sprout comes up
  seed: '#8A5A33', // the seed that drops in the opening moment
  // Credits wallet (S48): text and marks printed on the green card, and the skeleton shimmer on it.
  // Deep greens with white ink on them (never on Magic Green): the celebration splash and the green chart card.
  plusDeep: palette.green900,
  plusMid: palette.green700,
  plusInk: palette.white,
  plusInkMuted: 'rgba(255,255,255,0.76)',
  cardInk: palette.black,
  cardInkMuted: 'rgba(17,17,17,0.62)',
  cardPlaceholder: 'rgba(255,255,255,0.45)',
  walletSpent: palette.black,
  // The logo (design/brand, Dec 2026). Keep in step with Staging/scripts/build-logo.py.
  logoInk: '#121212',
  logoGreen: '#1CA144',
  logoPill: '#F1EEE4', // the pill on light ground (white, beige50, the splash)
  logoPillOnPage: '#E6E2D7', // the same step darker than the beige page as the brand pill is from its light ground
  splash: palette.beige50, // the launch screen: the logo's own light ground
  // The small falling leaves of pull to refresh: a light-to-deep green body, a pale midrib, a white glint.
  leafLight: '#5ED08C',
  leafDark: '#11793A',
  leafRib: 'rgba(255,255,255,0.42)',
  leafGlint: '#FFFFFF',
  // The small "Refreshed" note: see-through white with a hairline edge.
  notePill: 'rgba(255,255,255,0.58)',
  notePillEdge: 'rgba(17,17,17,0.06)',
  // Splash (the water game): a soft morning sky, glassy green-tinted drops, a terracotta pot.
  gameSkyTop: palette.beige50,
  gameSkyBottom: palette.green50,
  dropLight: '#F2FBF6',
  dropMid: '#B9E8CF',
  dropDeep: '#5FC394',
  dropEdge: 'rgba(20,117,64,0.32)',
  cloud: palette.white,
  cloudShade: 'rgba(17,17,17,0.05)',
  potLight: '#D48A5C',
  potDark: '#A9603A',
  potRim: '#E7A47A',
    // Charts (My insights): soft green bars, the chosen one in Magic Green, hatched tracks, quiet grid lines.
  chartFill: palette.green100,
  chartGrid: 'rgba(17,17,17,0.07)',
  chartHatch: 'rgba(17,17,17,0.07)',
  chartEmpty: palette.beige100,
  chartDeep: palette.green900,
  chartMid: palette.green700,
    // Primary buttons as a small pool of water (WaterButton): the lit side, the sheen and the rings that spread from a touch.
  waterLit: '#242422', // the black button's top-left, a step lighter so it reads as lit from above
  waterRing: 'rgba(255,255,255,0.5)',
  waterRingGreen: 'rgba(94,208,140,0.55)', // the trailing ring takes a touch of Magic Green
  waterSplash: 'rgba(255,255,255,0.16)',
  waterLitAccent: '#4FD58A', // the green button's lit side
  waterShadeAccent: 'rgba(14,61,38,0.22)', // a ring's trough on the green button
  // Fact of the day (the quote card, founder's pick F1).
  factQuote: palette.green100, // the big soft quote mark
  // Onboarding fog (founder's pick C, 25 Dec 2026): Magic Green melting into the page, with drifting light.
  fogTop: palette.green500,
  fogMid: palette.green100,
  fogSoft: palette.green50,
  fogLight: palette.white,
  fogLime: palette.lime300,
  fogDeep: palette.green700,
  fogClear: 'rgba(255,255,255,0)',
  fogSheen: 'rgba(255,255,255,0.32)',
  // Banners at the top of the Garden (PromoCarousel): deep fills, white titles, a soft label colour and a faint mark.
  promoGreen: palette.green900,
  promoGreenSoft: '#9BE7BA', // labels and body text on deep green: 7:1 or more
  promoGreenMark: 'rgba(255,255,255,0.08)',
  promoInk: palette.black,
  promoInkSoft: '#C9C6BE', // 7:1 or more on ink
  promoInkMark: 'rgba(255,255,255,0.07)',
  promoClay: '#5A2E14',
  promoClaySoft: '#F4CFAE', // 7:1 or more on clay
  promoClayMark: 'rgba(255,255,255,0.08)',
  // Leaderboards' banner (founder, 24 Dec 2026): a calm dusty teal, lighter than the deep green so the two
  // never read as one. White text 5.8:1, soft text 4.9:1.
  promoDusk: '#4A6B73',
  promoDuskSoft: '#E3EFEA',
  promoDuskMark: 'rgba(255,255,255,0.08)',
  // The streak podium of ice (founder's pick, 24 Dec 2026), light theme: a pale frosted panel, place numbers set
  // into the ice in a deep ice blue (4.5:1 on the ice face), and the soft blues of melt water and empty places.
  icePanelTop: '#F6F9FA',
  icePanel: '#EDF3F5',
  iceFloor: '#E1EAED',
  iceFloorLow: '#EAF0F2',
  iceFace: '#D3E5EC', // the ice's front, on average (for the contrast check)
  iceNumber: '#3E6272',
  iceNumberLight: 'rgba(255,255,255,0.85)', // the etched highlight under a number
  iceGhost: 'rgba(110,150,170,0.32)', // the dashed outline of an empty place
  iceTrail: 'rgba(120,165,185,0.16)', // the wet line a melt drop leaves
  iceRipple: 'rgba(110,155,176,0.6)',
  iceShadow: 'rgba(64,104,124,0.16)',
  // The cheer on a post's photo (founder, 24 Dec 2026): a small round glass button over the picture.
  cheerGlass: 'rgba(17,17,17,0.34)',
  cheerGlassEdge: 'rgba(255,255,255,0.4)',
  cheerGlassOn: 'rgba(255,255,255,0.94)',
  // My Garden's sky (founder, 2 Jan 2027): the header by time of day, and the weather over it. No sun or moon, only
  // the colour of the sky and its light; night and storms turn the header dark with light text.
  skyMorningTop: '#F4D6BE',
  skyAfternoonTop: '#EEE9DE',
  skyEveningTop: '#ECBA96',
  skyEveningBottom: '#E6D6C8',
  skyNightTop: '#161C2C',
  skyNightBottom: '#262D40',
  skyStormTop: '#606978',
  skyStormBottom: '#707886',
  skyStormNightTop: '#0E121C',
  skyStormNightBottom: '#1A1F2C',
  skyFogNightTop: '#2C3240',
  skyOvercast: '#E4E2DD', // the grey a cloudy or rainy day lays over the time of day
  skyOvercastHeavy: '#DCDBD7',
  skyFog: '#EEEDE9',
  skyLightMorning: '#FFC48C', // the soft light from the sun's side of the sky, never a disc
  skyLightAfternoon: '#FFECBE',
  skyLightEvening: '#FFA064',
  skyCloud: '#FFFFFF',
  skyCloudDark: '#464E5C',
  skyFogPuff: '#FAF9F6',
  skyFogPuffNight: '#969EAF',
  skyStar: '#FFFFFF',
  skyFlash: '#F0F3FF',
  rainInk: '#687C94',
  rainInkOnDark: '#D6DEEB',
  rainHit: '#FFFFFF', // the bright point where a drop strikes, and the highlight on its wet bead
  textOnSky: '#FFFFFF', // the bar's title over a dark sky, in both themes
  // The gold padlock of the "now open" card (founder's pick 12, 2 Jan 2027): one material in both themes.
  lockHi: '#FFF1B8', // the body's lit top and the shackle's shine
  lockGold: '#F3CF6A',
  lockMid: '#D9A53A',
  lockLo: '#A8741C', // the body's shaded foot
  lockRim: '#7A5410', // the holes the shackle sits in, and the latch notch
  lockShade: '#8A5E12', // the shackle's edges
  lockKey: '#3B2A08', // the keyhole
  lockKeyLo: '#6B4C12',
  lockShine: '#FFFFFF',
  glitterGold: '#F6DE8D',
  glitterWhite: '#FFFFFF',
  unlockCard: '#111111', // the card the lock opens on, dark in both themes so the gold reads
  onUnlockCard: '#FFFFFF',
  onUnlockCardMuted: '#B9B6AE',
} as const;

export type SemanticColor = keyof typeof color;

/** 8 px grid (4 px half-steps allowed). */
export const space = {
  none: 0,
  hair: 3, // gap between rows of one grouped list
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
  gutter: 16, // screen side padding
} as const;

export const radius = {
  xs: 6, // inner corners of rows in a grouped list
  sm: 12,
  md: 16, // inputs, media cards and action cards
  lg: 28, // cards
  xl: 28, // bottom sheets
  group: 24, // outer corners of a grouped list
  panel: 36, // top corners of the page panel under the top bar
  pill: 999,
} as const;

/** Minimum touch target in dp. */
export const touchTarget = 44;

export const font = {
  display: 'Jakarta-Bold', // geometric sans for titles and big numbers (Latin script only)
  body: 'Jakarta',
  bodyMedium: 'Jakarta-Medium',
  bodySemibold: 'Jakarta-SemiBold',
  tamil: 'NotoSansTamil',
  kannada: 'NotoSansKannada',
  hand: 'NelHand', // Lora italic: the day written on a print (Latin script only)
} as const;

export type Locale = 'en' | 'ta' | 'kn';

/** Font for running text by language. The serif is never used for Tamil or Kannada. */
export function bodyFontFor(locale: Locale): string {
  if (locale === 'ta') return font.tamil;
  if (locale === 'kn') return font.kannada;
  return font.body;
}

export function displayFontFor(locale: Locale): string {
  return locale === 'en' ? font.display : bodyFontFor(locale);
}

/** Type scale. lineHeight grows for Tamil and Kannada via scriptLineHeight. */
export const text = {
  hero: { size: 56, lineHeight: 60, family: 'display', tracking: -1.6 }, // big stat numerals
  price: { size: 40, lineHeight: 46, family: 'display', tracking: -1 }, // a plan's headline price
  h1: { size: 30, lineHeight: 36, family: 'display', tracking: -0.6 },
  h2: { size: 22, lineHeight: 28, family: 'display', tracking: -0.3 },
  h3: { size: 17, lineHeight: 22, family: 'bodySemibold', tracking: -0.2 },
  lead: { size: 17, lineHeight: 25, family: 'body', tracking: -0.1 }, // a short answer read first
  body: { size: 15, lineHeight: 22, family: 'body', tracking: 0 },
  bodyStrong: { size: 15, lineHeight: 22, family: 'bodySemibold', tracking: -0.1 },
  small: { size: 13, lineHeight: 18, family: 'body', tracking: 0 },
  smallStrong: { size: 13, lineHeight: 18, family: 'bodySemibold', tracking: -0.1 },
  caption: { size: 11, lineHeight: 14, family: 'bodyMedium', tracking: 0 },
  unit: { size: 14, lineHeight: 18, family: 'bodyMedium', tracking: 0 }, // the small "%" or "days" beside a big number
} as const;

export type TextVariant = keyof typeof text;

/** Indic scripts need more vertical room so marks don't clip. */
export function scriptLineHeight(lineHeight: number, locale: Locale): number {
  return locale === 'en' ? lineHeight : Math.round(lineHeight * 1.25);
}

/**
 * Soft, low-contrast elevation as CSS box-shadow strings (React Native 0.76+ and the web read the same value;
 * the legacy shadow and elevation props are not used).
 */
export const shadow = {
  none: { boxShadow: '0 0 0 0 rgba(0,0,0,0)' },
  card: { boxShadow: '0 6px 20px rgba(43,38,23,0.06)' },
  raised: { boxShadow: '0 2px 10px rgba(43,38,23,0.08)' }, // search pill, small floating controls
  soft: { boxShadow: '0 1px 4px rgba(43,38,23,0.04)' }, // a card that barely lifts (the market price sheet)
  float: { boxShadow: '0 12px 32px rgba(17,17,17,0.18)' },
  // The credits card: a soft green-tinted lift, like a real card lying on the page.
  sun: { boxShadow: '0 0 18px rgba(245,166,35,0.55)' }, // the sun on the reminder arc
  glow: { boxShadow: '0 0 14px rgba(45,190,108,0.45)' }, // a one-time highlight around a key tip
  ember: { boxShadow: '0 0 0 1.5px rgba(255,138,40,0.62), 0 0 18px 2px rgba(255,110,26,0.38)' }, // the streak pill's halo in its moment
  cardLift: { boxShadow: '0 16px 28px -8px rgba(19,120,64,0.38), 0 2px 6px rgba(17,17,17,0.10)' },
  photo: { boxShadow: '0 16px 30px -12px rgba(17,17,17,0.32), 0 2px 8px rgba(17,17,17,0.08)' }, // a snap standing on the plant's podium
  polaroid: { boxShadow: '0 10px 22px -12px rgba(17,17,17,0.26), 0 1px 3px rgba(17,17,17,0.06)' }, // a print lying on the page: light, never clipped
} as const;

export const motion = {
  fast: 150,
  base: 240,
  slow: 400,
  spring: { damping: 18, stiffness: 180, mass: 1 },
  /** Lite mode and the system reduce-motion setting turn every animation into this. */
  reduced: 0,
} as const;

export const zIndex = {
  base: 0,
  tabBar: 10,
  sheet: 20,
  toast: 30,
} as const;

/**
 * The streak splash's backgrounds (the moment after a snap): one a day, picked from the IST date, never the same as
 * yesterday's. Each is a lit centre (`mid`) fading to a deep edge (`deep`); white words and the gold star read on
 * all of them (contrast checked in tests/a11y.test.ts). `frost` is the coin of a day a freeze saved.
 */
/** The soil's colours (matching the rendered soil bed, scripts/build-soil.py), for grains that fall when the plant is shaken. */
export const soil = {
  dark: '#4F311C',
  mid: '#734D2E',
  light: '#976C45',
  sand: '#C09C73',
  laterite: '#A85C37',
} as const;

export const celebrate = {
  themes: [
    { key: 'lagoon', mid: '#127C7A', deep: '#0A3D42' },
    { key: 'plum', mid: '#6B3FA0', deep: '#2B1849' },
    { key: 'sunset', mid: '#D9573A', deep: '#7E2A1A' },
    { key: 'ocean', mid: '#2F6BC9', deep: '#132C62' },
    { key: 'clay', mid: '#B65E32', deep: '#5E2810' },
    { key: 'berry', mid: '#B83C72', deep: '#561433' },
    { key: 'indigo', mid: '#4A4FB8', deep: '#1E1F5C' },
  ],
  frost: '#CFE8FF',
  frostInk: '#1B4E80',
} as const;
export type CelebrateTheme = (typeof celebrate.themes)[number];

export const theme = { palette, color, space, radius, touchTarget, font, text, shadow, motion, zIndex } as const;
export type Theme = typeof theme;
