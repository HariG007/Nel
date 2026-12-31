import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Pressable, StyleSheet, Text, TextInput, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { color as colors, firstEmoji, isSingleEmoji, radius, shadow, space, SUGGESTED_EMOJI } from '@nel/shared';
import { selectFeedback, successFeedback, tapFeedback } from '../lib/haptics';
import { useLatest } from '../lib/live';
import { usePrefs } from '../state/prefs';
import { useT } from '../lib/i18n';
import { Icon } from './Icon';
import { Sheet } from './Overlay';
import { Sprinkle } from './Sprinkle';
import { useStill } from './Motion';
import { Txt } from './Text';

/*
 * Cheers (founder's pick A + B, 24 Dec 2026): one Cheer button and a double-tap on the photo, after LinkedIn and
 * Instagram.
 *
 * - Tap Cheer: the green heart (the default) flies in, the button turns green with it, a small burst.
 * - Press and hold (320 ms): the five and "+" open in a tray above the button with a light tick, one by one. Slide across:
 *   the one under the finger grows and shows its name (a tick on each change). Let go on one to send it; let go back
 *   on the button and the tray stays open for a tap; let go anywhere else and it closes, nothing sent.
 * - "+" (founder, 27 Dec 2026, like WhatsApp): a sheet with the keyboard up; the first emoji typed, a recent one or a
 *   suggestion is sent (one emoji only, checked again by the service), with the same pop and burst.
 * - Double-tap the photo (DoubleTapCheer): a big green heart pops over it with a burst, and it is sent.
 * - Already cheered today: the button shows your pick; a tap or a double-tap only says so (the rule lives in the
 *   caller). A pick shows at once and goes back if the service says no.
 * - One tray open at a time; it closes on a pick, a tap outside it (`closeCheerTray`, e.g. on scroll), after six quiet
 *   seconds, or when the post leaves the screen.
 * - Screen readers: the button is "Cheer" (or "Cheered: Sunshine") with an action for each of the four.
 * - Lite mode and Reduce Motion: the same steps, without the flying, bursting and springing.
 *
 * Everything moves on the native thread; the tray, the flyer and the bursts exist only while they play, so a long
 * feed holds no extra views or animations.
 */

/** A cheer sticker: its key, its name in the app language and its emoji. `splash` is kept for older callers. */
export interface Reaction { key: string; label: string; emoji: string; splash?: boolean }

const NATIVE = true;
const HOLD_MS = 320;
const IDLE_MS = 6000;
const BTN_H = 44;
const OPT = 48;
/** The tray's last option: any emoji, through the keyboard (founder, 27 Dec 2026, like WhatsApp's "+"). */
const MORE = '__more';
const PAD = 6;
const GAP_UP = 10;                    // between the tray and the button
const TRAY_H = OPT + PAD * 2;
const EMOJI = 20;                     // the emoji in the button
const POP = Easing.bezier(0.34, 1.56, 0.64, 1);

// Only one tray is open in the whole app; opening one (or a tap elsewhere) closes the last.
let closeOpen: (() => void) | null = null;
/** Close whichever cheer tray is open (call on scroll, or on a tap outside it). */
export function closeCheerTray(): void { closeOpen?.(); }

type Tone = 'light' | 'camera';

/** What a photo's double-tap uses to cheer through the button, so both share one pick, one pop and one burst. */
export interface CheerControl { cheer: () => void }

export const CheerButton = memo(function CheerButton({ reactions, picked, onReact, label, cheeredLabel, defaultKey = 'heart', tone = 'light', glass = false, round = false, muted = false, canCheer, control, onEngage, testID = 'cheer' }: {
  reactions: readonly Reaction[];
  /** Today's pick, from the service (or the caller's state). */
  picked?: string;
  /**
   * Send a cheer, change it (another key), or take it back (null), like LinkedIn: a tap cheers with the default or,
   * once cheered, takes it back; holding opens the four to pick or change. Resolve false when it did not go
   * through, so the button goes back.
   */
  onReact: (key: string | null) => void | boolean | Promise<boolean | void>;
  /** "Cheer" */
  label: string;
  /** "Cheered: {name}", for screen readers once picked. */
  cheeredLabel: (name: string) => string;
  defaultKey?: string;
  tone?: Tone;
  /**
   * The round glass button over a post's photo (founder, 24 Dec 2026): just the sticker, no word (the screen reader
   * still says "Cheer" or "Cheered: …"); its tray opens to the left, from the button's right edge.
   */
  glass?: boolean;
  /** With glass: the same round button on the page instead of on a photo (a solid surface, a hairline edge). */
  round?: boolean;
  /** With round, on a white card: a soft beige circle (the plant page's grower card). */
  muted?: boolean;
  /** Asked before a cheer shows; false (it says why) stops it, so a refused cheer never flashes in. */
  canCheer?: () => boolean;
  /** Filled with a `cheer()` for DoubleTapCheer. */
  control?: { current: CheerControl | null };
  /**
   * True from the moment a finger touches the button until it is lifted and the tray and emoji picker are closed
   * (founder, 30 Dec 2026): a story player holds its clock and its swipes meanwhile, like Instagram.
   */
  onEngage?: (engaged: boolean) => void;
  testID?: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const addRecent = usePrefs((s) => s.addRecentEmoji);
  const still = useStill();
  const t = useT();
  // The tray: the presets, then "+" for any emoji.
  const opts = useMemo<Reaction[]>(() => [...reactions, { key: MORE, label: t('cheer.more'), emoji: '' }], [reactions, t]);
  // A cheer from "+" shows its own emoji, and its name is the emoji.
  const resolve = (k: string | undefined): Reaction | undefined => {
    if (k === undefined) return undefined;
    const preset = reactions.find((r) => r.key === k);
    if (preset) return preset;
    const e = k.startsWith('e:') ? k.slice(2) : '';
    return isSingleEmoji(e) ? { key: k, label: e, emoji: e } : undefined;
  };
  const [picker, setPicker] = useState(false);
  const [pickerUsed, setPickerUsed] = useState(false);
  // The optimistic pick: a key, null for "taken back", undefined for none (the service's answer then shows).
  const [pending, setPending] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState(-1);
  const [fly, setFly] = useState<{ emoji: string; from: number; id: number } | null>(null);
  const [burst, setBurst] = useState<{ emoji: string; id: number } | null>(null);
  const shown = pending !== undefined ? pending ?? undefined : picked;   // a pick shows at once; the service's answer replaces it
  const current = resolve(shown);
  const fallback = reactions.find((r) => r.key === defaultKey) ?? reactions[0]!;
  const press = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const hotRef = useRef(-1);
  const openRef = useRef(false);
  const [dragging, setDragging] = useState(false);       // the finger is still down from the hold: the tray lets it through
  const [touching, setTouching] = useState(false);       // a finger is on the button (before a tap or a hold decides)
  // The button's place on screen, taken from its unscaled wrapper when a hold starts (the post may have scrolled);
  // the tray's place follows from it, as the tray sits a fixed gap above the button's left edge.
  const wrapRef = useRef<ComponentRef<typeof View> | null>(null);
  const btnRect = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; clearTimeout(idle.current); if (closeOpen === closeSelf.current) closeOpen = null; }, []);
  // The service's answer replaces the optimistic one.
  useEffect(() => { setPending(undefined); }, [picked]);
  // Engaged while touched, held, the tray is open or the picker is up. Letting go waits a moment before saying so,
  // so the hand-over from the tap to the hold (one frame apart) never lets a story clock slip forward.
  const engaged = touching || dragging || open || picker;
  const engageRef = useRef(onEngage);
  engageRef.current = onEngage;
  useEffect(() => {
    if (!engageRef.current) return undefined;
    if (engaged) { engageRef.current(true); return undefined; }
    const id = setTimeout(() => engageRef.current?.(false), 160);
    return () => clearTimeout(id);
  }, [engaged]);
  useEffect(() => () => { engageRef.current?.(false); }, []);

  const closeSelf = useRef(() => {});
  closeSelf.current = () => {
    if (!openRef.current) return;
    openRef.current = false;
    clearTimeout(idle.current);
    hotRef.current = -1;
    setHot(-1);
    setOpen(false);
    if (closeOpen === closeSelf.current) closeOpen = null;
  };
  const openTray = useCallback(() => {
    if (openRef.current) return;
    closeOpen?.();
    openRef.current = true;
    closeOpen = closeSelf.current;
    tapFeedback('light', lite);
    setOpen(true);
    clearTimeout(idle.current);
    idle.current = setTimeout(() => closeSelf.current(), IDLE_MS);
  }, [lite]);

  const settle = (p: ReturnType<typeof onReact>) => {
    Promise.resolve(p).then((ok) => { if (ok === false && alive.current) setPending(undefined); }, () => { if (alive.current) setPending(undefined); });
  };
  /** Pick one of the four: a new cheer, or a change to today's. The same one again keeps it. */
  const send = useCallback((index: number, fromTray: boolean) => {
    const r = opts[index];
    if (!r) return;
    closeSelf.current();
    // "+": the emoji picker, with the keyboard up.
    if (r.key === MORE) {
      if (!shown && canCheer && !canCheer()) return;
      tapFeedback('light', lite);
      setPickerUsed(true);
      setPicker(true);
      return;
    }
    if (shown === r.key) return;
    if (!shown && canCheer && !canCheer()) return;
    setPending(r.key);
    if (shown) selectFeedback(lite); else successFeedback(lite);
    if (!still) {
      if (fromTray) setFly({ emoji: r.emoji, from: index, id: Date.now() });
      else { popIn(); setBurst({ emoji: r.emoji, id: Date.now() }); }
    }
    settle(onReact(r.key));
  }, [opts, shown, onReact, lite, still, canCheer]); // eslint-disable-line react-hooks/exhaustive-deps
  /** Any one emoji from the picker: a new cheer, or a change to today's. The same one again keeps it. */
  const sendEmoji = (emoji: string) => {
    setPicker(false);
    if (!isSingleEmoji(emoji)) return;
    const key = `e:${emoji}`;
    addRecent(emoji);
    if (shown === key) return;
    if (!shown && canCheer && !canCheer()) return;
    setPending(key);
    if (shown) selectFeedback(lite); else successFeedback(lite);
    if (!still) { popIn(); setBurst({ emoji, id: Date.now() }); }
    settle(onReact(key));
  };
  /** Take today's cheer back (a tap on a cheered button). */
  const takeBack = useCallback(() => {
    closeSelf.current();
    if (!shown) return;
    setPending(null);
    tapFeedback('light', lite);
    if (!still) { pop.setValue(0.7); Animated.spring(pop, { toValue: 1, friction: 5, tension: 200, useNativeDriver: NATIVE }).start(); }
    settle(onReact(null));
  }, [shown, onReact, lite, still, pop]); // eslint-disable-line react-hooks/exhaustive-deps
  /** A tap: cheer with the default, or take it back once cheered. */
  const tapIt = useCallback(() => {
    if (shown) takeBack();
    else send(Math.max(0, reactions.findIndex((r) => r.key === defaultKey)), false);
  }, [shown, takeBack, send, reactions, defaultKey]);
  const defaultIndex = Math.max(0, reactions.findIndex((r) => r.key === defaultKey));
  // A double-tap on the photo never takes a cheer back: once cheered it just celebrates the one you gave.
  if (control) control.current = { cheer: () => {
    const cur = resolve(shown);
    if (!cur) { send(defaultIndex, false); return; }
    selectFeedback(lite);
    if (!still) { popIn(); setBurst({ emoji: cur.emoji, id: Date.now() }); }
  } };

  const popIn = () => {
    pop.setValue(0.4);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 170, useNativeDriver: NATIVE }).start();
  };
  const landed = (emoji: string) => {
    setFly(null);
    if (!alive.current) return;
    popIn();
    setBurst({ emoji, id: Date.now() });
  };

  // Where the finger is, in screen points: over an option (its index), on the button (-2), or elsewhere (-1).
  // Measured on screen, so it is exact whatever the post's place, the text size or the platform.
  const trayW = opts.length * OPT + PAD * 2;
  const indexAt = (ax: number, ay: number, rx: number, ry: number) => {
    // Not measured yet (the first move can beat the measure): the same test from the finger's place on the button.
    const b = btnRect.current ?? { x: 0, y: 0, w: 1e4, h: BTN_H };
    const x = btnRect.current ? ax : rx, y = btnRect.current ? ay : ry;
    const ty = b ? b.y - GAP_UP - TRAY_H : 0;
    const left = glass ? b.x + b.w - trayW : b.x;   // a glass button's tray ends at the button's right edge
    if (y >= ty - 36 && y <= ty + TRAY_H + 12) {
      const i = Math.floor((x - left - PAD) / OPT);
      if (i >= 0 && i < opts.length) return i;
    }
    if (x >= b.x - 12 && x <= b.x + b.w + 12 && y >= b.y - 8 && y <= b.y + b.h + 16) return -2;
    return -1;
  };

  // The gesture is built once; its handlers read the latest values here, so a re-render of the post (new handlers
  // from the feed, a toast, a clock) never rebuilds it and never drops a drag in progress.
  const live = useLatest({ reactions, defaultIndex, shown, canCheer, onReact, openTray, send, tapIt, lite, indexAt });
  const gesture = useMemo(() => {
    const tap = Gesture.Tap()
      .runOnJS(true)
      .maxDuration(HOLD_MS)
      .onBegin(() => { setTouching(true); Animated.timing(press, { toValue: 0.95, duration: 90, useNativeDriver: NATIVE }).start(); })
      .onFinalize(() => { setTouching(false); Animated.spring(press, { toValue: 1, friction: 5, tension: 260, useNativeDriver: NATIVE }).start(); })
      .onEnd((_e, ok) => {
        if (!ok) return;
        if (openRef.current) { closeSelf.current(); return; }
        live.current.tapIt();
      });
    const hold = Gesture.Pan()
      .runOnJS(true)
      .activateAfterLongPress(HOLD_MS)
      .onStart(() => {
        // Holding opens the four whether or not you have cheered: pick one, or change the one you gave.
        if (!live.current.shown && live.current.canCheer && !live.current.canCheer()) return;
        wrapRef.current?.measureInWindow((x: number, y: number, w: number, h: number) => { btnRect.current = { x, y, w, h }; });
        setDragging(true);
        live.current.openTray();
      })
      .onUpdate((e) => {
        if (!openRef.current) return;
        const i = live.current.indexAt(e.absoluteX, e.absoluteY, e.x, e.y);
        const h = i >= 0 ? i : -1;
        if (h !== hotRef.current) { hotRef.current = h; setHot(h); if (h >= 0) selectFeedback(live.current.lite); }
        clearTimeout(idle.current);
        idle.current = setTimeout(() => closeSelf.current(), IDLE_MS);
      })
      .onEnd((e) => {
        if (!openRef.current) return;
        const i = live.current.indexAt(e.absoluteX, e.absoluteY, e.x, e.y);
        if (i >= 0) live.current.send(i, true);
        else if (i === -2) { hotRef.current = -1; setHot(-1); }   // let go on the button: the tray stays for a tap
        else closeSelf.current();
      })
      .onBegin(() => setTouching(true))
      .onFinalize(() => {
        setTouching(false);
        setDragging(false);
        Animated.spring(press, { toValue: 1, friction: 5, tension: 260, useNativeDriver: NATIVE }).start();
      });
    return Gesture.Exclusive(hold, tap);
  }, [press, live]);

  const onAction = (e: AccessibilityActionEvent) => {
    const name = e.nativeEvent.actionName;
    if (name === 'activate') { tapIt(); return; }
    const i = opts.findIndex((r) => r.key === name);
    if (i >= 0) send(i, false);
  };
  const camera = tone === 'camera';
  const on = !!current;
  // Where the sticker sits in the button, for the flyer and the burst.
  const mark = glass ? BTN_H / 2 : space.md + EMOJI / 2;
  return (
    <View ref={wrapRef} collapsable={false} style={[styles.wrap, glass && styles.wrapGlass]} testID={testID}>
      {open ? (
        <Tray
          reactions={opts} hot={hot} still={still} camera={camera} passThrough={dragging} right={glass}
          onPick={(i) => send(i, true)}
        />
      ) : null}
      {fly ? <Flyer key={fly.id} emoji={fly.emoji} from={fly.from} trayLeft={glass ? BTN_H - trayW : 0} to={mark} onDone={() => landed(fly.emoji)} /> : null}
      {/* Mild confetti from the sticker (founder, 31 Dec 2026), in place of the ring of copies. */}
      {burst ? <Sprinkle key={burst.id} x={mark} y={BTN_H / 2} onDone={() => setBurst(null)} /> : null}
      {/* The emoji picker exists only once "+" has been used on this button, so a long feed holds no extra sheets. */}
      {pickerUsed ? <EmojiPicker visible={picker} onClose={() => setPicker(false)} onPick={sendEmoji} /> : null}
      <GestureDetector gesture={gesture}>
        <Animated.View
          accessible
          accessibilityRole="button"
          accessibilityLabel={on ? cheeredLabel(current!.label) : label}
          accessibilityState={{ selected: on }}
          aria-selected={on}
          accessibilityActions={[{ name: 'activate' }, ...opts.map((r) => ({ name: r.key, label: r.label }))]}
          onAccessibilityAction={onAction}
          style={[
            glass ? [styles.glass, on && styles.glassOn, round && styles.round, round && muted && styles.roundMuted, round && on && styles.roundOn] : [styles.btn, camera ? styles.btnCamera : styles.btnLight, on && (camera ? styles.btnCameraOn : styles.btnOn)],
            { transform: [{ scale: press }] },
          ]}
          testID={`${testID}-button`}
        >
          {/* While the hold's finger is down, the button's touch area reaches over the tray, so the slide is followed
              everywhere (the web only follows a pointer over the button's own view). Nothing to see. */}
          {dragging ? <View pointerEvents="auto" style={[styles.catcher, { width: trayW + 24 }, glass && { left: BTN_H - trayW - 12 }]} /> : null}
          <Animated.View style={{ transform: [{ scale: pop }], opacity: glass && !on ? 0.92 : 1 }}>
            <Text style={styles.btnEmoji} allowFontScaling={false}>{(current ?? fallback).emoji}</Text>
          </Animated.View>
          {glass ? null : (
            <Txt variant="bodyStrong" tone={on ? (camera ? 'onCamera' : 'accentText') : camera ? 'onCamera' : 'text'} numberOfLines={1}>{on ? current!.label : label}</Txt>
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
});

/** The four above the button: the tray grows from the button's corner, the stickers rise in one after another. */
function Tray({ reactions, hot, still, camera, passThrough, right = false, onPick }: {
  reactions: readonly Reaction[]; hot: number; still: boolean; camera: boolean;
  /** Open to the left from the button's right edge (the glass button at a photo's corner). */
  right?: boolean;
  /** While the finger that opened it is still down, touches pass through to the button's gesture. */
  passThrough: boolean;
  onPick: (i: number) => void;
}) {
  const grow = useRef(new Animated.Value(still ? 1 : 0)).current;
  const rise = useRef(reactions.map(() => new Animated.Value(still ? 1 : 0))).current;
  useEffect(() => {
    if (still) return undefined;
    const a = Animated.parallel([
      Animated.spring(grow, { toValue: 1, friction: 6, tension: 160, useNativeDriver: NATIVE }),
      Animated.stagger(40, rise.map((v) => Animated.spring(v, { toValue: 1, friction: 5, tension: 180, useNativeDriver: NATIVE }))),
    ]);
    a.start();
    return () => a.stop();
  }, [still, grow, rise]);
  const width = reactions.length * OPT + PAD * 2;
  return (
    <Animated.View
      pointerEvents={passThrough ? 'none' : 'auto'}
      style={[styles.tray, right ? styles.trayRight : styles.trayLeft, camera && styles.trayCamera, { width, opacity: grow, transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}
      testID="cheer-tray"
    >
      {reactions.map((r, i) => (
        <TrayOption key={r.key} r={r} on={hot === i} rise={rise[i]!} still={still} camera={camera} onPress={() => onPick(i)} />
      ))}
    </Animated.View>
  );
}

function TrayOption({ r, on, rise, still, camera, onPress }: { r: Reaction; on: boolean; rise: Animated.Value; still: boolean; camera: boolean; onPress: () => void }) {
  const lift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) { lift.setValue(on ? 1 : 0); return undefined; }
    const a = Animated.spring(lift, { toValue: on ? 1 : 0, friction: 5, tension: 220, useNativeDriver: NATIVE });
    a.start();
    return () => a.stop();
  }, [on, still, lift]);
  const tap = useMemo(() => Gesture.Tap().runOnJS(true).onEnd((_e, ok) => { if (ok) onPress(); }), [onPress]);
  return (
    <GestureDetector gesture={tap}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={r.label}
        style={[styles.opt, {
          opacity: rise,
          transform: [
            { translateY: Animated.add(rise.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }), lift.interpolate({ inputRange: [0, 1], outputRange: [0, -12] })) },
            { scale: Animated.multiply(rise.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }), lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] })) },
          ],
        }]}
        testID={`cheer-opt-${r.key}`}
      >
        <Animated.View pointerEvents="none" style={[styles.tip, { opacity: lift }]}>
          <Txt variant="caption" tone="textOnPrimary" numberOfLines={1} fixed>{r.label}</Txt>
        </Animated.View>
        {r.key === MORE ? (
          <View style={[styles.more, camera && styles.moreCamera]}><Icon name="add" size={22} tone={camera ? 'onCamera' : 'text'} /></View>
        ) : (
          <Text style={styles.optEmoji} allowFontScaling={false}>{r.emoji}</Text>
        )}
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * Any emoji (founder, 27 Dec 2026): a sheet with the keyboard up, so the phone's own emoji key is one tap away. The
 * first emoji typed is sent at once; text is refused with a word why. Your recent ones and a few garden favourites are
 * one tap each, so it works without the keyboard too.
 */
function EmojiPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (emoji: string) => void }) {
  const t = useT();
  const recent = usePrefs((s) => s.recentEmoji);
  const [text, setText] = useState('');
  const [bad, setBad] = useState(false);
  const [focused, setFocused] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput> | null>(null);
  // Fresh each time it opens; the keyboard comes up once the sheet has risen (autoFocus alone is unreliable in an
  // Android modal), and goes down with it.
  useEffect(() => {
    if (!visible) { Keyboard.dismiss(); return undefined; }
    setText(''); setBad(false);
    const id = setTimeout(() => input.current?.focus(), 320);
    return () => clearTimeout(id);
  }, [visible]);
  const typed = (v: string) => {
    const e = firstEmoji(v);
    if (e) { setText(''); setBad(false); onPick(e); return; }
    setText(v);
    setBad(v.trim().length > 0);
  };
  const row = (title: string, items: readonly string[], id: string) => (
    <View style={styles.pickRow}>
      <Txt variant="smallStrong" tone="textMuted">{title}</Txt>
      <View style={styles.pickItems}>
        {items.map((e) => (
          <Pressable
            key={e}
            onPress={() => onPick(e)}
            accessibilityRole="button"
            accessibilityLabel={t('cheer.any.send', { emoji: e })}
            hitSlop={3}
            style={({ pressed }) => [styles.pickItem, pressed && styles.pickItemPressed]}
            testID={`cheer-any-${id}-${e}`}
          >
            <Text style={styles.pickEmoji} allowFontScaling={false}>{e}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title={t('cheer.any.title')}>
      <View style={styles.pick}>
        <TextInput
          ref={input}
          value={text}
          onChangeText={typed}
          placeholder={t('cheer.any.placeholder')}
          placeholderTextColor={colors.textFaint}
          autoCorrect={false}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={24}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          // The app's fields: a hairline, black when focused, red for a refusal (Form.tsx).
          style={[styles.pickInput, { borderColor: bad ? colors.danger : focused ? colors.text : colors.border, borderWidth: focused || bad ? 1.5 : 1 }, !text && styles.pickEmpty]}
          accessibilityLabel={t('cheer.any.input')}
          accessibilityHint={t('cheer.any.hint')}
          testID="cheer-any-input"
        />
        <Txt variant="small" tone={bad ? 'danger' : 'textMuted'} align="center" accessibilityLiveRegion="polite">{bad ? t('cheer.any.notEmoji') : t('cheer.any.hint')}</Txt>
        {recent.length ? row(t('cheer.any.recent'), recent, 'recent') : null}
        {row(t('cheer.any.suggested'), SUGGESTED_EMOJI, 'suggested')}
      </View>
    </Sheet>
  );
}

/** The picked sticker flies from its place in the tray down into the button, along a small arc. */
function Flyer({ emoji, from, trayLeft, to, onDone }: { emoji: string; from: number; trayLeft: number; to: number; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const done = useLatest(onDone);
  useEffect(() => {
    const a = Animated.timing(t, { toValue: 1, duration: 420, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: NATIVE });
    a.start(({ finished }) => { if (finished) done.current(); });
    return () => a.stop();
  }, [t, done]);
  const x0 = trayLeft + PAD + from * OPT + OPT / 2, y0 = -(GAP_UP + TRAY_H / 2);
  const x1 = to, y1 = BTN_H / 2;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.flyer, {
        left: x0 - 20, top: y0 - 20,
        transform: [
          { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, x1 - x0] }) },
          { translateY: t.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, Math.min(0, y1 - y0) - 26, y1 - y0] }) },
          { scale: t.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1.45, 1.25, 0.55] }) },
        ],
      }]}
    >
      <Text style={styles.flyEmoji} allowFontScaling={false}>{emoji}</Text>
    </Animated.View>
  );
}

/** A small ring of copies flung outward and fading, around (x, y) of its parent. */
export const Burst = memo(function Burst({ emoji, x, y, size, count, reach, onDone }: { emoji: string; x: number; y: number; size: number; count: number; reach: number; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const spread = useMemo(() => Array.from({ length: count }, (_, i) => {
    const a = (Math.PI * 2 * i) / count + ((i * 37) % 10) / 20;   // even ring, a little uneven
    const d = reach * (0.75 + ((i * 53) % 10) / 25);
    return { dx: Math.cos(a) * d, dy: Math.sin(a) * d - reach * 0.35, s: 0.6 + ((i * 29) % 10) / 20 };
  }), [count, reach]);
  const done = useLatest(onDone);
  useEffect(() => {
    const a = Animated.timing(t, { toValue: 1, duration: 720, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: NATIVE });
    a.start(() => done.current());
    return () => a.stop();
  }, [t, done]);
  return (
    <View pointerEvents="none" style={[styles.burst, { left: x, top: y }]}>
      {spread.map((p, i) => (
        <Animated.Text
          key={i}
          allowFontScaling={false}
          style={[styles.particle, { width: size * 1.7, fontSize: size, lineHeight: Math.round(size * 1.35), marginLeft: -size * 0.85, marginTop: -size * 0.68,
            opacity: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
            transform: [
              { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
              { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, p.dy] }) },
              { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.3, p.s] }) },
            ] }]}
        >
          {emoji}
        </Animated.Text>
      ))}
    </View>
  );
});

/**
 * A photo you can double-tap to cheer (Instagram's like): a big sticker pops in the middle with a burst, then lifts
 * and fades. A single tap still opens the photo's page (after the short wait a double-tap needs). Pass the sticker to
 * show: the default for a new cheer, or today's pick when already cheered (then `onCheer` only says so).
 */
export function DoubleTapCheer({ emoji, onCheer, onPress, children, testID = 'cheer-photo' }: {
  emoji: string;
  onCheer: () => void;
  onPress?: () => void;
  children: ReactNode;
  testID?: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const still = useStill();
  const [shot, setShot] = useState(0);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const gesture = useMemo(() => {
    const two = Gesture.Tap().runOnJS(true).numberOfTaps(2).maxDelay(260).onEnd((_e, ok) => {
      if (!ok) return;
      closeCheerTray();
      tapFeedback('medium', lite);
      if (!still) setShot(Date.now());
      onCheer();
    });
    const one = Gesture.Tap().runOnJS(true).onEnd((_e, ok) => { if (ok) { closeCheerTray(); onPress?.(); } });
    return Gesture.Exclusive(two, one);
  }, [onCheer, onPress, lite, still]);
  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} testID={testID}>
        {children}
        {shot ? <BigPop key={shot} emoji={emoji} w={box.w} h={box.h} onDone={() => setShot(0)} /> : null}
      </View>
    </GestureDetector>
  );
}

function BigPop({ emoji, w, h, onDone }: { emoji: string; w: number; h: number; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const done = useLatest(onDone);
  const [burst, setBurst] = useState(true);
  useEffect(() => {
    const a = Animated.sequence([
      Animated.spring(t, { toValue: 1, friction: 4.2, tension: 150, useNativeDriver: NATIVE }),
      Animated.delay(260),
      Animated.timing(t, { toValue: 2, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }),
    ]);
    a.start(() => done.current());
    return () => a.stop();
  }, [t, done]);
  // The sticker sits in a box well wider and taller than its glyph: Android draws emoji wider than their font size
  // and with tall ascents, so a tight box cuts their edges (founder, 24 Dec 2026).
  const S = 96;
  const BOX = Math.round(S * 1.6);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {burst ? <Sprinkle x={w / 2} y={h / 2} count={14} reach={Math.min(64, w / 5)} onDone={() => setBurst(false)} /> : null}
      <Animated.View
        style={[styles.big, { width: BOX, height: BOX, left: w / 2 - BOX / 2, top: h / 2 - BOX / 2,
          opacity: t.interpolate({ inputRange: [0, 0.2, 1, 2], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, -48] }) },
            { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['-12deg', '0deg'] }) },
            { scale: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0.2, 1, 0.7] }) },
          ] }]}
      >
        <Text allowFontScaling={false} style={[styles.bigEmoji, { fontSize: S, lineHeight: Math.round(S * 1.3) }]}>{emoji}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { zIndex: 4, elevation: 4, alignSelf: 'flex-start' },
  btn: { height: BTN_H, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, borderRadius: radius.pill, alignSelf: 'flex-start' },
  btnLight: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  btnOn: { backgroundColor: colors.accentSoft, borderColor: colors.cheerOnBorder },
  btnCamera: { backgroundColor: colors.cameraControl },
  btnCameraOn: { backgroundColor: colors.accent },
  wrapGlass: { alignSelf: 'auto' },
  glass: {
    width: BTN_H, height: BTN_H, borderRadius: BTN_H / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.cheerGlass, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.cheerGlassEdge,
  },
  glassOn: { backgroundColor: colors.cheerGlassOn, borderColor: colors.cheerGlassOn },
  round: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  roundMuted: { backgroundColor: colors.surfaceMuted, borderColor: colors.surfaceMuted },
  roundOn: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
  btnEmoji: { fontSize: EMOJI, lineHeight: Math.round(EMOJI * 1.35), width: Math.round(EMOJI * 1.5), textAlign: 'center', includeFontPadding: false },
  catcher: { position: 'absolute', left: -12, top: -(GAP_UP + TRAY_H + 40), height: GAP_UP + TRAY_H + 40 + BTN_H + 24 },
  tray: {
    position: 'absolute', bottom: BTN_H + GAP_UP, height: TRAY_H, padding: PAD, flexDirection: 'row',
    borderRadius: TRAY_H / 2, backgroundColor: colors.surface, ...shadow.float, zIndex: 6, elevation: 8,
  },
  trayCamera: { backgroundColor: colors.cheerTrayCamera },
  trayLeft: { left: 0, transformOrigin: `${BTN_H / 2}px 100%` },
  trayRight: { right: 0, transformOrigin: '100% 100%' },
  opt: { width: OPT, height: OPT, alignItems: 'center', justifyContent: 'center' },
  optEmoji: { fontSize: 30, lineHeight: 40, textAlign: 'center', includeFontPadding: false },
  more: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  moreCamera: { backgroundColor: colors.cameraControl },
  pick: { gap: space.md, paddingBottom: space.sm },
  pickInput: { height: 72, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted, color: colors.text, fontSize: 40, textAlign: 'center', paddingVertical: 0, includeFontPadding: false, outlineWidth: 0 },
  // An emoji placeholder can't take a faint colour, so the empty field fades it: it never reads as typed.
  pickEmpty: { opacity: 0.45 },
  pickRow: { gap: space.xs },
  // One even row: up to eight round cells share the width (at most 52 each), so nothing wraps unevenly.
  pickItems: { flexDirection: 'row', gap: 6 },
  pickItem: { flex: 1, maxWidth: 52, aspectRatio: 1, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  pickItemPressed: { transform: [{ scale: 0.92 }], backgroundColor: colors.accentSoft },
  pickEmoji: { fontSize: 22, lineHeight: 30, textAlign: 'center', includeFontPadding: false },
  tip: { position: 'absolute', bottom: OPT + 2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9, backgroundColor: colors.primary, minWidth: 40, alignItems: 'center' },
  flyer: { position: 'absolute', width: 40, height: 40, alignItems: 'center', justifyContent: 'center', zIndex: 7, elevation: 9 },
  flyEmoji: { fontSize: 28, lineHeight: 38, textAlign: 'center', includeFontPadding: false },
  burst: { position: 'absolute', width: 0, height: 0, zIndex: 7, elevation: 9 },
  particle: { position: 'absolute', left: 0, top: 0, textAlign: 'center', includeFontPadding: false },
  big: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  bigEmoji: { textAlign: 'center', includeFontPadding: false },
});
