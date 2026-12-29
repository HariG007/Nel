import { useMemo } from 'react';
import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { shopPicksFor, type PlantId } from '@nel/shared';
import { useShop } from '../../services';
import { useT } from '../../lib/i18n';
import { FlowSection, ListGroup, Txt } from '../../ui';
import { ShopRow } from './ShopRow';

/**
 * "Grow it with" (founder, 29 Dec 2026): up to three Grow shop picks for one plant (its kit, its seeds, something to
 * grow it in), on the plant's page and when starting it. Extra, never in the way: while loading, offline without a
 * saved shop, on an error or with nothing that fits, it shows nothing at all.
 */
export function ShopPicks({ plant }: { plant: PlantId }) {
  const t = useT();
  const shop = useShop();
  const picks = useMemo(() => (shop.data ? shopPicksFor(shop.data.products, plant) : []), [shop.data, plant]);
  if (!shop.data || picks.length === 0) return null;
  const tag = shop.data.tag;
  return (
    <FlowSection
      title={t('shop.picks.title')}
      action={(
        <Pressable onPress={() => router.push('/shop')} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('shop.picks.all')} testID="shop-picks-all">
          <Txt variant="smallStrong" tone="accentText">{t('shop.picks.all')}</Txt>
        </Pressable>
      )}
    >
      <ListGroup label={t('shop.picks.title')}>
        {picks.map((p) => <ShopRow key={p.id} product={p} tag={tag} />)}
      </ListGroup>
    </FlowSection>
  );
}
