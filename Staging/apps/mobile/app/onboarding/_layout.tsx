import { Redirect, Stack } from 'expo-router';
import { color as colors } from '@nel/shared';
import { useSession } from '../../src/state/session';

/** First launch (S01 to S08). Once finished, these routes send people straight into the app. */
export default function OnboardingLayout() {
  const stage = useSession((s) => s.stage);
  if (stage === 'onboarded') return <Redirect href="/garden" />;
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.bg } }}>
      {/* Welcome's finale grows its phone into the app; sign-in then fades in over it instead of sliding. */}
      <Stack.Screen name="phone" options={{ animation: 'fade' }} />
    </Stack>
  );
}
