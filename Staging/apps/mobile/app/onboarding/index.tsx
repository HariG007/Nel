import { useEffect } from 'react';
import { Redirect } from 'expo-router';
import { useSession } from '../../src/state/session';
import { afterSignIn } from '../../src/features/onboarding/flow';

/** Resume first launch where it was left. */
export default function OnboardingIndex() {
  const stage = useSession((s) => s.stage);
  const languageChosen = useSession((s) => s.languageChosen);
  useEffect(() => {
    if (stage === 'signed_in') afterSignIn();
  }, [stage]);
  if (stage === 'signed_in') return null;
  if (!languageChosen) return <Redirect href="/onboarding/language" />;
  return <Redirect href="/onboarding/phone" />;
}
