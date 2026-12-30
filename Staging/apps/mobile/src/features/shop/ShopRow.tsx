import { memo, useCallback } from 'react';
import type { MessageKey, ShopCategory, ShopProduct } from '@nel/shared';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { tapFeedback } from '../../lib/haptics';
import { GroupRow, Icon, type IconName } from '../../ui';
import { openShopProduct } from './openShop';

export const SHOP_CAT_ICON: Record<ShopCategory, IconName> = {
  kits: 'kit-outline',
  seeds: 'seedling-outline',
  soil: 'compost',
  feed: 'leaf-outline',
  pots: 'pot-outline',
  water: 'water-outline',
  tools: 'tools-outline',
};

export const shopCatKey = (c: ShopCategory | 'all'): MessageKey => `shop.cat.${c}` as MessageKey;

/**
 * One product in a ListGroup card, every row the same height: its photo (a placeholder with its category's mark until
 * it loads, or when there is none), its name and category on one line each, and an "opens outside" mark. The full
 * name is in its spoken label. No price, ever (Play policy). A tap opens Amazon; a failure says so in a toast.
 */
export const ShopRow = memo(function ShopRow({ product, tag }: { product: ShopProduct; tag: string }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const name = product.name[locale] || product.name.en;
  const cat = t(shopCatKey(product.category));
  const open = useCallback(async () => {
    tapFeedback('light', lite);
    const r = await openShopProduct(product, tag);
    if (r === 'failed') useToast.getState().show(t('shop.openFailed'), 'problem');
  }, [product, tag, lite, t]);
  return (
    <GroupRow
      testID={`shop-${product.id}`}
      thumb={{ icon: SHOP_CAT_ICON[product.category], uri: product.image ?? null }}
      fixed
      label={name}
      sub={cat}
      onPress={open}
      trailing={<Icon name="open-outside" size={18} tone="textFaint" />}
      accessibilityLabel={`${name}. ${cat}. ${t('shop.open')}`}
    />
  );
});
