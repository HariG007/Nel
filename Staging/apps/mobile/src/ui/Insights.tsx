import { useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { color as colors, radius, space, type Source } from '@nel/shared';
import { useT } from '../lib/i18n';
import { usePrefs } from '../state/prefs';
import { tapFeedback } from '../lib/haptics';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';

/**
 * Plant insights (PRD 4.5, S58): four compact cards on the plant page, each with one line to act on today.
 * A tap opens that topic's sheet. A topic without data has no card (the caller leaves it out).
 */
export function InsightGrid({ children }: { children: ReactNode }) {
  return <View style={styles.grid}>{children}</View>;
}

export function InsightCard({ icon, title, line, onPress, a11yLabel }: { icon: IconName; title: string; line: string; onPress: () => void; a11yLabel: string }) {
  const lite = usePrefs((s) => s.lite);
  return (
    <Pressable
      onPress={() => { tapFeedback('light', lite); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed && !lite ? 0.98 : 1 }] }]}
    >
      <View style={styles.head}>
        <View style={styles.iconWrap}><Icon name={icon} size={18} tone="accentText" /></View>
        <Txt variant="smallStrong" tone="textMuted" numberOfLines={2} style={[styles.flex, styles.title]}>{title}</Txt>
        <View style={styles.chev}><Icon name="chevron-forward" size={16} tone="textMuted" /></View>
      </View>
      <Txt variant="bodyStrong" numberOfLines={3}>{line}</Txt>
    </Pressable>
  );
}

/** Four placeholder cards while insights load. */
export function InsightSkeleton() {
  return (
    <View style={styles.grid} accessibilityRole="progressbar" accessibilityLabel="Loading">
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={[styles.card, styles.skeleton]}>
          <View style={styles.skelLine} />
          <View style={[styles.skelLine, styles.skelLong]} />
        </View>
      ))}
    </View>
  );
}

/**
 * A small line for up to four weekly values (the market price trend). Weeks without a report are skipped.
 * Drawn with plain views so it needs no chart library; Lite mode shows the numbers instead (the caller).
 */
export function TrendLine({ values, height = 72, label }: { values: Array<number | null>; height?: number; label: string }) {
  const [w, setW] = useState(0);
  const nums = values.filter((v): v is number => v !== null);
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const pad = 8;
  const span = hi - lo || 1;
  const pts = values.map((v, i) => (v === null ? null : {
    x: values.length > 1 ? pad + (i * (w - pad * 2)) / (values.length - 1) : w / 2,
    y: hi === lo ? height / 2 : pad + ((hi - v) * (height - pad * 2)) / span,
  }));
  const present = pts.filter((p): p is { x: number; y: number } => p !== null);
  return (
    <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={[styles.base, { top: height - pad }]} />
      {w > 0
        ? present.slice(1).map((b, i) => {
            const a = present[i];
            if (!a) return null;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.sqrt(dx * dx + dy * dy);
            return (
              <View
                key={`s${i}`}
                style={[styles.segment, { width: len, left: (a.x + b.x) / 2 - len / 2, top: (a.y + b.y) / 2 - 1, transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }] }]}
              />
            );
          })
        : null}
      {w > 0
        ? present.map((p, i) => <View key={`d${i}`} style={[styles.dot, i === present.length - 1 && styles.dotNow, { left: p.x - 4, top: p.y - 4 }]} />)
        : null}
    </View>
  );
}

/** The foot of every insight sheet: as-of date, the source with its link, and the Draft and sample notes. */
export function SourceFooter({ sources, asOf, draft, sample, saved }: { sources: Source[]; asOf: string; draft?: boolean; sample?: string; saved?: string | null }) {
  const t = useT();
  return (
    <View style={styles.footer}>
      {saved ? (
        <View style={styles.savedRow}>
          <Icon name="cloud-offline-outline" size={16} tone="warningText" />
          <Txt variant="small" tone="warningText" style={styles.flex}>{saved}</Txt>
        </View>
      ) : null}
      <Txt variant="small" tone="textMuted">{asOf}</Txt>
      {sources.map((s) =>
        s.url ? (
          <Pressable key={s.name} onPress={() => { Linking.openURL(s.url ?? '').catch(() => undefined); }} accessibilityRole="link" accessibilityLabel={`${t('ins.source')}: ${s.name}`} hitSlop={6}>
            <Txt variant="small" tone="accentText">{`${t('ins.source')}: ${s.name}`}</Txt>
          </Pressable>
        ) : (
          <Txt key={s.name} variant="small" tone="textMuted">{`${t('ins.source')}: ${s.name}`}</Txt>
        ),
      )}
      {draft ? <Txt variant="small" tone="textMuted">{t('ins.draft')}</Txt> : null}
      {sample ? <Txt variant="small" tone="textMuted">{sample}</Txt> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  card: {
    flexBasis: '48%',
    flexGrow: 1,
    minHeight: 112,
    gap: space.xs,
    padding: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  title: { paddingTop: 5 },
  chev: { paddingTop: 6 },
  iconWrap: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  skeleton: { justifyContent: 'center' },
  skelLine: { height: 12, width: '55%', borderRadius: 6, backgroundColor: colors.surfaceMuted },
  skelLong: { width: '85%', height: 16 },
  base: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  segment: { position: 'absolute', height: 2, borderRadius: 1, backgroundColor: colors.accentText },
  dot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.accentText },
  dotNow: { backgroundColor: colors.accentText },
  footer: { gap: 4, paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.warningSoft, borderRadius: radius.sm, padding: space.xs },
});
