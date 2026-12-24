import { createElement, memo, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { color as colors, radius, shadow } from '@nel/shared';

export const CERT_ASPECT = 0.706;

/**
 * The web build's certificate preview: the same page in a sandboxed frame (no scripts, same origin only so its
 * fonts load). Screen readers hear one summary.
 */
export const CertificateView = memo(function CertificateView({ html, label, testID }: {
  html: string | null; label: string; failedLabel: string; testID?: string;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(false); }, [html]);
  return (
    <View style={styles.card} accessible accessibilityRole="image" accessibilityLabel={label} testID={testID}>
      {html ? createElement('iframe', {
        srcDoc: html,
        sandbox: 'allow-same-origin',
        title: label,
        'aria-hidden': true,
        tabIndex: -1,
        onLoad: () => setReady(true),
        'data-testid': 'certificate-frame',
        style: { border: 0, width: '100%', height: '100%', display: 'block', pointerEvents: 'none', opacity: ready ? 1 : 0, transition: 'opacity 220ms ease-out', background: colors.surface },
      }) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: '100%', aspectRatio: 1 / CERT_ASPECT, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceMuted, ...shadow.card },
});
