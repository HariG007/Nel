import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { tapFeedback } from '../lib/haptics';
import { color as colors, radius, space, touchTarget, WATER_GL_READY_MS, WATER_GL_THEME, type SemanticColor, themeMode } from '@nel/shared';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { useStill } from './Motion';
import { GLBoundary, reportGLFailure, useGLSlot, useWater, useWaterButtons, WaterBoundary, type WaterTone } from './WaterButton';
import { ICON_GLYPHS } from './iconGlyphs';
import { usePrefs } from '../state/prefs';
import WaterGL from './water/WaterGL';
import { WATER_GL_BLEED as BLEED, type WaterGLInput, type WaterGLState } from './water/types';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';

const LOOK: Record<ButtonVariant, { bg: string; border: string; text: SemanticColor }> = {
  primary: { bg: colors.primary, border: colors.primary, text: 'textOnPrimary' },
  accent: { bg: colors.accent, border: colors.accent, text: 'textOnAccent' },
  secondary: { bg: colors.surface, border: colors.borderStrong, text: 'text' },
  ghost: { bg: 'transparent', border: 'transparent', text: 'text' },
  danger: { bg: colors.surface, border: colors.danger, text: 'danger' },
};

/** The two main-action looks get the water press; the quieter buttons keep the plain one. */
const WATER: Partial<Record<ButtonVariant, WaterTone>> = { primary: 'ink', accent: 'green' };

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  accessibilityHint?: string;
  /** When the visible label is not enough on its own ("Approve" next to a name: "Approve Suresh"). */
  accessibilityLabel?: string;
  style?: ViewStyle;
}

/**
 * Nel's button. Primary and accent buttons press like a small pool of water (WaterButton); every other case, and any
 * time the water cannot run (Lite mode, Reduce Motion, disabled or loading, a struggling phone, an error in the
 * water layer), it is the plain button: same size, colour and label, a gentle 0.98 press.
 */
export function Button(props: ButtonProps) {
  const still = useStill();
  const waterOn = useWaterButtons();
  const tone = WATER[props.variant ?? 'primary'];
  const plain = <PlainButton {...props} />;
  // The water is tuned for the black day button; at night the main button is light, so it stays plain.
  if (!tone || still || !waterOn || props.disabled || props.loading || themeMode() === 'dark') return plain;
  return <WaterBoundary fallback={plain}><WaterPressButton {...props} tone={tone} /></WaterBoundary>;
}

function Label({ label, icon, loading, text, onLines }: { label: string; icon?: IconName; loading?: boolean; text: SemanticColor; onLines?: (n: number) => void }) {
  return loading ? (
    <ActivityIndicator color={colors[text]} />
  ) : (
    <>
      {icon ? <Icon name={icon} size={20} tone={text} /> : null}
      <Txt variant="bodyStrong" tone={text} numberOfLines={2} align="center" onTextLayout={onLines ? (e) => onLines(e.nativeEvent.lines.length) : undefined}>{label}</Txt>
    </>
  );
}

function frame(size: ButtonProps['size'], full: boolean | undefined): ViewStyle {
  return { minHeight: size === 'lg' ? 56 : Math.max(48, touchTarget), alignSelf: full ? 'stretch' : 'flex-start' };
}

/** The plain button: also the fallback for the water one. */
function PlainButton({ label, onPress, variant = 'primary', size = 'md', icon, loading, disabled, full, accessibilityHint, accessibilityLabel, style }: ButtonProps) {
  const look = LOOK[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={() => {
        tapFeedback('light');
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        frame(size, full),
        {
          backgroundColor: look.bg,
          // A faded primary or accent button keeps no edge: with the fade, a border in the fill colour drew a
          // darker ring on Android (border and fill overlap at the edge). Outlined looks keep theirs.
          borderColor: off && look.bg === look.border ? 'transparent' : look.border,
          opacity: off ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !off ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      <View style={styles.row}>
        <Label label={label} icon={icon} loading={loading} text={look.text} />
      </View>
    </Pressable>
  );
}

/**
 * The water button: the hit area stays still; the body behind the label squashes, tilts, ripples and wobbles.
 * Large main actions also get the reference engine on a GL surface (water/WaterGL): the native water shows until the
 * surface says it is drawing, then steps aside; if the surface never comes, the native water simply stays.
 */
function WaterPressButton({ label, onPress, variant = 'primary', size = 'md', icon, full, accessibilityHint, accessibilityLabel, style, tone }: ButtonProps & { tone: WaterTone }) {
  const look = LOOK[variant];
  const water = useWater(tone);
  const locale = usePrefs((s) => s.locale);
  const large = usePrefs((s) => s.largeText);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [lines, setLines] = useState(1);
  const slot = useGLSlot(size === 'lg');
  const [gl, setGl] = useState<WaterGLState | 'pending'>('pending');
  const [input, setInput] = useState<WaterGLInput | null>(null);
  const seq = useRef(0);
  const origin = useRef({ x: 0, y: 0, t: 0, lx: 0, ly: 0 });

  // Not drawing in time (or no WebGL): stay on the native water and count it.
  useEffect(() => {
    if (!slot || !box) return;
    setGl('pending');
    const id = setTimeout(() => setGl((g) => { if (g === 'pending') { reportGLFailure(); return 'off'; } return g; }), WATER_GL_READY_MS);
    return () => clearTimeout(id);
  }, [slot, box?.w, box?.h]); // eslint-disable-line react-hooks/exhaustive-deps
  const onState = useCallback(async (s: WaterGLState) => {
    if (s === 'off') reportGLFailure();
    setGl(s);
  }, []);
  const glDraws = slot && (gl === 'text' || gl === 'body');
  const send = (kind: WaterGLInput['kind'], x: number, y: number) => {
    seq.current += 1;
    setInput({ seq: seq.current, kind, x, y });
  };

  const glyph = icon ? ICON_GLYPHS[icon] : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: false, busy: false }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox((b) => (b && Math.round(b.w) === Math.round(width) && Math.round(b.h) === Math.round(height) ? b : { w: Math.round(width), h: Math.round(height) }));
      }}
      onPressIn={(e) => {
        const { locationX: x, locationY: y, pageX, pageY } = e.nativeEvent;
        origin.current = { x: pageX - x, y: pageY - y, t: 0, lx: x, ly: y };
        if (glDraws) send('down', x, y);
        else water.onIn(e);
      }}
      onTouchMove={(e) => {
        if (!glDraws) return;
        const x = e.nativeEvent.pageX - origin.current.x;
        const y = e.nativeEvent.pageY - origin.current.y;
        const now = Date.now();
        // About 30 updates a second is enough for the pull and the wake.
        if (now - origin.current.t < 33 && Math.hypot(x - origin.current.lx, y - origin.current.ly) < 6) return;
        origin.current = { ...origin.current, t: now, lx: x, ly: y };
        send('move', x, y);
      }}
      onPressOut={() => {
        if (glDraws) send('up', 0, 0);
        else water.onOut();
      }}
      onPress={() => {
        tapFeedback('light');
        onPress();
      }}
      style={[styles.base, styles.clear, frame(size, full), style]}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, glDraws && styles.hidden]}>{water.layer}</View>
      {slot && box ? (
        <GLBoundary>
          <View pointerEvents="none" style={[styles.gl, { left: -BLEED, top: -BLEED, width: box.w + BLEED * 2, height: box.h + BLEED * 2 }]}>
            <WaterGL
              width={box.w}
              height={box.h}
              label={label}
              drawLabel={lines <= 1}
              icon={glyph ? String.fromCodePoint(glyph.cp) : null}
              iconFill={!!glyph?.fill}
              script={locale}
              fontSize={Math.round(15 * (large ? 1.2 : 1))}
              tracking={locale === 'en' ? -0.1 * (large ? 1.2 : 1) : 0}
              vars={WATER_GL_THEME[tone].vars}
              tone={WATER_GL_THEME[tone].tone}
              input={input}
              onState={onState}
              dom={{
                style: { width: box.w + BLEED * 2, height: box.h + BLEED * 2, backgroundColor: 'transparent' },
                containerStyle: { backgroundColor: 'transparent' },
                scrollEnabled: false,
                bounces: false,
                overScrollMode: 'never',
                showsHorizontalScrollIndicator: false,
                showsVerticalScrollIndicator: false,
              } as import('expo/dom').DOMProps}
            />
          </View>
        </GLBoundary>
      ) : null}
      <Animated.View pointerEvents="none" style={[styles.row, water.label, gl === 'text' && glDraws && styles.hidden]}>
        <Label label={label} icon={icon} text={look.text} onLines={setLines} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  // The water body draws the colour; the pressable itself is a still, see-through hit area.
  // No border here (the plain one draws its border in the fill colour), so the padding carries its 1.5 px instead.
  clear: { backgroundColor: 'transparent', borderWidth: 0, paddingHorizontal: space.lg + 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  hidden: { opacity: 0 },
  // The GL surface reaches BLEED past the button on every side, for the bulge and the shadow.
  gl: { position: 'absolute' },
});
