import type { MessageKey } from '@nel/shared';

/** Sizes in the reader's language: KB under one megabyte, else MB to one decimal. */
export function sizeText(t: (k: MessageKey, v?: Record<string, string | number>) => string, bytes: number): string {
  return bytes < 1024 * 1024 ? t('jr.kb', { n: Math.max(1, Math.round(bytes / 1024)) }) : t('jr.mb', { n: (bytes / (1024 * 1024)).toFixed(1) });
}
