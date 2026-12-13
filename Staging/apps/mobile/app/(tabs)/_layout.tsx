import { Tabs, router } from 'expo-router';
import { TabBar, type TabBarProps } from '../../src/ui';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...(props as unknown as Omit<TabBarProps, 'onSnap'>)} onSnap={() => router.push('/camera')} />}
    >
      <Tabs.Screen name="watch" />
      <Tabs.Screen name="garden" />
      <Tabs.Screen name="snap" />
      <Tabs.Screen name="play" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
