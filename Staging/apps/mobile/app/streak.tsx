import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { addDays, color as colors, istDayKey, MAX_PAUSE_DAYS, radius, rescueAsk, RESCUE_MIN_STREAK, space, type StreakInfo } from '@nel/shared';
import { failureOf, useBuyFreeze, useGarden, usePause, useResumePause, useSettings, useStreakInfo, useUpdateSettings } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs, useToast } from '../src/state/prefs';
import { shortDay } from '../src/lib/dates';
import { Button, Chip, DetailRows, ErrorState, FlowSection, Icon, ListGroup, LoadingState, Note, Row, Screen, StatTile, SwitchRow, Txt } from '../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../src/ui/Smooth';

const FREEZE: SmoothSpec = { radius: radius.md, fill: colors.surface };

/**
 * S26 Streak and freezes (PRD 2.4, 5.2, 16.4): Freezes held and how they work, buying one for credits, Pause for
 * travel (1 to 3 days from today or tomorrow, once per crop, for the whole garden) with an early end, and the
 * streak rules in plain words.
 */
export default function StreakScreen() {
  const t = useT();
  const info = useStreakInfo();
  const header = <Stack.Screen options={{ title: t('streak.title') }} />;
  if (info.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={4} /></Screen></>;
  if (info.isError || !info.data) {
    return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(info.error)} onRetry={() => info.refetch()} /></Screen></>;
  }
  return <>{header}<Body s={info.data} /></>;
}

function Body({ s }: { s: StreakInfo }) {
  const t = useT();
  return (
    <Screen withTabBar={false} underHeader>
      <View style={styles.stats}>
        <StatTile label={t('streak.current')} value={String(s.streak.current)} tone="tinted" />
        <StatTile label={t('streak.longest')} value={String(s.streak.longest)} />
      </View>
      <Freezes s={s} />
      <Rescue s={s} />
      <Pause s={s} />
      <FlowSection title={t('streak.rules')}>
        <DetailRows
          items={[
            { icon: 'calendar-outline', label: t('streak.rule.label.day'), text: t('streak.rule.day') },
            { icon: 'snow-outline', label: t('streak.rule.label.missed'), text: t('streak.rule.missed') },
            { icon: 'refresh', label: t('streak.rule.label.comeback'), text: t('streak.rule.comeback') },
            { icon: 'leaf-outline', label: t('streak.rule.label.slow'), text: t('streak.rule.slow') },
            { icon: 'sunny-outline', label: t('streak.rule.label.morning'), text: t('streak.rule.morning') },
          ]}
        />
      </FlowSection>
    </Screen>
  );
}

/**
 * Save-the-streak rescue (PRD 7.3): the grower chooses whether followers may gift a Freeze. From 9 pm IST, with a
 * streak of 5 days or more, no Freeze and no snap today, followers see the ask; a gift applies only if still needed.
 */
function Rescue({ s }: { s: StreakInfo }) {
  const t = useT();
  const settings = useSettings();
  const update = useUpdateSettings();
  const garden = useGarden();
  const on = settings.data?.rescueOptIn ?? false;
  const snapped = (garden.data ?? []).some((g) => g.status === 'done_today');
  const asking = rescueAsk({ optedIn: on, streak: s.streak.current, freezes: s.streak.freezes, snappedToday: snapped }, new Date());
  return (
    <FlowSection title={t('rescue.section')}>
      <ListGroup>
        <SwitchRow
          icon="people-outline"
          label={t('rescue.title')}
          body={t('rescue.body', { n: RESCUE_MIN_STREAK })}
          value={on}
          disabled={!settings.data}
          onChange={(v) => update.mutate({ rescueOptIn: v }, { onError: (e) => useToast.getState().show(failureOf(e).message) })}
        />
      </ListGroup>
      {asking ? <Note icon="snow-outline">{t('rescue.tonight')}</Note> : null}
    </FlowSection>
  );
}

function Freezes({ s }: { s: StreakInfo }) {
  const t = useT();
  const locale = usePrefs((p) => p.locale);
  const toast = useToast((p) => p.show);
  const buy = useBuyFreeze();
  const attempt = useRef(0);
  const full = s.streak.freezes >= s.freezeCap;
  const short = s.credits < s.freezePrice;
  return (
    <FlowSection title={t('streak.freezes')}>
      <View style={styles.freezeCard} accessible accessibilityLabel={`${t('streak.freezes')}: ${t('streak.freezes.count', { n: s.streak.freezes, cap: s.freezeCap })}`}>
        <SmoothFill {...FREEZE} />
        <View style={styles.flakes}>
          {Array.from({ length: s.freezeCap }, (_, i) => (
            <View key={i} style={[styles.flake, i < s.streak.freezes && styles.flakeOn]}>
              <Icon name={i < s.streak.freezes ? 'snow' : 'snow-outline'} size={22} tone={i < s.streak.freezes ? 'accentText' : 'textFaint'} />
            </View>
          ))}
        </View>
        <Txt variant="bodyStrong">{t('streak.freezes.count', { n: s.streak.freezes, cap: s.freezeCap })}</Txt>
      </View>
      <Txt tone="textMuted">{t('streak.freezes.body', { every: s.earnEvery })}</Txt>
      {s.frozenDays.length ? <Txt variant="small" tone="textMuted">{t('streak.freezes.used', { dates: s.frozenDays.map((d) => shortDay(d, locale)).join(', ') })}</Txt> : null}
      <Button
        label={t('streak.freezes.buy', { price: s.freezePrice })}
        icon="snow-outline"
        variant="secondary"
        disabled={full || short}
        loading={buy.isPending}
        onPress={() => {
          attempt.current += 1;
          buy.mutate({ key: `freeze:${Date.now()}:${attempt.current}` }, {
            onSuccess: () => toast(t('streak.freezes.bought')),
            onError: (e) => toast(failureOf(e).message),
          });
        }}
      />
      {full ? <Txt variant="small" tone="textMuted">{t('streak.freezes.full')}</Txt> : short ? <Txt variant="small" tone="textMuted">{t('streak.freezes.short', { credits: s.credits, price: s.freezePrice })}</Txt> : null}
      <Txt variant="small" tone="textMuted">{t('streak.freezes.gift', { n: s.giftEveryDays })}</Txt>
    </FlowSection>
  );
}

function Pause({ s }: { s: StreakInfo }) {
  const t = useT();
  const locale = usePrefs((p) => p.locale);
  const toast = useToast((p) => p.show);
  const pause = usePause();
  const resume = useResumePause();
  const [start, setStart] = useState<'today' | 'tomorrow'>('tomorrow');
  const [days, setDays] = useState(2);
  const attempt = useRef(0);
  const today = istDayKey(new Date());
  const from = start === 'today' ? today : addDays(today, 1);
  const to = addDays(from, days - 1);
  const on = s.pause.days;

  return (
    <FlowSection title={t('streak.pause')}>
      <Txt tone="textMuted">{t('streak.pause.body')}</Txt>
      {on.length ? (
        <>
          <Note icon="airplane">{t('streak.pause.on', { dates: on.map((d) => shortDay(d, locale)).join(', ') })}</Note>
          <Button
            label={t('streak.pause.end')}
            variant="secondary"
            loading={resume.isPending}
            onPress={() => {
              attempt.current += 1;
              resume.mutate({ key: `resume:${today}:${attempt.current}` }, {
                onSuccess: () => toast(t('streak.pause.ended')),
                onError: (e) => toast(failureOf(e).message),
              });
            }}
          />
        </>
      ) : s.pause.available === 'used' ? (
        <Note icon="info-outline">{t('streak.pause.used')}</Note>
      ) : s.pause.available === 'no_plants' ? (
        <Note icon="info-outline">{t('streak.pause.none')}</Note>
      ) : (
        <>
          <Txt variant="smallStrong" tone="textMuted">{t('streak.pause.start')}</Txt>
          <Row gap={space.xs} wrap>
            <Chip label={t('streak.pause.today')} selected={start === 'today'} onPress={() => setStart('today')} />
            <Chip label={t('streak.pause.tomorrow')} selected={start === 'tomorrow'} onPress={() => setStart('tomorrow')} />
          </Row>
          <Txt variant="smallStrong" tone="textMuted">{t('streak.pause.length')}</Txt>
          <Row gap={space.xs} wrap>
            {Array.from({ length: MAX_PAUSE_DAYS }, (_, i) => i + 1).map((n) => (
              <Chip key={n} label={n === 1 ? t('streak.pause.day', { n }) : t('streak.pause.daysN', { n })} selected={days === n} onPress={() => setDays(n)} />
            ))}
          </Row>
          <Note icon="airplane">
            {days === 1 ? t('streak.pause.summaryOne', { from: shortDay(from, locale) }) : t('streak.pause.summary', { from: shortDay(from, locale), to: shortDay(to, locale) })}
          </Note>
          <Button
            label={t('streak.pause.save')}
            icon="airplane"
            loading={pause.isPending}
            onPress={() => {
              attempt.current += 1;
              pause.mutate({ days, start, key: `pause:${today}:${attempt.current}` }, {
                onSuccess: () => toast(t('streak.pause.saved')),
                onError: (e) => toast(failureOf(e).message),
              });
            }}
          />
          <Txt variant="small" tone="textMuted">{t('streak.pause.limit')}</Txt>
        </>
      )}
    </FlowSection>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  freezeCard: { ...smoothBox(FREEZE), flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  flakes: { flexDirection: 'row', gap: space.xs },
  flake: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  flakeOn: { backgroundColor: colors.accentSoft },
});
