import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  followAction, getPlant, introCards, profileAccess, REPORT_REASONS, shownCheerers, space, wallSummary,
  type CheerReaction, type GrowerProfile, type MessageKey, type ReportReason,
} from '@nel/shared';
import { failureOf, useBlock, useGrower, useMute, useReport, useSetFollow } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { plantPhoto } from '../../src/lib/photos';
import { DISTANCE_BAND } from '../../src/lib/place';
import { usePrefs, useToast } from '../../src/state/prefs';
import { REACTION_ICONS } from '../../src/features/watch/cheer';
import {
  Button, CheerWall, ChoiceRow, EmptyState, ErrorState, FlowSection, Icon, IntroCards, ListRow, LoadingState, NavRows, Note, Pill,
  ProfileGate, ProfileHeader, Screen, Sheet, StatTile, SwitchRow, Txt,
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
            ? () => (
                <Pressable onPress={() => setDialog('menu')} accessibilityRole="button" accessibilityLabel={t('grower.menu')} hitSlop={8} style={({ pressed }) => [styles.menuBtn, { opacity: pressed ? 0.6 : 1 }]}>
                  <Icon name="more" size={26} />
                </Pressable>
              )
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
  const name = g.nickname;
  const access = profileAccess({ privacy: g.privacy, follow: g.follow, blocked: g.blocked });
  const action = followAction({ privacy: g.privacy, follow: g.follow });
  const place = g.city ? t('grower.area', { city: g.city, band: g.band ? t(DISTANCE_BAND[g.band]) : '' }).replace(/ · $/, '') : t('grower.areaHidden');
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
      <ProfileHeader name={name} place={place} bio={g.bio}>
        {followButton}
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
                  stickers={wall.stickers.map((s) => ({ key: s.reaction, icon: REACTION_ICONS[s.reaction as CheerReaction][1], label: t(`watch.cheer.${s.reaction}` as MessageKey), count: s.count }))}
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

      <ReportSheet visible={dialog === 'report'} g={g} onClose={() => setDialog(null)} onBlock={() => setBlock(true)} />
    </>
  );
}

/** Report (PRD 16.6): one reason, optionally block too. "Someone may be at risk" shows who to call right away. */
function ReportSheet({ visible, g, onClose, onBlock }: { visible: boolean; g: GrowerProfile; onClose: () => void; onBlock: () => void }) {
  const t = useT();
  const report = useReport();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [alsoBlock, setAlsoBlock] = useState(false);
  const key = useRef(`report:${g.id}:${Date.now().toString(36)}`);
  const close = () => { setReason(null); setAlsoBlock(false); onClose(); };
  const send = () => {
    if (!reason) return;
    report.mutate({ targetId: g.id, reason, key: key.current }, {
      onSuccess: () => {
        useToast.getState().show(t('report.done'));
        if (alsoBlock) onBlock();
        close();
      },
      onError: (e) => useToast.getState().show(failureOf(e).message),
    });
  };
  return (
    <Sheet visible={visible} onClose={close} title={t('report.title', { name: g.nickname })}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.sheet} showsVerticalScrollIndicator={false}>
        <View style={styles.list} accessibilityRole="radiogroup">
          {REPORT_REASONS.map((r) => (
            <ChoiceRow key={r} label={t(`report.reason.${r}` as MessageKey)} selected={reason === r} onPress={() => setReason(r)} />
          ))}
        </View>
        {reason === 'self_harm' ? (
          <Note icon="alert-circle-outline">{`${t('report.helpTitle')} ${t('report.helpBody')}`}</Note>
        ) : null}
        <SwitchRow label={t('report.alsoBlock', { name: g.nickname })} value={alsoBlock} onChange={setAlsoBlock} />
        <Txt variant="small" tone="textMuted">{t('grower.reportSub')}</Txt>
      </ScrollView>
      {/* The button stays in view however long the list is (Large text, Tamil, Kannada). */}
      <View style={styles.footer}>
        <Button label={t('report.send')} variant="danger" full disabled={!reason} loading={report.isPending} onPress={send} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  menuBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  list: { gap: space.xs },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  sheet: { gap: space.md },
  scroll: { flexGrow: 0, flexShrink: 1 },
  footer: { paddingTop: space.sm },
});
