import { Lora_600SemiBold } from '@expo-google-fonts/lora/600SemiBold';
import { Lora_500Medium_Italic } from '@expo-google-fonts/lora/500Medium_Italic';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { NotoSansTamil_400Regular } from '@expo-google-fonts/noto-sans-tamil/400Regular';
import { NotoSansTamil_700Bold } from '@expo-google-fonts/noto-sans-tamil/700Bold';
import { NotoSansKannada_400Regular } from '@expo-google-fonts/noto-sans-kannada/400Regular';
import { NotoSansKannada_700Bold } from '@expo-google-fonts/noto-sans-kannada/700Bold';
import {
  certificateHtml, color as colors, t as translate, type Certificate, type CertificateCopy, type Locale, type MessageKey,
} from '@nel/shared';
import { BAR_PATH, INK_PATH, LEAF_PATH, LOGO_BOX } from '../ui/logoGeometry';
import { monthLabel } from './dates';
import { cityLabel } from './place';
import { fontSource } from './certFiles';

/** The founder's signature line stays in Latin letters in every language. */
const SIGN_NAME = 'Hariharan G.';
const TAG: Record<Locale, string> = { en: 'en-IN', ta: 'ta-IN', kn: 'kn-IN' };

/** "1 December 2026" for a YYYY-MM-DD day, in the certificate's language where the phone supports it. */
export function longDay(day: string, locale: Locale): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  try {
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(TAG[locale], { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  } catch {
    return day;
  }
}

/** Everything the certificate says, in `locale` (which may differ from the app language). */
export function certificateCopy(c: Certificate, locale: Locale): CertificateCopy {
  const t = (k: MessageKey, p?: Record<string, string | number>) => translate(locale, k, p);
  const month = monthLabel(c.month, locale);
  const place = t(`cert.place.${c.rank}` as MessageKey);
  const placeIn = t(`cert.placeIn.${c.rank}` as MessageKey);
  const group = t(`cert.group.${c.who}` as MessageKey);
  const n = (v: number) => v.toLocaleString('en-IN');
  const stats = [t('cert.points', { count: n(c.score) })];
  if (c.who === 'grower' && c.harvests !== null) stats.push(c.harvests === 1 ? t('cert.harvestOne') : t('cert.harvests', { count: n(c.harvests) }));
  stats.push(c.who === 'grower' ? t('cert.streak', { count: c.streak }) : t('cert.watchStreak', { count: c.streak }));
  const title = t('cert.doc.title');
  const number = t('cert.no', { n: c.id });
  const latin = (s: string) => (locale === 'en' ? s.toUpperCase() : s);
  return {
    lang: locale,
    title,
    kicker: t('cert.kicker', { place, group, month }),
    name: c.nickname,
    // {place} stays in the text: the page sets it in bold.
    line: c.city
      ? t(`cert.line.${c.who}` as MessageKey, { city: cityLabel(c.city), month })
      : t(`cert.lineAll.${c.who}` as MessageKey, { month }),
    place: placeIn,
    stats,
    passage: t('cert.passage'),
    signName: SIGN_NAME,
    signRole: t('cert.signRole'),
    issued: t('cert.issued', { date: longDay(c.issuedOn, locale) }),
    valid: t('cert.valid'),
    number,
    sealTop: latin(t('lb.hall')),
    sealBottom: latin(`${t(`cert.who.${c.who}` as MessageKey)} · ${t(`cert.metal.${c.rank}` as MessageKey)}`),
    ordinal: t(`cert.ord.${c.rank}` as MessageKey),
    summary: t('cert.summary', { title, name: c.nickname, place, group, month, number }),
  };
}

/** The Nel logo as an <svg>, from the same vectors the app draws. */
export function logoSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOGO_BOX.width} ${LOGO_BOX.height}" aria-hidden="true">`
    + `<rect width="${LOGO_BOX.width}" height="${LOGO_BOX.height}" rx="${LOGO_BOX.height / 2}" fill="${colors.logoPill}"/>`
    + `<path d="${INK_PATH}" fill="${colors.logoInk}" fill-rule="evenodd"/><path d="${BAR_PATH}" fill="${colors.logoGreen}"/><path d="${LEAF_PATH}" fill="${colors.logoGreen}"/></svg>`;
}

export type CertScript = 'latin' | 'ta' | 'kn';
export const scriptOf = (locale: Locale): CertScript => (locale === 'en' ? 'latin' : locale);

type Face = { family: string; weight: number; italic?: boolean; mod: number };
const FACES: Record<CertScript, Face[]> = {
  latin: [
    { family: 'NelSans', weight: 400, mod: PlusJakartaSans_400Regular },
    { family: 'NelSans', weight: 600, mod: PlusJakartaSans_600SemiBold },
    { family: 'NelSans', weight: 700, mod: PlusJakartaSans_700Bold },
    { family: 'NelSerif', weight: 600, mod: Lora_600SemiBold },
    { family: 'NelSign', weight: 500, italic: true, mod: Lora_500Medium_Italic },
  ],
  ta: [{ family: 'NelTa', weight: 400, mod: NotoSansTamil_400Regular }, { family: 'NelTa', weight: 700, mod: NotoSansTamil_700Bold }],
  kn: [{ family: 'NelKn', weight: 400, mod: NotoSansKannada_400Regular }, { family: 'NelKn', weight: 700, mod: NotoSansKannada_700Bold }],
};

/**
 * @font-face rules for the page: Nel's own type, and the Tamil or Kannada face when the certificate is in that
 * language. Fonts are read once and kept for the session; one that fails is left out (the page falls back to the
 * phone's own fonts), so a certificate can always be made.
 */
const fontCache = new Map<string, Promise<string>>();
function face(f: Face): Promise<string> {
  const key = `${f.family}:${f.weight}:${f.italic ? 'i' : 'n'}`;
  let p = fontCache.get(key);
  if (!p) {
    p = fontSource(f.mod)
      .then((src) => `@font-face{font-family:'${f.family}';src:${src};font-weight:${f.weight};font-style:${f.italic ? 'italic' : 'normal'};font-display:block}`)
      .catch(() => { fontCache.delete(key); return ''; });
    fontCache.set(key, p);
  }
  return p;
}
export async function certificateFonts(script: CertScript): Promise<string> {
  const faces = script === 'latin' ? FACES.latin : [...FACES.latin, ...FACES[script]];
  return (await Promise.all(faces.map(face))).join('\n');
}

export function buildCertificate(c: Certificate, locale: Locale, fontCss: string): string {
  return certificateHtml(certificateCopy(c, locale), { rank: c.rank, fontCss, logoSvg: logoSvg() });
}
