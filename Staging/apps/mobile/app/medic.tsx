import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { getPlant, space, tipsFor, type MessageKey, type SosCard, type SosTip } from '@nel/shared';
import { failureOf, useMedicBoard, useSendTip } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { placeLabel } from '../src/lib/place';
import { plantPhoto } from '../src/lib/photos';
import { relativeTime } from '../src/lib/dates';
import {
  Button, ChoiceRow, DotProgress, EmptyState, ErrorState, ListRow, LoadingState, Note, Screen, Section, Sheet, Txt,
} from '../src/ui';

/**
 * The Plant Medic board (PRD 7.4): plants whose growers asked for help, from people you follow and public growers in
 * your city. Unanswered first. Each helper sends one approved tip per plant; a tip the grower marks Helped earns
 * XP and credits, and 3 make a Plant Medic. No free text, so no medical or chemical advice.
 */
export default function MedicScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const board = useMedicBoard();
  const send = useSendTip();
  const [card, setCard] = useState<SosCard | null>(null);
  const [pick, setPick] = useState<SosTip | null>(null);
  const attempt = useRef(0);

  const open = (c: SosCard) => { setPick(null); setCard(c); };
  const confirm = () => {
    if (!card || !pick) return;
    attempt.current += 1;
    send.mutate({ sosId: card.id, tip: pick, key: `${card.id}:${pick}:${attempt.current}` }, {
      onSuccess: () => { useToast.getState().show(t('medic.thanks', { nickname: card.nickname })); setCard(null); },
      onError: (e) => useToast.getState().show(failureOf(e).message),
    });
  };
  // Once you sent a tip, the card says which; until then, what they see, where, and how many tips so far.
  const line = (c: SosCard) => (c.myTip ? t('medic.sent', { tip: t(`sos.tip.${c.myTip}` as MessageKey) }) : [
    c.symptom ? t(`doctor.sym.${c.symptom}` as MessageKey) : t('sos.notSure'),
    c.city ? placeLabel(t, c.city, c.band) : null,
    c.tipCount === 0 ? t('medic.noTips') : t('medic.tips', { n: c.tipCount }),
    relativeTime(c.openedAt, t),
  ].filter(Boolean).join(' · '));

  return (
    <>
      <Stack.Screen options={{ title: t('medic.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => board.refetch()} refreshing={board.isRefetching}>
        {board.isPending ? (
          <LoadingState rows={3} />
        ) : board.isError ? (
          <ErrorState failure={failureOf(board.error)} onRetry={() => board.refetch()} />
        ) : (
          <>
            <View style={styles.progress} accessible accessibilityLabel={t('medic.badgeA11y', { n: board.data.helpedTips, goal: board.data.goal })}>
              <Txt variant="small" tone="textMuted">{t('medic.lead')}</Txt>
              <DotProgress value={Math.min(board.data.helpedTips, board.data.goal)} total={board.data.goal} />
              <Txt variant="caption" tone="textMuted">
                {board.data.helpedTips >= board.data.goal ? t('medic.badgeDone', { n: board.data.helpedTips }) : t('medic.badgeGoal', { n: board.data.helpedTips, goal: board.data.goal })}
              </Txt>
            </View>
            {board.data.cards.length === 0 ? (
              <EmptyState icon="medkit-outline" title={t('medic.empty')} body={t('medic.emptyBody')} action={{ label: t('medic.toWatch'), onPress: () => router.navigate('/watch') }} />
            ) : (
              <Section title={t('medic.need')}>
                <View style={styles.list}>
                  {board.data.cards.map((c) => (
                    <ListRow
                      key={c.id}
                      source={plantPhoto(c.plantId)}
                      heading={t('medic.card', { nickname: c.nickname, plant: getPlant(c.plantId).name[locale], day: c.day })}
                      body={line(c)}
                      done={!!c.myTip}
                      onPress={() => (c.myTip ? router.push({ pathname: '/grower/[id]', params: { id: c.growerId } }) : open(c))}
                    />
                  ))}
                </View>
              </Section>
            )}
            <Note icon="shield-checkmark">{t('medic.safe')}</Note>
          </>
        )}
      </Screen>
      <Sheet visible={!!card} onClose={() => setCard(null)} title={t('medic.pickTip')}>
        {card ? (
          <View style={styles.sheet}>
            <Txt variant="small" tone="textMuted">
              {t('medic.card', { nickname: card.nickname, plant: getPlant(card.plantId).name[locale], day: card.day })}
              {' · '}
              {card.symptom ? t(`doctor.sym.${card.symptom}` as MessageKey) : t('sos.notSure')}
            </Txt>
            <View style={styles.list} accessibilityRole="radiogroup">
              {tipsFor(card.symptom).map((tip) => (
                <ChoiceRow key={tip} label={t(`sos.tip.${tip}` as MessageKey)} selected={pick === tip} onPress={() => setPick(tip)} />
              ))}
            </View>
            <Button label={t('medic.sendConfirm')} icon="send-outline" full disabled={!pick} loading={send.isPending} onPress={confirm} />
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  progress: { gap: space.xs },
  list: { gap: space.xs },
  sheet: { gap: space.sm },
});
