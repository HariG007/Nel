import { Linking, Platform } from 'react-native';
import * as Location from 'expo-location';
import { areaForCoords, type AreaLabel } from '@nel/shared';

export type ApproxAreaResult =
  | { ok: true; area: AreaLabel }
  | { ok: false; reason: 'denied' | 'unavailable' | 'timeout' };

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), ms))]);

/**
 * One approximate fix, turned into a hub label on the phone. The coordinate is dropped right here and is
 * never stored or sent (PRD 13.2, 15.5). Low accuracy is enough and is kinder to the battery.
 */
export async function approximateArea(): Promise<ApproxAreaResult> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return { ok: false, reason: 'denied' };
    const last = await Location.getLastKnownPositionAsync({ maxAge: 30 * 60 * 1000 }).catch(() => null);
    const fix = last ?? (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }), 12000));
    if (fix === 'timeout') return { ok: false, reason: 'timeout' };
    if (!fix) return { ok: false, reason: 'unavailable' };
    const area = areaForCoords(fix.coords.latitude, fix.coords.longitude);
    return area ? { ok: true, area } : { ok: false, reason: 'unavailable' };
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
}

/** Phone settings, so a "denied forever" permission can be turned back on. Not available on web. */
export function openPhoneSettings(): void {
  if (Platform.OS === 'web') return;
  Linking.openSettings().catch(() => undefined);
}
