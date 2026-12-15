import { reelFrames, type HarvestResult } from '@nel/shared';
import type { GlowFrame } from '../../ui';
import { plantPhoto } from '../../lib/photos';

/** The glow-up frames: each counted day, its own photo where one was kept, else the plant's picture and the day's line. */
export function glowFrames(h: HarvestResult): GlowFrame[] {
  return reelFrames(h.reel).map((d) => ({
    day: d.day,
    source: d.photoUrl ? { uri: d.photoUrl } : plantPhoto(h.plantId),
    caption: d.caption,
    real: !!d.photoUrl,
  }));
}
