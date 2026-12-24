import { useCallback, useState } from 'react';
import { cityLabel } from '../src/lib/place';
import { router, Stack } from 'expo-router';
import Constants from 'expo-constants';
import { isVerified, nextToVerify, verifiedCount, type PrivacyMode } from '@nel/shared';
import { useMe, failureOf } from '../src/services';
import { useT } from '../src/lib/i18n';
import { monthLabel } from '../src/lib/dates';
import { usePrefs } from '../src/state/prefs';
import { LogoutSheet } from '../src/features/account/LogoutSheet';
import { MascotSheet, mascotName } from '../src/features/profile/MascotSheet';
import { ProfileBadges, ProfileImpact, ProfileLevel, ProfileStreaks } from '../src/features/profile/ProfileParts';
import { ErrorState, GroupRow, ListGroup, LoadingState, Pill, ProfileHero, Screen, Section, Txt, VerifyNudge, formatCredits, type IconName } from '../src/ui';

const PRIVACY_ICON: Record<PrivacyMode, IconName> = { public: 'people-outline', followers: 'lock-closed-outline', private: 'lock-closed' };

/**
 * S46 Your profile (PRD 6.2, 6.4, 10.1; hero redesigned 24 Dec 2026). The hero: your mascot (no photos), your
 * nickname with the green tick once both your number and email are confirmed, your city and since when, role and
 * privacy, followers, following and your streak, and one line on what others see. Below it, as before: both
 * streaks, level and XP, your impact, the badge shelf, wallet and boards, feedback and your account.
 * Opened from the side drawer (the card at its top).
 */
export default function ProfileScreen() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const me = useMe();
  const d = me.data;
  const [logout, setLogout] = useState(false);
  const [picking, setPicking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);

  const hero = d ? (() => {
    const verified = isVerified(d.contact);
    const next = nextToVerify(d.contact);
    const grower = d.role === 'grower';
    const streak = grower ? d.streak.current : d.watcherStreak.current;
    const since = monthLabel(d.joinedOn.slice(0, 7), locale);
    const n = (v: number) => v.toLocaleString('en-IN');
    return (
      <ProfileHero
        mascot={d.mascot}
        name={d.nickname}
        verified={verified}
        labels={{
          mascot: t('profile.mascotA11y', { name: mascotName(t, d.mascot) }),
          mascotHint: t('profile.mascotHint'),
          edit: t('profile.mascotEdit'),
          verified: t('profile.verifiedA11y'),
        }}
        meta={`${cityLabel(d.city)} · ${t(grower ? 'profile.sinceGrow' : 'profile.sinceWatch', { date: since })}`}
        chips={
          <>
            <Pill label={grower ? t('profile.role.grower') : t('profile.role.watcher')} icon={grower ? 'seedling-outline' : 'eye-outline'} tone="accent" />
            <Pill label={t(`profile.privacy.${d.privacy}`)} icon={PRIVACY_ICON[d.privacy]} />
          </>
        }
        nudge={next ? <VerifyNudge label={t(next === 'email' ? 'profile.nudge.email' : 'profile.nudge.phone')} onPress={() => router.push({ pathname: '/verify/[kind]', params: { kind: next } })} /> : null}
        stats={[
          { key: 'followers', value: n(d.followers), label: t('profile.stat.followers'), testID: 'stat-followers' },
          { key: 'following', value: n(d.following), label: t('profile.stat.following'), onPress: () => router.push('/following'), testID: 'stat-following' },
          { key: 'streak', value: n(streak), label: t('profile.stat.streak'), onPress: grower ? () => router.push('/streak') : undefined, testID: 'stat-streak' },
        ]}
        trust={{ text: t('profile.trust'), label: t('profile.trustA11y'), onPress: () => router.push('/privacy') }}
        onEditMascot={() => setPicking(true)}
        onVerifiedPress={() => router.push('/verify')}
      />
    );
  })() : null;

  return (
    <>
    <Stack.Screen options={{ title: t('tab.profile') }} />
    <Screen withTabBar={false} underHeader onRefresh={() => me.refetch()} refreshing={me.isRefetching}>
      {me.isPending ? <LoadingState rows={3} /> : null}
      {me.isError ? <ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} /> : null}
      {d ? (
        <>
          {hero}
          <ProfileStreaks me={d} />
          <ProfileLevel xp={d.xp} />
          <ProfileImpact me={d} />
          <ProfileBadges />
          <ListGroup>
            <GroupRow icon="verified-outline" label={t('vf.title')} value={isVerified(d.contact) ? t('vf.confirmedShort') : t('vf.progress', { n: verifiedCount(d.contact) })} onPress={() => router.push('/verify')} />
            <GroupRow icon="wallet-outline" label={t('wl.title')} value={formatCredits(d.credits)} onPress={() => router.push('/wallet')} />
            <GroupRow icon="leaderboard-outline" label={t('lb.title')} accessibilityLabel={t('lb.title')} onPress={() => router.navigate('/leaderboards')} />
          </ListGroup>
        </>
      ) : null}

      {/* Always reachable, even offline or while the account is paused (PRD 28a). */}
      <Section title={t('fb.section')}>
        <ListGroup>
          <GroupRow icon="bulb-outline" label={t('fb.kind.idea')} sub={t('fb.entry.idea')} onPress={() => router.push('/feedback?kind=idea&from=profile')} />
          <GroupRow icon="bug-outline" label={t('fb.kind.problem')} sub={t('fb.entry.problem')} onPress={() => router.push('/feedback?kind=problem&from=profile')} />
        </ListGroup>
      </Section>
      <Section title={t('acc.section')}>
        <ListGroup>
          <GroupRow icon="logout" label={t('acc.logout')} onPress={() => setLogout(true)} />
          <GroupRow icon="delete-outline" label={t('acc.delete')} sub={t('acc.delete.sub')} tone="danger" onPress={() => router.push('/delete-account')} />
        </ListGroup>
      </Section>

      <Section title="Staging tools">
        <ListGroup>
          <GroupRow icon="color-palette-outline" label="Component gallery" sub="Every building block of the design system, in all its states." accessibilityLabel="Component gallery" onPress={() => router.push('/gallery')} />
          <GroupRow icon="options-outline" label="Preview controls" sub="Switch sample data to loading, empty, error, offline or paused. Change language, Large text and Lite mode." accessibilityLabel="Preview controls" onPress={() => router.push('/dev')} />
          <GroupRow icon="sparkles-outline" label={t('plus.name')} sub={t('profile.plusSub')} accessibilityLabel={t('plus.name')} onPress={() => router.push('/plus')} />
        </ListGroup>
      </Section>
      <Txt variant="caption" tone="textFaint" align="center">Nel staging {Constants.expoConfig?.version ?? ''}</Txt>
    </Screen>
    <LogoutSheet visible={logout} onClose={() => setLogout(false)} />
    {d ? <MascotSheet visible={picking} current={d.mascot} onClose={closePicker} /> : null}
    </>
  );
}
