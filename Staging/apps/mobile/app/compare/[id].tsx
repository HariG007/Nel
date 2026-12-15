import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { createURL } from 'expo-linking';
import {
  defaultPair, getPlant, pickPair, snapDays, space, timelapseDays,
  type ComparePair, type DayEntry, type PlantId,
} from '@nel/shared';
import { failureOf, useGrow, useMe, usePlantPage } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { useConnection } from '../../src/lib/network';
import { usePrefs, useToast } from '../../src/state/prefs';
import {
  Button, Chip, CompareSlider, EmptyState, ErrorState, FlowSection, GlowUp, LoadingState, Note, Screen, Segmented, Txt,
  type GlowFrame,
} from '../../src/ui';

type Mode = 'slider' | 'timelapse';

/**
 * Day compare (PRD 6.5, S17): drag between any two days of one plant, Day 1 against the latest snap by default,
 * or play the days between them as a mini timelapse; share the pair. Opens from a plant page (any grower's,
 * `?mine=1` for your own plant). Only days with a counted snap can be picked. A grower who keeps photos private
 * shows no pictures here either; data saver on mobile data and Lite mode load the photos on a tap.
 */
export default function CompareScreen() {
  const t = useT();
  const { id, mine } = useLocalSearchParams<{ id: string; mine?: string }>();
  const own = mine === '1';
  const grow = useGrow(own ? id ?? '' : '');
  const page = usePlantPage(own ? undefined : id);
  const me = useMe();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/watch'));
  const header = <Stack.Screen options={{ title: t('compare.title') }} />;

  const q = own ? grow : page;
  if (q.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={4} /></Screen></>;
  if (q.isError) {
    const f = failureOf(q.error);
    return (
      <>
        {header}
        <Screen withTabBar={false} underHeader>
          {f.kind === 'not_found' || f.kind === 'forbidden'
            ? <EmptyState icon="leaf-outline" title={f.message} body="" action={{ label: t('sprouts.back'), onPress: back }} />
            : <ErrorState failure={f} onRetry={() => q.refetch()} />}
        </Screen>
      </>
    );
  }
  const source = own
    ? grow.data ? { growId: grow.data.id, plantId: grow.data.plantId, days: grow.data.days, owner: me.data?.nickname ?? '', hidden: false } : null
    : page.data ? { growId: page.data.grow.id, plantId: page.data.grow.plantId, days: page.data.days, owner: page.data.grower.nickname, hidden: page.data.photosHidden } : null;
  if (!source) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={4} /></Screen></>;
  return <>{header}<Compare {...source} /></>;
}

function Compare({ growId, plantId, days, owner, hidden }: { growId: string; plantId: PlantId; days: DayEntry[]; owner: string; hidden: boolean }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const dataSaver = usePrefs((s) => s.dataSaver);
  const connection = useConnection();
  const toast = useToast((s) => s.show);
  const name = getPlant(plantId).name[locale];
  const snaps = useMemo(() => snapDays(days), [days]);
  const [pair, setPair] = useState<ComparePair | null>(() => defaultPair(snaps));
  const [mode, setMode] = useState<Mode>('slider');
  // Data saver on anything but wifi, and Lite mode, wait for a tap before loading pictures.
  const [load, setLoad] = useState(false);
  const showPhotos = !hidden && (load || (!lite && !(dataSaver && connection !== 'wifi')));
  const sourceFor = (day: number) => {
    if (!showPhotos) return null;
    const d = days.find((x) => x.day === day);
    return d?.photoUrl ? { uri: d.photoUrl } : plantPhoto(plantId);
  };

  if (hidden) {
    return (
      <Screen withTabBar={false} underHeader>
        <EmptyState icon="eye-outline" title={t('compare.hiddenTitle')} body={t('grower.photosHidden', { name: owner })} />
      </Screen>
    );
  }
  const current = pair ?? defaultPair(snaps);
  if (!current) {
    return (
      <Screen withTabBar={false} underHeader>
        <EmptyState icon="photo-library-outline" title={t('compare.needTwo')} body={t('compare.needTwoBody')} />
      </Screen>
    );
  }

  const frames: GlowFrame[] = timelapseDays(snaps, current).map((day) => {
    const d = days.find((x) => x.day === day);
    return { day, source: sourceFor(day) ?? plantPhoto(plantId), caption: d?.caption ?? null, real: !!d?.photoUrl };
  });
  const dayLabel = (n: number) => t('guess.day', { n });
  const share = async () => {
    const link = createURL(`/grow/${growId}`);
    try {
      await Share.share({ message: `${t('compare.shareText', { a: current.from, b: current.to, name: owner, plant: name })} ${link}` });
    } catch {
      toast(t('share.failed'));
    }
  };

  return (
    <Screen withTabBar={false} underHeader>
      <Segmented<Mode>
        value={mode}
        onChange={setMode}
        options={[{ key: 'slider', label: t('compare.mode.slider') }, { key: 'timelapse', label: t('compare.mode.timelapse') }]}
      />
      {mode === 'slider' ? (
        <>
          <CompareSlider
            before={{ day: current.from, label: dayLabel(current.from), source: sourceFor(current.from) }}
            after={{ day: current.to, label: dayLabel(current.to), source: sourceFor(current.to) }}
            label={t('compare.slider', { a: current.from, b: current.to })}
            valueText={(pct) => t('compare.value', { b: current.to, pct })}
          />
          <Txt variant="small" tone="textMuted" align="center">{t('compare.hint')}</Txt>
        </>
      ) : showPhotos ? (
        <GlowUp key={`${current.from}-${current.to}`} frames={frames} />
      ) : null}
      {!showPhotos ? <Button label={t('pp.tapToLoad')} icon="image-outline" variant="secondary" full onPress={() => setLoad(true)} /> : null}

      <FlowSection title={t('compare.from')}>
        <DayChips snaps={snaps} selected={current.from} label={dayLabel} onPick={(d) => setPair(pickPair(snaps, current, 'from', d))} />
      </FlowSection>
      <FlowSection title={t('compare.to')}>
        <DayChips snaps={snaps} selected={current.to} label={dayLabel} onPick={(d) => setPair(pickPair(snaps, current, 'to', d))} />
      </FlowSection>
      <Note icon="info-outline">{t('compare.ghost')}</Note>
      <Button label={t('compare.share')} icon="share-outline" variant="secondary" size="lg" full onPress={share} />
    </Screen>
  );
}

/** One row of days with a snap; it scrolls sideways on long crops and keeps the picked day in view. */
function DayChips({ snaps, selected, label, onPick }: { snaps: number[]; selected: number; label: (n: number) => string; onPick: (day: number) => void }) {
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const xs = useRef<Record<number, number>>({});
  const reveal = (day: number) => {
    const x = xs.current[day];
    if (x !== undefined) row.current?.scrollTo({ x: Math.max(0, x - space.xl), animated: false });
  };
  useEffect(() => { reveal(selected); }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {snaps.map((d) => (
        <View
          key={d}
          onLayout={(e) => {
            xs.current[d] = e.nativeEvent.layout.x;
            if (d === selected) reveal(d);
          }}
        >
          <Chip label={label(d)} selected={d === selected} onPress={() => onPick(d)} />
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chips: { gap: space.xs, paddingRight: space.md },
});

