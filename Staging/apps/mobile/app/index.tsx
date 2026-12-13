import { Redirect } from 'expo-router';

/** Phase 0 opens on My Garden. Phase 1 adds onboarding before this. */
export default function Index() {
  return <Redirect href="/garden" />;
}
