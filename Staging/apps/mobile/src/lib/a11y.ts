import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

type Flag = 'reduceMotion' | 'reduceTransparency' | 'screenReader';

const READ: Record<Flag, string> = { reduceMotion: 'isReduceMotionEnabled', reduceTransparency: 'isReduceTransparencyEnabled', screenReader: 'isScreenReaderEnabled' };
const EVENT: Record<Flag, string> = { reduceMotion: 'reduceMotionChanged', reduceTransparency: 'reduceTransparencyChanged', screenReader: 'screenReaderChanged' };

/**
 * A system accessibility setting, kept live. Platforms without the setting (the web has no Reduce
 * Transparency) report false instead of throwing.
 */
export function useSystemFlag(flag: Flag): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    // The web cannot tell whether a screen reader runs (react-native-web always answers yes), so assume not there:
    // web screen readers still get every control and label.
    if (flag === 'screenReader' && Platform.OS === 'web') return;
    let live = true;
    const info = AccessibilityInfo as unknown as Record<string, unknown>;
    const read = info[READ[flag]];
    if (typeof read === 'function') {
      try {
        Promise.resolve((read as () => Promise<boolean>).call(AccessibilityInfo)).then((v) => { if (live) setOn(!!v); }).catch(() => undefined);
      } catch { /* not on this platform */ }
    }
    let sub: { remove?: () => void } | undefined;
    try {
      sub = AccessibilityInfo.addEventListener(EVENT[flag] as 'reduceMotionChanged', (v: boolean) => { if (live) setOn(!!v); });
    } catch { sub = undefined; }
    return () => { live = false; sub?.remove?.(); };
  }, [flag]);
  return on;
}
