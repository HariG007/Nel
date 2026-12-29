import { StyleSheet, View } from 'react-native';
import { color as colors, istDayKey, radius, space, type RepairState } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { usePrefs } from '../../state/prefs';
import { clockText, shortDay } from '../../lib/dates';
import { Button, Icon, Note, Txt } from '../../ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../ui/Smooth';
import { useRepairFlow } from './repair';

/** Hour and minute of an instant in IST. */
function istHourMinute(d: Date): [number, number] {
  const ist = new Date(d.getTime() + 330 * 60_000);
  return [ist.getUTCHours(), ist.getUTCMinutes()];
}

const CARD: SmoothSpec = { radius: radius.lg, fill: colors.surface, stroke: colors.border, strokeWidth: StyleSheet.hairlineWidth };

/**
 * Repair a broken streak (founder, 29 Dec 2026): how long it was, the two videos (verified ones filled in) and until
 * when, and one button for the next video. A repair used this week says when the next one is possible. Nothing shows
 * when there is nothing to repair.
 */
export function RepairCard({ repair, testID = 'repair-card' }: { repair: RepairState; testID?: string }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const flow = useRepairFlow(repair);
  if (repair.status === 'weekly' && repair.nextOn && repair.lost > 0) {
    return <Note icon="info-outline">{t('repair.weekly', { n: repair.lost, date: shortDay(repair.nextOn, locale) })}</Note>;
  }
  if (repair.status !== 'available' || !repair.until) return null;
  // The deadline in IST: its day and time (the window ends at an IST midnight, shown as 11:59 pm the day before).
  const end = new Date(new Date(repair.until).getTime() - 60_000);
  const when = Number.isFinite(end.getTime()) ? `${shortDay(istDayKey(end), locale)}, ${clockText(...istHourMinute(end))}` : '';
  const watched = Math.min(repair.watched, repair.needed);
  const nextVideo = Math.min(repair.needed, watched + 1);
  const label = flow.busy === 'finishing' ? t('repair.finishing') : watched >= repair.needed ? t('repair.finish') : t('repair.watch', { i: nextVideo, n: repair.needed });
  return (
    <View style={styles.card} testID={testID}>
      <SmoothFill {...CARD} />
      <View style={styles.head}>
        <View style={styles.icon}><Icon name="play-circle-outline" size={22} tone="accentText" /></View>
        <View style={styles.flex}>
          <Txt variant="bodyStrong">{t('repair.title', { n: repair.lost })}</Txt>
          <Txt variant="small" tone="textMuted">{t('repair.body', { n: repair.needed, when })}</Txt>
        </View>
      </View>
      <View
        style={styles.dots}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t('repair.progress', { done: watched, n: repair.needed })}
        accessibilityValue={{ min: 0, max: repair.needed, now: watched }}
        testID={`${testID}-progress-${watched}`}
      >
        {Array.from({ length: repair.needed }, (_, i) => <View key={i} style={[styles.dot, i < watched && styles.dotOn]} />)}
      </View>
      <Button label={label} icon="play" full loading={flow.busy !== null} onPress={flow.run} />
      <Txt variant="caption" tone="textMuted" align="center">{t('repair.note')}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { ...smoothBox(CARD), padding: space.md, gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  flex: { flex: 1, minWidth: 0 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotOn: { backgroundColor: colors.accent },
});
