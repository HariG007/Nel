import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, shadow, space, type MascotId } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { MascotFace } from './Mascot';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const PANEL: SmoothSpec = { radius: radius.lg, fill: colors.surface };
const TASK_ON: SmoothSpec = { radius: radius.lg, fill: colors.today };

const FILL = { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 };

/**
 * Round avatar: the person's mascot when we know it (no photos of people are ever used), else their initial.
 */
/** The first letter of the name, skipping a title ("Dr. Kavitha" is K). */
export function initialOf(name: string): string {
  const n = name.trim().replace(/^(Dr|Mr|Mrs|Ms|Prof)\.?\s+/i, '');
  return [...(n || name.trim())][0]?.toUpperCase() ?? '';
}

export function Avatar({ name, size = 44, mascot }: { name: string; size?: number; mascot?: MascotId }) {
  if (mascot) {
    return (
      <View style={[styles.avatar, styles.mascot, { width: size, height: size, borderRadius: size / 2 }]} accessibilityLabel={name}>
        <MascotFace id={mascot} size={size - 4} />
      </View>
    );
  }
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]} accessibilityLabel={name}>
      {name.trim() ? <Txt variant="bodyStrong" tone="textOnInk">{initialOf(name)}</Txt> : <Icon name="person" size={size / 2.4} tone="textOnInk" />}
    </View>
  );
}

/** Small frosted pill used on photos: location, weather, date. */
export function GlassPill({ icon, label }: { icon?: IconName; label: string }) {
  return (
    <View style={styles.glass}>
      {icon ? <Icon name={icon} size={14} tone="textOnPrimary" /> : null}
      <Txt variant="small" tone="textOnPrimary" numberOfLines={1}>{label}</Txt>
    </View>
  );
}

/**
 * Full-bleed photo header for the home screen (field-app reference): photo, dark veil for readable
 * white text, rounded bottom corners. Content sits on top.
 */
export function PhotoHero({ source, height = 360, topInset, children }: { source: ImageSourcePropType; height?: number; topInset: number; children: ReactNode }) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={[styles.hero, { height: height + topInset }]}>
      {lite ? <View style={[FILL, { backgroundColor: colors.accentText }]} /> : <Image source={source} style={FILL} resizeMode="cover" accessibilityIgnoresInvertColors />}
      <View style={[FILL, styles.veil]} />
      <View style={[styles.heroContent, { paddingTop: topInset + space.sm }]}>{children}</View>
    </View>
  );
}

/** Horizontal task card. The active one is lime ("today"), the rest are white. */
export function TaskCard({ time, title, status, active, onPress }: { time: string; title: string; status: 'progress' | 'todo' | 'done'; active?: boolean; onPress: () => void }) {
  const pill = status === 'progress' ? { bg: colors.primary, fg: 'textOnInk' as const, text: 'In progress' }
    : status === 'done' ? { bg: colors.accent, fg: 'textOnAccent' as const, text: 'Done' }
    : { bg: colors.border, fg: 'textMuted' as const, text: 'Not started' };
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${time}, ${title}, ${pill.text}`} style={({ pressed }) => [styles.task, { opacity: pressed ? 0.9 : 1 }]}>
      <SmoothFill {...(active ? TASK_ON : PANEL)} />
      <View style={styles.taskTime}>
        <Icon name="time-outline" size={14} tone={active ? 'textOnAccent' : 'text'} />
        <Txt variant="small" tone={active ? 'textOnAccent' : 'text'}>{time}</Txt>
      </View>
      <Txt variant="h3" numberOfLines={3} tone={active ? 'textOnAccent' : 'text'} style={styles.flex}>{title}</Txt>
      <View style={[styles.taskPill, { backgroundColor: pill.bg }]}>
        <Txt variant="caption" tone={pill.fg}>{pill.text}</Txt>
      </View>
    </Pressable>
  );
}

/** Small icon + text chip used under list rows ("6.2 ha", "12 Activity" in the reference). */
export function MetaChip({ icon, label }: { icon: IconName; label: string }) {
  return (
    <View style={styles.meta}>
      <Icon name={icon} size={13} tone="textMuted" />
      <Txt variant="caption" tone="textMuted">{label}</Txt>
    </View>
  );
}

/** Plant list row with photo thumbnail (the "Our agriculture field" list). */
export function PlantRow({ source, title, subtitle, badge, meta, onPress }: { source: ImageSourcePropType; title: string; subtitle: string; badge?: ReactNode; meta?: ReactNode; onPress: () => void }) {
  const lite = usePrefs((s) => s.lite);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${subtitle}`} style={({ pressed }) => [styles.row, { opacity: pressed ? 0.85 : 1 }]}>
      <View style={styles.thumb}>
        {lite ? <Icon name="leaf" size={28} tone="accentText" /> : <Image source={source} style={FILL} resizeMode="cover" />}
      </View>
      <View style={styles.rowBody}>
        <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={1}>{subtitle}</Txt>
        {badge}
        {meta ? <View style={styles.metaRow}>{meta}</View> : null}
      </View>
    </Pressable>
  );
}

/** White sheet that overlaps the photo hero, like the reference's lower panel. */
export function Panel({ children }: { children: ReactNode }) {
  return <View style={styles.panel}><SmoothFill {...PANEL} />{children}</View>;
}

const styles = StyleSheet.create({
  avatar: { backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surface },
  mascot: { backgroundColor: colors.bg, overflow: 'hidden' },
  glass: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.photoGlass, borderColor: colors.photoGlassEdge, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8, alignSelf: 'flex-start' },
  hero: { overflow: 'hidden', borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: colors.accentText },
  veil: { backgroundColor: colors.photoVeil },
  heroContent: { flex: 1, paddingHorizontal: space.gutter, paddingBottom: space.xl, justifyContent: 'space-between' },
  task: { ...smoothBox(PANEL), width: 168, minHeight: 168, padding: space.md, gap: space.xs, ...shadow.card },
  taskTime: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  taskPill: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  flex: { flex: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center', paddingVertical: space.xs },
  thumb: { width: 92, height: 92, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, gap: 4 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  panel: { ...smoothBox(PANEL), padding: space.md, gap: space.sm, ...shadow.card },
});
