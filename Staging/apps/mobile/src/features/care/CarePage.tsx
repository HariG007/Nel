import { router } from 'expo-router';
import { MAX_PAUSE_DAYS, space, type Me } from '@nel/shared';
import { useGarden } from '../../services';
import { useT } from '../../lib/i18n';
import { ActionCard, ComingSoonCard, Inset, Txt } from '../../ui';

const growNext = () => router.push('/grow-next');

/** Care (from the Garden's header): feeding, freezes, pause, privacy and Sprout+, each one tap away. */
export function CarePage({ me }: { me: Me | undefined }) {
  const t = useT();
  const garden = useGarden();
  // Feeding plans live on each plant's page; open the first plant that is growing, or Grow next with none.
  const firstGrow = garden.data?.[0];
  const openFeeding = () => (firstGrow ? router.push({ pathname: '/plant/[id]', params: { id: firstGrow.id } }) : growNext());
  return (
    <>
      <Inset><Txt tone="textMuted">{t('home.care.subtitle')}</Txt></Inset>
      <Inset gap={space.sm}>
        <ActionCard icon="water-outline" title={t('home.care.feed.title')} body={t('home.care.feed.body')} accent={t('home.care.feed.accent')} action={t('home.care.open')} onPress={openFeeding} />
        <ActionCard icon="snow-outline" title={t('home.care.freeze.title')} body={t('home.care.freeze.body')} accent={me ? t('home.care.freeze.accent', { count: me.streak.freezes }) : undefined} action={t('home.care.learn')} onPress={() => router.push('/streak')} />
        <ActionCard icon="airplane" title={t('home.care.pause.title')} body={t('home.care.pause.body')} accent={t('home.care.pause.accent', { count: MAX_PAUSE_DAYS })} action={t('home.care.learn')} onPress={() => router.push('/streak')} />
        <ActionCard icon="shield-checkmark" title={t('home.care.privacy.title')} body={t('home.care.privacy.body')} accent={t('home.care.privacy.accent')} action={t('home.care.learn')} onPress={() => router.push('/privacy')} />
        <ActionCard icon="sparkles-outline" title={t('plus.name')} body={t('home.care.plus.body')} accent={t('home.care.plus.accent')} action={t('home.care.learn')} onPress={() => router.push('/plus')} />
      </Inset>
      <Inset><ComingSoonCard icon="book-outline" title={t('home.care.soonTitle')} body={t('home.care.soonBody')} /></Inset>
    </>
  );
}

