import { Children, createContext, isValidElement, useContext, useEffect, useRef, useState, type ComponentRef, type ReactElement, type ReactNode } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, TextInput, View, type KeyboardTypeOptions, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { bodyFontFor, color as colors, radius, space, touchTarget, type Locale } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { tapFeedback } from '../lib/haptics';
import { Txt } from './Text';
import { Icon, type IconName } from './Icon';
import { Pop, useShake, useStill } from './Motion';

/*
 * Form pieces for onboarding and settings. Patterns follow gluestack-ui's Input and FormControl and
 * React Native Reusables' RadioGroup (MIT), rebuilt on Nel tokens: label above, helper or error below,
 * a black border on focus, red only for errors.
 */

const FIELD_H = 56;

export interface TextFieldProps {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  prefix?: string; // "+91"
  helper?: string;
  error?: string | null;
  keyboardType?: KeyboardTypeOptions;
  maxLength?: number;
  autoFocus?: boolean;
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  editable?: boolean;
  /** A few lines of free text (feedback, notes): grows from 4 lines, text starts at the top. */
  multiline?: boolean;
  /** Shown at the right under the field, e.g. "120 of 1,000"; turns red with `over`. */
  counter?: string;
  over?: boolean;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  testID?: string;
}

export function TextField(p: TextFieldProps) {
  const locale = usePrefs((s) => s.locale);
  const large = usePrefs((s) => s.largeText);
  const [focused, setFocused] = useState(false);
  const border = p.error ? colors.danger : focused ? colors.text : colors.border;
  return (
    <View style={styles.field}>
      <Txt variant="smallStrong">{p.label}</Txt>
      <View style={[styles.box, p.multiline && styles.boxMulti, { borderColor: border, borderWidth: focused || p.error ? 1.5 : 1, opacity: p.editable === false ? 0.6 : 1 }]}>
        {p.prefix ? (
          <View style={styles.prefix}>
            <Txt variant="bodyStrong">{p.prefix}</Txt>
          </View>
        ) : null}
        <TextInput
          value={p.value}
          onChangeText={p.onChangeText}
          placeholder={p.placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={p.keyboardType}
          maxLength={p.maxLength}
          autoFocus={p.autoFocus}
          autoComplete={p.autoComplete}
          textContentType={p.textContentType}
          returnKeyType={p.returnKeyType}
          onSubmitEditing={p.onSubmitEditing}
          editable={p.editable}
          multiline={p.multiline}
          textAlignVertical={p.multiline ? 'top' : undefined}
          autoCapitalize={p.autoCapitalize}
          autoCorrect={p.autoCapitalize === 'characters' ? false : undefined}
          testID={p.testID}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel={p.label}
          accessibilityHint={p.error ?? p.helper}
          style={[styles.input, p.multiline && styles.inputMulti, { fontFamily: bodyFontFor(locale), fontSize: large ? 20 : 17 }]}
        />
      </View>
      {p.error || p.helper || p.counter ? (
        <View style={styles.under}>
          {p.error ? (
            <View style={[styles.msg, styles.flex]} accessibilityLiveRegion="polite">
              <Icon name="alert-circle-outline" size={16} tone="danger" />
              <Txt variant="small" tone="danger" style={styles.flex}>{p.error}</Txt>
            </View>
          ) : (
            <Txt variant="small" tone="textMuted" style={styles.flex}>{p.helper ?? ''}</Txt>
          )}
          {p.counter ? <Txt variant="small" tone={p.over ? 'danger' : 'textFaint'} accessibilityLiveRegion={p.over ? 'polite' : 'none'}>{p.counter}</Txt> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * A search box that filters as you type (Help): a search icon, the words, and a clear button once there are any.
 * The field is a real input with the "search" role, so the keyboard shows a search key.
 */
export function SearchField({ value, onChangeText, placeholder, clearLabel, testID, autoFocus, onSubmit, action }: {
  value: string; onChangeText: (v: string) => void; placeholder: string; clearLabel: string; testID?: string; autoFocus?: boolean; onSubmit?: () => void;
  /** One quiet icon at the field's end that refines the search (a filter); a dot shows it is set. */
  action?: { icon: IconName; label: string; on?: boolean; onPress: () => void; testID?: string };
}) {
  const locale = usePrefs((s) => s.locale);
  const large = usePrefs((s) => s.largeText);
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.box, styles.searchBox, { borderColor: focused ? colors.text : colors.border, borderWidth: focused ? 1.5 : 1 }]}>
      <Icon name="search-outline" size={18} tone="textMuted" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        autoCorrect={false}
        autoFocus={autoFocus}
        onSubmitEditing={onSubmit}
        accessibilityRole="search"
        accessibilityLabel={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        testID={testID}
        style={[styles.input, styles.searchInput, { fontFamily: bodyFontFor(locale), fontSize: large ? 20 : 17 }]}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} hitSlop={12} accessibilityRole="button" accessibilityLabel={clearLabel} style={styles.clear}>
          <Icon name="close" size={16} tone="textMuted" />
        </Pressable>
      ) : null}
      {action ? (
        <>
          <View style={styles.searchRule} />
          <Pressable
            onPress={action.onPress}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            testID={action.testID}
            style={({ pressed }) => [styles.searchAction, pressed && styles.searchActionPressed]}
          >
            <Icon name={action.icon} size={20} tone={action.on ? 'text' : 'textMuted'} />
            {action.on ? <View style={styles.searchDot} /> : null}
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

/**
 * One-time code: six boxes over a single input, so SMS autofill (Android "sms-otp", iOS "oneTimeCode")
 * and paste work. Calls onComplete when all digits are in.
 */
export function OtpInput({ value, onChange, onComplete, label, error, success, length = 6, disabled }: {
  value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; label: string; error?: boolean;
  /** The code was right: the boxes turn green one after another before the next screen. */
  success?: boolean; length?: number; disabled?: boolean;
}) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [wrongs, setWrongs] = useState(0);
  const lite = usePrefs((s) => s.lite);
  useEffect(() => { if (error) { setWrongs((n) => n + 1); tapFeedback('medium', lite); } }, [error]); // eslint-disable-line react-hooks/exhaustive-deps
  const shake = useShake(wrongs);
  const digits = value.split('');
  return (
    <Pressable onPress={() => ref.current?.focus()} accessible={false}>
      <Animated.View style={[styles.otpRow, { transform: [{ translateX: shake }] }]}>
        {Array.from({ length }, (_, i) => {
          const active = focused && !success && i === Math.min(value.length, length - 1);
          return <OtpBox key={i} digit={digits[i]} active={active} error={!!error} success={!!success} index={i} />;
        })}
      </Animated.View>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(v) => {
          const clean = v.replace(/\D/g, '').slice(0, length);
          onChange(clean);
          if (clean.length === length) onComplete?.(clean);
        }}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={length}
        autoFocus
        editable={!disabled && !success}
        caretHidden
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        accessibilityLabel={label}
        style={styles.otpInput}
      />
    </Pressable>
  );
}

/** One code box: its digit pops in; a right code turns it green in a left-to-right wave. */
function OtpBox({ digit, active, error, success, index }: { digit?: string; active: boolean; error: boolean; success: boolean; index: number }) {
  const still = useStill();
  const ok = useRef(new Animated.Value(success ? 1 : 0)).current;
  useEffect(() => {
    if (!success) { ok.setValue(0); return; }
    if (still) { ok.setValue(1); return; }
    Animated.sequence([Animated.delay(index * 55), Animated.spring(ok, { toValue: 1, useNativeDriver: false, tension: 200, friction: 12 })]).start();
  }, [success, still, index, ok]);
  const border = error ? colors.danger : active ? colors.text : colors.border;
  return (
    <Animated.View
      style={[styles.otpBox, {
        borderWidth: error || active ? 1.5 : 1,
        borderColor: ok.interpolate({ inputRange: [0, 1], outputRange: [border, colors.accent] }),
        backgroundColor: ok.interpolate({ inputRange: [0, 1], outputRange: [colors.surface, colors.accentSoft] }),
        transform: [{ scale: ok.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1.08, 1] }) }],
      }]}
    >
      {digit ? <Pop key={digit + index} from={0.6}><Txt variant="h2" fixed>{digit}</Txt></Pop> : null}
    </Animated.View>
  );
}

/**
 * A dropdown (founder, 25 Dec 2026): looks like a text field with the chosen value and a chevron; a tap opens the
 * choices right under it (no second sheet on top of a sheet), grouped under small headings, the chosen one ticked;
 * picking one closes it. The list scrolls on its own when it is long. Screen readers hear it as a button that
 * expands, then each choice as a radio.
 */
export function SelectField<K extends string>({ label, value, groups, onChange, helper, testID }: {
  label: string;
  value: K;
  groups: ReadonlyArray<{ title?: string; options: ReadonlyArray<{ key: K; label: string }> }>;
  onChange: (k: K) => void;
  helper?: string;
  testID?: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const still = useStill();
  const [open, setOpen] = useState(false);
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) { turn.setValue(open ? 1 : 0); return; }
    Animated.timing(turn, { toValue: open ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }, [open, still, turn]);
  const current = groups.flatMap((g) => g.options).find((o) => o.key === value);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  return (
    <View style={styles.field}>
      <Txt variant="smallStrong">{label}</Txt>
      <Pressable
        onPress={() => { tapFeedback('light', lite); setOpen((o) => !o); }}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? ''}`}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        testID={testID}
        style={({ pressed }) => [styles.box, styles.select, { borderColor: open ? colors.text : colors.border, borderWidth: open ? 1.5 : 1, opacity: pressed ? 0.85 : 1 }]}
      >
        <Txt style={styles.flex} numberOfLines={1}>{current?.label ?? ''}</Txt>
        <Animated.View style={{ transform: [{ rotate }] }}><Icon name="chevron-down" size={22} tone="textMuted" /></Animated.View>
      </Pressable>
      {open ? (
        <View style={styles.menu}>
          <ScrollView nestedScrollEnabled style={styles.menuScroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
            {groups.map((g, gi) => (
              <View key={g.title ?? gi} accessibilityRole="radiogroup" accessibilityLabel={g.title ?? label}>
                {g.title ? <Txt variant="caption" tone="textMuted" style={styles.menuHead}>{g.title}</Txt> : null}
                {g.options.map((o) => {
                  const on = o.key === value;
                  return (
                    <Pressable
                      key={o.key}
                      onPress={() => { tapFeedback('light', lite); setOpen(false); if (!on) onChange(o.key); }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on, selected: on }}
                      aria-checked={on}
                      accessibilityLabel={o.label}
                      style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && styles.optionPressed]}
                    >
                      <Txt variant={on ? 'bodyStrong' : 'body'} style={styles.flex}>{o.label}</Txt>
                      {on ? <Icon name="checkmark" size={20} tone="accentText" /> : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {helper ? <Txt variant="small" tone="textMuted">{helper}</Txt> : null}
    </View>
  );
}

/** Where a row sits in its ChoiceGroup: its place, and whether the row above it is picked (that rule hides). */
type ChoicePlace = { index: number; prevSelected: boolean };
const ChoicePlaceContext = createContext<ChoicePlace | null>(null);

/**
 * Raised pick (30 Dec 2026): a group of choices sits in a soft sunken tray with a faint rule between rows, and
 * the picked row rises out of it as a white card. Wrap every list of ChoiceRows in this. A ChoiceRow used alone
 * draws its own one-row tray, so it looks the same anywhere.
 */
export function ChoiceGroup({ children, radio = true, label, style, testID }: {
  children: ReactNode;
  /** One answer (a radio group). False for a list of checkboxes. */
  radio?: boolean;
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const rows = Children.toArray(children).filter(isValidElement) as ReactElement<{ selected?: boolean }>[];
  return (
    <View accessibilityRole={radio ? 'radiogroup' : undefined} accessibilityLabel={label} style={[styles.well, style]} testID={testID}>
      {rows.map((row, i) => (
        <ChoicePlaceContext.Provider key={row.key ?? i} value={{ index: i, prevSelected: i > 0 && !!rows[i - 1]!.props.selected }}>
          {row}
        </ChoicePlaceContext.Provider>
      ))}
    </View>
  );
}

type ChoiceRowProps = {
  label: string; sub?: string; selected: boolean; onPress: () => void; role?: 'radio' | 'checkbox'; left?: ReactNode; testLabel?: string;
  /** Draw the label in this script's font whatever the app language (language names in their own script). */
  script?: Locale;
  /** Shown but not choosable (faded, announced as disabled). */
  disabled?: boolean;
};

/**
 * A big selectable row (radio or checkbox). The whole row is the touch target. Picking it lifts a white card
 * under it and fills the mark soft green with a green tick; a press first sinks it a touch and warms it. Every motion runs
 * on the native driver, and none of it in Lite mode or with Reduce Motion (the end state shows at once).
 */
export function ChoiceRow(props: ChoiceRowProps) {
  const place = useContext(ChoicePlaceContext);
  const row = <ChoiceRowInner {...props} index={place?.index ?? 0} prevSelected={place?.prevSelected ?? false} />;
  return place ? row : <View style={styles.well}>{row}</View>;
}

const RISE = { damping: 19, stiffness: 300, mass: 0.9, useNativeDriver: true } as const;

function ChoiceRowInner({ label, sub, selected, onPress, role = 'radio', left, testLabel, script, disabled = false, index, prevSelected }: ChoiceRowProps & ChoicePlace) {
  const lite = usePrefs((s) => s.lite);
  const still = useStill();
  const rise = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const press = useRef(new Animated.Value(0)).current;
  const rule = useRef(new Animated.Value(selected || prevSelected ? 0 : 1)).current;
  const showRule = !selected && !prevSelected;
  useEffect(() => {
    if (still) { rise.setValue(selected ? 1 : 0); return; }
    const a = Animated.spring(rise, { toValue: selected ? 1 : 0, ...RISE });
    a.start();
    return () => a.stop();
  }, [selected, still, rise]);
  useEffect(() => {
    if (still) { rule.setValue(showRule ? 1 : 0); return; }
    const a = Animated.timing(rule, { toValue: showRule ? 1 : 0, duration: 160, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [showRule, still, rule]);
  const sink = (on: boolean) => {
    if (still) { press.setValue(0); return; }
    Animated.spring(press, { toValue: on ? 1 : 0, damping: 22, stiffness: 420, mass: 0.6, useNativeDriver: true }).start();
  };
  const card = rise.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const markIn = rise.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  return (
    <Pressable
      onPress={() => { if (disabled) return; tapFeedback('light', lite); onPress(); }}
      onPressIn={() => { if (!disabled) sink(true); }}
      onPressOut={() => sink(false)}
      disabled={disabled}
      accessibilityRole={role}
      accessibilityState={{ checked: selected, disabled }}
      aria-checked={selected}
      accessibilityLabel={testLabel ?? (sub ? `${label}, ${sub}` : label)}
      style={[styles.choiceHit, disabled && styles.choiceOff]}
    >
      {index > 0 ? <Animated.View pointerEvents="none" style={[styles.choiceRule, { opacity: rule }]} /> : null}
      <Animated.View style={[styles.choice, { transform: [{ scale: press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.98] }) }] }]}>
        <Animated.View pointerEvents="none" style={[styles.choiceFill, styles.choiceWarm, { opacity: press.interpolate({ inputRange: [0, 1], outputRange: [0, 0.5] }) }]} />
        <Animated.View pointerEvents="none" style={[styles.choiceFill, styles.choiceCard, { opacity: card, transform: [{ scale: rise.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }]} />
        {left}
        <View style={styles.flex}>
          <Txt variant="bodyStrong" style={script && script !== 'en' ? { fontFamily: bodyFontFor(script), fontWeight: '600', lineHeight: 28 } : undefined}>{label}</Txt>
          {sub ? <Txt variant="small" tone="textMuted">{sub}</Txt> : null}
        </View>
        <View style={role === 'radio' ? styles.radio : styles.check}>
          <Animated.View style={[role === 'radio' ? styles.radioOn : styles.checkOn, { opacity: card, transform: [{ scale: markIn }] }]}>
            <Icon name="checkmark" size={15} tone="accentText" />
          </Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Minus / value / plus. Announced as an adjustable control so screen readers can swipe up and down.
 */
export function Stepper({ value, min, max, onChange, label, decLabel, incLabel }: {
  value: number; min: number; max: number; onChange: (v: number) => void; label: string; decLabel: string; incLabel: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const set = (v: number) => {
    const next = Math.max(min, Math.min(max, v));
    if (next !== value) { tapFeedback('light', lite); onChange(next); }
  };
  return (
    <View
      style={styles.stepper}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
    >
      <Pressable onPress={() => set(value - 1)} disabled={value <= min} accessibilityRole="button" accessibilityLabel={decLabel} hitSlop={6}
        style={({ pressed }) => [styles.stepBtn, { opacity: value <= min ? 0.35 : pressed ? 0.6 : 1 }]}>
        <Icon name="remove" size={22} />
      </Pressable>
      <Txt variant="bodyStrong" align="center" style={styles.flex}>{label}</Txt>
      <Pressable onPress={() => set(value + 1)} disabled={value >= max} accessibilityRole="button" accessibilityLabel={incLabel} hitSlop={6}
        style={({ pressed }) => [styles.stepBtn, { opacity: value >= max ? 0.35 : pressed ? 0.6 : 1 }]}>
        <Icon name="add" size={22} />
      </Pressable>
    </View>
  );
}

/** Thin "or" divider between sign-in options. */
export function OrDivider({ label }: { label: string }) {
  return (
    <View style={styles.or} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.line} />
      <Txt variant="small" tone="textMuted">{label}</Txt>
      <View style={styles.line} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: 6 },
  searchBox: { paddingLeft: space.md, gap: 2 },
  searchInput: { paddingHorizontal: space.xs },
  clear: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', marginRight: space.xs },
  searchRule: { width: StyleSheet.hairlineWidth, height: 24, backgroundColor: colors.border },
  searchAction: { width: 48, height: FIELD_H - 8, alignItems: 'center', justifyContent: 'center', marginRight: 2, borderRadius: radius.sm },
  searchActionPressed: { opacity: 0.6 },
  searchDot: { position: 'absolute', top: 12, right: 11, width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.surface },
  box: { minHeight: FIELD_H, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, borderCurve: 'continuous', overflow: 'hidden' },
  prefix: { alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: space.md, borderRightWidth: 1, borderRightColor: colors.border },
  // The box draws the focus ring (its border darkens), so the web's own outline stays off.
  input: { flex: 1, alignSelf: 'stretch', paddingHorizontal: space.md, color: colors.text, minHeight: FIELD_H, outlineWidth: 0 },
  boxMulti: { alignItems: 'stretch' },
  inputMulti: { minHeight: 128, maxHeight: 240, paddingTop: 14, paddingBottom: 14 },
  under: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  msg: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  otpRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  otpBox: { flex: 1, maxWidth: 56, height: 60, borderRadius: radius.md, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  otpInput: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.011, color: colors.surface, fontSize: 1 },
  select: { paddingHorizontal: space.md, gap: space.sm },
  menu: { backgroundColor: colors.surface, borderRadius: radius.md, borderCurve: 'continuous', borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  menuScroll: { maxHeight: 300, paddingVertical: space.xxs },
  menuHead: { paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: space.xxs },
  option: { minHeight: Math.max(48, touchTarget), flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: 10 },
  optionOn: { backgroundColor: colors.accentSoft },
  optionPressed: { backgroundColor: colors.surfaceMuted },
  well: { padding: 4, borderRadius: radius.md + 4, borderCurve: 'continuous', backgroundColor: colors.well },
  choiceHit: { borderRadius: radius.md, borderCurve: 'continuous' },
  choiceOff: { opacity: 0.45 },
  choice: { minHeight: Math.max(56, touchTarget), flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md - 2, paddingVertical: 12, borderRadius: radius.md, borderCurve: 'continuous' },
  choiceFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.md, borderCurve: 'continuous' },
  choiceWarm: { backgroundColor: colors.bgRaised },
  choiceCard: { backgroundColor: colors.surface },
  choiceRule: { position: 'absolute', top: 0, left: space.md - 2, right: space.md - 2, height: 1, backgroundColor: colors.wellLine },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  radioOn: { position: 'absolute', top: -1.5, left: -1.5, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' },
  checkOn: { position: 'absolute', top: -1.5, left: -1.5, width: 24, height: 24, borderRadius: 7, backgroundColor: colors.accentTint, alignItems: 'center', justifyContent: 'center' },
  or: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.md, borderCurve: 'continuous', padding: 6, borderWidth: 1, borderColor: colors.border },
  stepBtn: { width: touchTarget, height: touchTarget, borderRadius: touchTarget / 2, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
});
