import type { Locale } from '../theme/tokens.ts';
import { en, type MessageKey, type Messages } from './en.ts';
import { ta } from './ta.ts';
import { kn } from './kn.ts';

export type { MessageKey, Messages };
export const messages: Record<Locale, Messages> = { en, ta, kn };
export const LOCALES: readonly Locale[] = ['en', 'ta', 'kn'];
export const LOCALE_LABEL: Record<Locale, string> = { en: 'English', ta: 'தமிழ்', kn: 'ಕನ್ನಡ' };

/** Translate with {placeholders}. Falls back to English, never to a raw key. Missing params are left visible to catch bugs in tests. */
export function t(locale: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  const raw = messages[locale]?.[key] ?? en[key];
  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}

/** Placeholder names used in a message, for consistency tests. */
export function placeholders(s: string): string[] {
  return [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '').sort();
}
