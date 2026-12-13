import { useCallback } from 'react';
import { t as translate, type MessageKey } from '@nel/shared';
import { usePrefs } from '../state/prefs';

/** Translate in the current language: const t = useT(); t('tab.garden') */
export function useT() {
  const locale = usePrefs((s) => s.locale);
  return useCallback((key: MessageKey, params?: Record<string, string | number>) => translate(locale, key, params), [locale]);
}
