import { Linking } from 'react-native';
import { isSafeShopUrl, shopUrl, type ShopProduct } from '@nel/shared';

/** Taps within this time of an open are ignored, so a double tap never opens Amazon twice. */
const COOLDOWN_MS = 1200;
let lastOpen = 0;

/**
 * Opens a product on Amazon: the Amazon app when it is installed (Android app links), else the browser. The link is
 * built from the product and checked again here (https, Amazon India host, Nel's tag), so nothing else can open.
 * Resolves to 'opened', 'busy' (a repeat tap) or 'failed'; never throws.
 */
export async function openShopProduct(p: ShopProduct, tag: string): Promise<'opened' | 'busy' | 'failed'> {
  const now = Date.now();
  if (now - lastOpen < COOLDOWN_MS) return 'busy';
  const url = shopUrl(p.link, tag);
  if (!url || !isSafeShopUrl(url)) return 'failed';
  lastOpen = now;
  try {
    await Linking.openURL(url);
    return 'opened';
  } catch {
    lastOpen = 0;
    return 'failed';
  }
}
