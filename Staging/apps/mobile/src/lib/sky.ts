import { useEffect, useState } from 'react';
import { dayPhase, HUBS, nextPhaseChange, type DayPhase } from '@nel/shared';
import { useSkyPreview } from '../state/skyPreview';
import { useAppActive } from './live';

/**
 * The part of the day at the grower's city, from the sun there (city level only, never a finer place). It wakes
 * exactly when the next part starts (never more than an hour away), and again when the app comes back, so it
 * follows the phone's real time whatever its time zone, with no polling.
 */
export function useDayPhase(city: string | null | undefined): DayPhase {
  const override = useSkyPreview((s) => s.phase);
  const hub = city ? HUBS.find((h) => h.city === city) : undefined;
  const lat = hub?.lat;
  const lng = hub?.lng;
  const active = useAppActive();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (active) setNow(Date.now()); }, [active]);
  useEffect(() => {
    if (!active) return undefined;
    const wait = Math.max(1000, nextPhaseChange(new Date(now), lat, lng) - Date.now() + 500);
    const timer = setTimeout(() => setNow(Date.now()), wait);
    return () => clearTimeout(timer);
  }, [active, now, lat, lng]);
  return override ?? dayPhase(new Date(now), lat, lng);
}
