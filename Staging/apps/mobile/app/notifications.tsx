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
  Banner, ChoiceGroup, ChoiceRow, ErrorState, GroupLabel, GroupRow, ListGroup, LoadingState, Note, Screen, Sheet, SwitchRow, Txt, type IconName,
} from '../src/ui';

const CATEGORY_ICON: Record<NotifyCategory, IconName> = {
  care: 'water-outline', harvest: 'grass', sos: 'flame-outline', social: 'people-outline', polls: 'checklist-outline',
};
const quietKey = (q: QuietHours) => `${q.start}-${q.end}`;

/**
 * Notification settings (PRD 9; Part 27; made calm 30 Dec 2026): one list, each row with its value. The digest
 * time, the care reminder and quiet hours open a short sheet of choices; times inside quiet hours are left out
 * of it rather than shown greyed. Then what the digest includes, instant alerts, and the battery guide. Every
 * change saves on tap; a refused one puts the old value back and says why.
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

type Picker = 'digest' | 'care' | 'quiet' | 'late' | null;

function Body({ s, grower, notifOff }: { s: Settings; grower: boolean; notifOff: boolean }) {
  const t = useT();
  const lite = usePrefs((st) => st.lite);
  const update = useUpdateSettings();
  const [open, setOpen] = useState<Picker>(null);
  const save = (patch: Partial<Settings>) => {
    selectFeedback(lite);
    update.mutate(patch, {
      onError: (err) => {
        const f = failureOf(err);
        useToast.getState().show(f.code === 'digest_time' || f.code === 'reminder_time' ? t('nt.digestQuiet') : f.kind === 'suspended' ? f.message : t('nt.failed'), 'problem');
      },
      onSuccess: () => {
        if (patch.digestTime || patch.reminderTime) useToast.getState().show(t('nt.fromTomorrow'));
      },
    });
  };
  const pick = (patch: Partial<Settings>) => { setOpen(null); save(patch); };
  const next = nextDigest(new Date(), s.digestTime, s.timesChangedOn ?? null);
  const nextText = t(next.today ? 'in.nextToday' : 'in.nextTomorrow', { time: formatClock(next.time) });
  const quietText = `${formatClock(s.quietHours.start)} – ${formatClock(s.quietHours.end)}`;
  const careSub = inMorningWindow(s.reminderTime) ? `${t('rem.double')} · ${t('nt.offline')}` : t('nt.offline');
  const cats = (['care', 'harvest', 'sos', 'social', 'polls'] as const).filter((c) => grower || c !== 'care');
  const digestTimes = DIGEST_TIMES.filter((x) => digestTimeOk(x, s.quietHours));
  const careTimes = REMINDER_TIMES.filter((x) => !inQuietHours(x, s.quietHours));
  const hidden = digestTimes.length < DIGEST_TIMES.length;
  return (
    <>
      <Txt variant="small" tone="textMuted">{t('nt.lead')}</Txt>
      {notifOff ? <Banner icon="notifications-off" title={t('in.off.title')} body={t('in.off.body')} /> : null}

      <ListGroup>
        <GroupRow
          icon="bell-outline"
          label={t('nt.digest')}
          value={formatClock(s.digestTime)}
          sub={t(next.today ? 'nt.nextToday' : 'nt.nextTomorrow')}
          accessibilityLabel={`${t('nt.digest')}, ${formatClock(s.digestTime)}. ${t('in.next')} · ${nextText}`}
          onPress={() => setOpen('digest')}
          testID="nt-digest"
        />
        {grower ? (
          <GroupRow
            icon="water-outline"
            label={t('nt.care')}
            value={formatClock(s.reminderTime)}
            sub={careSub}
            accessibilityLabel={`${t('nt.care')}, ${formatClock(s.reminderTime)}. ${careSub}`}
            onPress={() => setOpen('care')}
            testID="nt-care"
          />
        ) : null}
        {grower ? <SwitchRow icon="sunny-outline" label={t('nt.evening')} body={t('nt.eveningBody')} value={s.eveningCare} onChange={(v) => save({ eveningCare: v })} /> : null}
        <GroupRow icon="moon-outline" label={t('nt.quiet')} value={quietText} accessibilityLabel={`${t('nt.quiet')}, ${quietText}. ${t('nt.quietSub')}`} onPress={() => setOpen('quiet')} testID="nt-quiet" />
      </ListGroup>

      <GroupLabel text={t('nt.include')} />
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
        <SwitchRow
          icon="flash-outline"
          label={t('nt.instant')}
          body={t('nt.instantBody')}
          value={s.instantAlerts && s.notify.sos}
          disabled={!s.notify.sos}
          onChange={(v) => save({ instantAlerts: v })}
        />
      </ListGroup>

      <ListGroup>
        <GroupRow icon="battery-outline" label={t('nt.late')} sub={t('nt.lateBody')} onPress={() => setOpen('late')} />
      </ListGroup>

      <Sheet visible={open === 'digest'} onClose={() => setOpen(null)} title={t('nt.digest')}>
        <Txt variant="small" tone="textMuted">{t('nt.digestBody', { time: formatClock(s.digestTime) })}</Txt>
        <ChoiceGroup>
          {digestTimes.map((x) => (
            <ChoiceRow key={x} label={formatClock(x)} selected={s.digestTime === x} onPress={() => (s.digestTime === x ? setOpen(null) : pick({ digestTime: x }))} />
          ))}
        </ChoiceGroup>
        {hidden ? <Note icon="moon-outline">{t('nt.quietHidden')}</Note> : null}
      </Sheet>

      <Sheet visible={open === 'care'} onClose={() => setOpen(null)} title={t('nt.care')}>
        <Txt variant="small" tone="textMuted">{t('nt.careBody', { time: formatClock(s.reminderTime) })}</Txt>
        <ChoiceGroup>
          {careTimes.map((x) => (
            <ChoiceRow
              key={x}
              label={formatClock(x)}
              sub={inMorningWindow(x) ? t('rem.double') : undefined}
              selected={s.reminderTime === x}
              onPress={() => (s.reminderTime === x ? setOpen(null) : pick({ reminderTime: x }))}
            />
          ))}
        </ChoiceGroup>
        {careTimes.length < REMINDER_TIMES.length ? <Note icon="moon-outline">{t('nt.quietHidden')}</Note> : null}
      </Sheet>

      <Sheet visible={open === 'quiet'} onClose={() => setOpen(null)} title={t('nt.quiet')}>
        <Txt variant="small" tone="textMuted">{t('nt.quietBody', { start: formatClock(s.quietHours.start), end: formatClock(s.quietHours.end) })}</Txt>
        <ChoiceGroup>
          {QUIET_CHOICES.map((q) => (
            <ChoiceRow
              key={quietKey(q)}
              label={`${formatClock(q.start)} – ${formatClock(q.end)}`}
              selected={quietKey(q) === quietKey(s.quietHours)}
              onPress={() => (quietKey(q) === quietKey(s.quietHours) ? setOpen(null) : pick(timesForQuiet(q, s)))}
            />
          ))}
        </ChoiceGroup>
      </Sheet>

      <Sheet visible={open === 'late'} onClose={() => setOpen(null)} title={t('nt.late.title')}>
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
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  num: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
});
