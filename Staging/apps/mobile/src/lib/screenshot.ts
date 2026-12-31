import { Platform } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';

/**
 * A picture of a whole page, handed to the share sheet (Save image, WhatsApp, Drive…) (S57, founder 31 Dec 2026:
 * no data export, a screenshot instead). Drawn on the phone from the page's own views: nothing is uploaded.
 * One at a time; a capture that hangs gives up after a while, so the button never stays stuck.
 */
export type ShotOutcome = 'shared' | 'unsupported' | 'failed' | 'busy';

const TIMEOUT_MS = 15_000;
let busy = false;

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
    p.then((v) => { clearTimeout(timer); resolve(v); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

/** `target`: the page's root view (a ref's current value); anything else is refused before the capture. */
export async function shareScreenshot(target: unknown, title: string): Promise<ShotOutcome> {
  if (busy) return 'busy';
  if (!target || Platform.OS === 'web') return 'unsupported';
  busy = true;
  try {
    if (!(await Sharing.isAvailableAsync())) return 'unsupported';
    const uri = await withTimeout(captureRef(target as Parameters<typeof captureRef>[0], { format: 'png', quality: 1, result: 'tmpfile' }));
    if (typeof uri !== 'string' || !uri) return 'failed';
    await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: title, UTI: 'public.png' });
    return 'shared';
  } catch {
    return 'failed';
  } finally {
    busy = false;
  }
}
