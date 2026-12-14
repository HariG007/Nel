import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

type Flag = 'reduceMotion' | 'reduceTransparency';

/** A system accessibility setting, kept live. Platforms without the setting report false. */
export function useSystemFlag(flag: Flag): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    const read = flag === 'reduceMotion' ? AccessibilityInfo.isReduceMotionEnabled : AccessibilityInfo.isReduceTransparencyEnabled;
    read().then((v) => { if (live) setOn(v); }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener(flag === 'reduceMotion' ? 'reduceMotionChanged' : 'reduceTransparencyChanged', (v: boolean) => setOn(v));
    return () => { live = false; sub.remove(); };
  }, [flag]);
  return on;
}
