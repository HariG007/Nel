import { router, Stack } from 'expo-router';
import Constants from 'expo-constants';
import type { PrivacyMode } from '@nel/shared';
import { useMe, failureOf } from '../src/services';
import { useT } from '../src/lib/i18n';
import { ProfileBadges, ProfileImpact, ProfileLevel, ProfileStreaks } from '../src/features/profile/ProfileParts';
import { ErrorState, GroupRow, ListGroup, LoadingState, Pill, ProfileHeader, Row, Screen, Section, Txt, type IconName } from '../src/ui';

const PRIVACY_ICON: Record<PrivacyMode, IconName> = { public: 'people-outline', followers: 'lock-closed-outline', private: 'lock-closed' };

/**
 * S46 Your profile (PRD 6.2, 6.4, 10.1): who you are (nickname, city only, role, privacy), both streaks, level and
 * XP, your impact, and the badge shelf. Opened from the side drawer (the card at its top).
 */
export default function ProfileScreen() {
  const t = useT();
  const me = useMe();
  const d = me.data;
  return (
    <>
    <Stack.Screen options={{ title: t('tab.profile') }} />
    <Screen withTabBar={false} underHeader onRefresh={() => me.refetch()} refreshing={me.isRefetching}>
      {me.isPending ? <LoadingState rows={3} /> : null}
      {me.isError ? <ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} /> : null}
      {d ? (
        <>
          <ProfileHeader name={d.nickname} place={d.city}>
            <Row wrap gap={8}>
              <Pill label={d.role === 'grower' ? t('profile.role.grower') : t('profile.role.watcher')} icon={d.role === 'grower' ? 'seedling-outline' : 'eye-outline'} tone="accent" />
              <Pill label={t(`profile.privacy.${d.privacy}`)} icon={PRIVACY_ICON[d.privacy]} />
            </Row>
            <Txt variant="small" tone="textMuted">{t('profile.follows', { followers: d.followers, following: d.following })}</Txt>
          </ProfileHeader>
          <ProfileStreaks me={d} />
          <ProfileLevel xp={d.xp} />
          <ProfileImpact me={d} />
          <ProfileBadges />
          <ListGroup>
            <GroupRow icon="leaderboard-outline" label={t('lb.title')} accessibilityLabel={t('lb.title')} onPress={() => router.navigate('/leaderboards')} />
          </ListGroup>
        </>
      ) : null}

      <Section title="Staging tools">
        <ListGroup>
          <GroupRow icon="color-palette-outline" label="Component gallery" sub="Every building block of the design system, in all its states." accessibilityLabel="Component gallery" onPress={() => router.push('/gallery')} />
          <GroupRow icon="options-outline" label="Preview controls" sub="Switch sample data to loading, empty, error, offline or paused. Change language, Large text and Lite mode." accessibilityLabel="Preview controls" onPress={() => router.push('/dev')} />
          <GroupRow icon="sparkles-outline" label="Sprout+" sub="Plans, the free trial and what it adds." accessibilityLabel="Sprout+" onPress={() => router.push('/plus')} />
        </ListGroup>
      </Section>
      <Txt variant="caption" tone="textFaint" align="center">Nel staging {Constants.expoConfig?.version ?? ''}</Txt>
    </Screen>
    </>
  );
}
