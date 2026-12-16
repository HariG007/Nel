import { Redirect, Tabs, router } from 'expo-router';
import { useSession } from '../../src/state/session';
import { useGarden } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { TabBar, type TabBarProps } from '../../src/ui';
import { AppDrawer } from '../../src/features/shell/AppDrawer';
import { DrawerScene } from '../../src/features/shell/DrawerScene';

export default function TabsLayout() {
  const stage = useSession((s) => s.stage);
  const t = useT();
  const garden = useGarden();
  // A quiet dot on Snap while any plant still needs today's snap (an optional one for slow crops does not count).
  const snapDue = (garden.data ?? []).some((g) => g.status === 'snap_today' && !g.optionalToday);
  // Deep links or a reopened app never skip first launch.
  if (stage !== 'onboarded') return <Redirect href="/onboarding" />;
  return (
    <>
    <DrawerScene>
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <TabBar
          state={(props as unknown as Pick<TabBarProps, 'state'>).state}
          onSnap={() => router.push('/camera')}
          dots={snapDue ? { snap: t('tab.snapDue') } : undefined}
        />
      )}
    >
      <Tabs.Screen name="watch" />
      <Tabs.Screen name="garden" />
      <Tabs.Screen name="snap" />
      <Tabs.Screen name="play" />
      <Tabs.Screen name="leaderboards" />
    </Tabs>
    </DrawerScene>
    <AppDrawer />
    </>
  );
}
