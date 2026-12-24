import { Redirect } from 'expo-router';

/**
 * The code now sits on the sign-in screen itself (founder's pick A, 25 Dec 2026). This address stays so an old link
 * or a resumed app still lands in the right place.
 */
export default function OtpScreen() {
  return <Redirect href="/onboarding/phone" />;
}
