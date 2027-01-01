import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Image, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { color as colors, radius, space, type JournalEntry } from '@nel/shared';
import { Button, Icon, Sheet, Txt } from '../../ui';
import { photoUri } from '../../lib/journalFs';

/**
 * A snap, large (founder, 1 Jan 2027): swipe left and right through every snap in the reel (oldest first) to watch
 * the plant grow, with Share to feed under it. Pages are full photos from this phone, loaded only for the page in
 * view and its neighbours (a window of three), so a long journal never loads at once. A snap whose photo is not on
 * this phone says so, and cannot be shared.
 */
export const SnapViewer = memo(function SnapViewer({ reel, start, onClose, onShare, titleOf, captionOf, ofLabel, missing, shareLabel }: {
  reel: JournalEntry[];
  /** The snap to open on (null: closed). */
  start: JournalEntry | null;
  onClose: () => void;
  onShare: (e: JournalEntry) => void;
  titleOf: (e: JournalEntry) => string;
  captionOf: (e: JournalEntry) => string;
  ofLabel: (n: number, total: number) => string;
  missing: string;
  shareLabel: string;
}) {
  const [w, setW] = useState(0);
  const [at, setAt] = useState(0);
  // The last snap opened stays drawn while the sheet slides away, so it never blanks on the way out.
  const [shown, setShown] = useState<JournalEntry | null>(start);
  useEffect(() => { if (start) setShown(start); }, [start]);
  const first = useMemo(() => (shown ? Math.max(0, reel.findIndex((e) => e.id === shown.id)) : 0), [shown, reel]);
  useEffect(() => { if (start) setAt(Math.max(0, reel.findIndex((e) => e.id === start.id))); }, [start, reel]);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width);
    setW((was) => (was === next ? was : next));
  }, []);
  const onEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!w) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / w);
    setAt(Math.max(0, Math.min(reel.length - 1, i)));
  }, [w, reel.length]);
  const cur = reel[at] ?? shown;
  const height = Math.round(Math.min(360, w * 1.05));
  const render = useCallback(({ item }: { item: JournalEntry }) => <Page e={item} width={w} height={height} missing={missing} label={titleOf(item)} />, [w, height, missing, titleOf]);
  const curHas = cur ? photoUri(cur.file, cur.thumb) !== null : false;

  return (
    <Sheet visible={!!start} onClose={onClose} title={cur ? titleOf(cur) : ''} scroll={false}>
      {shown ? (
        <View style={styles.body} onLayout={onLayout} testID="journal-view">
          {w > 0 ? (
            <FlatList
              horizontal
              key={`reel-${first}`}
              data={reel}
              keyExtractor={(e) => e.id}
              renderItem={render}
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={first}
              getItemLayout={(_, i) => ({ length: w, offset: w * i, index: i })}
              initialNumToRender={1}
              maxToRenderPerBatch={2}
              windowSize={3}
              removeClippedSubviews
              onMomentumScrollEnd={onEnd}
              style={{ height }}
            />
          ) : <View style={{ height: 320 }} />}
          <View style={styles.meta}>
            <Txt variant="small" tone="textMuted" style={styles.flex} numberOfLines={2}>{cur ? captionOf(cur) : ''}</Txt>
            {reel.length > 1 ? <Txt variant="caption" tone="textFaint" fixed>{ofLabel(at + 1, reel.length)}</Txt> : null}
          </View>
          <Button label={shareLabel} icon="share-up-outline" full disabled={!curHas} onPress={() => { if (cur) onShare(cur); }} />
        </View>
      ) : null}
    </Sheet>
  );
});

const Page = memo(function Page({ e, width, height, missing, label }: { e: JournalEntry; width: number; height: number; missing: string; label: string }) {
  const uri = photoUri(e.file, e.thumb);
  return (
    <View style={{ width, height }}>
      {uri ? (
        <Image source={{ uri }} style={styles.photo} resizeMode="cover" accessible accessibilityRole="image" accessibilityLabel={label} />
      ) : (
        <View style={[styles.photo, styles.missing]} accessible accessibilityLabel={`${label}. ${missing}`}>
          <Icon name="phone-outline" size={28} tone="textFaint" />
          <Txt variant="small" tone="textMuted" align="center">{missing}</Txt>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: space.sm, paddingBottom: space.xs },
  photo: { flex: 1, borderRadius: radius.lg, backgroundColor: colors.bg, overflow: 'hidden' },
  missing: { alignItems: 'center', justifyContent: 'center', gap: space.xs, borderWidth: 1.5, borderColor: colors.border, padding: space.lg },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
