import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';

/*
 * Home pieces matching the monochrome field-dashboard reference:
 * white cards with 32 px corners on a pale page, one black main button, photos as the only colour.
 */

const FILL = { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 };

/** "Search..." pill. Search itself arrives with Discover (Phase 4). */
export function SearchBar({ placeholder, onPress }: { placeholder: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="search" accessibilityLabel={placeholder} style={({ pressed }) => [styles.search, { opacity: pressed ? 0.8 : 1 }]}>
      <Icon name="search-outline" size={18} tone="text" />
      <Txt tone="textMuted" numberOfLines={1}>{placeholder}</Txt>
    </Pressable>
  );
}

export interface Metric { label: string; value: string }

/** The weather-card pattern: place, one big number with a raised unit, two side facts, a line icon, then a row of metrics. */
export function SummaryCard({ place, value, unit, side, icon, metrics }: { place: string; value: string; unit: string; side: [string, string]; icon: IconName; metrics: Metric[] }) {
  return (
    <View style={styles.card} accessible accessibilityLabel={`${place}. ${value} ${unit}. ${side.join('. ')}. ${metrics.map((m) => `${m.label} ${m.value}`).join(', ')}`}>
      <View style={styles.summaryTop}>
        <View style={styles.flex}>
          <View style={styles.place}>
            <Icon name="location" size={14} tone="text" />
            <Txt variant="bodyStrong" numberOfLines={1}>{place}</Txt>
          </View>
          <View style={styles.bigRow}>
            <Txt variant="hero" style={styles.big}>{value}</Txt>
            <Txt variant="h2" style={styles.bigUnit}>{unit}</Txt>
            <View style={styles.side}>
              <Txt variant="small" tone="textMuted">{side[0]}</Txt>
              <Txt variant="small" tone="textMuted">{side[1]}</Txt>
            </View>
          </View>
        </View>
        <Icon name={icon} size={54} tone="text" />
      </View>
      <View style={styles.divider} />
      <View style={styles.metrics}>
        {metrics.map((m) => (
          <View key={m.label} style={styles.metric}>
            <Txt variant="small" tone="textMuted" numberOfLines={1}>{m.label}</Txt>
            <Txt variant="bodyStrong" numberOfLines={1}>{m.value}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

/** The "Notes" card pattern: a title with a chevron, rows, and an optional action at the bottom. */
export function ListCard({ title, onOpen, children, footer }: { title: string; onOpen?: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <View style={styles.card}>
      <Pressable onPress={onOpen} disabled={!onOpen} accessibilityRole="button" accessibilityLabel={title} style={styles.listHead} hitSlop={8}>
        <Txt variant="h3" style={styles.flex}>{title}</Txt>
        {onOpen ? <Icon name="chevron-forward" size={20} tone="text" /> : null}
      </Pressable>
      <View style={styles.listBody}>{children}</View>
      {footer}
    </View>
  );
}

/** One row in a ListCard: photo thumbnail, a bold time line, then two lines of text. */
/** `hidden`: the owner keeps photos private, so the row shows a leaf instead of the picture. */
export function ListRow({ source, heading, body, done, hidden, art, onPress, inset }: {
  source: ImageSourcePropType; heading: string; body: string; done?: boolean; hidden?: boolean;
  /** Inside a ListGroup card: padded, with a chevron when it opens something. */
  inset?: boolean;
  /** The plant's illustration in place of the photo (local, so it shows in Lite mode and for hidden photos too). */
  art?: ImageSourcePropType;
  onPress?: () => void;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`${heading}. ${body}`} style={({ pressed }) => [styles.listRow, inset && styles.listRowInset, { opacity: pressed ? 0.8 : 1 }]}>
      <View style={styles.thumb}>
        {art ? <Image source={art} style={styles.thumbArt} resizeMode="contain" /> : lite || hidden ? <Icon name="leaf" size={24} tone="accentText" /> : <Image source={source} style={FILL} resizeMode="cover" />}
        {done ? <View style={styles.doneDot}><Icon name="checkmark" size={12} tone="textOnAccent" /></View> : null}
      </View>
      <View style={styles.flex}>
        <Txt variant="bodyStrong" numberOfLines={2}>{heading}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={2}>{body}</Txt>
      </View>
      {inset && onPress ? <Icon name="chevron-forward" size={20} tone="textFaint" /> : null}
    </Pressable>
  );
}

/** The field-card pattern: a photo, then a title with a value and a small arrow chip, then a subtitle. */
export function PhotoTile({ source, title, value, sub, onPress }: { source: ImageSourcePropType; title: string; value: string; sub: string; onPress: () => void }) {
  const lite = usePrefs((s) => s.lite);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${value}. ${sub}`} style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.85 : 1 }]}>
      <View style={styles.tilePhoto}>
        {lite ? <View style={[FILL, styles.center]}><Icon name="leaf" size={28} tone="accentText" /></View> : <Image source={source} style={FILL} resizeMode="cover" />}
      </View>
      <View style={styles.tileText}>
        <View style={styles.tileTitleRow}>
          <Txt variant="bodyStrong" numberOfLines={1} style={styles.flex}>{title}</Txt>
          <Txt variant="small">{value}</Txt>
          <View style={styles.arrow}><Icon name="arrow-up-outline" size={10} tone="text" /></View>
        </View>
        <Txt variant="small" tone="textMuted" numberOfLines={1}>{sub}</Txt>
      </View>
    </Pressable>
  );
}

/** Dashed tile that invites starting another plant. */
export function AddTile({ label, sub, onPress }: { label: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.tile, styles.addTile, { opacity: pressed ? 0.85 : 1 }]}>
      <View style={styles.addIcon}><Icon name="add" size={22} tone="text" /></View>
      <Txt variant="bodyStrong" align="center">{label}</Txt>
      <Txt variant="small" tone="textMuted" align="center">{sub}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: colors.surface, ...shadow.raised },
  card: { backgroundColor: colors.surface, borderRadius: 32, padding: 20, gap: 14, ...shadow.card },
  summaryTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  place: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bigRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 10 },
  big: { fontSize: 60, lineHeight: 64 },
  bigUnit: { marginTop: 6, marginLeft: 4 },
  side: { marginLeft: 16, marginTop: 14, gap: 2 },
  divider: { height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.border },
  metrics: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  metric: { gap: 4, flexShrink: 1 },
  listHead: { flexDirection: 'row', alignItems: 'center' },
  listBody: { gap: 14 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  listRowInset: { padding: space.sm, paddingRight: space.md },
  thumb: { width: 84, height: 72, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  thumbArt: { height: 62, width: 62 * (523 / 900) },
  doneDot: { position: 'absolute', right: 6, bottom: 6, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  tile: { flexBasis: '46%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: 28, borderCurve: 'continuous', padding: 8, gap: 10, ...shadow.card },
  tilePhoto: { height: 150, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.accentSoft },
  tileText: { paddingHorizontal: 8, paddingBottom: 8, gap: 2 },
  tileTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  arrow: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  addTile: { alignItems: 'center', justifyContent: 'center', minHeight: 226, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.borderStrong, backgroundColor: 'transparent', ...shadow.none },
  addIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
});
