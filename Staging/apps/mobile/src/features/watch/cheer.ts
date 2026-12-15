import { CHEER_REACTIONS, checkCheer, isOwnPost, type CheerReaction, type MessageKey } from '@nel/shared';
import { useMe, useSendCheer } from '../../services';
import { useT } from '../../lib/i18n';
import { tapFeedback } from '../../lib/haptics';
import { usePrefs, useToast } from '../../state/prefs';
import { useCheers } from '../../state/cheers';
import type { IconName, Reaction } from '../../ui';

export const REACTION_ICONS: Record<CheerReaction, [IconName, IconName]> = {
  mist: ['water-outline', 'water'],
  crisp: ['leaf-outline', 'leaf'],
  sunshine: ['sunny-outline', 'sunny'],
  sprout: ['seedling-outline', 'seedling'],
};

/** The four cheer stickers, in the app language. */
export function useReactions(): Reaction[] {
  const t = useT();
  return CHEER_REACTIONS.map((key) => ({
    key,
    label: t(`watch.cheer.${key}` as MessageKey),
    icon: REACTION_ICONS[key][0],
    iconOn: REACTION_ICONS[key][1],
  }));
}

/**
 * Cheer a grower (PRD 6.3, 6.4): never your own post, one cheer per grower a day, a daily cap. One haptic and a
 * toast per cheer. Shared by the feed and the Today's Sprouts player.
 */
export function useCheerAction() {
  const t = useT();
  const me = useMe();
  const add = useCheers((s) => s.add);
  const send = useSendCheer();
  return (item: { growId: string; growerId: string; growerNickname: string }, reaction: CheerReaction) => {
    const toast = useToast.getState().show;
    if (me.data && isOwnPost(item.growerId, me.data.id)) return toast(t('watch.own'));
    const now = new Date();
    const check = checkCheer(useCheers.getState().log, item.growerId, now);
    if (!check.ok) return toast(check.reason === 'already_today' ? t('watch.already') : t('watch.cap'));
    tapFeedback('medium', usePrefs.getState().lite);
    add(item.growerId, reaction, now);
    send.mutate({ growId: item.growId, reaction, key: `cheer:${item.growId}:${now.getTime()}` });
    toast(t('watch.cheered', { name: item.growerNickname }));
  };
}
