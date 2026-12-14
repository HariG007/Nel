import { Redirect } from 'expo-router';
import { useSession } from '../../src/state/session';
import { resumeRoute } from '../../src/features/onboarding/flow';

/** Resume first launch where it was left. */
export default function OnboardingIndex() {
  const stage = useSession((s) => s.stage);
  const languageChosen = useSession((s) => s.languageChosen);
  const draft = useSession((s) => s.draft);
  if (!languageChosen) return <Redirect href="/onboarding/language" />;
  if (stage === 'new') return <Redirect href="/onboarding/phone" />;
  return <Redirect href={resumeRoute(draft)} />;
}
