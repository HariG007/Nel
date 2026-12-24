import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { cityLabel } from '../src/lib/place';
import { router, Stack } from 'expo-router';
import Constants from 'expo-constants';
import { isVerified, space, verifiedCount, type PrivacyMode } from '@nel/shared';
import { useMe, failureOf } from '../src/services';
import { useT } from '../src/lib/i18n';
import { monthShortYear } from '../src/lib/dates';
import { usePrefs } from '../src/state/prefs';
import { LogoutSheet } from '../src/features/account/LogoutSheet';
import { MascotSheet, mascotName } from '../src/features/profile/MascotSheet';
import { ProfileRows } from '../src/features/profile/ProfileParts';
import { ErrorState, GroupRow, ListGroup, LoadingState, ProfileCard, ProfilePill, Screen, Txt, formatCredits } from '../src/ui';

const PRIVACY_ICON: Record<PrivacyMode, 'people-outline' | 'lock-closed-outline' | 'lock-closed'> = { public: 'people-outline', followers: 'lock-closed-outline', private: 'lock-closed' };

/**
 * S46 Your profile (PRD 6.2, 6.4, 10.1; founder's pick Q3 with P2's card, 24 Dec 2026). One card for you (your
 * character, nickname and green tick, city and since when, role and privacy), then everything as rows inside
 * cards and nothing written between them: followers, both streaks, level, badges and impact; credits, boards and
 * verification; help and your account; the staging tools with the version inside their card. The privacy pill
 * opens what others can see ("only your nickname and city"). Opened from the side drawer.
 */
export default function ProfileScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const me = useMe();
  const d = me.data;
  const [logout, setLogout] = useState(false);
  const [picking, setPicking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);

  return (
    <>
    <Stack.Screen options={{ title: t('tab.profile') }} />
    <Screen withTabBar={false} underHeader onRefresh={() => me.refetch()} refreshing={me.isRefetching}>
      {me.isPending ? <LoadingState rows={3} /> : null}
      {me.isError ? <ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} /> : null}
      <View style={styles.stack}>
        {d ? (
          <>
            <ProfileCard
              mascot={d.mascot}
              name={d.nickname}
              verified={isVerified(d.contact)}
              meta={`${cityLabel(d.city)} · ${t('profile.since', { date: monthShortYear(d.joinedOn.slice(0, 7), locale) })}`}
              labels={{ mascot: t('profile.mascotA11y', { name: mascotName(t, d.mascot) }), mascotHint: t('profile.mascotHint'), edit: t('profile.mascotEdit'), verified: t('profile.verifiedA11y') }}
              onEdit={() => setPicking(true)}
              onVerifiedPress={() => router.push('/verify')}
              pills={(
                <>
                  <ProfilePill label={d.role === 'grower' ? t('profile.role.grower') : t('profile.role.watcher')} icon={d.role === 'grower' ? 'seedling-outline' : 'eye-outline'} tone="accent" />
                  <ProfilePill
                    label={t(`profile.privacy.${d.privacy}`)}
                    icon={PRIVACY_ICON[d.privacy]}
                    onPress={() => router.push('/privacy')}
                    accessibilityLabel={`${t(`profile.privacy.${d.privacy}`)}. ${t('profile.trustA11y')}`}
                    testID="profile-trust"
                  />
                </>
              )}
            />
            <ProfileRows me={d} />
            <ListGroup>
              <GroupRow icon="wallet-outline" label={t('wl.title')} value={formatCredits(d.credits)} accessibilityLabel={`${t('wl.title')}: ${formatCredits(d.credits)}`} onPress={() => router.push('/wallet')} />
              <GroupRow icon="leaderboard-outline" label={t('lb.title')} accessibilityLabel={t('lb.title')} onPress={() => router.navigate('/leaderboards')} />
              <GroupRow
                icon="verified-outline"
                label={t('vf.title')}
                value={isVerified(d.contact) ? t('vf.confirmedShort') : t('vf.progress', { n: verifiedCount(d.contact) })}
                accessibilityLabel={`${t('vf.title')}: ${isVerified(d.contact) ? t('vf.confirmedShort') : t('vf.progress', { n: verifiedCount(d.contact) })}`}
                onPress={() => router.push('/verify')}
                testID="row-verify"
              />
            </ListGroup>
          </>
        ) : null}

        {/* Always reachable, even offline or while the account is paused (PRD 28a). */}
        <ListGroup>
          <GroupRow icon="bulb-outline" label={t('fb.kind.idea')} accessibilityLabel={`${t('fb.kind.idea')}. ${t('fb.entry.idea')}`} onPress={() => router.push('/feedback?kind=idea&from=profile')} />
          <GroupRow icon="bug-outline" label={t('fb.kind.problem')} accessibilityLabel={`${t('fb.kind.problem')}. ${t('fb.entry.problem')}`} onPress={() => router.push('/feedback?kind=problem&from=profile')} />
          <GroupRow icon="logout" label={t('acc.logout')} onPress={() => setLogout(true)} />
          <GroupRow icon="delete-outline" label={t('acc.delete')} accessibilityLabel={`${t('acc.delete')}. ${t('acc.delete.sub')}`} tone="danger" onPress={() => router.push('/delete-account')} />
        </ListGroup>

        <ListGroup>
          <GroupRow icon="color-palette-outline" label="Component gallery" accessibilityLabel="Component gallery" onPress={() => router.push('/gallery')} />
          <GroupRow icon="options-outline" label="Preview controls" accessibilityLabel="Preview controls" onPress={() => router.push('/dev')} />
          <GroupRow icon="sparkles-outline" label={t('plus.name')} accessibilityLabel={t('plus.name')} onPress={() => router.push('/plus')} />
          <View style={styles.version}><Txt variant="caption" tone="textFaint" align="center">Nel staging {Constants.expoConfig?.version ?? ''}</Txt></View>
        </ListGroup>
      </View>
    </Screen>
    <LogoutSheet visible={logout} onClose={() => setLogout(false)} />
    {d ? <MascotSheet visible={picking} current={d.mascot} nickname={d.nickname} city={d.city} onClose={closePicker} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  version: { paddingVertical: space.sm },
});
