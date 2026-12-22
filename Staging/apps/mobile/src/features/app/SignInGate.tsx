import { useEffect, useRef } from 'react';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { safeInboxLink } from '@nel/shared';
import { useSession } from '../../state/session';

/** Where someone without an account may be: the first-launch flow, the legal pages, the entry
 * route and the preview tools. */
const OPEN = [/^\/$/, /^\/onboarding(\/|$)/, /^\/legal(\/|$)/, /^\/(dev|gallery|too-young)$/];

let pending: string | null = null;

/** The link a signed-out person opened (PRD 16.7), taken once sign-in and setup finish. */
export function takePendingLink(): string | null {
  const p = pending;
  pending = null;
  return p;
}

/**
 * A link tapped while signed out (a notification, a shared grower page) waits until sign-in completes (PRD 16.7):
 * the person goes through the first-launch flow, then lands where the link pointed. Only same-app paths are kept.
 */
export function SignInGate() {
  const stage = useSession((s) => s.stage);
  const path = usePathname();
  const params = useGlobalSearchParams();
  // Only the path the app was opened at is a link to keep; after log out or deletion nothing is kept.
  const first = useRef(true);
  useEffect(() => {
    const opened = first.current;
    first.current = false;
    if (stage === 'onboarded' || OPEN.some((r) => r.test(path))) return;
    if (!opened) {
      router.replace('/onboarding');
      return;
    }
    const query = Object.entries(params)
      .filter(([k, v]) => typeof v === 'string' && !path.includes(`/${v}`) && k !== 'params')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');
    pending = safeInboxLink(path) ? `${path}${query ? `?${query}` : ''}` : null;
    router.replace('/onboarding');
  }, [stage, path]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
