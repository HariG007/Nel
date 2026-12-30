import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import {
  filterShop, getPlant, normalizeSearch, searchShop, shopCategoriesOf, shopPlantsOf, shopTabOf, space,
  type PlantId, type ShopCategory, type ShopTab,
} from '@nel/shared';
import { failureOf, useShop } from '../src/services';
import { usePrefs } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { selectFeedback } from '../src/lib/haptics';
import { SHOP_CAT_ICON, shopCatKey, ShopRow } from '../src/features/shop/ShopRow';
import {
  Chip, ChipScroll, ChoiceGroup, ChoiceRow, EmptyState, ErrorState, ListGroup, LoadingState, Screen, SearchField, Segmented, Sheet, Txt,
} from '../src/ui';

/** Rows drawn at once; past this the list asks for a search or a filter (a long catalogue never slows the page). */
const SHOW_MAX = 40;

/**
 * Grow shop (founder, 29 Dec 2026; variant 9, search first): a search field with a quiet plant filter icon at its end
 * (it narrows everything below, so it sits with the search; a dot shows it is set), two quiet tabs (single products, whole kits), what is
 * popular in your city or the plant chosen, the products' categories in one sideways row, then one card of products. Each opens Amazon (its app or the browser). No prices, and no affiliate line here: the
 * Amazon Associates statement is in Legal (Terms) and Help. Searched on the phone, so it works offline once loaded.
 */
export default function ShopScreen() {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const shop = useShop();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ShopTab>('products');
  const [cat, setCat] = useState<ShopCategory | 'all'>('all');
  const [plant, setPlant] = useState<PlantId | null>(null);
  const [picking, setPicking] = useState(false);
  const q = useDeferredValue(query);

  const products = shop.data?.products ?? [];
  const tabs = useMemo(() => new Set(products.map((p) => shopTabOf(p.category))), [products]);
  // A tab, category or plant that is no longer stocked falls back to everything, so the list is never empty by mistake.
  const activeTab: ShopTab = tabs.has(tab) ? tab : tabs.has('products') ? 'products' : 'kits';
  const cats = useMemo(() => shopCategoriesOf(products).filter((c) => shopTabOf(c) === 'products'), [products]);
  const activeCat: ShopCategory | 'all' = activeTab === 'products' && cat !== 'all' && cats.includes(cat) ? cat : 'all';
  const plants = useMemo(() => shopPlantsOf(products), [products]);
  const activePlant = plant && plants.includes(plant) ? plant : null;
  const labels = useMemo(() => Object.fromEntries(cats.map((c) => [c, t(shopCatKey(c))])) as Partial<Record<ShopCategory, string>>, [cats, t]);
  const found = useMemo(
    () => searchShop(filterShop(products, { tab: activeTab, category: activeCat, plant: activePlant }), q, 'all', labels),
    [products, activeTab, activeCat, activePlant, q, labels],
  );
  const searching = normalizeSearch(q).length > 0;
  const shown = found.slice(0, SHOW_MAX);
  const city = shop.data?.city ?? null;
  const plantName = activePlant ? getPlant(activePlant).name[locale] : t('shop.plant.any');
  const pickCat = (c: ShopCategory | 'all') => { selectFeedback(lite); setCat(c); };
  const pickPlant = (p: PlantId | null) => { selectFeedback(lite); setPlant(p); setPicking(false); };

  let body;
  if (shop.isPending) body = <LoadingState rows={6} />;
  else if (shop.isError && !shop.data) body = <ErrorState failure={failureOf(shop.error)} onRetry={() => { void shop.refetch(); }} />;
  else if (products.length === 0) body = <EmptyState scene="tray" title={t('shop.emptyTitle')} body={t('shop.emptyBody')} />;
  else {
    body = (
      <>
        {tabs.size > 1 ? (
          <View accessibilityRole="tablist" accessibilityLabel={t('shop.tabs')}>
            <Segmented
              value={activeTab}
              onChange={setTab}
              options={[{ key: 'products', label: t('shop.tab.products') }, { key: 'kits', label: t('shop.tab.kits') }]}
            />
          </View>
        ) : null}
        <View style={styles.line}>
          <Txt variant="smallStrong" tone="textMuted" accessibilityRole="header" accessibilityLiveRegion="polite" numberOfLines={2} style={styles.flex}>
            {searching ? t('shop.results', { q: q.trim().slice(0, 40) }) : activePlant ? t('shop.forPlant', { plant: plantName }) : city ? t('shop.popular', { city }) : t('shop.popularNel')}
          </Txt>
          {activePlant ? (
            <Pressable onPress={() => pickPlant(null)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('shop.plant.clearA11y')} testID="shop-plant-clear">
              <Txt variant="smallStrong" tone="accentText">{t('shop.plant.clear')}</Txt>
            </Pressable>
          ) : null}
        </View>
        {activeTab === 'products' && cats.length > 1 ? (
          <ChipScroll label={t('shop.chips')}>
            <Chip label={t('shop.cat.all')} selected={activeCat === 'all'} onPress={() => pickCat('all')} />
            {cats.map((c) => <Chip key={c} label={t(shopCatKey(c))} icon={SHOP_CAT_ICON[c]} selected={activeCat === c} onPress={() => pickCat(c)} />)}
          </ChipScroll>
        ) : null}
        {shown.length ? (
          <View style={styles.list}>
            <ListGroup label={activeTab === 'kits' ? t('shop.tab.kits') : t('shop.tab.products')}>
              {shown.map((p) => <ShopRow key={p.id} product={p} tag={shop.data!.tag} />)}
            </ListGroup>
            {found.length > shown.length ? (
              <Txt variant="small" tone="textMuted" align="center">{t('shop.more', { shown: shown.length, total: found.length })}</Txt>
            ) : null}
          </View>
        ) : (
          <EmptyState title={searching ? t('shop.none', { q: q.trim().slice(0, 40) }) : t('shop.none', { q: plantName })} body={t('shop.noneBody')} />
        )}
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: t('shop.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => { void shop.refetch(); }} refreshing={shop.isRefetching}>
        <SearchField
          value={query}
          onChangeText={setQuery}
          placeholder={t('shop.search')}
          clearLabel={t('shop.clear')}
          testID="shop-search"
          action={plants.length ? {
            icon: 'options-outline',
            label: activePlant ? t('shop.plant.a11y', { plant: plantName }) : t('shop.plant.button'),
            on: !!activePlant,
            onPress: () => setPicking(true),
            testID: 'shop-plant-filter',
          } : undefined}
        />
        {body}
      </Screen>
      <Sheet visible={picking} onClose={() => setPicking(false)} title={t('shop.plant.title')}>
        <ChoiceGroup>
          <ChoiceRow label={t('shop.plant.any')} selected={!activePlant} onPress={() => pickPlant(null)} />
          {plants.map((id) => (
            <ChoiceRow key={id} label={getPlant(id).name[locale]} selected={activePlant === id} onPress={() => pickPlant(id)} />
          ))}
        </ChoiceGroup>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  flex: { flex: 1, minWidth: 0 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
