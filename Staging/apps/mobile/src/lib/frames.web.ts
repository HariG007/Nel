import type { Pixels } from '@nel/shared';

interface Img { src: string; naturalWidth: number; naturalHeight: number; decode(): Promise<void> }
interface Ctx2d { drawImage(i: Img, x: number, y: number, w: number, h: number): void; getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } }
interface Canvas { width: number; height: number; getContext(kind: '2d', o?: { willReadFrequently: boolean }): Ctx2d | null }
interface Dom { document?: { createElement(tag: 'canvas'): Canvas }; Image?: new () => Img }

/**
 * Web preview: the browser draws the snap (a data URL) onto a small canvas and reads its pixels.
 * A picture from another site cannot be read (the canvas is "tainted"), so that returns null.
 */
export async function readPixels(uri: string, width: number): Promise<Pixels | null> {
  try {
    const dom = globalThis as unknown as Dom;
    if (!dom.document || !dom.Image) return null;
    const img = new dom.Image();
    img.src = uri;
    await img.decode();
    if (!img.naturalWidth) return null;
    const height = Math.max(1, Math.round((img.naturalHeight * width) / img.naturalWidth));
    const canvas = dom.document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(img, 0, 0, width, height);
    return { width, height, data: g.getImageData(0, 0, width, height).data };
  } catch {
    return null;
  }
}
