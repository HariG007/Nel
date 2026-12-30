import { router } from 'expo-router';
import { MAX_PAUSE_DAYS, space, type Me } from '@nel/shared';
import { useGarden } from '../../services';
import { useT } from '../../lib/i18n';
import { ActionCard, ComingSoonCard, GroupRow, Inset, ListGroup, Sheet, Txt } from '../../ui';

const growNext = () => router.push('/grow-next');

/** Care (from the Garden's header): feeding, freezes, pause and privacy, each one tap away. */
export function CarePage({ me }: { me: Me | undefined }) {
  const t = useT();
  const garden = useGarden();
  // Feeding plans live on each plant's page; open the first plant that is growing, or Grow next with none.
  const firstGrow = garden.data?.[0];
  const openFeeding = () => (firstGrow ? router.push({ pathname: '/plant/[id]', params: { id: firstGrow.id } }) : growNext());
  return (
    <>
      <Inset gap={space.sm}>
        <ActionCard icon="water-outline" title={t('home.care.feed.title')} body={t('home.care.feed.body')} accent={t('home.care.feed.accent')} action={t('home.care.open')} onPress={openFeeding} />
        <ActionCard icon="snow-outline" title={t('home.care.freeze.title')} body={t('home.care.freeze.body')} accent={me ? t('home.care.freeze.accent', { count: me.streak.freezes }) : undefined} action={t('home.care.learn')} onPress={() => router.push('/streak')} />
        <ActionCard icon="airplane" title={t('home.care.pause.title')} body={t('home.care.pause.body')} accent={t('home.care.pause.accent', { count: MAX_PAUSE_DAYS })} action={t('home.care.learn')} onPress={() => router.push('/streak')} />
        <ActionCard icon="shield-checkmark" title={t('home.care.privacy.title')} body={t('home.care.privacy.body')} accent={t('home.care.privacy.accent')} action={t('home.care.learn')} onPress={() => router.push('/privacy')} />
      </Inset>
      <Inset><ComingSoonCard icon="book-outline" title={t('home.care.soonTitle')} body={t('home.care.soonBody')} note={t('home.care.subtitle')} /></Inset>
    </>
  );
}


/**
 * Care as a sheet (founder, 30 Dec 2026): opened from the info button in the Profile header instead of the side
 * panel. The same four, as rows with one line each; a tap closes the sheet and goes there.
 */
export function CareSheet({ visible, me, onClose }: { visible: boolean; me: Me | undefined; onClose: () => void }) {
  const t = useT();
  const garden = useGarden();
  const firstGrow = garden.data?.find((g) => g.status !== 'harvested' && g.status !== 'failed');
  const go = (to: () => void) => { onClose(); to(); };
  const freezes = me ? t('home.care.freeze.accent', { count: me.streak.freezes }) : undefined;
  return (
    <Sheet visible={visible} onClose={onClose} title={t('home.cat.care')}>
      <Txt variant="small" tone="textMuted">{t('home.care.subtitle')}</Txt>
      <ListGroup>
        <GroupRow icon="water-outline" label={t('home.care.feed.title')} sub={t('home.care.feed.accent')} accessibilityLabel={`${t('home.care.feed.title')}. ${t('home.care.feed.body')}`}
          onPress={() => go(() => (firstGrow ? router.push({ pathname: '/plant/[id]', params: { id: firstGrow.id } }) : growNext()))} testID="care-feed" />
        <GroupRow icon="snow-outline" label={t('home.care.freeze.title')} sub={freezes} accessibilityLabel={[t('home.care.freeze.title'), t('home.care.freeze.body'), freezes ?? ''].filter(Boolean).join('. ')}
          onPress={() => go(() => router.push('/streak'))} testID="care-freeze" />
        <GroupRow icon="airplane" label={t('home.care.pause.title')} sub={t('home.care.pause.accent', { count: MAX_PAUSE_DAYS })} accessibilityLabel={`${t('home.care.pause.title')}. ${t('home.care.pause.body')}`}
          onPress={() => go(() => router.push('/streak'))} testID="care-pause" />
        <GroupRow icon="shield-checkmark" label={t('home.care.privacy.title')} sub={t('home.care.privacy.accent')} accessibilityLabel={`${t('home.care.privacy.title')}. ${t('home.care.privacy.body')}`}
          onPress={() => go(() => router.push('/privacy'))} testID="care-privacy" />
      </ListGroup>
    </Sheet>
  );
}
