import type { CameraView } from 'expo-camera';
import { assessCapture, FRAME_TIMES_MS, type CaptureAssessment, type CaptureTarget, type Pixels } from '@nel/shared';
import { readPixels } from '../../lib/frames';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * The 3-second hold (PRD 5.1): a quick frame at 0 s and 1.5 s, the full photo at 3 s, one after another (phones
 * refuse overlapping captures). Frames that fail are null. Returns 'cancelled' if the hold was let go or the
 * screen left. No shutter sound, no EXIF (so no GPS ever rides along with a photo).
 */
export async function takeHoldFrames(
  cam: () => CameraView | null,
  opts: { lite: boolean; startedAt: number; cancelled: () => boolean },
): Promise<Array<string | null> | 'cancelled'> {
  const uris: Array<string | null> = [];
  for (let i = 0; i < FRAME_TIMES_MS.length; i++) {
    const wait = (FRAME_TIMES_MS[i] ?? 0) - (Date.now() - opts.startedAt);
    if (wait > 0) await sleep(wait);
    const view = cam();
    if (opts.cancelled() || !view) return 'cancelled';
    const last = i === FRAME_TIMES_MS.length - 1;
    try {
      const pic = await view.takePictureAsync({ quality: last ? (opts.lite ? 0.5 : 0.8) : 0.2, skipProcessing: !last, shutterSound: false, exif: false });
      uris.push(pic?.uri ?? null);
    } catch {
      uris.push(null);
    }
  }
  return opts.cancelled() ? 'cancelled' : uris;
}

export interface CheckedSnap { assessment: CaptureAssessment; photo: string; clipOk: boolean }

/**
 * Quick checks on the phone (light, focus, plant colour, motion, outline match). The latest frame that worked is
 * the photo. Two or more frames make the "clip"; fewer means the clip failed and the photo goes with a soft flag
 * (PRD 16.3). Returns null if no frame worked at all.
 */
export async function checkSnap(uris: Array<string | null>, target: CaptureTarget, ghost: Pixels | null, width: number): Promise<CheckedSnap | null> {
  const photo = [...uris].reverse().find((u): u is string => !!u);
  if (!photo) return null;
  const clipOk = uris.filter(Boolean).length >= 2;
  const frames = await Promise.all(uris.map((u) => (u ? readPixels(u, width) : Promise.resolve(null))));
  const assessment = assessCapture({ frames, plantId: target.plantId, day: target.day, firstSnap: target.firstSnap, ghost, clipOk });
  return { assessment, photo, clipOk };
}
