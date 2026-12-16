import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Pop } from './Motion';
import { Icon } from './Icon';
import { Pill } from './Pill';
import { Button } from './Button';
import { Card } from './Card';
import { useT } from '../lib/i18n';
import { tapFeedback } from '../lib/haptics';

const FILL = { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 };

/**
 * A plant or field photo with an optional frosted card over its bottom edge.
 * Lite mode shows a calm tile instead of the image.
 */
export function PlantPhoto({ source, height = 200, label, rounded = true, children }: { source?: ImageSourcePropType; height?: number; label: string; rounded?: boolean; children?: ReactNode }) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={[styles.photo, { height, borderRadius: rounded ? radius.lg : 0 }]} accessibilityLabel={label} accessible accessibilityRole="image">
      {source && !lite ? (
        <Image source={source} style={FILL} resizeMode="cover" />
      ) : (
        <View style={[FILL, styles.center]}><Icon name="leaf" size={40} tone="accentText" /></View>
      )}
      {children ? <View style={styles.overlay}>{children}</View> : null}
    </View>
  );
}

/** Labelled, dismissible partner suggestion (PRD 22.7). Never shown on the camera or check-in screens. */
export function PartnerCard({ partner, text, onBuy, onNotInterested, onHide, label }: { partner: string; text: string; onBuy: () => void; onNotInterested: () => void; onHide: () => void; label?: string }) {
  const t = useT();
  const online = usePrefs((s) => s.scenario) !== 'offline';
  return (
    <Card tone="dashed">
      <View style={styles.partnerHead}>
        <Pill label={label ?? t('partner.label')} tone="dark" />
        <Txt variant="small" tone="textMuted" style={styles.flex}>{t('partner.suggested', { partner })}</Txt>
      </View>
      <Txt variant="bodyStrong">{text}</Txt>
      <Button label={t('partner.where')} variant="secondary" icon="arrow-outward" onPress={onBuy} disabled={!online} />
      <View style={styles.partnerRow}>
        <TextAction label={t('partner.notInterested')} onPress={onNotInterested} />
        <View style={styles.partnerDot} />
        <TextAction label={t('partner.hide')} onPress={onHide} />
      </View>
      <Txt variant="caption" tone="textMuted">{t('partner.privacy')}</Txt>
    </Card>
  );
}

/** A quiet text action with a full-height touch target, flush with the text around it (no button padding). */
function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={{ top: 4, bottom: 4 }} style={({ pressed }) => [styles.textAction, { opacity: pressed ? 0.6 : 1 }]}>
      <Txt variant="smallStrong" tone="textMuted">{label}</Txt>
    </Pressable>
  );
}

/**
 * Selectable plant tile for pickers (S05, S20): photo, name, catchy line and days. Selected tiles get a black
 * outline and a green check; locked tiles are dimmed with a lock and open their unlock details instead.
 */
export function PlantPickTile({ source, name, line, meta, selected, locked, disabled, onPress, width, a11yState }: {
  source: ImageSourcePropType; name: string; line: string; meta: string; selected: boolean; locked?: boolean; disabled?: boolean;
  onPress: () => void; width: number; a11yState?: string;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <Pressable
      onPress={() => { tapFeedback('light', lite); onPress(); }}
      accessibilityRole={locked ? 'button' : 'checkbox'}
      accessibilityState={locked ? { disabled: !!disabled } : { checked: selected, disabled: !!disabled }}
      aria-checked={locked ? undefined : selected}
      accessibilityLabel={[name, line, meta, a11yState].filter(Boolean).join('. ')}
      style={({ pressed }) => [
        styles.pick,
        { width, borderColor: selected ? colors.text : colors.border, borderWidth: selected ? 2 : 1, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed && !disabled ? 0.97 : 1 }] },
      ]}
    >
      <View style={styles.pickPhoto}>
        {lite ? <View style={[FILL, styles.center]}><Icon name="leaf" size={28} tone="accentText" /></View> : <Image source={source} style={FILL} resizeMode="cover" />}
        {locked ? <View style={[FILL, styles.pickDim]} /> : null}
        {locked ? (
          <View style={[styles.pickMark, styles.pickLock]}><Icon name="lock-closed" size={14} tone="textOnPrimary" /></View>
        ) : selected ? (
          <Pop style={[styles.pickMark, styles.pickOn]}><Icon name="checkmark" size={16} tone="textOnAccent" /></Pop>
        ) : null}
      </View>
      <View style={styles.pickBody}>
        <Txt variant="bodyStrong" numberOfLines={2}>{name}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={3}>{line}</Txt>
        <Txt variant="caption" tone={locked ? 'textMuted' : 'accentText'} numberOfLines={2}>{meta}</Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pick: { backgroundColor: colors.surface, borderRadius: radius.md, borderCurve: 'continuous', overflow: 'hidden' },
  pickPhoto: { height: 112, backgroundColor: colors.accentSoft, overflow: 'hidden' },
  pickDim: { backgroundColor: colors.overlay },
  pickMark: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pickOn: { backgroundColor: colors.accent },
  pickLock: { backgroundColor: colors.scrim },
  pickBody: { padding: 12, gap: 4 },
  photo: { backgroundColor: colors.accentSoft, overflow: 'hidden', justifyContent: 'flex-end' },
  center: { alignItems: 'center', justifyContent: 'center' },
  overlay: { margin: space.sm, backgroundColor: colors.frost, borderRadius: radius.md, padding: space.sm, gap: 4 },
  partnerHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  partnerRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  partnerDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.textFaint },
  textAction: { minHeight: 44, justifyContent: 'center' },
  flex: { flex: 1 },
});
