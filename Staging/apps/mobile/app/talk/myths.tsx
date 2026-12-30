import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { PLANTS, radius, space, color as colors, VERDICTS, type MessageKey, type MythCard, type PlantId, type Verdict } from '@nel/shared';
import { failureOf, useAnswerMyth, useMyths } from '../../src/services';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { shortDay } from '../../src/lib/dates';
import { selectFeedback, successFeedback } from '../../src/lib/haptics';
import { Button, EmptyState, ErrorState, LoadingState, MythCardView, Screen, Txt, useStill } from '../../src/ui';

/**
 * Paati says (founder's pick 9): old home wisdom on cards. Guess Works, Partly or Myth, then the expert's verdict
 * and note show; swipe left (or tap Next) for the next card. The first guess stands. Cards for this plant come
 * first, then the ones for every plant; answered cards go to the back. The deck is server content.
 */
export default function MythsScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ plant?: string }>();
  const plant = PLANTS.some((p) => p.id === params.plant) ? (params.plant as PlantId) : null;
  const deck = useMyths(plant);
  return (
    <>
      <Stack.Screen options={{ title: t('gtm.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => deck.refetch()} refreshing={deck.isRefetching}>
        {deck.isPending ? (
          <LoadingState rows={3} />
        ) : deck.isError && !deck.data ? (
          <ErrorState failure={failureOf(deck.error)} onRetry={() => deck.refetch()} />
        ) : deck.data && deck.data.cards.length ? (
          <Deck cards={deck.data.cards} />
        ) : (
          <EmptyState title={t('gtm.empty')} body={t('gtm.emptyBody')} action={{ label: t('gtm.back'), onPress: () => router.back() }} />
        )}
      </Screen>
    </>
  );
}

function Deck({ cards }: { cards: MythCard[] }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const still = useStill();
  const answer = useAnswerMyth();
  // The order is fixed when the deck opens, so answering a card does not move it under your finger.
  const [order] = useState(() => cards.map((c) => c.id));
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const firstOpen = Math.max(0, order.findIndex((id) => !byId.get(id)?.answered));
  const [at, setAt] = useState(firstOpen);
  const total = order.length;
  const card = at < total ? byId.get(order[at]!) ?? null : null;
  const right = order.filter((id) => byId.get(id)?.answered?.result === 'right').length;

  const x = useRef(new Animated.Value(0)).current;
  const o = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (still) { x.setValue(0); o.setValue(1); return; }
    x.setValue(48); o.setValue(0);
    const a = Animated.parallel([
      Animated.spring(x, { toValue: 0, damping: 20, stiffness: 260, mass: 0.9, useNativeDriver: true }),
      Animated.timing(o, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]);
    a.start();
    return () => a.stop();
  }, [at, still, x, o]);

  const next = () => { if (card?.answered) { selectFeedback(lite); setAt((i) => Math.min(total, i + 1)); } };
  const guess = (v: Verdict) => {
    if (!card || card.answered || answer.isPending) return;
    answer.mutate({ id: card.id, guess: v }, {
      onSuccess: (a) => { if (a.result === 'right') successFeedback(lite); else selectFeedback(lite); },
      onError: (e) => useToast.getState().show(failureOf(e).message, 'problem'),
    });
  };
  const swipe = Gesture.Pan().runOnJS(true).activeOffsetX([-16, 16]).failOffsetY([-14, 14])
    .onEnd((e) => { if (e.translationX < -60 || e.velocityX < -700) next(); });

  if (!card) {
    return (
      <View style={styles.page}>
        <EmptyState title={t('gtm.doneTitle')} body={t('gtm.doneBody', { right, total })} action={{ label: t('gtm.back'), onPress: () => router.back() }} />
      </View>
    );
  }
  const a = card.answered;
  const result = a ? t(a.result === 'right' ? 'gtm.right' : a.result === 'close' ? 'gtm.close' : 'gtm.wrong') : '';
  return (
    <View style={styles.page}>
      <Txt variant="small" tone="textMuted" align="center">{t('gtm.score', { right, n: total })}</Txt>
      <View style={styles.stack}>
        <View style={[styles.plate, styles.plate2]} />
        <View style={[styles.plate, styles.plate1]} />
        <GestureDetector gesture={swipe}>
          <Animated.View style={{ opacity: o, transform: [{ translateX: x }] }}>
            <MythCardView
              kicker={t('gtm.kicker', { category: card.category.title, n: at + 1, total })}
              claim={card.claim}
              guesses={VERDICTS.map((v) => ({ verdict: v, label: t(`gt.verdict.${v}` as MessageKey) }))}
              answered={a ? {
                verdict: a.verdict, verdictLabel: t(`gt.verdict.${a.verdict}` as MessageKey), result, note: a.note, guess: a.guess,
                by: t('gt.noteBy', { name: a.by.name, org: a.by.org, date: a.checkedOn ? shortDay(a.checkedOn, locale) : '' }),
              } : null}
              onGuess={guess}
              busy={answer.isPending}
              testID="myth-card"
            />
          </Animated.View>
        </GestureDetector>
      </View>
      {a ? <Button label={t('gtm.next')} icon="chevron-forward" size="lg" full onPress={next} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md },
  stack: { paddingTop: 16 },
  plate: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 12, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.well },
  plate1: { top: 8, left: space.xs, right: space.xs },
  plate2: { top: 0, left: space.md, right: space.md, opacity: 0.6 },
});
