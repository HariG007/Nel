import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { Lora_500Medium_Italic } from '@expo-google-fonts/lora/500Medium_Italic';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { NotoSansTamil_400Regular } from '@expo-google-fonts/noto-sans-tamil/400Regular';
import { NotoSansKannada_400Regular } from '@expo-google-fonts/noto-sans-kannada/400Regular';
import { color as colors, font, themeMode } from '@nel/shared';
import { ThemeSync } from '../src/theme/ThemeSync';
import { StepSheetHost } from '../src/features/steps/StepGate';
import { Button, GlassHeader, LaunchSplash, ToastHost, Txt, type GlassHeaderProps } from '../src/ui';
import { UnlockCelebration } from '../src/features/unlock/UnlockCelebration';
import { AdHost } from '../src/features/ads/AdHost';
import { QueueSync } from '../src/features/checkin/queueSync';
import { FeedbackSync } from '../src/features/account/feedbackSync';
import { AppGate } from '../src/features/app/AppGate';
import { SignInGate } from '../src/features/app/SignInGate';
import { useHydrated } from '../src/state/session';
import { useJournal } from '../src/state/journal';
import { useT } from '../src/lib/i18n';
import { ICON_FONT } from '../src/ui/iconGlyphs';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Any crash shows this screen with the error text instead of a blank page, so it can be reported and fixed. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const t = useT();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24, paddingTop: 72, gap: 16 }}>
      <Txt variant="h2">{t('crash.title')}</Txt>
      <Txt tone="textMuted">{t('crash.body')}</Txt>
      <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 16 }}>
        <Txt variant="small" selectable>{String(error?.message ?? error)}</Txt>
        <Txt variant="caption" tone="textMuted" selectable numberOfLines={12}>{String(error?.stack ?? '')}</Txt>
      </View>
      <Button label={t('common.retry')} onPress={() => { retry().catch(() => undefined); }} />
    </View>
  );
}

export default function RootLayout() {
  const t = useT();
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } }));
  // If fonts fail to load the app still starts with system fonts.
  const [loaded, error] = useFonts({
    [font.display]: PlusJakartaSans_700Bold,
    [font.body]: PlusJakartaSans_400Regular,
    [font.bodyMedium]: PlusJakartaSans_500Medium,
    [font.bodySemibold]: PlusJakartaSans_600SemiBold,
    [font.tamil]: NotoSansTamil_400Regular,
    [ICON_FONT.outline]: require('../assets/icons/NelSymbols.ttf'),
    [ICON_FONT.fill]: require('../assets/icons/NelSymbolsFill.ttf'),
    [font.kannada]: NotoSansKannada_400Regular,
    [font.hand]: Lora_500Medium_Italic,
  });
  const hydrated = useHydrated(); // saved language, display settings and first-launch progress
  // The opening moment plays once per cold start; the app is already mounted under it.
  const [opening, setOpening] = useState(true);
  const ready = (loaded || !!error) && hydrated;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);
  // The streak journal's index, read once from the phone so own photos show everywhere (29 Dec 2026).
  useEffect(() => { void useJournal.getState().load(); }, []);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <StatusBar style={themeMode() === 'dark' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              // Every pushed screen gets the same glass header, floating so content can scroll under it.
              headerTransparent: true,
              header: (props) => <GlassHeader {...(props as unknown as GlassHeaderProps)} />,
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="onboarding" options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="first-snap" options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="grow-next" options={{ title: t('home.cat.next') }} />
            <Stack.Screen name="gallery" options={{ title: 'Components' }} />
            <Stack.Screen name="dev" options={{ title: t('drawer.preview') }} />
            <Stack.Screen name="camera" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
            <Stack.Screen name="check-in" options={{ headerShown: false, gestureEnabled: false, animation: 'fade' }} />
            <Stack.Screen name="queue" options={{ title: t('res.badge.queued') }} />
            <Stack.Screen name="plant/[id]" options={{ title: '' }} />
            <Stack.Screen name="doctor/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="harvest/[id]" options={{ title: t('harvest.title') }} />
            <Stack.Screen name="harvested/[id]" options={{ title: '' }} />
            <Stack.Screen name="share/[id]" options={{ title: t('fact.share') }} />
            <Stack.Screen name="failed/[id]" options={{ title: t('hub.failed.action') }} />
            <Stack.Screen name="learned/[id]" options={{ title: '' }} />
            <Stack.Screen name="move/[id]" options={{ title: t('move.title') }} />
            <Stack.Screen name="streak" options={{ title: t('streak.title') }} />
            <Stack.Screen name="climb" options={{ title: t('climb.title') }} />
            <Stack.Screen name="care" options={{ title: t('home.cat.care') }} />
            <Stack.Screen name="start/[plant]" options={{ title: t('start.title') }} />
            <Stack.Screen name="my-insights" options={{ title: t('mi.title') }} />
            <Stack.Screen name="sprouts" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
            <Stack.Screen name="splash" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="grower/[id]" options={{ title: t('grower.title') }} />
            <Stack.Screen name="grow/[id]" options={{ title: t('pp.title') }} />
            <Stack.Screen name="following" options={{ title: t('following.title') }} />
            <Stack.Screen name="search" options={{ title: t('search.title') }} />
            <Stack.Screen name="chat/[id]" options={{ title: t('chat.title') }} />
            <Stack.Screen name="learn/index" options={{ title: t('lh.title') }} />
            <Stack.Screen name="learn/[id]" options={{ title: t('lh.title') }} />
            <Stack.Screen name="ask-farmer" options={{ title: t('qna.title') }} />
            <Stack.Screen name="profile" options={{ title: t('tab.profile') }} />
            <Stack.Screen name="wallet" options={{ title: t('wl.title') }} />
            <Stack.Screen name="inbox" options={{ title: t('in.title') }} />
            <Stack.Screen name="notifications" options={{ title: t('nt.title') }} />
            <Stack.Screen name="settings" options={{ title: t('st.title') }} />
            <Stack.Screen name="privacy" options={{ title: t('pv.title') }} />
            <Stack.Screen name="verify/index" options={{ title: t('vf.title') }} />
            <Stack.Screen name="verify/[kind]" options={{ headerShown: false }} />
            <Stack.Screen name="help" options={{ title: t('help.title') }} />
            <Stack.Screen name="shop" options={{ title: t('shop.title') }} />
            <Stack.Screen name="journal" options={{ title: t('journal.title') }} />
            <Stack.Screen name="post/[growId]" options={{ title: t('sh.screen') }} />
            <Stack.Screen name="send/[growId]" options={{ title: t('sn.title') }} />
            <Stack.Screen name="snap/[id]" options={{ title: t('rs.title') }} />
            <Stack.Screen name="legal/index" options={{ title: t('lg.title') }} />
            <Stack.Screen name="legal/[doc]" options={{ title: t('lg.title') }} />
            <Stack.Screen name="feedback" options={{ headerShown: false }} />
            <Stack.Screen name="delete-account" options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="hall-of-fame" options={{ title: t('lb.hall') }} />
            <Stack.Screen name="certificate/[id]" options={{ title: t('cert.title') }} />
            <Stack.Screen name="reveal/[id]" options={{ title: t('reveal.title') }} />
            {/* S58: an insight is the app's one bottom sheet on a see-through route: it opens at half the screen and
                scrolling grows it to full height with square corners, the title and Close staying on top (founder,
                1 Jan 2027). The sheet plays its own motion, so the route has none. */}
            <Stack.Screen
              name="insight/[id]"
              options={{
                headerShown: false,
                presentation: 'transparentModal',
                animation: 'none',
                contentStyle: { backgroundColor: 'transparent' },
              }}
            />
          </Stack>
          <ToastHost />
          <UnlockCelebration />
          <AdHost />
          <ThemeSync />
          <StepSheetHost />
          <QueueSync />
          <FeedbackSync />
          <AppGate />
          <SignInGate />
          {opening ? <LaunchSplash tagline={t('onb.tagline')} onDone={() => setOpening(false)} /> : null}
        </View>
      </QueryClientProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
