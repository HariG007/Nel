import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { getPlant, space, type Prediction } from '@nel/shared';
import { failureOf, usePredict, usePredictions, useSetFollow } from '../../services';
import { useT } from '../../lib/i18n';
import { usePrefs, useToast } from '../../state/prefs';
import { Button, ChoicePills, LoadingState, Note, Sheet, Txt } from '../../ui';

/** The question in the person's language, from what it asks (PRD 7.1). */
export function guessQuestion(t: ReturnType<typeof useT>, p: Pick<Prediction, 'kind' | 'byDay'>): string {
  return p.kind === 'sprout' ? t('guess.sprout', { n: p.byDay }) : p.kind === 'leaves' ? t('guess.leaves', { n: p.byDay }) : t('guess.harvest');
}

function optionLabel(t: ReturnType<typeof useT>, key: string): string {
  return key === 'yes' ? t('guess.yes') : key === 'no' ? t('guess.no') : t('guess.day', { n: key });
}

/**
 * S16 Guess (PRD 7.1): today's question on one plant, one tap to answer. Followed plants only (a Follow button sits
 * here otherwise), up to 3 a day, one per plant; how others picked shows after you pick; points, never money.
 */
export function GuessSheet({ growId, onClose }: { growId: string | null; onClose: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const day = usePredictions();
  const predict = usePredict();
  const follow = useSetFollow();
  const key = useRef('');
  useEffect(() => { key.current = `guess:${growId ?? ''}:${Date.now().toString(36)}`; }, [growId]);

  const p = growId ? day.data?.items.find((x) => x.growId === growId) ?? null : null;
  const used = day.data?.used ?? 0;
  const cap = day.data?.cap ?? 3;
  const capped = !!p && !p.myChoice && used >= cap;
  const total = p ? Object.values(p.counts).reduce((a, b) => a + b, 0) : 0;
  const showShares = !!p && (!!p.myChoice || !!p.resolved);
  const pct = (k: string) => (p && total ? `${Math.round(((p.counts[k] ?? 0) / total) * 100)}%` : undefined);

  const pick = (choice: string) => {
    if (!p) return;
    predict.mutate({ id: p.id, choice, key: key.current }, {
      onSuccess: () => useToast.getState().show(t('guess.done', { pick: optionLabel(t, choice) })),
      onError: (e) => useToast.getState().show(failureOf(e).message),
    });
  };

  const answer = p?.resolved
    ? p.resolved.answer === 'yes' ? t('guess.answerYes')
      : p.resolved.answer === 'no' ? t('guess.answerNo')
      : p.resolved.answer === 'none' ? t('guess.answerNone')
      : p.resolved.answer === 'void' ? t('guess.void', { points: p.resolved.points })
      : t('guess.answerDay', { n: p.resolved.answer })
    : null;
  const result = p?.resolved && p.myChoice && p.resolved.answer !== 'void'
    ? p.resolved.correct ? t('guess.right', { points: p.resolved.points }) : t('guess.wrong', { points: p.resolved.points })
    : null;

  return (
    <Sheet visible={!!growId} onClose={onClose} title={t('guess.title')}>
      {day.isPending ? (
        <LoadingState rows={2} />
      ) : !p ? (
        <Txt tone="textMuted">{t('guess.none')}</Txt>
      ) : (
        <View style={styles.body}>
          <Txt variant="small" tone="textMuted">{`${p.growerNickname} · ${getPlant(p.plantId).name[locale]}`}</Txt>
          <Txt variant="h3">{guessQuestion(t, p)}</Txt>
          {!p.following && !p.myChoice ? (
            <>
              <Note icon="people-outline">{t('guess.followFirst', { name: p.growerNickname })}</Note>
              <Button
                label={t('guess.follow', { name: p.growerNickname })}
                full
                loading={follow.isPending}
                onPress={() => follow.mutate({ id: p.growerId, on: true }, {
                  onSuccess: (st) => { if (st === 'requested') useToast.getState().show(t('guess.requested', { name: p.growerNickname })); },
                  onError: (e) => useToast.getState().show(failureOf(e).message),
                })}
              />
            </>
          ) : (
            <>
              <ChoicePills
                options={p.options.map((o) => ({ key: o.key, label: optionLabel(t, o.key), pct: showShares ? pct(o.key) : undefined }))}
                chosen={p.myChoice}
                winner={p.resolved && p.resolved.answer !== 'void' && p.resolved.answer !== 'none' ? p.resolved.answer : null}
                disabled={!!p.myChoice || !!p.resolved || capped || predict.isPending}
                onPick={pick}
              />
              {answer ? <Txt variant="bodyStrong">{answer}</Txt> : null}
              {result ? <Txt variant="smallStrong">{result}</Txt> : null}
              {p.myChoice && !p.resolved ? (
                <Txt variant="small" tone="textMuted">
                  {p.kind === 'harvest' ? t('guess.pickedHarvest', { n: p.myChoice }) : t('guess.picked', { pick: optionLabel(t, p.myChoice), n: p.byDay })}
                </Txt>
              ) : null}
              {capped ? <Note icon="time-outline">{t('guess.cap', { cap })}</Note> : null}
            </>
          )}
          <Txt variant="small" tone="textMuted">{`${t('guess.points')} ${t('guess.used', { used, cap })}.`}</Txt>
          {day.data && day.data.accuracy.made > 0 ? (
            <Txt variant="small" tone="textMuted">{t('guess.accuracy', { right: day.data.accuracy.right, made: day.data.accuracy.made })}</Txt>
          ) : null}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
});
