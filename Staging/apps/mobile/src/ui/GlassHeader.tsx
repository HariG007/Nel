import type { ReactNode } from 'react';
import { router, usePathname } from 'expo-router';
import { color as colors } from '@nel/shared';
import { useT } from '../lib/i18n';
import { HEADER_BAR, RoundButton, TopBar } from './Shell';

export { HEADER_BAR };

/** The parts of the stack's header props this header reads. */
export interface GlassHeaderProps {
  options: { title?: string; headerBackTitle?: string; headerRight?: (p: { tintColor?: string }) => ReactNode };
  back?: { title?: string } | undefined;
}

/**
 * Stack header for every pushed screen: a round back button, the small title (shown once the page's large
 * title has scrolled under the bar, or always on a page without one) and round actions on the right. It floats
 * over the screen (headerTransparent): the page colour at the top, glass once scrolled (GlassChrome).
 */
export function GlassHeader({ options, back }: GlassHeaderProps) {
  const t = useT();
  const path = usePathname();
  return (
    <TopBar
      path={path}
      testID="header"
      title={options.title ?? ''}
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
