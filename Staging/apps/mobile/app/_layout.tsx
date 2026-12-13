import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { NotoSansTamil_400Regular } from '@expo-google-fonts/noto-sans-tamil';
import { NotoSansKannada_400Regular } from '@expo-google-fonts/noto-sans-kannada';
import { color as colors, font } from '@nel/shared';
import { ToastHost } from '../src/ui';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } }));
  // If fonts fail to load the app still starts with system fonts.
  const [loaded, error] = useFonts({
    [font.display]: Fraunces_600SemiBold,
    [font.body]: Inter_400Regular,
    [font.bodyMedium]: Inter_500Medium,
    [font.bodySemibold]: Inter_600SemiBold,
    [font.tamil]: NotoSansTamil_400Regular,
    [font.kannada]: NotoSansKannada_400Regular,
  });
  const ready = loaded || !!error;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.bg },
              headerShadowVisible: false,
              headerTintColor: colors.text,
              headerTitleStyle: { fontFamily: font.bodySemibold },
              contentStyle: { backgroundColor: colors.bg },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="gallery" options={{ title: 'Components' }} />
            <Stack.Screen name="dev" options={{ title: 'Preview controls' }} />
            <Stack.Screen name="camera" options={{ title: 'Snap', presentation: 'fullScreenModal' }} />
          </Stack>
          <ToastHost />
        </View>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
