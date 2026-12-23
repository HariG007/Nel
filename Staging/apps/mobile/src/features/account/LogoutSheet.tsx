import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { color as colors, radius, space } from '@nel/shared';
import { useSignOut } from '../../services';
import { useQueue } from '../../state/queue';
import { useT } from '../../lib/i18n';
import { tapFeedback } from '../../lib/haptics';
import { usePrefs } from '../../state/prefs';
import { Button, Icon, Sheet, Txt } from '../../ui';
import { forgetOnThisPhone } from './leave';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../ui/Smooth';

const WARN: SmoothSpec = { radius: radius.md, fill: colors.warningSoft };

/**
 * Log out (PRD 28a): a calm reminder that everything stays with the account, and a plain warning when snaps are
 * still waiting on this phone (they cannot follow the person to another one). Works offline: the server call is
 * best effort, the phone forgets the session either way.
 */
export function LogoutSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const lite = usePrefs((s) => s.lite);
  const waiting = useQueue((s) => s.items.filter((i) => i.state === 'waiting' || i.state === 'failed' || i.state === 'sending').length);
  const signOut = useSignOut();
  const [leaving, setLeaving] = useState(false);

  const leave = () => {
    if (leaving) return;
    setLeaving(true);
    tapFeedback('medium', lite);
    // Never wait more than a moment on the network: logging out must work on a bad connection too.
    let gone = false;
    const done = () => {
      if (gone) return;
      gone = true;
      onClose();
      forgetOnThisPhone(qc);
    };
    const timer = setTimeout(done, 1500);
    signOut.mutateAsync().catch(() => undefined).finally(() => { clearTimeout(timer); done(); });
  };

  return (
    <Sheet visible={visible} onClose={leaving ? () => undefined : onClose} title={t('acc.logout.title')}>
      <Txt tone="textMuted">{t('acc.logout.body')}</Txt>
      {waiting > 0 ? (
        <View style={styles.warn} accessibilityLiveRegion="polite">
          <SmoothFill {...WARN} />
          <Icon name="time-outline" size={18} tone="warningText" />
          <Txt variant="small" tone="warningText" style={styles.flex}>
            {waiting === 1 ? t('acc.logout.queuedOne') : t('acc.logout.queued', { count: waiting })}
          </Txt>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button label={t('acc.stay')} onPress={onClose} full size="lg" disabled={leaving} />
        <Button label={t('acc.logout')} onPress={leave} variant="ghost" full loading={leaving} icon="logout" accessibilityLabel={t('acc.logout')} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  warn: { ...smoothBox(WARN), flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: space.md },
  actions: { gap: space.xs, marginTop: space.xs },
});
