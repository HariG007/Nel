import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  cheerEmoji, followAction, isCustomCheer, getPlant, introCards, profileAccess, shownCheerers, space, wallSummary,
  type GrowerProfile, type IntroCard, type MessageKey, type PrivacyMode,
} from '@nel/shared';
import { failureOf, useBlock, useChatCandidates, useGarden, useGrower, useMute, useSetFollow } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { plantArt, plantPhoto } from '../../src/lib/photos';
import { DISTANCE_BAND, cityLabel } from '../../src/lib/place';
import { usePrefs, useToast } from '../../src/state/prefs';
import { ReportSheet } from '../../src/features/profile/ReportSheet';
import { AskGrowerSheet } from '../../src/features/chat/AskGrowerSheet';
import {
  Button, CheerWall, EmojiStack, EmptyState, ErrorState, GroupRow, IntroList, IntroPeek, ListGroup, ListRow, LoadingState, NavRows, Note, Pill,
  ProfileCard, ProfileGate, ProfileHeader, ProfilePill, Screen, Sheet, Txt, RoundButton, type IconName,
} from '../../src/ui';
import { openStepFromError, useStepGate } from '../../src/features/steps/StepGate';

type Dialog = null | 'menu' | 'unfollow' | 'cancel' | 'block' | 'report' | 'wall' | 'badges' | 'story';

const INTRO_ICON: Record<IntroCard, IconName> = { who: 'person', why: 'heart', what: 'seedling' };

const PRIVACY_ICON: Record<PrivacyMode, 'people-outline' | 'lock-closed-outline' | 'lock-closed'> = { public: 'people-outline', followers: 'lock-closed-outline', private: 'lock-closed' };

/**
 * S13 Grower profile (PRD 6.2, 6.3, 7.9, 16.6; founder's pick G1, 24 Dec 2026): the same card as your own profile
 * (character, nickname with the tick, area label of city and band only, role and privacy pills) with Follow and
 * Message under it, and the intro story's first answer above them (pick I7; Read … story opens it all); then what they grow now, and one list of streak, followers, harvests, cheers
 * received (opens the Wall of cheers) and badges (opens them all). No bio line. Followers-only growers show a gate until they
 * approve. Mute, block and report sit in the header menu; blocking hides both ways and keeps counted cheers.
 */
export default function GrowerScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const grower = useGrower(id);
  const [dialog, setDialog] = useState<Dialog>(null);
  const g = grower.data;

  return (
    <>
      <Stack.Screen
        options={{
          title: g?.nickname ?? t('grower.title'),
          headerRight: g && !g.blocked
            ? () => <RoundButton icon="more" label={t('grower.menu')} onPress={() => setDialog('menu')} />
            : undefined,
        }}
      />
      <Screen withTabBar={false} underHeader onRefresh={() => grower.refetch()} refreshing={grower.isRefetching}>
        {grower.isPending ? (
          <LoadingState rows={4} />
        ) : grower.isError ? (
          failureOf(grower.error).kind === 'not_found' ? (
            <EmptyState icon="person-outline" title={failureOf(grower.error).message} body="" action={{ label: t('sprouts.back'), onPress: () => (router.canGoBack() ? router.back() : router.replace('/watch')) }} />
          ) : (
            <ErrorState failure={failureOf(grower.error)} onRetry={() => grower.refetch()} />
          )
        ) : g ? (
          <Profile g={g} dialog={dialog} setDialog={setDialog} />
        ) : null}
      </Screen>
    </>
  );
}

function Profile({ g, dialog, setDialog }: { g: GrowerProfile; dialog: Dialog; setDialog: (d: Dialog) => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const follow = useSetFollow();
  const block = useBlock();
  const mute = useMute();
  const chatWith = useChatWith(g);
  const [asking, setAsking] = useState(false);
  const name = g.nickname;
  const access = profileAccess({ privacy: g.privacy, follow: g.follow, blocked: g.blocked });
  const action = followAction({ privacy: g.privacy, follow: g.follow });
  const place = g.city ? t('grower.area', { city: cityLabel(g.city), band: g.band ? t(DISTANCE_BAND[g.band]) : '' }).replace(/ · $/, '') : t('grower.areaHidden');
  const fail = (e: unknown) => { if (!openStepFromError(e)) toast(failureOf(e).message, 'problem'); };

  const gate = useStepGate();
  const setFollow = (on: boolean) => (on && !gate('follow')) ? undefined : follow.mutate({ id: g.id, on }, {
    onSuccess: (st) => { setDialog(null); if (st === 'following') toast(t('grower.followed', { name }), 'done'); if (st === 'requested') toast(t('grower.requestSent', { name }), 'done'); },
    onError: fail,
  });
  const setBlock = (on: boolean) => block.mutate({ id: g.id, on }, {
    onSuccess: () => { setDialog(null); toast(on ? t('grower.blockedToast', { name }) : t('grower.unblocked', { name }), 'done'); },
    onError: fail,
  });
  const setMute = (on: boolean) => mute.mutate({ id: g.id, on }, {
    onSuccess: () => { setDialog(null); toast(on ? t('grower.muted', { name }) : t('grower.unmutedToast', { name }), 'done'); },
    onError: fail,
  });

  if (access === 'blocked') {
    return (
      <>
        <ProfileHeader name={name} place={place} />
        <ProfileGate icon="shield-outline" title={t('grower.blockedTitle', { name })} body={t('grower.blockedBody')}>
          <Button label={t('grower.unblock')} variant="secondary" loading={block.isPending} onPress={() => setBlock(false)} />
        </ProfileGate>
      </>
    );
  }

  const followButton = (
    <Button
      full
      label={t(`grower.${action}` as MessageKey)}
      variant={action === 'follow' || action === 'request' ? 'primary' : 'secondary'}
      icon={action === 'following' ? 'checkmark' : action === 'requested' ? 'time-outline' : undefined}
      loading={follow.isPending && dialog === null}
      onPress={() => (action === 'following' ? setDialog('unfollow') : action === 'requested' ? setDialog('cancel') : setFollow(true))}
    />
  );

  const n = (v: number) => v.toLocaleString('en-IN');
  const streakText = (d: number) => (d === 1 ? t('grower.dayOne') : t('grower.days', { count: d }));
  const wall = wallSummary(g.wallOfCheers);
  const cards = introCards(g.intro).map((c) => ({ key: c.key, icon: INTRO_ICON[c.key], title: t(`grower.intro.${c.key}` as MessageKey), text: c.text }));
  const top = shownCheerers(g.topCheerers, new Set());
  const open = access === 'full';
  const streakValue = g.streak.longest > g.streak.current
    ? t('grower.streakValue', { days: streakText(g.streak.current), best: n(g.streak.longest) })
    : streakText(g.streak.current);
  const wallLine = t('grower.wallBody', { count: wall.total, watchers: Math.min(g.cheerers, wall.total) });
  const stickers = wall.stickers.map((s) => ({ key: s.reaction, emoji: cheerEmoji(s.reaction), label: isCustomCheer(s.reaction) ? cheerEmoji(s.reaction) : t(`watch.cheer.${s.reaction}` as MessageKey), count: s.count }));
  const badgeName = (b: string) => t(`badge.${b}` as MessageKey);
  const firstBadge = g.badges[0];
  const value = (v: string) => <Txt variant="bodyStrong" fixed style={styles.count}>{v}</Txt>;

  return (
    <View style={styles.stack}>
      <ProfileCard
        testID="grower-hero"
        mascot={g.mascot}
        name={name}
        verified={g.verified}
        meta={place}
        labels={{ mascot: t('grower.mascotA11y', { name, mascot: t(`mascot.${g.mascot}` as MessageKey) }), verified: t('grower.verifiedA11y', { name }) }}
        onVerifiedPress={() => toast(t('grower.verifiedNote', { name }))}
        pills={(
          <>
            {open && g.intro?.featured ? <ProfilePill label={t('grower.featuredShort')} icon="star" tone="accent" accessibilityLabel={t('grower.featured')} testID="grower-featured" /> : null}
            <ProfilePill label={t('profile.role.grower')} icon="seedling-outline" tone="accent" />
            <ProfilePill label={t(`profile.privacy.${g.privacy}`)} icon={PRIVACY_ICON[g.privacy]} />
          </>
        )}
      >
        {open && cards[0] ? (
          <IntroPeek
            title={cards[0].title}
            text={cards[0].text}
            more={cards.length > 1 ? t('grower.readStory', { name }) : undefined}
            onPress={cards.length > 1 ? () => setDialog('story') : undefined}
            testID="grower-intro"
          />
        ) : null}
        {chatWith ? (
          <View style={styles.actions}>
            <View style={styles.flex}>{followButton}</View>
            <View style={styles.flex}>
              <Button
                full
                label={t('chat.message')}
                variant="secondary"
                icon="chat-outline"
                onPress={() => (chatWith.c.chatId ? router.push({ pathname: '/chat/[id]', params: { id: chatWith.c.chatId } }) : setAsking(true))}
              />
            </View>
          </View>
        ) : followButton}
        {g.muted ? <Note icon="eye-outline">{t('grower.mutedNote', { name })}</Note> : null}
      </ProfileCard>


      {open ? (
        g.plants.length ? (
          <View style={styles.stack}>
            <ListGroup label={t('grower.plants')}>
              {g.plants.map((p) => (
                <ListRow
                  key={p.id}
                  inset
                  source={plantPhoto(p.plantId)}
                  art={plantArt(p.plantId, 'thumb')}
                  hidden={g.photosHidden}
                  heading={getPlant(p.plantId).name[locale]}
                  body={t('home.dayOf', { n: p.day, total: p.totalDays })}
                  onPress={() => router.push({ pathname: '/grow/[id]', params: { id: p.id } })}
                />
              ))}
            </ListGroup>
            {g.photosHidden ? <Note icon="eye-outline">{t('grower.photosHidden', { name })}</Note> : null}
          </View>
        ) : (
          <ListGroup>
            <GroupRow icon="seedling-outline" label={t('grower.plants')} sub={t('grower.noPlants')} testID="grower-no-plants" />
          </ListGroup>
        )
      ) : null}

      <ListGroup>
        <GroupRow icon="flame" label={t('grower.stat.streak')} extra={value(streakValue)} accessibilityLabel={`${t('grower.stat.streak')}: ${streakValue}`} testID="grower-streak" />
        <GroupRow icon="people-outline" label={t('grower.stat.followers')} extra={value(n(g.followers))} accessibilityLabel={`${t('grower.stat.followers')}: ${n(g.followers)}`} />
        {open ? (
          <GroupRow icon="scissors-outline" label={t('grower.stat.harvests')} extra={value(n(g.harvests))} accessibilityLabel={`${t('grower.stat.harvests')}: ${n(g.harvests)}`} />
        ) : null}
        <GroupRow
          icon="heart-outline"
          label={t('grower.stat.cheers')}
          extra={(
            <View style={styles.extra}>
              {open && wall.total ? <EmojiStack emojis={stickers.filter((s) => s.count > 0).map((s) => s.emoji)} /> : null}
              {value(n(wall.total))}
            </View>
          )}
          accessibilityLabel={open && wall.total ? `${t('grower.stat.cheers')}: ${n(wall.total)}. ${wallLine}` : `${t('grower.stat.cheers')}: ${n(wall.total)}`}
          onPress={open ? () => setDialog('wall') : undefined}
          testID="grower-cheers"
        />
        {open && firstBadge ? (
          <GroupRow
            icon="trophy-outline"
            label={t('grower.badges')}
            extra={(
              <View style={styles.extra}>
                <Pill label={badgeName(firstBadge)} tone="accent" />
                {g.badges.length > 1 ? value(`+${g.badges.length - 1}`) : null}
              </View>
            )}
            accessibilityLabel={`${t('grower.badges')}: ${g.badges.map(badgeName).join(', ')}`}
            onPress={() => setDialog('badges')}
            testID="grower-badges"
          />
        ) : null}
      </ListGroup>

      {access === 'locked' ? (
        <ProfileGate
          icon="lock-closed-outline"
          title={t('grower.lockedTitle', { name })}
          body={g.follow === 'requested' ? t('grower.lockedWaiting', { name }) : t('grower.lockedBody', { name })}
        />
      ) : null}

      <Sheet visible={dialog === 'wall'} onClose={() => setDialog(null)} title={t('grower.wall')}>
        <View style={styles.sheet}>
          {wall.total ? (
            <>
              <CheerWall label={wallLine} stickers={stickers} />
              <Txt variant="small" tone="textMuted" align="center">{wallLine}</Txt>
              {top.length ? <Txt variant="small" tone="textMuted" align="center">{t('grower.topCheerers', { names: top.join(', ') })}</Txt> : null}
            </>
          ) : (
            <Txt tone="textMuted">{t('grower.wallEmpty')}</Txt>
          )}
        </View>
      </Sheet>

      <Sheet visible={dialog === 'story'} onClose={() => setDialog(null)} title={t('grower.storyTitle', { name })}>
        <View style={styles.sheet}>
          {g.intro?.featured ? <View style={styles.featured}><Pill label={t('grower.featured')} icon="star" tone="accent" /></View> : null}
          <IntroList items={cards} />
        </View>
      </Sheet>

      <Sheet visible={dialog === 'badges'} onClose={() => setDialog(null)} title={t('grower.badges')}>
        <View style={styles.badges}>
          {g.badges.map((b) => <Pill key={b} label={badgeName(b)} icon="trophy" tone="accent" />)}
        </View>
      </Sheet>

      <Sheet visible={dialog === 'menu'} onClose={() => setDialog(null)} title={name}>
        <NavRows
          items={[
            { icon: 'eye-outline', label: g.muted ? t('grower.unmute') : t('grower.mute'), sub: g.muted ? t('grower.unmuteSub') : t('grower.muteSub'), onPress: () => setMute(!g.muted) },
            { icon: 'shield-outline', label: t('grower.block'), sub: t('grower.blockSub'), onPress: () => setDialog('block'), tone: 'danger' },
            { icon: 'alert-circle-outline', label: t('grower.report'), sub: t('grower.reportSub'), onPress: () => setDialog('report'), tone: 'danger' },
          ]}
        />
      </Sheet>

      <Sheet visible={dialog === 'unfollow' || dialog === 'cancel'} onClose={() => setDialog(null)} title={dialog === 'cancel' ? t('grower.cancelTitle') : t('grower.unfollowTitle', { name })}>
        <View style={styles.sheet}>
          {dialog === 'unfollow' ? <Txt tone="textMuted">{t('grower.unfollowBody')}</Txt> : null}
          <Button label={dialog === 'cancel' ? t('grower.cancelRequest') : t('grower.unfollow')} variant="danger" full loading={follow.isPending} onPress={() => setFollow(false)} />
          <Button label={t('grower.keep')} variant="ghost" full onPress={() => setDialog(null)} />
        </View>
      </Sheet>

      <Sheet visible={dialog === 'block'} onClose={() => setDialog(null)} title={t('grower.blockTitle', { name })}>
        <View style={styles.sheet}>
          <Txt tone="textMuted">{t('grower.blockBody')}</Txt>
          <Button label={t('grower.block')} variant="danger" full loading={block.isPending} onPress={() => setBlock(true)} />
          <Button label={t('grower.keep')} variant="ghost" full onPress={() => setDialog(null)} />
        </View>
      </Sheet>

      {chatWith ? <AskGrowerSheet grow={chatWith.grow} visible={asking} preset={chatWith.c} onClose={() => setAsking(false)} /> : null}
      <ReportSheet visible={dialog === 'report'} target={{ id: g.id, name: g.nickname }} onClose={() => setDialog(null)} onBlock={() => setBlock(true)} />
    </View>
  );
}

/**
 * Message on a profile (PRD 7.13): only when you grow a plant they grow now and the chat rules allow it, or a chat
 * about it already exists (then it opens). The first plant you share decides which chat it is.
 */
function useChatWith(g: GrowerProfile) {
  const garden = useGarden();
  const shared = (garden.data ?? []).find((mine) => mine.status !== 'harvested' && mine.status !== 'failed'
    && g.plants.some((p) => p.plantId === mine.plantId && p.status !== 'harvested' && p.status !== 'failed'));
  const cands = useChatCandidates(g.blocked ? undefined : shared?.id);
  const c = cands.data?.find((x) => x.id === g.id && (x.check.ok || x.chatId));
  return shared && c ? { grow: shared, c } : null;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  actions: { flexDirection: 'row', gap: space.xs },
  stack: { gap: space.sm },
  extra: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  count: { marginRight: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  sheet: { gap: space.md },
  featured: { flexDirection: 'row' },
});
