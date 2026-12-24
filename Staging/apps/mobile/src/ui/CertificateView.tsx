import { memo, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import WebView from 'react-native-webview';
import { color as colors, radius, shadow, space } from '@nel/shared';
import { usePrefs } from '../state/prefs';
import { useSystemFlag } from '../lib/a11y';
import { Icon } from './Icon';
import { Txt } from './Text';

const FILL = { position: 'absolute' as const, top: 0, right: 0, bottom: 0, left: 0 };

/** The page's height for its width: A4 landscape. */
export const CERT_ASPECT = 0.706;

/**
 * The certificate exactly as it prints (S47b): the same page that becomes the PDF, drawn in a locked-down web view
 * (no scripts, no links, no files, text zoom fixed so Large text cannot push the layout off the page). A soft
 * placeholder holds its place until it has drawn; it fades in (not in Lite mode or with Reduce Motion).
 * Screen readers hear one summary of the whole certificate.
 */
export const CertificateView = memo(function CertificateView({ html, label, failedLabel, testID }: {
  html: string | null; label: string; failedLabel: string; testID?: string;
}) {
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const [w, setW] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => { setReady(false); setFailed(false); fade.setValue(0); }, [html, fade]);
  useEffect(() => {
    if (!ready) return;
    if (lite || reduceMotion) { fade.setValue(1); return; }
    Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [ready, lite, reduceMotion, fade]);
  const onLayout = (e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.width);
    if (next !== w) setW(next);
  };
  return (
    <View style={styles.card} onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label} testID={testID}>
      <View style={styles.hold} />
      {failed ? (
        <View style={styles.failed}>
          <Icon name="document-text-outline" size={28} tone="textMuted" />
          <Txt variant="small" tone="textMuted" align="center">{failedLabel}</Txt>
        </View>
      ) : html && w > 0 ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <WebView
            source={{ html }}
            originWhitelist={['about:blank', 'data:*']}
            onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith('data:')}
            javaScriptEnabled={false}
            domStorageEnabled={false}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            setSupportMultipleWindows={false}
            cacheEnabled={false}
            incognito
            textZoom={100}
            scrollEnabled={false}
            bounces={false}
            overScrollMode="never"
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            style={styles.web}
            onLoadEnd={() => setReady(true)}
            onError={() => setFailed(true)}
            onRenderProcessGone={() => setFailed(true)}
            onContentProcessDidTerminate={() => setFailed(true)}
          />
        </Animated.View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: 1 / CERT_ASPECT, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surface, ...shadow.card },
  hold: { ...FILL, backgroundColor: colors.surfaceMuted },
  web: { flex: 1, backgroundColor: colors.surface },
  failed: { ...FILL, alignItems: 'center', justifyContent: 'center', gap: space.xs, padding: space.lg },
});
