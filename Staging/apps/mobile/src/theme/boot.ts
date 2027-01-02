import { applyTheme, dayPhase, HUBS, themeForPhase, type ThemeMode } from '@nel/shared';
import { readThemeHint } from './hint';

/**
 * Runs first, before any screen builds its styles (index.ts imports it ahead of the router): the night theme if it
 * is night at the grower's city, else the day theme. If anything here fails, the day theme stays.
 */
function pick(): ThemeMode {
  const hint = readThemeHint();
  if (hint.force) return hint.force;
  const hub = HUBS.find((h) => h.city === hint.city) ?? HUBS[0];
  return themeForPhase(dayPhase(new Date(), hub?.lat, hub?.lng), hint.nightDark);
}

let booted: ThemeMode = 'light';
try {
  booted = pick();
  applyTheme(booted);
} catch {
  booted = 'light';
}

/** The theme the app started in. */
export const bootTheme: ThemeMode = booted;
