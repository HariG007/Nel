import { useEffect } from 'react';
import { View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { color as colors } from '@nel/shared';
import { useGarden } from '../src/services';
import { useSession } from '../src/state/session';

/**
 * Entry point. First launch goes to onboarding (PRD 3.1). A returning user opens straight on the camera when a
 * snap is due, with Garden underneath so closing the camera lands somewhere useful; otherwise on Today's
 * Sprouts in Watch (PRD 3.4). If the garden cannot load (offline, error), Garden shows its own state.
 */
export default function Index() {
  const stage = useSession((s) => s.stage);
  if (stage !== 'onboarded') return <Redirect href="/onboarding" />;
  return <Returning />;
}

function Returning() {
  const garden = useGarden();
  useEffect(() => {
    if (garden.isPending) return;
    if (garden.isError) {
      router.replace('/garden');
      return;
    }
    const due = (garden.data ?? []).some((g) => g.status === 'snap_today' || g.status === 'at_risk');
    if (due) {
      router.replace('/garden');
      router.push('/camera');
    } else {
      router.replace('/watch');
    }
  }, [garden.isPending, garden.isError, garden.data]);
  return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
}
