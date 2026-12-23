import { useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Image, Platform, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { color as colors, radius, space, type SemanticColor } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import { SmoothFill, smoothBox, type SmoothSpec } from './Smooth';

const MILESTONE: SmoothSpec = { radius: radius.md, fill: colors.accentSoft };
const ASK: SmoothSpec = { radius: radius.md, fill: colors.surface, stroke: colors.border, strokeWidth: 1 };

/**
 * Milestone moment on the result screen (PRD 5.3): a badge, a tip and the cheer prompt. This is the rare
 * "delight" moment, so the badge settles in once with a spring; Lite mode and Reduce Motion skip the motion.
 */
export function MilestoneCard({ icon, title, body, foot }: { icon: IconName; title: string; body: string; foot: string }) {
  const lite = usePrefs((s) => s.lite);
  const scale = useRef(new Animated.Value(lite ? 1 : 0.9)).current;
  const opacity = useRef(new Animated.Value(lite ? 1 : 0)).current;
  useEffect(() => {
    if (lite) return;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduced) => {
      if (!live) return;
      const native = Platform.OS !== 'web';
      if (reduced) {
        scale.setValue(1);
        Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: native }).start();
        return;
      }
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, damping: 14, stiffness: 180, mass: 1, useNativeDriver: native }),
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: native }),
      ]).start();
    });
    return () => { live = false; };
  }, [lite, scale, opacity]);

  return (
    <View style={styles.milestone} accessible accessibilityRole="summary" accessibilityLabel={`${title}. ${body} ${foot}`}>
      <SmoothFill {...MILESTONE} />
      <Animated.View style={[styles.badge, { opacity, transform: [{ scale }] }]}>
        <Icon name={icon} size={30} tone="textOnAccent" />
      </Animated.View>
      <View style={styles.flex}>
        <Txt variant="h3">{title}</Txt>
        <Txt variant="small" tone="textMuted">{body}</Txt>
        <View style={styles.cheer}>
          <Icon name="sparkles-outline" size={14} tone="accentText" />
          <Txt variant="caption" tone="accentText" style={styles.flex}>{foot}</Txt>
        </View>
      </View>
    </View>
  );
}

/** A flat panel with an icon, a title, a line and its actions: used for the one-time notification ask. */
export function AskPanel({ icon, title, body, children }: { icon: IconName; title: string; body: string; children: ReactNode }) {
  return (
    <View style={styles.ask}>
      <SmoothFill {...ASK} />
      <View style={styles.askHead}>
        <View style={styles.askIcon}><Icon name={icon} size={20} tone="accentText" /></View>
        <View style={styles.flex}>
          <Txt variant="bodyStrong">{title}</Txt>
          <Txt variant="small" tone="textMuted">{body}</Txt>
        </View>
      </View>
      <View style={styles.askActions}>{children}</View>
    </View>
  );
}

/** One snap in the offline queue (S55): photo, plant and day, where it stands, and an action on the right. */
export function QueueRow({ source, title, sub, status, right }: {
  source: ImageSourcePropType | null; title: string; sub: string; status: { icon: IconName; text: string; tone: SemanticColor }; right?: ReactNode;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={styles.qrow} accessible accessibilityLabel={`${title}, ${sub}. ${status.text}`}>
      <View style={styles.qthumb}>
        {source && !lite ? <Image source={source} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Icon name="camera-outline" size={22} tone="accentText" />}
      </View>
      <View style={styles.flex}>
        <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={1}>{sub}</Txt>
        <View style={styles.qstatus}>
          <Icon name={status.icon} size={14} tone={status.tone} />
          <Txt variant="caption" tone={status.tone} style={styles.flex}>{status.text}</Txt>
        </View>
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  qrow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  qthumb: { width: 56, height: 56, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  qstatus: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  flex: { flex: 1, gap: 2 },
  milestone: { ...smoothBox(MILESTONE), flexDirection: 'row', gap: space.md, alignItems: 'center', padding: space.md },
  badge: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  cheer: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  ask: { ...smoothBox(ASK), padding: space.md, gap: space.sm },
  askHead: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  askIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  askActions: { flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' },
});
