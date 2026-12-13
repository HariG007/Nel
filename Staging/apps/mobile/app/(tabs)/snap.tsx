import { Redirect } from 'expo-router';

/** The Snap tab never shows a screen: the tab bar opens the camera instead. This guards deep links. */
export default function SnapTab() {
  return <Redirect href="/camera" />;
}
