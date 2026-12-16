import { useQueryClient } from '@tanstack/react-query';
import type { Me } from '@nel/shared';
import { useMe } from '../../services';
import { useSession } from '../../state/session';

/**
 * Who the person is, even offline or while the account is paused: the live answer if there is one, else the last
 * profile the app saw, else just the signed-in id (`known` false). Account pages use it so they never dead-end.
 */
export function useKnownMe(): { me: Me; known: boolean } {
  const me = useMe();
  const qc = useQueryClient();
  const userId = useSession((s) => s.userId);
  if (me.data) return { me: me.data, known: true };
  const cached = qc.getQueriesData<Me>({ queryKey: ['me'] }).map(([, d]) => d).find((d): d is Me => !!d);
  if (cached) return { me: cached, known: true };
  return { me: { id: userId ?? 'unknown', nickname: '', city: '', role: 'grower' } as Me, known: false };
}
