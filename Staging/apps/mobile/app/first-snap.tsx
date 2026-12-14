import { Image, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { color as colors, getPlant, radius } from '@nel/shared';
import { useGarden, useMe } from '../src/services';
import { usePrefs } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { plantPhoto } from '../src/lib/photos';
import { Button, FlowScreen, Icon, LoadingState, Txt } from '../src/ui';

/**
 * S08: the first-snap intro, shown once right after first launch for growers. Explains the three rules of the
 * daily snap, then opens the camera, or lets the person go to the garden and snap later today.
 */
export default function FirstSnapScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const me = useMe();
  const garden = useGarden();
  if (garden.isPending) return <View style={styles.wait}><LoadingState rows={2} /></View>;
  const first = (garden.data ?? []).find((g) => g.status === 'snap_today' || g.status === 'at_risk');
  if (!first) return <Redirect href="/garden" />;
  const plant = getPlant(first.plantId).name[locale];

  return (
    <FlowScreen
      top={
        <View style={styles.hero}>
          {lite ? <View style={[styles.fill, styles.center]}><Icon name="camera-outline" size={40} tone="accentText" /></View> : <Image source={plantPhoto(first.plantId)} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />}
          <View style={styles.frame} pointerEvents="none" />
        </View>
      }
      title={t('first.title', { n: first.day })}
      body={`${me.data ? `${t('first.welcome', { name: me.data.nickname })}. ` : ''}${t('first.body', { plant })}`}
      footer={
        <>
          <Button
            label={t('first.open')}
            icon="camera"
            size="lg"
            full
            onPress={() => {
              router.replace('/garden');
              router.push('/camera');
            }}
          />
          <Button label={t('first.later')} variant="ghost" full onPress={() => router.replace('/garden')} />
        </>
      }
    >
      <View style={styles.points}>
        {(['first.p1', 'first.p2', 'first.p3', 'first.p4'] as const).map((k, i) => (
          <View key={k} style={styles.point}>
            <View style={styles.num}><Txt variant="smallStrong" fixed>{i + 1}</Txt></View>
            <Txt style={styles.flex}>{t(k)}</Txt>
          </View>
        ))}
      </View>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wait: { flex: 1, backgroundColor: colors.bg, padding: 24, justifyContent: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  hero: { height: 220, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.accentSoft, marginTop: 8 },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  frame: { position: 'absolute', top: 28, right: 40, bottom: 28, left: 40, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.surface },
  points: { gap: 14 },
  point: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
