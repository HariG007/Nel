import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { counted, istDayKey, space, weekAround, type CareTask, type GrowDetail, type MessageKey } from '@nel/shared';
import { failureOf, useMarkCare, useSnapTargets } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { dateNum, shortDay, weekdayShort } from '../../lib/dates';
import { Button, CheckRow, SentRow, TodayCard, Txt, type IconName, type WeekCell } from '../../ui';
import { DAY_STATE, DOT_KEY } from '../days/DayTimeline';

const CARE_ICON: Record<CareTask, IconName> = {
  mist: 'water-outline', cover: 'lock-closed-outline', uncover: 'lock-open-outline', light: 'sunny-outline', rinse: 'water',
  water_change: 'refresh', water: 'water-outline', pinch: 'content-cut', harvest_check: 'scissors-outline',
};

/**
 * Today's card on your plant page: the week around today (how each day went), today's care steps, and the one
 * action that fits now: snap (or snap optionally on a slow crop's off day), or, once today's snap counted, who it
 * went to with a way to send it (S61). Paused plants show the week and care only.
 */
export function TodayPanel({ g }: { g: GrowDetail }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const markCare = useMarkCare(g.id);
  const today = istDayKey(new Date());
  const due = g.status === 'snap_today' || g.status === 'at_risk';
  const snappedToday = g.status === 'done_today' || g.days.some((d) => d.date === today && counted(d.outcome));

  const week: WeekCell[] = weekAround(g.days, today).map((d) => {
    const base = DAY_STATE[d.outcome];
    const state = d.isToday ? (counted(d.outcome) ? 'todayDone' : base === 'today' || base === 'upcoming' ? 'today' : base) : base;
    return {
      key: d.date,
      num: dateNum(d.date),
      weekday: weekdayShort(d.date, locale),
      state,
      a11y: `${d.isToday ? `${t('in.today')}, ` : ''}${t('common.day', { n: d.day })}, ${shortDay(d.date, locale)}: ${t(`hub.dot.${DOT_KEY[d.outcome]}` as MessageKey)}`,
    };
  });

  const toggle = (task: CareTask, done: boolean) => {
    markCare.mutate({ task, done }, { onError: (e) => toast(failureOf(e).message, 'problem') });
  };
  const snap = () => router.push({ pathname: '/camera', params: { growId: g.id } });

  return (
    <TodayCard
      title={t('hub.care.title')}
      date={t('hub.todayDate', { date: shortDay(today, locale) })}
      week={week}
      testID="today-card"
      footer={
        due ? (
          <Button
            label={g.optionalToday ? t('hub.snapOptional') : t('hub.snapDay', { n: g.day })}
            icon="camera"
            size="lg"
            variant={g.optionalToday ? 'secondary' : 'primary'}
            full
            onPress={snap}
          />
        ) : snappedToday ? (
          <SentTo growId={g.id} day={g.day} />
        ) : undefined
      }
    >
      {g.careToday.map((c, i) => (
        <CheckRow
          key={c.task}
          first={i === 0}
          icon={CARE_ICON[c.task]}
          label={t(`care.${c.task}` as MessageKey)}
          sub={c.times > 1 ? t('hub.care.times', { n: c.times }) : undefined}
          done={c.done}
          onPress={() => toggle(c.task, !c.done)}
        />
      ))}
      {g.careToday.length ? <Txt variant="small" tone="textMuted" style={styles.note}>{t('hub.care.note')}</Txt> : null}
    </TodayCard>
  );
}

/**
 * Who today's snap went to (PRD 7.14). Not sent yet: the send flow is one tap away as the card's main action. Sent:
 * their faces and names, and Send more. Nothing shows while it loads or if today's snap cannot be sent.
 */
function SentTo({ growId, day }: { growId: string; day: number }) {
  const t = useT();
  const targets = useSnapTargets(growId, null);
  const open = () => router.push({ pathname: '/send/[growId]', params: { growId } });
  const people = targets.data?.people ?? [];
  if (!targets.data) return null;
  const sent = people.filter((p) => p.sent).map((p) => p.nickname);
  if (!sent.length) {
    if (!people.length) return null;
    return <Button label={t('hub.send')} icon="send-outline" size="lg" full onPress={open} />;
  }
  const names = sent.length <= 2 ? sent.join(t('hub.and')) : t('hub.sentMany', { names: sent.slice(0, 2).join(', '), n: sent.length - 2 });
  return (
    <SentRow
      names={sent}
      title={t('hub.sentTo', { names })}
      sub={t('hub.sentSub', { n: day })}
      action={t('hub.sendMore')}
      onPress={open}
      testID="sent-row"
    />
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: space.xs, paddingTop: 6 },
});
