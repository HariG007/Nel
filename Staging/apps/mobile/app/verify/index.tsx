import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { color as colors, isVerified, maskContact, space, type Contact, type ContactKind } from '@nel/shared';
import { failureOf, useMe } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { ErrorState, GroupRow, Icon, ListGroup, LoadingState, Note, Pill, Screen, Txt, VerifiedSeal, type IconName } from '../../src/ui';

const NO_CONTACT: Contact = { phone: null, phoneVerified: false, email: null, emailVerified: false };

const ROWS: Array<{ kind: ContactKind; icon: IconName }> = [{ kind: 'phone', icon: 'phone-outline' }, { kind: 'email', icon: 'mail-outline' }];

/**
 * S46b Verification (founder, 24 Dec 2026): your number and email, each confirmed with a code, give you the green
 * tick on your profile. Both are shown here masked, to you only; others only ever see the tick.
 */
export default function VerifyHub() {
  const t = useT();
  const me = useMe();
  const c = me.data ? (me.data.contact ?? NO_CONTACT) : undefined;
  const done = c ? isVerified(c) : false;
  return (
    <Screen withTabBar={false} underHeader onRefresh={() => me.refetch()} refreshing={me.isRefetching}>
      {me.isPending ? <LoadingState rows={2} /> : null}
      {me.isError ? <ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} /> : null}
      {c ? (
        <>
          <View style={styles.head}>
            <View style={[styles.badge, done && styles.badgeOn]}>
              {done ? <VerifiedSeal size={44} label={t('profile.verifiedA11y')} testID="verify-seal" /> : <Icon name="verified-outline" size={40} tone="textFaint" />}
            </View>
            <Txt variant="h2" align="center" accessibilityRole="header">{t(done ? 'vf.headDone' : 'vf.head')}</Txt>
            <Txt tone="textMuted" align="center">{t(done ? 'vf.bodyDone' : 'vf.body')}</Txt>
          </View>
          <ListGroup>
            {ROWS.map(({ kind, icon }) => {
              const value = kind === 'phone' ? c.phone : c.email;
              const ok = !!value && (kind === 'phone' ? c.phoneVerified : c.emailVerified);
              const label = t(kind === 'phone' ? 'vf.phone' : 'vf.email');
              const sub = value ? maskContact(kind, value) : t('vf.notAdded');
              return (
                <GroupRow
                  key={kind}
                  icon={icon}
                  label={label}
                  sub={sub}
                  testID={`verify-${kind}`}
                  accessibilityLabel={`${label}. ${sub}. ${ok ? t('vf.confirmed') : value ? t('vf.confirm') : t('vf.add')}`}
                  trailing={ok
                    ? <Pill label={t('vf.confirmed')} icon="checkmark" tone="accent" />
                    : <Txt variant="smallStrong" tone="accentText">{value ? t('vf.confirm') : t('vf.add')}</Txt>}
                  onPress={() => router.push({ pathname: '/verify/[kind]', params: { kind } })}
                />
              );
            })}
          </ListGroup>
          <Note icon="lock-closed-outline">{t('vf.privacy')}</Note>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: space.xs, paddingTop: space.md, paddingHorizontal: space.md },
  badge: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted, marginBottom: space.xs },
  badgeOn: { backgroundColor: colors.accentSoft },
});
