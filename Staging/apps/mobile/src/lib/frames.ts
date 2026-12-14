import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { base64ToBytes, type Pixels } from '@nel/shared';

/**
 * Phone (Android and iOS): shrink a snap to a few dozen pixels on the native side, then decode that tiny JPEG
 * in JavaScript for the capture checks (PRD 5.1). Returns null if anything fails; the server still checks.
 * The web build uses frames.web.ts instead.
 */
export async function readPixels(uri: string, width: number): Promise<Pixels | null> {
  try {
    const context = ImageManipulator.manipulate(uri);
    context.resize({ width });
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
    if (!saved.base64) return null;
    const raw = decode(base64ToBytes(saved.base64), { useTArray: true, formatAsRGBA: true });
    return raw.width > 0 && raw.height > 0 ? { width: raw.width, height: raw.height, data: raw.data } : null;
  } catch {
    return null;
  }
}
