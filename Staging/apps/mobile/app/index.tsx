import { Redirect } from 'expo-router';
import { useSession } from '../src/state/session';

/** First launch goes to onboarding (PRD 3.1); everyone else lands in the app. */
export default function Index() {
  const stage = useSession((s) => s.stage);
  return <Redirect href={stage === 'onboarded' ? '/garden' : '/onboarding'} />;
}
