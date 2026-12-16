import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import type { QueryClient } from '@tanstack/react-query';
import type { FeedbackContext, Locale, Me } from '@nel/shared';
import { useSession } from '../../state/session';
import { useQueue } from '../../state/queue';
import { useSavedInsights } from '../../state/insights';
import { usePartners } from '../../state/partners';
import { useOutbox } from '../../state/outbox';

/**
 * What a feedback message carries besides the person's words (PRD 28a): who they are on Nel (id, nickname, city
 * hub, role), the app version, phone and language, and the screen it came from. Never a location finer than city.
 */
export function feedbackContext(me: Me, locale: Locale, from: string): FeedbackContext {
  const os = Platform.OS === 'web' ? 'web' : `${Platform.OS} ${String(Platform.Version)}`;
  return {
    userId: me.id,
    nickname: me.nickname,
    city: me.city || null,
    role: me.role,
    appVersion: Constants.expoConfig?.version ?? '0.0.0',
    platform: os,
    locale,
    from: from.slice(0, 60),
  };
}

/**
 * Forget this account on this phone: cached answers, waiting snaps and notes, saved insights and partner choices,
 * then back to the first screen. Language, Large text and Lite mode stay (they belong to the phone).
 */
export function forgetOnThisPhone(qc: QueryClient): void {
  qc.cancelQueries().catch(() => undefined);
  qc.clear();
  useQueue.getState().reset();
  useSavedInsights.getState().reset();
  usePartners.getState().reset();
  useOutbox.getState().reset();
  useSession.getState().reset();
  useSession.getState().chooseLanguage();
  try {
    if (router.canDismiss()) router.dismissAll();
  } catch {
    // nothing to close
  }
  router.replace('/onboarding');
}
