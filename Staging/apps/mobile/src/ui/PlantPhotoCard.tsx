import { memo, useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType, type LayoutChangeEvent } from 'react-native';
import { color as colors, radius, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { Icon, type IconName } from './Icon';
import { Txt } from './Text';
import { LockBadge } from './LockedStage';
import { LOCKED_PAD } from '../lib/photos';

/**
 * A plant to start, as a photo card (founder's pick "G", 23 Dec 2026): the plant's photo fills the card and its
 * name sits on a frosted panel at the foot, with one round action. A locked plant shows its photo softly blurred
 * with one lock over it (founder, 24 Dec 2026), and its panel offers both ways in: credits now, or Sprout+.
 *
 * The frost is real and cheap: the panel shows the same photo, blurred by the image itself (no live blur view), lined
 * up under the panel and veiled, so it costs one more image draw. Until the panel is measured it is simply veiled.
 * Lite mode shows the plant's illustration on a soft tint instead of a photo.
 */

const PAD = 10;          // the panel's inset from the card's edges
const BLUR = 18;
/** How soft a locked plant's photo is: recognisable, not open yet. */
const LOCKED_BLUR = 10;
const ACTION = 42;

export function plantPhotoCardHeight(width: number): number {
  return Math.round(width * 1.19);
}

interface Base {
  width: number;
  photo: ImageSourcePropType;
  /** The plant's illustration, shown instead of the photo in Lite mode. */
  art: ImageSourcePropType;
  artRatio: number;
  title: string;
  sub: string;
  /** A small chip over the photo's top left ("Easy", "Sprout+"). */
  chip?: { label: string; icon?: IconName; dark?: boolean };
  onPress: () => void;
  a11yLabel: string;
  testID?: string;
}

/** The card's frame: photo (or art), what stands over it, and the frosted panel with its content. */
function Frame({ width, photo, art, artRatio, chip, onPress, a11yLabel, testID, over, panel, soft, softArt }: Base & {
  over?: (panelH: number) => ReactNode;
  panel: ReactNode;
  /** Locked: the picture is drawn softly blurred. */
  soft?: boolean;
  /** Locked, in Lite mode: the art's pre-blurred cut (photos.ts plantArtLocked). */
  softArt?: ImageSourcePropType;
}) {
  const lite = usePrefs((s) => s.lite);
  const height = plantPhotoCardHeight(width);
  const [panelBox, setPanelBox] = useState<{ y: number; h: number } | null>(null);
  const onPanel = (e: LayoutChangeEvent) => {
    const { y, height: h } = e.nativeEvent.layout;
    setPanelBox((b) => (b && b.y === Math.round(y) && b.h === Math.round(h) ? b : { y: Math.round(y), h: Math.round(h) }));
  };
  const artH = height * 0.62;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={({ pressed }) => [styles.card, { width, height }, pressed && styles.pressed]}
      testID={testID}
    >
      {lite ? (
        <View style={[styles.fill, styles.liteBg]}>
          {softArt ? (
            <Image source={softArt} style={[styles.liteArt, styles.softArt, { height: artH * (1 + LOCKED_PAD * 2), width: artH * artRatio + artH * LOCKED_PAD * 2, bottom: (panelBox?.h ?? 90) + PAD * 2 - artH * LOCKED_PAD }]} resizeMode="stretch" accessibilityIgnoresInvertColors />
          ) : (
            <Image source={art} style={[styles.liteArt, { height: artH, width: Math.min(artH * artRatio, width - PAD * 2), bottom: (panelBox?.h ?? 90) + PAD * 2 }]} resizeMode="contain" accessibilityIgnoresInvertColors />
          )}
        </View>
      ) : (
        <Image source={photo} blurRadius={soft ? LOCKED_BLUR : 0} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
      )}
      {over ? over(panelBox?.h ?? 104) : null}
      {chip ? (
        <View style={[styles.chip, chip.dark ? styles.chipDark : styles.chipLight]}>
          {chip.icon ? <Icon name={chip.icon} size={13} tone={chip.dark ? 'textOnPrimary' : 'text'} /> : null}
          <Txt variant="smallStrong" fixed tone={chip.dark ? 'textOnPrimary' : 'text'} numberOfLines={1}>{chip.label}</Txt>
        </View>
      ) : null}
      <View style={styles.panel} onLayout={onPanel}>
        {panelBox && !lite ? (
          <Image
            source={photo}
            blurRadius={BLUR}
            style={{ position: 'absolute', top: -panelBox.y, left: -PAD, width, height }}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <View style={[styles.fill, panelBox && !lite ? styles.veil : styles.veilSolid]} />
        {panel}
      </View>
    </Pressable>
  );
}

/** A plant that can be started now: its photo, name and one round "start" button. */
export const PlantPhotoCard = memo(function PlantPhotoCard(props: Base & { action: { icon: IconName; label: string; onPress: () => void } }) {
  const { title, sub, action } = props;
  return (
    <Frame
      {...props}
      panel={
        <View style={styles.row}>
          <View style={styles.text}>
            <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
            <Txt variant="small" tone="textMuted" numberOfLines={1}>{sub}</Txt>
          </View>
          <Pressable
            onPress={action.onPress}
            accessibilityRole="button"
            accessibilityLabel={`${action.label}: ${title}`}
            hitSlop={8}
            style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
          >
            <Icon name={action.icon} size={22} tone="textOnAccent" />
          </Pressable>
        </View>
      }
    />
  );
});

/**
 * A locked plant: the gate and padlock stand over its photo, and the panel says what opens it, how far along the
 * grower is, and offers both ways in.
 */
export const LockedPhotoCard = memo(function LockedPhotoCard(props: Base & {
  /** The art's pre-blurred cut, for Lite mode. */
  softArt: ImageSourcePropType;
  progress: number;
  progressLabel: string;
  primary: { label: string; onPress: () => void };
  secondary: { label: string; onPress: () => void };
}) {
  const { title, sub, progress, progressLabel, primary, secondary } = props;
  const pct = `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` as `${number}%`;
  return (
    <Frame
      {...props}
      soft
      over={(panelH) => (
        // The lock sits in the middle of the picture above the panel.
        <View pointerEvents="none" style={[styles.lockArea, { bottom: panelH + PAD }]}>
          <View style={styles.lockVeil} />
          <LockBadge size={56} testID="locked-card-lock" />
        </View>
      )}
      panel={
        <View style={styles.lockedPanel}>
          <View>
            <Txt variant="bodyStrong" numberOfLines={1}>{title}</Txt>
            <Txt variant="small" tone="textMuted" numberOfLines={1}>{sub}</Txt>
          </View>
          <View style={styles.track} accessible accessibilityRole="progressbar" accessibilityLabel={progressLabel} accessibilityValue={{ now: Math.round(progress * 100), min: 0, max: 100 }}>
            <View style={[styles.trackFill, { width: pct }]} />
          </View>
          <View style={styles.buttons}>
            <Pressable onPress={primary.onPress} accessibilityRole="button" accessibilityLabel={`${primary.label}: ${title}`} style={({ pressed }) => [styles.btn, styles.btnDark, pressed && styles.actionPressed]}>
              <Txt variant="smallStrong" fixed tone="textOnPrimary" numberOfLines={1}>{primary.label}</Txt>
            </Pressable>
            <Pressable onPress={secondary.onPress} accessibilityRole="button" accessibilityLabel={`${secondary.label}: ${title}`} style={({ pressed }) => [styles.btn, styles.btnLight, pressed && styles.actionPressed]}>
              <Icon name="sparkles" size={13} tone="accentText" />
              <Txt variant="smallStrong" fixed numberOfLines={1}>{secondary.label}</Txt>
            </Pressable>
          </View>
        </View>
      }
    />
  );
});

/** A photo card's shape while the list loads. */
export function PlantPhotoCardSkeleton({ width }: { width: number }) {
  return <View style={[styles.card, styles.skel, { width, height: plantPhotoCardHeight(width) }]} accessibilityElementsHidden importantForAccessibility="no" />;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft },
  pressed: { transform: [{ scale: 0.98 }] },
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  abs: { position: 'absolute' },
  softArt: { opacity: 0.85 },
  lockArea: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  lockVeil: { position: 'absolute', top: 0, left: 0, right: 0, bottom: -200, backgroundColor: colors.photoGlass },
  liteBg: { backgroundColor: colors.accentSoft, alignItems: 'center' },
  liteArt: { position: 'absolute' },
  chip: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 5, height: 28, paddingHorizontal: 10, borderRadius: radius.pill, maxWidth: '80%' },
  chipLight: { backgroundColor: colors.frost },
  chipDark: { backgroundColor: colors.scrim },
  panel: { position: 'absolute', left: PAD, right: PAD, bottom: PAD, borderRadius: 20, borderCurve: 'continuous', overflow: 'hidden', padding: 12, paddingLeft: 14 },
  veil: { backgroundColor: colors.frost },
  veilSolid: { backgroundColor: colors.glassVeilNoBlur },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  text: { flex: 1, minWidth: 0 },
  action: { width: ACTION, height: ACTION, borderRadius: ACTION / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  actionPressed: { opacity: 0.85, transform: [{ scale: 0.95 }] },
  lockedPanel: { gap: 8 },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  trackFill: { height: 4, borderRadius: 2, backgroundColor: colors.text },
  buttons: { flexDirection: 'row', gap: 6 },
  btn: { flex: 1, flexDirection: 'row', gap: 4, minHeight: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  btnDark: { backgroundColor: colors.primary },
  btnLight: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  skel: { backgroundColor: colors.surfaceMuted },
});
