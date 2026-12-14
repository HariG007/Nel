import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

type Flag = 'reduceMotion' | 'reduceTransparency';

/**
 * A system accessibility setting, kept live. Platforms without the setting (the web has no Reduce
 * Transparency) report false instead of throwing.
 */
export function useSystemFlag(flag: Flag): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    const info = AccessibilityInfo as unknown as Record<string, unknown>;
    const read = info[flag === 'reduceMotion' ? 'isReduceMotionEnabled' : 'isReduceTransparencyEnabled'];
    if (typeof read === 'function') {
      try {
        Promise.resolve((read as () => Promise<boolean>).call(AccessibilityInfo)).then((v) => { if (live) setOn(!!v); }).catch(() => undefined);
      } catch { /* not on this platform */ }
    }
    let sub: { remove?: () => void } | undefined;
    try {
      sub = AccessibilityInfo.addEventListener(flag === 'reduceMotion' ? 'reduceMotionChanged' : 'reduceTransparencyChanged', (v: boolean) => { if (live) setOn(!!v); });
    } catch { sub = undefined; }
    return () => { live = false; sub?.remove?.(); };
  }, [flag]);
  return on;
}
