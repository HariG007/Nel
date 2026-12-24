import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { checkReminderTime, DEFAULT_QUIET, formatClock, inMorningWindow, inQuietHours, space, type QuietHours } from '@nel/shared';
import { useSession, type ReminderPlan } from '../../src/state/session';
import { useT } from '../../src/lib/i18n';
import { afterReminders, backTo, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { Button, Chip, FlowScreen, FlowSection, ListGroup, Note, SunArc, SwitchRow, Txt } from '../../src/ui';

const TIMES = ['06:30', '07:00', '07:30', '08:00', '09:00', '12:30', '18:00', '20:00'] as const;
const QUIETS: QuietHours[] = [DEFAULT_QUIET, { start: '21:00', end: '07:00' }, { start: '23:00', end: '06:00' }];
const quietKey = (q: QuietHours) => `${q.start}-${q.end}`;

/**
 * S07: one daily reminder and quiet hours (PRD 9.1). Times inside quiet hours cannot be picked. Watchers only
 * set their digest. The phone's notification prompt comes after the first snap, not here (PRD 9.3).
 */
export default function RemindersScreen() {
  const t = useT();
  const draft = useSession((s) => s.draft);
  const setDraft = useSession((s) => s.setDraft);
  const grower = !!draft.picks?.length;
  const notifOn = !!draft.consents?.notifications;
  const saved = draft.reminders;
  const [time, setTime] = useState(saved?.time ?? '07:30');
  const [quiet, setQuiet] = useState<QuietHours>(saved?.quiet ?? DEFAULT_QUIET);
  const [care, setCare] = useState(saved?.care ?? true);
  const [digest, setDigest] = useState(saved?.digest ?? true);
  const [evening, setEvening] = useState(saved?.evening ?? false);
  const blocked = !checkReminderTime(time, quiet).ok;

  const pickQuiet = (q: QuietHours) => {
    setQuiet(q);
    // Move the reminder out of the new quiet hours instead of leaving an impossible choice.
    if (inQuietHours(time, q)) setTime(TIMES.find((x) => !inQuietHours(x, q) && inMorningWindow(x)) ?? '08:00');
  };

  return (
    <FlowScreen
      fog
      step={{ n: STEP_NUMBER.reminders, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.reminders, total: TOTAL_STEPS }) }}
      onBack={() => backTo('/onboarding/plants')}
      backLabel={t('onb.back')}
      title={t('rem.title')}
      body={grower ? t('rem.body') : t('rem.bodyWatcher')}
      top={grower ? <SunArc time={time} label={formatClock(time)} /> : undefined}
      footer={
        <Button
          label={t('rem.finish')}
          size="lg"
          full
          disabled={blocked}
          onPress={() => {
            const plan: ReminderPlan = { time, quiet, care: grower && care, digest, evening: grower && evening };
            setDraft({ reminders: plan });
            afterReminders();
          }}
        />
      }
    >
      {!notifOn ? <Note icon="bell-outline">{t('rem.notifOff')}</Note> : null}

      <FlowSection title={t('rem.time')}>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {TIMES.map((x) => {
            const quietNow = inQuietHours(x, quiet);
            return (
              <Chip
                key={x}
                label={grower && inMorningWindow(x) ? `${formatClock(x)} · ${t('rem.double')}` : formatClock(x)}
                selected={time === x}
                disabled={quietNow}
                onPress={() => setTime(x)}
              />
            );
          })}
        </View>
        {blocked ? <Txt variant="small" tone="danger">{t('rem.inQuiet')}</Txt> : null}
      </FlowSection>

      <FlowSection title={t('rem.quiet')}>
        <Txt variant="small" tone="textMuted">{t('rem.quietBody')}</Txt>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {QUIETS.map((q) => (
            <Chip key={quietKey(q)} label={`${formatClock(q.start)} – ${formatClock(q.end)}`} selected={quietKey(q) === quietKey(quiet)} onPress={() => pickQuiet(q)} />
          ))}
        </View>
      </FlowSection>

      <View style={styles.list}>
        <ListGroup>
          {grower ? <SwitchRow icon="water-outline" label={t('rem.care')} body={t('rem.careBody')} value={care} onChange={setCare} /> : null}
          <SwitchRow icon="people-outline" label={t('rem.digest')} body={t('rem.digestBody')} value={digest} onChange={setDigest} />
          {grower ? <SwitchRow icon="sunny-outline" label={t('rem.evening')} body={t('rem.eveningBody')} value={evening} onChange={setEvening} /> : null}
        </ListGroup>
      </View>

      {notifOn ? <Txt variant="small" tone="textMuted">{t('rem.askLater')}</Txt> : null}
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  list: { gap: space.sm },
});
