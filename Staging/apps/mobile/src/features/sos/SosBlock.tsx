import { StyleSheet, View, Pressable } from 'react-native';
import { color as colors, istDayKey, radius, space, formatIstClock, type GrowDetail, type MessageKey, type SosTipSent } from '@nel/shared';
import { failureOf, useCloseSos, useMarkTipHelped, useSos } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { Banner, FlowSection, Icon, Pill, Txt } from '../../ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../ui/Smooth';

const TIP: SmoothSpec = { radius: radius.md, fill: colors.surface, stroke: colors.border, strokeWidth: StyleSheet.hairlineWidth };

/**
 * The SOS on a plant's page (PRD 7.4). Open: the tips that came in, each with "It helped" (the helper earns XP and
 * credits once), and Close. Not open: a calm suggestion when the app noticed mold, a vitality drop or two missed
 * days; the grower still decides. Nothing shows otherwise.
 */
export function SosBlock({ g, onAsk }: { g: GrowDetail; onAsk: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const sos = useSos(g.id);
  const close = useCloseSos();
  const helped = useMarkTipHelped();
  const data = sos.data;
  if (!data) return null;

  if (!data.open) {
    if (!data.suggestion || !data.canAsk.ok) return null;
    return (
      <Banner
        tone="accent"
        icon="medkit-outline"
        title={t(`sos.suggest.${data.suggestion}` as MessageKey)}
        body={t('sos.suggestBody')}
        actionLabel={t('sos.ask')}
        onPress={onAsk}
      />
    );
  }

  const o = data.open;
  const until = new Date(o.closesAt);
  const when = istDayKey(until) === istDayKey(new Date()) ? formatIstClock(until) : `${shortDay(istDayKey(until), locale)}, ${formatIstClock(until)}`;
  const mark = (tip: SosTipSent) => helped.mutate({ growId: g.id, tipId: tip.id }, { onError: (e) => useToast.getState().show(failureOf(e).message) });

  return (
    <FlowSection
      title={t('sos.openTitle')}
      action={<Pill label={o.symptom ? t(`doctor.sym.${o.symptom}` as MessageKey) : t('sos.notSure')} tone="warning" icon="medkit-outline" />}
    >
      <Txt variant="small" tone="textMuted">{t('sos.openBody', { time: when })}</Txt>
      {o.tips.length === 0 ? (
        <Txt tone="textMuted">{t('sos.tipsNone')}</Txt>
      ) : (
        <View style={styles.tips}>
          {o.tips.map((tip) => (
            <View key={tip.id} style={styles.tip} accessible={false}>
              <SmoothFill {...TIP} />
              <View style={styles.flex}>
                <Txt variant="bodyStrong">{t(`sos.tip.${tip.tip}` as MessageKey)}</Txt>
                <View style={styles.from}>
                  <Txt variant="small" tone="textMuted">{tip.from}</Txt>
                  {tip.expert ? <Pill label={t('sos.expert')} tone="accent" icon="shield-checkmark" /> : null}
                </View>
              </View>
              {tip.helped ? (
                <View style={styles.done} accessible accessibilityLabel={t('sos.helped')}>
                  <Icon name="checkmark" size={16} tone="accentText" />
                  <Txt variant="smallStrong" tone="accentText">{t('sos.helped')}</Txt>
                </View>
              ) : (
                <Pressable
                  onPress={() => mark(tip)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('sos.markHelped')}: ${t(`sos.tip.${tip.tip}` as MessageKey)}`}
                  style={({ pressed }) => [styles.helpBtn, pressed && styles.pressed]}
                >
                  <Txt variant="smallStrong">{t('sos.markHelped')}</Txt>
                </Pressable>
              )}
            </View>
          ))}
        </View>
      )}
      <Pressable
        onPress={() => close.mutate(g.id, { onSuccess: () => useToast.getState().show(t('sos.closed')), onError: (e) => useToast.getState().show(failureOf(e).message) })}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('sos.close')}
        style={styles.closeBtn}
      >
        <Txt variant="smallStrong" tone="textMuted">{t('sos.close')}</Txt>
      </Pressable>
    </FlowSection>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  tips: { gap: space.xs },
  tip: { ...smoothBox(TIP), flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md },
  from: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' },
  done: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  helpBtn: { minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  closeBtn: { alignSelf: 'flex-start', paddingVertical: space.xs },
});
