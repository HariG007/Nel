import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  color as colors, DIGEST_TIMES, digestTimeOk, formatClock, inMorningWindow, inQuietHours, nextDigest, QUIET_CHOICES, REMINDER_TIMES, space, timesForQuiet,
  type MessageKey, type NotifyCategory, type QuietHours, type Settings,
} from '@nel/shared';
import { failureOf, useConsents, useMe, useSettings, useUpdateSettings } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { selectFeedback } from '../src/lib/haptics';
import {
  Banner, Chip, ErrorState, GroupRow, ListGroup, LoadingState, Screen, Section, Sheet, SwitchRow, Txt, type IconName,
} from '../src/ui';

const CATEGORY_ICON: Record<NotifyCategory, IconName> = {
  care: 'water-outline', harvest: 'grass', sos: 'flame-outline', social: 'people-outline', polls: 'checklist-outline',
};
const quietKey = (q: QuietHours) => `${q.start}-${q.end}`;

/**
 * Notification settings (PRD 9; Part 27): one calm digest a day at a time you pick outside quiet hours, the care
 * reminder for growers (set on the phone, works offline), what the digest may include, instant alerts for requests
 * for help (at most 2 a week), quiet hours, and how to stop battery savers holding notifications back. Every change
 * saves on tap; a refused one puts the old value back and says why.
 */
export default function NotificationsScreen() {
  const t = useT();
  const settings = useSettings();
  const consents = useConsents();
  const me = useMe();
  const s = settings.data;
  return (
    <>
      <Stack.Screen options={{ title: t('nt.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => { settings.refetch(); consents.refetch(); }} refreshing={settings.isRefetching}>
        {settings.isPending ? (
          <LoadingState rows={5} />
        ) : settings.isError && !s ? (
          <ErrorState failure={failureOf(settings.error)} onRetry={() => settings.refetch()} />
        ) : s ? (
          <Body s={s} grower={me.data?.role === 'grower'} notifOff={consents.data ? !consents.data.notifications : false} />
        ) : null}
      </Screen>
    </>
  );
}

function Body({ s, grower, notifOff }: { s: Settings; grower: boolean; notifOff: boolean }) {
  const t = useT();
  const lite = usePrefs((st) => st.lite);
  const update = useUpdateSettings();
  const [guide, setGuide] = useState(false);
  const save = (patch: Partial<Settings>) => {
    selectFeedback(lite);
    update.mutate(patch, {
      onError: (err) => {
        const f = failureOf(err);
        useToast.getState().show(f.code === 'digest_time' || f.code === 'reminder_time' ? t('nt.digestQuiet') : f.kind === 'suspended' ? f.message : t('nt.failed'));
      },
      onSuccess: () => {
        if (patch.digestTime || patch.reminderTime) useToast.getState().show(t('nt.fromTomorrow'));
      },
    });
  };
  const next = nextDigest(new Date(), s.digestTime, s.timesChangedOn ?? null);
  const nextText = t(next.today ? 'in.nextToday' : 'in.nextTomorrow', { time: formatClock(next.time) });
  const cats = (['care', 'harvest', 'sos', 'social', 'polls'] as const).filter((c) => grower || c !== 'care');
  return (
    <>
      <Txt tone="textMuted">{t('nt.lead')}</Txt>
      {notifOff ? <Banner icon="notifications-off" title={t('in.off.title')} body={t('in.off.body')} /> : null}

      <Section title={t('nt.digest')}>
        <View style={styles.card}>
          <Txt variant="small" tone="textMuted">{t('nt.digestBody', { time: formatClock(s.digestTime) })}</Txt>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {DIGEST_TIMES.map((x) => {
              const blocked = !digestTimeOk(x, s.quietHours);
              return (
                <Chip
                  key={x}
                  label={formatClock(x)}
                  selected={s.digestTime === x}
                  disabled={blocked}
                  accessibilityLabel={blocked ? `${formatClock(x)}, ${t('nt.quietBlocked')}` : formatClock(x)}
                  onPress={() => { if (s.digestTime !== x) save({ digestTime: x }); }}
                />
              );
            })}
          </View>
          <View style={styles.nextRow} accessibilityLiveRegion="polite">
            <Txt variant="smallStrong" tone="accentText">{t('in.next')}</Txt>
            <Txt variant="small" tone="textFaint">{'·'}</Txt>
            <Txt variant="small" tone="textMuted" style={styles.flex} numberOfLines={1}>{nextText}</Txt>
          </View>
        </View>
      </Section>

      {grower ? (
        <Section title={t('nt.care')}>
          <View style={styles.card}>
            <Txt variant="small" tone="textMuted">{t('nt.careBody', { time: formatClock(s.reminderTime) })}</Txt>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {REMINDER_TIMES.map((x) => {
                const blocked = inQuietHours(x, s.quietHours);
                return (
                  <Chip
                    key={x}
                    label={inMorningWindow(x) ? `${formatClock(x)} · ${t('rem.double')}` : formatClock(x)}
                    selected={s.reminderTime === x}
                    disabled={blocked}
                    accessibilityLabel={blocked ? `${formatClock(x)}, ${t('nt.quietBlocked')}` : undefined}
                    onPress={() => { if (s.reminderTime !== x) save({ reminderTime: x }); }}
                  />
                );
              })}
            </View>
          </View>
          <ListGroup>
            <SwitchRow icon="sunny-outline" label={t('nt.evening')} body={t('nt.eveningBody')} value={s.eveningCare} onChange={(v) => save({ eveningCare: v })} />
          </ListGroup>
        </Section>
      ) : null}

      <Section title={t('nt.include')}>
        <ListGroup>
          {cats.map((c) => (
            <SwitchRow
              key={c}
              icon={CATEGORY_ICON[c]}
              label={t(`nt.cat.${c}` as MessageKey)}
              body={t(`nt.cat.${c}Body` as MessageKey)}
              value={s.notify[c]}
              onChange={(v) => save({ notify: { ...s.notify, [c]: v }, ...(c === 'sos' && !v && s.instantAlerts ? { instantAlerts: false } : {}) })}
            />
          ))}
        </ListGroup>
        <ListGroup>
          <SwitchRow
            icon="flash-outline"
            label={t('nt.instant')}
            body={t('nt.instantBody')}
            value={s.instantAlerts && s.notify.sos}
            disabled={!s.notify.sos}
            onChange={(v) => save({ instantAlerts: v })}
          />
        </ListGroup>
      </Section>

      <Section title={t('nt.quiet')}>
        <View style={styles.card}>
          <Txt variant="small" tone="textMuted">{t('nt.quietBody', { start: formatClock(s.quietHours.start), end: formatClock(s.quietHours.end) })}</Txt>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {QUIET_CHOICES.map((q) => (
              <Chip
                key={quietKey(q)}
                icon="moon-outline"
                label={`${formatClock(q.start)} – ${formatClock(q.end)}`}
                selected={quietKey(q) === quietKey(s.quietHours)}
                onPress={() => { if (quietKey(q) !== quietKey(s.quietHours)) save(timesForQuiet(q, s)); }}
              />
            ))}
          </View>
        </View>
      </Section>

      <ListGroup>
        <GroupRow icon="battery-outline" label={t('nt.late')} sub={t('nt.lateBody')} onPress={() => setGuide(true)} />
      </ListGroup>

      <Sheet visible={guide} onClose={() => setGuide(false)} title={t('nt.late.title')}>
        {(['nt.late.1', 'nt.late.2', 'nt.late.3', 'nt.late.4'] as const).map((k, i) => (
          <View key={k} style={styles.step}>
            <View style={styles.num}><Txt variant="smallStrong" tone="accentText">{i + 1}</Txt></View>
            <Txt style={styles.flex}>{t(k)}</Txt>
          </View>
        ))}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { backgroundColor: colors.surface, borderRadius: 18, borderCurve: 'continuous', padding: 14, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  num: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
});
