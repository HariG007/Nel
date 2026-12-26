import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  DISCOVER_ALL, discoverFacets, discoverPosts, getPlant, LOCALE_LABEL, settleFilter, space,
  type DiscoverFilter, type ListedPost, type Locale, type MessageKey, type PlantId,
} from '@nel/shared';
import { useT } from '../../lib/i18n';
import { usePrefs } from '../../state/prefs';
import { Button, Chip, Sheet, SheetFooter, SheetScrollView, Txt } from '../../ui';

/** Growth order for the stage filter. */
export const STAGE_ORDER = ['sown', 'sprouted', 'first_leaves', 'ready'];

export type Facet = 'plant' | 'stage' | 'language';

/** The words for one filter choice, in the reader's language (languages always in their own script). */
export function useFacetLabel(): (facet: Facet, key: string) => string {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  return (facet, key) =>
    facet === 'plant' ? getPlant(key as PlantId).name[locale]
      : facet === 'stage' ? t(`stage.${key}` as MessageKey)
        : LOCALE_LABEL[key as Locale] ?? key;
}

/**
 * Every Discover filter in a bottom sheet (S12): plant, stage and language. Choices change a draft; "Show N
 * plants" applies it and says how many posts it leads to before you tap; closing the sheet keeps what was there.
 * Each row offers only choices that still lead to posts under the other two.
 */
export function DiscoverFilterSheet({ visible, onClose, items, value, onApply }: {
  visible: boolean;
  onClose: () => void;
  items: readonly ListedPost[];
  value: DiscoverFilter;
  onApply: (f: DiscoverFilter) => void;
}) {
  const t = useT();
  const label = useFacetLabel();
  const [draft, setDraft] = useState<DiscoverFilter>(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const facets = discoverFacets(items, draft, STAGE_ORDER);
  const settled = settleFilter(draft, facets);
  const count = discoverPosts(items, settled).length;
  const rows: Array<{ facet: Facet; title: string; options: Array<{ key: string }> }> = [
    { facet: 'plant', title: t('discover.plant'), options: facets.plant },
    { facet: 'stage', title: t('discover.stage'), options: facets.stage },
    { facet: 'language', title: t('discover.language'), options: facets.language },
  ];
  return (
    <Sheet visible={visible} onClose={onClose} title={t('discover.filters')} scroll={false}>
      <SheetScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {rows.map((r) => (
          <View key={r.facet} style={styles.group} accessibilityLabel={r.title}>
            <Txt variant="smallStrong" tone="textMuted" accessibilityRole="header">{r.title}</Txt>
            <View style={styles.wrap}>
              <Chip label={t('watch.all')} selected={settled[r.facet] === 'all'} onPress={() => setDraft({ ...settled, [r.facet]: 'all' })} />
              {r.options.map((o) => (
                <Chip key={o.key} label={label(r.facet, o.key)} selected={settled[r.facet] === o.key} onPress={() => setDraft({ ...settled, [r.facet]: o.key })} />
              ))}
            </View>
          </View>
        ))}
      </SheetScrollView>
      <SheetFooter style={styles.footer}>
        <Button label={t('discover.clearAll')} variant="secondary" onPress={() => setDraft(DISCOVER_ALL)} style={styles.clear} />
        <Button
          label={count === 1 ? t('discover.showOne') : t('discover.show', { count })}
          onPress={() => {
            onApply(settled);
            onClose();
          }}
          style={styles.flex}
        />
      </SheetFooter>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexShrink: 1 },
  body: { gap: space.md, paddingBottom: space.xs },
  group: { gap: space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  footer: { flexDirection: 'row', gap: space.xs },
  clear: { minWidth: 112 },
});
