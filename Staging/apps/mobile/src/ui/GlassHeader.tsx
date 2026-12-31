import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { color as colors } from '@nel/shared';
import { useT } from '../lib/i18n';
import { HEADER_BAR, RoundButton, TopBar } from './Shell';

export { HEADER_BAR };

/** The parts of the stack's header props this header reads. */
export interface GlassHeaderProps {
  options: { title?: string; headerBackTitle?: string; headerRight?: (p: { tintColor?: string }) => ReactNode; headerTitle?: unknown };
  back?: { title?: string } | undefined;
}

/**
 * Stack header for every pushed screen: a round back button, the page title and round actions on the right, on
 * the shell colour. It floats over the screen (headerTransparent); the page scrolls in its panel below.
 */
export function GlassHeader({ options, back }: GlassHeaderProps) {
  const t = useT();
  // A screen's own title component, when it draws one (a chat's person and plant); one that returns null keeps the words.
  const titleNode = typeof options.headerTitle === 'function'
    ? ((options.headerTitle as (p: { children: string }) => ReactNode)({ children: options.title ?? '' }) ?? undefined)
    : undefined;
  return (
    <TopBar
      testID="header"
      title={options.title ?? ''}
      titleNode={titleNode}
      leading={back ? (
        <RoundButton
          icon="arrow-back"
          label={options.headerBackTitle ?? t('nav.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/garden'))}
        />
      ) : null}
      actions={options.headerRight ? options.headerRight({ tintColor: colors.text }) : null}
    />
  );
}
