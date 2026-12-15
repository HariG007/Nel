import { useState } from 'react';
import { Image, Linking, Share, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { createURL } from 'expo-linking';
import { color as colors, getPlant, radius, shareText, space, type HarvestResult } from '@nel/shared';
import { failureOf, useHarvestResult, useMe } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { usePrefs, useToast } from '../../src/state/prefs';
import { glowFrames } from '../../src/features/harvest/frames';
import { Button, ErrorState, Icon, LoadingState, Note, Row, Screen, SwitchRow, Txt } from '../../src/ui';

/**
 * S40 Share (PRD 7.10): a card of the glow-up (last day, Day 1 inset, days and streak) with the invite link.
 * No location, distance or phone number ever; the nickname only if the grower turns it on. The 9:16 video reel
 * and Instagram Stories need the app build's native video and image export; here the card goes out as text.
 */
export default function ShareHarvest() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const h = useHarvestResult(id ?? '');
  const header = <Stack.Screen options={{ title: t('share.title') }} />;
  if (h.isPending) return <>{header}<Screen withTabBar={false} underHeader title={t('share.title')}><LoadingState rows={4} /></Screen></>;
  if (h.isError || !h.data) {
    return <>{header}<Screen withTabBar={false} underHeader title={t('share.title')}><ErrorState failure={failureOf(h.error)} onRetry={() => h.refetch()} /></Screen></>;
  }
  return <>{header}<ShareBody h={h.data} /></>;
}

function ShareBody({ h }: { h: HarvestResult }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const toast = useToast((s) => s.show);
  const me = useMe();
  const [showName, setShowName] = useState(false);
  const name = getPlant(h.plantId).name[locale];
  const frames = glowFrames(h);
  const first = frames[0];
  const last = frames[frames.length - 1];
  const nickname = showName ? me.data?.nickname ?? null : null;
  const link = createURL('/grow-next', { queryParams: { plant: h.plantId, ref: 'harvest' } });
  // The shared text stays in English for now, like the plant names other apps show.
  const text = shareText({ plantName: getPlant(h.plantId).name.en, days: h.days, streak: h.streak, nickname, link });

  const whatsapp = () => {
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`).catch(() => toast(t('share.failed')));
  };
  const more = async () => {
    try {
      const r = await Share.share({ message: text });
      if (r.action === Share.sharedAction) toast(t('share.done'));
    } catch {
      toast(t('share.failed'));
    }
  };

  return (
    <Screen withTabBar={false} underHeader title={t('share.title')}>
      <View style={styles.card} accessible accessibilityRole="image" accessibilityLabel={`${name}. ${t('share.cardGrown', { days: h.days })}. ${t('share.cardStreak', { n: h.streak })}.${nickname ? ` ${nickname}.` : ''} ${t('share.cardInvite')}`}>
        {last && !lite ? <Image source={last.source} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
        {first && last && first !== last && !lite ? (
          <View style={styles.inset}>
            <Image source={first.source} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
            <View style={styles.insetChip}><Txt variant="caption" tone="onCamera" fixed>{t('harvest.glow.day', { n: first.day })}</Txt></View>
          </View>
        ) : null}
        <View style={styles.foot}>
          <Txt variant="h2" tone="onCamera">{name}</Txt>
          <Txt variant="small" tone="onCamera">{`${t('share.cardGrown', { days: h.days })} · ${t('share.cardStreak', { n: h.streak })}`}</Txt>
          {nickname ? <Txt variant="small" tone="onCameraMuted">{nickname}</Txt> : null}
          <View style={styles.brand}>
            <View style={styles.mark}><Icon name="seedling" size={16} tone="textOnAccent" /></View>
            <Txt variant="smallStrong" tone="onCamera">{t('share.cardInvite')}</Txt>
          </View>
        </View>
      </View>

      <SwitchRow icon="person-outline" label={t('share.showName')} value={showName} onChange={setShowName} />

      <Row gap={space.xs} wrap>
        <Button label={t('share.whatsapp')} icon="chat-outline" onPress={whatsapp} />
        <Button label={t('share.more')} icon="share-outline" variant="secondary" onPress={() => { more().catch(() => undefined); }} />
      </Row>
      <Note icon="shield-checkmark">{t('share.privacy')}</Note>
      <Txt variant="small" tone="textMuted">{t('share.reelNote')}</Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { aspectRatio: 4 / 5, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.cameraBg, justifyContent: 'flex-end' },
  inset: { position: 'absolute', top: space.md, right: space.md, width: 96, height: 96, borderRadius: radius.sm, overflow: 'hidden', borderWidth: 2, borderColor: colors.onCamera, backgroundColor: colors.accentSoft },
  insetChip: { position: 'absolute', left: 4, bottom: 4, backgroundColor: colors.cameraScrim, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2 },
  foot: { padding: space.md, gap: 4, backgroundColor: colors.cameraScrim },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.xs },
  mark: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
