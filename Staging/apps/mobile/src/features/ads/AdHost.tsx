import { useEffect, useRef, useState } from 'react';
import { BackHandler, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as colors, radius, space } from '@nel/shared';
import { useT } from '../../lib/i18n';
import { STAGING_AD_SECONDS, useStagingAd } from '../../lib/ads';
import { Icon, Txt } from '../../ui';

/**
 * The stand-in rewarded video for staging (Expo Go has no AdMob): a full-screen card with the time left, earned only
 * when it runs to the end. Closing early earns nothing, as with a real rewarded ad. The Back button closes it too.
 * Mounted once at the root; it shows only while a repair asks for a video.
 */
export function AdHost() {
  const pending = useStagingAd((s) => s.pending);
  const finish = useStagingAd((s) => s.finish);
  if (!pending) return null;
  return <StagingAd key={pending.id} onFinish={finish} />;
}

function StagingAd({ onFinish }: { onFinish: (o: 'rewarded' | 'closed') => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [left, setLeft] = useState(STAGING_AD_SECONDS);
  const done = left <= 0;
  const finished = useRef(false);
  const end = (o: 'rewarded' | 'closed') => {
    if (finished.current) return;
    finished.current = true;
    onFinish(o);
  };
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      const s = Math.max(0, STAGING_AD_SECONDS - Math.floor((Date.now() - started) / 1000));
      setLeft(s);
      if (s <= 0) clearInterval(id);
    }, 250);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { end(done ? 'rewarded' : 'closed'); return true; });
    return () => sub.remove();
  });
  const pct = `${Math.round(((STAGING_AD_SECONDS - left) / STAGING_AD_SECONDS) * 100)}%` as `${number}%`;
  return (
    <Modal visible transparent={false} animationType="fade" onRequestClose={() => end(done ? 'rewarded' : 'closed')} statusBarTranslucent>
      <View style={[styles.stage, { paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.lg }]} testID="staging-ad">
        <View style={styles.top}>
          <View style={styles.tag}><Txt variant="caption" tone="onCamera">{t('ad.tag')}</Txt></View>
          <Txt variant="small" tone="onCameraMuted" accessibilityLiveRegion="polite" style={styles.flex}>
            {done ? t('ad.earned') : t('ad.left', { n: left })}
          </Txt>
          <Pressable
            onPress={() => end(done ? 'rewarded' : 'closed')}
            accessibilityRole="button"
            accessibilityLabel={done ? t('ad.close') : t('ad.closeEarly')}
            hitSlop={8}
            style={styles.close}
            testID="staging-ad-close"
          >
            <Icon name={done ? 'checkmark' : 'close'} size={22} tone="onCamera" />
          </Pressable>
        </View>
        <View style={styles.body}>
          <Icon name="play-circle-outline" size={56} tone="onCamera" />
          <Txt variant="h2" tone="onCamera" align="center">{t('ad.sample.title')}</Txt>
          <Txt tone="onCameraMuted" align="center">{t('ad.sample.body')}</Txt>
        </View>
        <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no">
          <View style={[styles.fill, { width: pct }]} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: colors.cameraBg, paddingHorizontal: space.gutter, justifyContent: 'space-between' },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.cameraControl },
  flex: { flex: 1 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cameraControl },
  body: { alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.cameraControl, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: colors.accent },
});
