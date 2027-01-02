import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import { HUBS, type ThemeMode } from '@nel/shared';

/**
 * What the app needs to pick its theme before anything draws, read synchronously at start-up: the grower's city
 * hub (the city name only, never a place) and a preview override. Kept in a tiny file (localStorage on the web);
 * anything missing or malformed reads as "no hint", and the theme then follows the sun at Bengaluru.
 */
export interface ThemeHint { city: string | null; force: ThemeMode | null }

const KEY = 'nel.themeHint.v1';
const EMPTY: ThemeHint = { city: null, force: null };

function hintFile(): File | null {
  try {
    return new File(Paths.document, 'theme-hint.json');
  } catch {
    return null;
  }
}

/** Reads and checks a stored hint: only a known hub name and 'light' or 'dark' are kept. */
export function parseThemeHint(raw: string | null | undefined): ThemeHint {
  if (!raw || raw.length > 200) return EMPTY;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const city = typeof v.city === 'string' && HUBS.some((h) => h.city === v.city) ? v.city : null;
    const force = v.force === 'light' || v.force === 'dark' ? v.force : null;
    return { city, force };
  } catch {
    return EMPTY;
  }
}

export function readThemeHint(): ThemeHint {
  try {
    if (Platform.OS === 'web') return parseThemeHint(globalThis.localStorage?.getItem(KEY));
    const f = hintFile() as (File & { textSync?: () => string }) | null;
    if (!f || !f.exists || typeof f.textSync !== 'function') return EMPTY;
    return parseThemeHint(f.textSync());
  } catch {
    return EMPTY;
  }
}

/** Saves the hint (best effort: a failed write only means the next start guesses Bengaluru). */
export function saveThemeHint(patch: Partial<ThemeHint>): void {
  const next = { ...readThemeHint(), ...patch };
  const raw = JSON.stringify(next);
  try {
    if (Platform.OS === 'web') { globalThis.localStorage?.setItem(KEY, raw); return; }
    const f = hintFile();
    if (!f) return;
    if (!f.exists) f.create({ overwrite: true });
    f.write(raw);
  } catch {
    // the next start falls back to Bengaluru's sun
  }
}
