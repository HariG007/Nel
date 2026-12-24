import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  CHEER_EMOJI, followAction, getPlant, introCards, profileAccess, shownCheerers, space, wallSummary,
  type CheerReaction, type GrowerProfile, type MessageKey,
} from '@nel/shared';
import { failureOf, useBlock, useChatCandidates, useGarden, useGrower, useMute, useSetFollow } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { plantArt, plantPhoto } from '../../src/lib/photos';
import { DISTANCE_BAND, cityLabel } from '../../src/lib/place';
import { usePrefs, useToast } from '../../src/state/prefs';
import { ReportSheet } from '../../src/features/profile/ReportSheet';
import { AskGrowerSheet } from '../../src/features/chat/AskGrowerSheet';
import {
  Button, CheerWall, EmptyState, ErrorState, FlowSection, Icon, IntroCards, ListRow, LoadingState, NavRows, Note, Pill,
  ProfileGate, ProfileHeader, Screen, Sheet, StatTile, Txt, RoundButton,
} from '../../src/ui';

type Dialog = null | 'menu' | 'unfollow' | 'cancel' | 'block' | 'report';

/**
 * S13 Grower profile (PRD 6.2, 6.3, 7.9, 16.6): nickname, area label (city and band only), bio, follow or request,
 * streaks, the intro story, plants, badges and the Wall of cheers. Followers-only growers show a gate until they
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
  const fail = (e: unknown) => toast(failureOf(e).message);

  const setFollow = (on: boolean) => follow.mutate({ id: g.id, on }, {
    onSuccess: (st) => { setDialog(null); if (st === 'following') toast(t('grower.followed', { name })); if (st === 'requested') toast(t('grower.requestSent', { name })); },
    onError: fail,
  });
  const setBlock = (on: boolean) => block.mutate({ id: g.id, on }, {
    onSuccess: () => { setDialog(null); toast(on ? t('grower.blockedToast', { name }) : t('grower.unblocked', { name })); },
    onError: fail,
  });
  const setMute = (on: boolean) => mute.mutate({ id: g.id, on }, {
    onSuccess: () => { setDialog(null); toast(on ? t('grower.muted', { name }) : t('grower.unmutedToast', { name })); },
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

  const streakText = (n: number) => (n === 1 ? t('grower.dayOne') : t('grower.days', { count: n }));
  const wall = wallSummary(g.wallOfCheers);
  const cards = introCards(g.intro).map((c) => ({ title: t(`grower.intro.${c.key}` as MessageKey), text: c.text }));
  const top = shownCheerers(g.topCheerers, new Set());

  return (
    <>
      <ProfileHeader
        name={name}
        place={place}
        bio={g.bio}
        mascot={g.mascot}
        mascotLabel={t('grower.mascotA11y', { name, mascot: t(`mascot.${g.mascot}` as MessageKey) })}
        verified={g.verified}
        verifiedLabel={t('grower.verifiedA11y', { name })}
        onVerifiedPress={() => toast(t('grower.verifiedNote', { name }))}
      >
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
      </ProfileHeader>

      <View style={styles.stats}>
        <StatTile label={t('grower.stat.streak')} value={streakText(g.streak.current)} />
        <StatTile label={t('grower.stat.best')} value={streakText(g.streak.longest)} />
        <StatTile label={t('grower.stat.followers')} value={g.followers.toLocaleString('en-IN')} />
        <StatTile label={t('grower.stat.cheers')} value={wall.total.toLocaleString('en-IN')} />
      </View>

      {access === 'locked' ? (
        <ProfileGate
          icon="lock-closed-outline"
          title={t('grower.lockedTitle', { name })}
          body={g.follow === 'requested' ? t('grower.lockedWaiting', { name }) : t('grower.lockedBody', { name })}
        />
      ) : (
        <>
          {cards.length ? (
            <FlowSection title={t('grower.intro')}>
              <IntroCards cards={cards} featured={g.intro?.featured ? t('grower.featured') : undefined} label={t('grower.intro')} />
            </FlowSection>
          ) : null}

          <FlowSection title={t('grower.plants')}>
            {g.plants.length ? (
              <View style={styles.list}>
                {g.plants.map((p) => (
                  <ListRow
                    key={p.id}
                    source={plantPhoto(p.plantId)}
                    art={plantArt(p.plantId, 'thumb')}
                    hidden={g.photosHidden}
                    heading={getPlant(p.plantId).name[locale]}
                    body={t('home.dayOf', { n: p.day, total: p.totalDays })}
                    onPress={() => router.push({ pathname: '/grow/[id]', params: { id: p.id } })}
                  />
                ))}
              </View>
            ) : (
              <Txt tone="textMuted">{t('grower.noPlants')}</Txt>
            )}
            <Txt variant="small" tone="textMuted">{g.harvests === 1 ? t('grower.harvestOne') : t('grower.harvests', { count: g.harvests })}</Txt>
            {g.photosHidden ? <Note icon="eye-outline">{t('grower.photosHidden', { name })}</Note> : null}
          </FlowSection>

          {g.badges.length ? (
            <FlowSection title={t('grower.badges')}>
              <View style={styles.badges}>
                {g.badges.map((b) => <Pill key={b} label={t(`badge.${b}` as MessageKey)} icon="trophy" tone="accent" />)}
              </View>
            </FlowSection>
          ) : null}

          <FlowSection title={t('grower.wall')}>
            {wall.total ? (
              <>
                <CheerWall
                  label={t('grower.wallBody', { count: wall.total, watchers: Math.min(g.cheerers, wall.total) })}
                  stickers={wall.stickers.map((s) => ({ key: s.reaction, emoji: CHEER_EMOJI[s.reaction as CheerReaction], label: t(`watch.cheer.${s.reaction}` as MessageKey), count: s.count }))}
                />
                <Txt variant="small" tone="textMuted">{t('grower.wallBody', { count: wall.total, watchers: Math.min(g.cheerers, wall.total) })}</Txt>
                {top.length ? <Txt variant="small" tone="textMuted">{t('grower.topCheerers', { names: top.join(', ') })}</Txt> : null}
              </>
            ) : (
              <Txt tone="textMuted">{t('grower.wallEmpty')}</Txt>
            )}
          </FlowSection>
        </>
      )}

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
    </>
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
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  list: { gap: space.xs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  sheet: { gap: space.md },
});
