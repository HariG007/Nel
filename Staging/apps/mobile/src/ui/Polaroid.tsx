import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, TextInput, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bodyFontFor, color as colors, font, radius, shadow, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useStill } from './Motion';
import { Txt } from './Text';
import { Icon } from './Icon';
import { Button } from './Button';

/*
 * Share to feed (founder, 31 Dec 2026, variant 11A): the post's photos as prints fanned on the page, a ready-set switch
 * under them, and the line and Post button pinned at the bottom. Prints cast a light shadow with room around them,
 * so it is never cut off.
 */

export interface PrintCard { key: string; source: ImageSourcePropType; day: string }

const EASE = Easing.bezier(0.23, 1, 0.32, 1);

/** One print: a white frame, the photo, the day written under it. */
function Print({ card, width, hand }: { card: PrintCard; width: number; hand: boolean }) {
  const pad = Math.round(width * 0.05);
  const photo = width - pad * 2;
  return (
    <View style={[styles.print, { width, padding: pad, paddingBottom: Math.round(pad * 0.6) }]}>
      <Image source={card.source} style={{ width: photo, height: photo, borderRadius: 3 }} resizeMode="cover" accessibilityIgnoresInvertColors />
      <Txt
        variant="body"
        numberOfLines={1}
        style={[styles.day, hand && { fontFamily: font.hand, fontSize: Math.max(14, Math.round(width * 0.08)) }]}
      >
        {card.day}
      </Txt>
    </View>
  );
}

/**
 * Up to three prints of the post: the first and a middle one behind, the latest in front. More than three shows
 * "+N" on the front print. Tapping anywhere opens the list of days. The fan settles in softly when the photos change.
 */
export const PrintFan = memo(function PrintFan({ cards, more, onPress, label, hint, testID }: {
  cards: readonly PrintCard[]; more: number; onPress: () => void; label: string; hint: string; testID?: string;
}) {
  const { width: winW } = useWindowDimensions();
  const locale = usePrefs((s) => s.locale);
  const still = useStill();
  const front = Math.round(Math.min(212, winW * 0.52));
  const back = Math.round(front * 0.9);
  const frameH = Math.round(front * 1.16);
  const key = cards.map((c) => c.key).join('|');
  const settle = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (still) { settle.setValue(1); return; }
    settle.setValue(0);
    const a = Animated.timing(settle, { toValue: 1, duration: 280, easing: EASE, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [key, still, settle]);
  const n = cards.length;
  const first = cards[0];
  const last = cards[n - 1];
  const middle = n >= 3 ? cards[Math.floor((n - 1) / 2)] : undefined;
  const hand = locale === 'en';
  const spread = Math.round(front * 0.3);
  const layer = (card: PrintCard | undefined, x: number, deg: number, w: number, top: boolean) => card ? (
    <Animated.View
      key={card.key}
      style={[
        styles.layer,
        {
          width: w,
          marginLeft: -w / 2 + x,
          top: top ? 0 : Math.round(front * 0.05),
          opacity: top ? 1 : settle.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
          transform: [
            { translateX: settle.interpolate({ inputRange: [0, 1], outputRange: [-x * 0.4, 0] }) },
            { rotate: `${deg}deg` },
            { scale: top ? settle.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) : 1 },
          ],
        },
      ]}
    >
      <Print card={card} width={w} hand={hand} />
    </Animated.View>
  ) : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      testID={testID}
      style={({ pressed }) => [styles.fan, { height: frameH + space.xl }, pressed && styles.pressed]}
    >
      <View style={[styles.stage, { height: frameH }]} pointerEvents="none">
        {n >= 2 ? layer(first, -spread, -8, back, false) : null}
        {n >= 3 ? layer(middle, spread, 7, back, false) : null}
        {layer(last, n === 2 ? Math.round(spread * 0.55) : 0, n === 2 ? 4 : -1, front, true)}
        {more > 0 ? (
          <View style={[styles.more, { marginLeft: front / 2 - 44 }]}>
            <Txt variant="caption" tone="textOnPrimary">{`+${more}`}</Txt>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

// ── The line and Post, pinned at the bottom ──────────────────────────────────────────────────────────────

const LINE_H = 22;

/**
 * The composer: a text area from 3 lines that grows to 4 and then scrolls inside, what this post uses and the
 * count under it, a quiet error when the line cannot go out (a link, a contact), and the Post button. Sits on a
 * white panel to the bottom edge; on iOS the screen lifts it above the keyboard, on Android the window resizes.
 */
export function ShareComposer({ value, onChange, placeholder, label, max, meta, error, post }: {
  value: string; onChange: (v: string) => void; placeholder: string; label: string; max: number; meta: string; error: string | null;
  post: { label: string; onPress: () => void; busy: boolean; disabled: boolean };
}) {
  const locale = usePrefs((s) => s.locale);
  const large = usePrefs((s) => s.largeText);
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(false);
  const n = [...value].length;
  const size = large ? 19 : 16;
  const lh = large ? 26 : LINE_H;
  return (
    <View style={[styles.panel, { paddingBottom: insets.bottom + space.sm, marginBottom: -(insets.bottom + space.sm) }]}>
      <View style={[styles.area, { borderColor: error ? colors.danger : focused ? colors.accent : 'transparent' }]}>
        <TextInput
          value={value}
          onChangeText={(v) => onChange([...v].slice(0, max).join(''))}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          multiline
          textAlignVertical="top"
          scrollEnabled
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel={label}
          accessibilityHint={error ?? undefined}
          testID="share-caption"
          style={[styles.input, { fontFamily: bodyFontFor(locale), fontSize: size, lineHeight: lh, minHeight: lh * 3 + 20, maxHeight: lh * 4 + 20 }]}
        />
      </View>
      <View style={styles.metaRow}>
        {error ? (
          <View style={[styles.metaLeft]} accessibilityLiveRegion="polite">
            <Icon name="alert-circle-outline" size={14} tone="danger" />
            <Txt variant="caption" tone="danger" style={styles.flex} numberOfLines={2}>{error}</Txt>
          </View>
        ) : (
          <View style={styles.metaLeft}>
            <View style={styles.dot} />
            <Txt variant="caption" tone="textMuted" style={styles.flex} numberOfLines={1}>{meta}</Txt>
          </View>
        )}
        <Txt variant="caption" tone={n >= max ? 'danger' : n > max - 20 ? 'warningText' : 'textFaint'} style={styles.num}>{`${n}/${max}`}</Txt>
      </View>
      <Button label={post.label} icon="share-up-outline" full loading={post.busy} disabled={post.disabled} onPress={post.onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
  fan: { alignItems: 'center', justifyContent: 'flex-start', paddingTop: space.md, overflow: 'visible' },
  stage: { width: '100%', overflow: 'visible' },
  layer: { position: 'absolute', left: '50%' },
  print: { backgroundColor: colors.surface, borderRadius: 4, gap: 6, ...shadow.polaroid },
  day: { color: colors.text, paddingHorizontal: 2 },
  more: {
    position: 'absolute', top: 10, left: '50%', minWidth: 34, height: 24, borderRadius: 12, paddingHorizontal: 8,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary,
  },
  panel: {
    marginHorizontal: -space.gutter, paddingHorizontal: space.gutter, paddingTop: space.md, gap: space.xs,
    backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, ...shadow.float,
  },
  area: { borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1.5, backgroundColor: colors.surfaceMuted },
  // No browser focus ring on the web preview: the field's own border shows focus.
  input: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, color: colors.text, borderRadius: radius.md, outlineWidth: 0, ...({ outlineStyle: 'none' } as object) },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 2, paddingBottom: 2 },
  metaLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
});
