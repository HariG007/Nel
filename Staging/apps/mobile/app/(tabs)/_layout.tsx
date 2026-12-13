import { Tabs, router } from 'expo-router';
import { TabBar, type TabBarProps } from '../../src/ui';

export default function TabsLayout() {
  return (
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
  );
}
