import { Redirect, Tabs, router } from 'expo-router';
import { useSession } from '../../src/state/session';
import { TabBar, type TabBarProps } from '../../src/ui';
import { AppDrawer } from '../../src/features/shell/AppDrawer';
import { DrawerScene } from '../../src/features/shell/DrawerScene';

export default function TabsLayout() {
  const stage = useSession((s) => s.stage);
  // Deep links or a reopened app never skip first launch.
  if (stage !== 'onboarded') return <Redirect href="/onboarding" />;
  return (
    <>
    <DrawerScene>
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar state={(props as unknown as Pick<TabBarProps, 'state'>).state} onSnap={() => router.push('/camera')} />}
    >
      <Tabs.Screen name="watch" />
      <Tabs.Screen name="garden" />
      <Tabs.Screen name="snap" />
      <Tabs.Screen name="play" />
      <Tabs.Screen name="profile" />
    </Tabs>
    </DrawerScene>
    <AppDrawer />
    </>
  );
}
