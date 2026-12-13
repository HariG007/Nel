import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Icon } from './Icon';
import { Pill } from './Pill';
import { Button } from './Button';
import { Card } from './Card';
import { useT } from '../lib/i18n';

/** Plant photo area. Until real snaps exist (Phase 2) it shows a calm placeholder; Data saver shows tap-to-load. */
export function PlantPhoto({ height = 180, label, children }: { height?: number; label: string; children?: ReactNode }) {
  return (
    <View style={[styles.photo, { height }]} accessibilityLabel={label} accessible>
      <View style={styles.photoInner}>
        <Icon name="leaf" size={40} tone="accentText" />
      </View>
      {children ? <View style={styles.overlay}>{children}</View> : null}
    </View>
  );
}

/** Labelled, dismissible partner suggestion (PRD 22.7). Never shown on the camera or check-in screens. */
export function PartnerCard({ partner, text, onBuy, onNotInterested, onHide }: { partner: string; text: string; onBuy: () => void; onNotInterested: () => void; onHide: () => void }) {
  const t = useT();
  const on = usePrefs((s) => s.scenario) !== 'offline';
  return (
    <Card tone="dashed">
      <View style={styles.partnerHead}>
        <Pill label={t('partner.label')} tone="dark" />
        <Txt variant="small" tone="textMuted" style={styles.flex}>Suggested by {partner}</Txt>
      </View>
      <Txt variant="bodyStrong">{text}</Txt>
      <View style={styles.partnerRow}>
        <Button label="Where to buy" variant="secondary" onPress={onBuy} disabled={!on} />
        <Button label={t('partner.notInterested')} variant="ghost" onPress={onNotInterested} />
      </View>
      <Button label={t('partner.hide')} variant="ghost" onPress={onHide} />
      <Txt variant="caption" tone="textMuted">Opens the partner's page. We share nothing about you.</Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  photo: { borderRadius: radius.lg, backgroundColor: colors.accentSoft, overflow: 'hidden', justifyContent: 'flex-end' },
  photoInner: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  overlay: { margin: space.sm, backgroundColor: colors.frost, borderRadius: radius.md, padding: space.sm, gap: 4 },
  partnerHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  partnerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  flex: { flex: 1 },
});
