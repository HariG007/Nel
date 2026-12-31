import { memo, useEffect, useMemo, useRef } from 'react';
import { Animated, Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { selectFeedback } from '../lib/haptics';
import { useStill } from './Motion';
import { Txt } from './Text';
import { Icon } from './Icon';
import { SmoothFill, type SmoothSpec } from './Smooth';

/*
 * This week on My insights (S57, founder 31 Dec 2026): the day strip, the care ring and a plant row. All values come
 * worked out from @nel/shared (careWeek, readyWindow); these only draw them. Lite mode and Reduce Motion draw still.
 */

// ── The day strip ─────────────────────────────────────────────────────────────────────────────────────────

export interface StripDay {
  weekday: string;
  date: string;
  isToday: boolean;
  future: boolean;
  /** The day was snapped (a dot under the date). */
  snapped: boolean;
  /** Read out in full: "Thursday 31 December, today, snapped". */
  label: string;
}

/**
 * Seven days, Monday first. Today is Magic Green; a picked earlier day gets a green edge; days still to come are faint
 * and cannot be picked. Picking a day moves the bar chart below to it.
 */
export const WeekStrip = memo(function WeekStrip({ days, selected, onSelect, testID }: {
  days: readonly StripDay[]; selected: number | null; onSelect: (i: number) => void; testID?: string;
}) {
  const lite = usePrefs((s) => s.lite);
  return (
    <View style={styles.strip} testID={testID}>
      {days.map((d, i) => {
        const picked = i === selected && !d.isToday;
        return (
          <Pressable
            key={i}
            disabled={d.future}
            onPress={() => { selectFeedback(lite); onSelect(i); }}
            accessibilityRole="button"
            accessibilityLabel={d.label}
            accessibilityState={{ selected: i === selected, disabled: d.future }}
            aria-selected={i === selected}
            aria-disabled={d.future}
            testID={testID ? `${testID}-${i}` : undefined}
            style={({ pressed }) => [
              styles.day,
              d.isToday ? styles.dayToday : styles.dayPlain,
              picked && styles.dayPicked,
              pressed && !d.future && styles.dayPressed,
            ]}
          >
            <Txt variant="caption" tone={d.isToday ? 'textOnPrimary' : 'textMuted'} numberOfLines={1} adjustsFontSizeToFit>{d.weekday}</Txt>
            <Txt variant="smallStrong" tone={d.isToday ? 'textOnPrimary' : d.future ? 'textFaint' : 'text'} numberOfLines={1} adjustsFontSizeToFit>{d.date}</Txt>
            <View style={[styles.mark, d.snapped && { backgroundColor: d.isToday ? colors.textOnPrimary : colors.accent }]} />
          </Pressable>
        );
      })}
    </View>
  );
});

// ── The care ring ─────────────────────────────────────────────────────────────────────────────────────────

export interface RingPart { key: string; label: string; done: number; due: number; color: string }

const RING = 128;
const STROKE = 12;
const GAP_DEG = 4;

function arc(cx: number, cy: number, r: number, from: number, to: number): string {
  const a0 = ((from - 90) * Math.PI) / 180;
  const a1 = ((to - 90) * Math.PI) / 180;
  const large = to - from > 180 ? 1 : 0;
  return `M ${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}`;
}

/**
 * A ring split by what was due this week (snaps, water, light, harvest checks): each part's length is its share of
 * what was due, filled as far as it was done. The count in the middle; the parts listed beside it.
 */
export const CareRing = memo(function CareRing({ parts, center, sub, label }: { parts: readonly RingPart[]; center: string; sub: string; label: string }) {
  const still = useStill();
  const fade = useRef(new Animated.Value(still ? 1 : 0)).current;
  const total = parts.reduce((n, p) => n + Math.max(0, p.due), 0);
  const key = parts.map((p) => `${p.done}/${p.due}`).join(',');
  useEffect(() => {
    if (still) { fade.setValue(1); return; }
    fade.setValue(0);
    const a = Animated.timing(fade, { toValue: 1, duration: 360, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [key, still, fade]);
  const arcs = useMemo(() => {
    const live = parts.filter((p) => p.due > 0);
    if (!total || !live.length) return [];
    const gap = live.length > 1 ? GAP_DEG : 0;
    const r = (RING - STROKE) / 2;
    const out: Array<{ k: string; track: string; fill: string | null; color: string }> = [];
    let at = 0;
    for (const p of live) {
      const span = (p.due / total) * 360;
      const from = at + gap / 2;
      const to = at + span - gap / 2;
      const done = Math.min(p.done, p.due);
      // A full circle cannot be one arc: stop just short of 360.
      const end = (x: number) => Math.min(x, from + 359.9);
      out.push({
        k: p.key,
        track: arc(RING / 2, RING / 2, r, from, end(to)),
        fill: done > 0 ? arc(RING / 2, RING / 2, r, from, end(from + (to - from) * (done / p.due))) : null,
        color: p.color,
      });
      at += span;
    }
    return out;
  }, [parts, total]);
  return (
    <View style={styles.ringRow}>
      <Animated.View style={[styles.ring, { opacity: fade }]} accessible accessibilityRole="image" accessibilityLabel={label}>
        <Svg width={RING} height={RING}>
          {arcs.length ? arcs.map((a) => (
            <Path key={`${a.k}-t`} d={a.track} stroke={colors.border} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
          )) : <Path d={arc(RING / 2, RING / 2, (RING - STROKE) / 2, 0, 359.9)} stroke={colors.border} strokeWidth={STROKE} fill="none" />}
          {arcs.map((a) => (a.fill ? <Path key={`${a.k}-f`} d={a.fill} stroke={a.color} strokeWidth={STROKE} strokeLinecap="round" fill="none" /> : null))}
        </Svg>
        <View style={styles.ringCenter} pointerEvents="none">
          <Txt variant="h2" style={styles.num} numberOfLines={1} adjustsFontSizeToFit>{center}</Txt>
          <Txt variant="caption" tone="textMuted" numberOfLines={1}>{sub}</Txt>
        </View>
      </Animated.View>
      <View style={styles.ringList}>
        {parts.map((p) => (
          <View key={p.key} style={styles.ringItem} accessible accessibilityLabel={`${p.label} ${p.done} / ${p.due}`}>
            <View style={[styles.ringDot, { backgroundColor: p.due > 0 ? p.color : colors.border }]} />
            <Txt variant="body" style={styles.flex} numberOfLines={1}>{p.label}</Txt>
            <Txt variant="bodyStrong" tone={p.due > 0 ? 'text' : 'textFaint'} style={styles.num}>{`${p.done}/${p.due}`}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
});

// ── A plant row ───────────────────────────────────────────────────────────────────────────────────────────

const TILE: SmoothSpec = { radius: radius.md, fill: colors.tileSand };

/** A plant's art on its tile, its name, when it should be ready, a day bar, and day and health. */
export function PlantInsightRow({ art, tile, name, when, whenTone, day, total, meta, onPress, label, testID }: {
  art: ImageSourcePropType; tile: string; name: string; when: string; whenTone: 'accentText' | 'danger' | 'textMuted';
  day: number; total: number; meta: string; onPress?: () => void; label: string; testID?: string;
}) {
  const ratio = total > 0 ? Math.max(0, Math.min(1, day / total)) : 0;
  const body = (
    <>
      <View style={styles.tile}>
        <SmoothFill {...TILE} fill={tile} />
        <Image source={art} style={styles.art} resizeMode="contain" accessibilityIgnoresInvertColors />
      </View>
      <View style={styles.flex}>
        <Txt variant="h3" numberOfLines={1}>{name}</Txt>
        <Txt variant="small" tone={whenTone} numberOfLines={2}>{when}</Txt>
        <View style={styles.track}><View style={[styles.fill, { width: `${Math.round(ratio * 100)}%` }]} /></View>
        <Txt variant="caption" tone="textMuted" numberOfLines={2}>{meta}</Txt>
      </View>
      {onPress ? <Icon name="chevron-forward" size={16} tone="textFaint" /> : null}
    </>
  );
  if (!onPress) return <View style={styles.plant} accessible accessibilityLabel={label} testID={testID}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => [styles.plant, pressed && styles.dayPressed]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  strip: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minHeight: 64, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: space.xs, borderWidth: 1.5, borderColor: 'transparent' },
  dayPlain: { backgroundColor: colors.surfaceMuted },
  dayToday: { backgroundColor: colors.accent },
  dayPicked: { borderColor: colors.accentText, backgroundColor: colors.surface },
  dayPressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  mark: { width: 5, height: 5, borderRadius: 3, marginTop: 2, backgroundColor: 'transparent' },
  ringRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.lg },
  ring: { width: RING, height: RING },
  ringCenter: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: STROKE + 6 },
  ringList: { flex: 1, minWidth: 150, gap: space.sm },
  ringItem: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  ringDot: { width: 9, height: 9, borderRadius: 5 },
  plant: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs },
  tile: { width: 84, height: 84, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  art: { width: 64, height: 76 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.border, marginVertical: 6, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.accent },
});
