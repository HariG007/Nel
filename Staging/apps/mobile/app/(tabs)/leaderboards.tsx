import { useEffect, useMemo, useState } from 'react';
import { cityLabel } from '../../src/lib/place';
import { Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { createURL } from 'expo-linking';
import {
  BOARD_MIN_PEOPLE, BOARD_SCOPES, boardLayout, boardSettling, formatIstClock, getPlant, LAUNCH_PLANT_IDS, rankMove, readSteps, resetLabelParts, REVEAL_WAIT_MS, revealTier, shouldReveal, space, stepOpen,
  type Board, type BoardRow, type BoardScope, type Me, type MessageKey, type PlantId, type RankMove,
} from '@nel/shared';
import { failureOf, useBoard, useBoardGroups, useGarden, useJoinBoardGroup, useMe } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { monthLabel } from '../../src/lib/dates';
import { selectFeedback } from '../../src/lib/haptics';
import { usePrefs, useToast } from '../../src/state/prefs';
import { revealSession } from '../../src/state/reveal';
import { useSystemFlag } from '../../src/lib/a11y';
import { CertificateNudge } from '../../src/features/certificate/CertificateNudge';
import { useUnsavedCertificates } from '../../src/features/certificate/CertificateList';
import {
  ActionCard, BoardBreak, BoardRowView, Button, Chip, ChipScroll, EmptyState, ErrorState, GroupRow, Icon, InfoTag, ListGroup, LoadingState,
  MeBar, MovePill, Podium, RankReveal, RoundButton, Screen, Segmented, Sheet, Stage, Txt, type IconName, type PodiumEntry, type RevealInfo,
} from '../../src/ui';
import { useStepGate } from '../../src/features/steps/StepGate';

type Who = 'grower' | 'watcher';
/** The leaves burst on the podium once per app session. */
let celebrated = false;

/**
 * S47 Leaderboards (PRD 10.3): growers or watchers; city, state, friends, Rising Stars, per plant, and the
 * opt-in society and college boards. The top three stand on the wooden podium; the rest are ranked rows with
 * their movement since yesterday; your place stays pinned at the bottom. Nicknames and cities only.
 */
export default function LeaderboardsScreen() {
  const t = useT();
  const me = useMe();
  const lite = usePrefs((s) => s.lite);
  const [who, setWho] = useState<Who>('grower');
  const [scope, setScope] = useState<BoardScope>('city');
  const [plantId, setPlantId] = useState<PlantId | null>(null);
  const [how, setHow] = useState(false);
  const [join, setJoin] = useState<'society' | 'college' | null>(null);
  const [celebrate] = useState(() => !celebrated);
  useEffect(() => { celebrated = true; }, []);
  // Watchers open on the watcher board; a browse-only account opens on Friends (no area for city boards).
  const [seeded, setSeeded] = useState(false);
  useEffect(() => {
    if (seeded || !me.data) return;
    setSeeded(true);
    if (me.data.role === 'watcher') setWho('watcher');
    if (me.data.browseOnly) setScope('friends');
  }, [me.data, seeded]);

  const board = useBoard({ who, scope, plantId: scope === 'plant' ? plantId : null });
  const b = board.data;
  const pick = <K,>(set: (k: K) => void) => (k: K) => { selectFeedback(lite); set(k); };
  const reveal = useRankReveal({ me: me.data, meFailed: me.isError && !me.data, ready: seeded, board: b, boardFailed: board.isError && !b, who, scope });
  const held = reveal.phase === 'on';
  const waiting = useUnsavedCertificates().length > 0;

  return (
    <>
      <Screen
        nav="menu"
        title={t('lb.title')}
        actions={<RoundButton icon="trophy-outline" label={waiting ? t('cert.hallA11y') : t('lb.hall')} dot={waiting} onPress={() => router.push(`/hall-of-fame?who=${who}`)} />}
        onRefresh={() => board.refetch()}
        refreshing={board.isRefetching && !board.isPlaceholderData}
        footer={!held && b && b.state === 'ok' && b.me ? <YourPlace board={b} /> : undefined}
      >
        <Segmented
          options={[{ key: 'grower', label: t('lb.growers') }, { key: 'watcher', label: t('lb.watchers') }]}
          value={who}
          onChange={pick(setWho)}
        />
        <ChipScroll label={t('lb.scopes')}>
          {BOARD_SCOPES.map((k) => (
            <Chip key={k} label={t(`lb.scope.${k}` as MessageKey)} selected={scope === k} onPress={() => pick(setScope)(k)} />
          ))}
        </ChipScroll>
        {scope === 'plant' ? <PlantChips value={plantId ?? b?.plantId ?? null} onChange={pick(setPlantId)} /> : null}

        {held ? null : board.isPending ? (
          <LoadingState rows={5} />
        ) : board.isError && !b ? (
          <ErrorState failure={failureOf(board.error)} onRetry={() => board.refetch()} />
        ) : b ? (
          <BoardBody board={b} celebrate={celebrate} onJoin={setJoin} onFriends={() => setScope('friends')} onHow={() => setHow(true)} />
        ) : null}
      </Screen>

      {reveal.phase !== 'off' ? (
        <RankReveal
          info={reveal.info}
          cancelled={reveal.cancelled}
          onOpening={reveal.onOpening}
          onDone={reveal.onDone}
          tapLabel={t('rv.tap')}
          findingLabel={t('rv.finding')}
        />
      ) : null}
      <CertificateNudge enabled={reveal.phase === 'off' && !board.isPending} />
      <HowSheet visible={how} onClose={() => setHow(false)} />
      <JoinSheet kind={join} current={b?.group ?? null} onClose={() => setJoin(null)} />
    </>
  );
}

type RevealPhase = 'off' | 'on' | 'opening';

/**
 * The rank reveal (PRD 28a): decided once when the tab opens (once per session; never in Lite mode, with Reduce
 * Motion or a screen reader). It waits for the board the tab opens on for at most REVEAL_WAIT_MS; if the rank is
 * not in by then, or cannot be had (offline, an error, no board for this account), the stage just fades and the
 * board shows as usual. The board stays unmounted under the stage and rises as the stage lifts.
 */
function useRankReveal({ me, meFailed, ready, board, boardFailed, who, scope }: {
  me: Me | undefined; meFailed: boolean; ready: boolean; board: Board | undefined; boardFailed: boolean; who: Who; scope: BoardScope;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const reduceMotion = useSystemFlag('reduceMotion');
  const reader = useSystemFlag('screenReader');
  // Decided while rendering (no side effects there: a render can be thrown away and run again); marked as played
  // when the stage starts to lift, so a mount that never got that far does not use up the session's reveal.
  const [phase, setPhase] = useState<RevealPhase>(() => (
    shouldReveal({ playedThisSession: revealSession.played(), lite, reduceMotion: false, screenReader: false }) ? 'on' : 'off'
  ));
  const [timedOut, setTimedOut] = useState(false);
  const [info, setInfo] = useState<RevealInfo | null>(null);

  useEffect(() => {
    if (phase !== 'on') return;
    const timer = setTimeout(() => setTimedOut(true), REVEAL_WAIT_MS);
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const matches = !!board && ready && board.who === who && board.scope === scope;
  const usable = matches && board.state === 'ok' && !!board.me;

  useEffect(() => {
    if (phase !== 'on' || info || timedOut || !usable || !me || !board?.me) return;
    const place = scope === 'city' ? (cityLabel(me.city) || t('lb.scope.city')) : t(`lb.scope.${scope}` as MessageKey);
    const where = t('rv.where', { place, month: monthLabel(board.month, locale) });
    const { rank, score } = board.me;
    const tier = revealTier(rank, score);
    const base = { tier, label: t('rv.label'), where };
    if (rank === null || tier === 'unranked' || tier === 'hidden') {
      const title = tier === 'hidden' ? t('rv.hidden.title') : t('rv.first.title');
      const line = tier === 'hidden' ? t('rv.hidden.body', { count: score }) : t(`rv.first.${who}`);
      setInfo({ ...base, rank: null, title, line, accessibilityLabel: `${title}. ${line}` });
      return;
    }
    const top = board.insights?.topPercent ?? null;
    const line = rank <= 3 ? t(`rv.podium.${who}`, { place })
      : top !== null && top <= 50 ? t(`rv.top.${who}`, { count: top })
      : t('rv.pts', { count: score.toLocaleString('en-IN') });
    setInfo({ ...base, rank, line, accessibilityLabel: t('rv.a11y', { rank: `#${rank}`, place }) });
  }, [phase, info, timedOut, usable, me, board, scope, who, t, locale]);

  const cancelled = phase === 'on' && !info && (timedOut || meFailed || boardFailed || (matches && !usable) || reduceMotion || reader);
  return {
    phase,
    info,
    cancelled,
    onOpening: () => { revealSession.mark(); setPhase((p) => (p === 'on' ? 'opening' : p)); },
    onDone: () => setPhase('off'),
  };
}

function BoardBody({ board, celebrate, onJoin, onFriends, onHow }: {
  board: Board; celebrate: boolean; onJoin: (k: 'society' | 'college') => void; onFriends: () => void; onHow: () => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const key = `${board.who}:${board.scope}:${board.plantId ?? ''}`;

  if (board.state === 'no_area') {
    return <EmptyState icon="location-outline" title={t('lb.noArea.title')} body={t('lb.noArea.body')} action={{ label: t('lb.noArea.button'), onPress: onFriends }} />;
  }
  if (board.state === 'join') {
    const kind = board.scope === 'college' ? 'college' : 'society';
    return (
      <EmptyState
        icon={kind === 'college' ? 'book-outline' : 'home-outline'}
        title={t(`lb.join.${kind}.title`)}
        body={t('lb.join.body')}
        action={{ label: t(`lb.join.${kind}.button`), onPress: () => onJoin(kind) }}
      />
    );
  }

  if (board.state === 'small') {
    const kind = board.scope === 'college' ? 'college' : 'society';
    return (
      <EmptyState
        icon={kind === 'college' ? 'book-outline' : 'home-outline'}
        title={t('lb.small.title', { name: board.group?.name ?? '' })}
        body={t('lb.small.body', { n: board.group?.members ?? 0, min: BOARD_MIN_PEOPLE })}
        action={{ label: t('lb.change'), onPress: () => onJoin(kind) }}
      />
    );
  }

  const layout = boardLayout(board.rows, board.rows.find((r) => r.isMe)?.userId ?? null);
  const reset = resetLabelParts(new Date());
  const settling = boardSettling(new Date());
  const resetText = reset.unit === 'hours' ? t('lb.resetsHours', { count: reset.n }) : reset.n === 1 ? t('lb.resetsOne') : t('lb.resets', { count: reset.n });
  const unit = t('lb.pts');
  // On boards inside one city the city is the same on every row; show it where players come from many.
  const showCity = board.scope === 'state' || board.scope === 'friends' || board.scope === 'college';
  const entry = (r: BoardRow | null): PodiumEntry | null => r && {
    key: r.userId, name: r.nickname, score: r.score, rank: r.rank, isMe: r.isMe,
    accessibilityLabel: t('lb.podiumA11y', { rank: r.rank, name: r.isMe ? `${r.nickname}, ${t('lb.you')}` : r.nickname, score: r.score }),
    onPress: r.canOpen ? () => router.push(`/grower/${encodeURIComponent(r.userId)}`) : undefined,
  };

  return (
    <>
      {board.group ? (
        <View style={styles.group}>
          <Icon name={board.scope === 'college' ? 'book-outline' : 'home-outline'} size={16} tone="textMuted" />
          <Txt variant="small" tone="textMuted" numberOfLines={1} style={styles.flex}>{t('lb.group', { name: board.group.name })}</Txt>
          <Chip label={t('lb.change')} onPress={() => onJoin(board.scope === 'college' ? 'college' : 'society')} />
        </View>
      ) : null}

      {board.rows.length === 0 ? (
        <EmptyState icon="leaderboard-outline" title={t('lb.empty.title')} body={board.who === 'grower' ? t('lb.empty.grower') : t('lb.empty.watcher')} />
      ) : (
        <>
          <Stage>
            <View style={styles.stageHead}>
              <Txt variant="h3" style={styles.flex} numberOfLines={2}>{monthLabel(board.month, locale)}</Txt>
              <InfoTag icon="time-outline" text={resetText} />
            </View>
            {settling ? <Txt variant="caption" tone="textMuted">{t('lb.settling', { month: monthLabel(settling.month, locale), time: formatIstClock(settling.finalAt) })}</Txt> : null}
            <Podium
              entries={[entry(layout.podium[0]), entry(layout.podium[1]), entry(layout.podium[2])]}
              unit={unit}
              youLabel={t('lb.you')}
              emptyLabel={t('lb.open')}
              playKey={key}
              celebrate={celebrate}
            />
          </Stage>

          <View style={styles.rows}>
            {layout.list.map((r, i) => <Row key={r.userId} r={r} index={i} playKey={key} who={board.who} showCity={showCity} />)}
            {layout.around.length ? (
              <>
                <BoardBreak label={t('lb.break')} />
                {layout.around.map((r, i) => <Row key={r.userId} r={r} index={layout.list.length + i} playKey={key} who={board.who} showCity={showCity} />)}
              </>
            ) : null}
          </View>
        </>
      )}

      <PlaceCard board={board} />
      <View style={styles.foot}>
        <Button label={t('lb.how')} variant="ghost" icon="info-outline" onPress={onHow} />
        <Txt variant="small" tone="textMuted" align="center">{t('lb.privacyNote')}</Txt>
      </View>
    </>
  );
}

function moveText(t: ReturnType<typeof useT>, m: RankMove): string {
  return m.kind === 'up' ? t('lb.move.up', { count: m.by }) : m.kind === 'down' ? t('lb.move.down', { count: m.by }) : m.kind === 'new' ? t('lb.move.new') : t('lb.move.same');
}

function Row({ r, index, playKey, who, showCity }: { r: BoardRow; index: number; playKey: string; who: Who; showCity: boolean }) {
  const t = useT();
  const m = rankMove(r.prevRank, r.rank);
  const facts = who === 'grower'
    ? [r.harvests === 1 ? t('lb.sub.harvestOne') : t('lb.sub.harvests', { count: r.harvests }), r.streak > 0 ? t('lb.sub.streak', { count: r.streak }) : null]
    : [t('lb.sub.watchDays', { count: r.streak })];
  const sub = [showCity ? cityLabel(r.city) : null, ...facts].filter(Boolean).join(' · ');
  const label = moveText(t, m);
  return (
    <BoardRowView
      rank={r.rank}
      name={r.nickname}
      sub={sub}
      score={r.score.toLocaleString('en-IN')}
      unit={t('lb.pts')}
      move={<MovePill move={m} newLabel={t('lb.new')} label={label} />}
      isMe={r.isMe}
      youLabel={t('lb.you')}
      index={index}
      playKey={playKey}
      onPress={r.canOpen ? () => router.push(`/grower/${encodeURIComponent(r.userId)}`) : undefined}
      accessibilityLabel={t('lb.rowA11y', { rank: r.rank, name: r.isMe ? `${r.nickname}, ${t('lb.you')}` : r.nickname, score: r.score, move: label })}
    />
  );
}

/**
 * Your place, pinned over the bottom: rank, points, movement, and the one thing worth knowing. Sharing your rank
 * is free for everyone (it brings friends in).
 */
function YourPlace({ board }: { board: Board }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const me = useMe();
  const show = useToast((s) => s.show);
  const mine = board.me!;
  const gate = useStepGate();
  // A grower joins the ranks at the first harvest or a 7-day streak (steps.ts); until then the bar says how.
  const waiting = board.who === 'grower' && !stepOpen('board', readSteps(me.data));
  const m = mine.rank !== null ? rankMove(mine.prevRank, mine.rank) : null;
  const detail = waiting ? t('step.boardHint') : !mine.shown
    ? board.scope === 'rising' ? t('lb.me.notRising') : board.scope === 'plant' ? t('lb.me.notPlant') : t('lb.me.hidden')
    : !mine.reward.ok && mine.reward.reason === 'new_account' ? t('lb.me.newAccount', { count: mine.reward.inDays })
    : t('lb.me.of', { rank: mine.rank ?? '–', total: board.rows.length });
  const rank = mine.rank !== null ? `#${mine.rank}` : '–';
  // Never names a society or college (only you see which one you joined).
  const boardName = board.scope === 'city' ? (cityLabel(me.data?.city) || t('lb.scope.city'))
    : board.scope === 'plant' && board.plantId ? getPlant(board.plantId).name[locale]
    : t(`lb.scope.${board.scope}` as MessageKey);
  const share = async () => {
    if (mine.rank === null) return;
    const from = board.insights?.history[0];
    const climb = from && from > mine.rank ? ` ${t('lb.share.climb', { from })}` : '';
    const text = t(board.who === 'grower' ? 'lb.share.grower' : 'lb.share.watcher', { rank: mine.rank, total: board.rows.length, board: boardName, month: monthLabel(board.month, locale) });
    try {
      const r = await Share.share({ message: `${text}${climb} ${t('lb.share.invite')} ${createURL('/leaderboards')}` });
      if (r.action === Share.sharedAction) show(t('share.done'), 'done');
    } catch {
      // the share sheet was closed
    }
  };
  return (
    <MeBar
      rank={rank}
      title={t('lb.me.title')}
      detail={detail}
      score={mine.score.toLocaleString('en-IN')}
      unit={t('lb.pts')}
      move={m ? <MovePill move={m} newLabel={t('lb.new')} label={moveText(t, m)} /> : undefined}
      onShare={!waiting && mine.shown && mine.rank !== null ? share : undefined}
      onPress={waiting ? () => { gate('board'); } : undefined}
      shareLabel={t('lb.share.a11y')}
      accessibilityLabel={t('lb.me.a11y', { rank: mine.rank !== null ? mine.rank : t('lb.me.noRank'), score: mine.score, detail })}
    />
  );
}

/** Per-plant board: your plants first, then the other launch plants. */
function PlantChips({ value, onChange }: { value: PlantId | null; onChange: (p: PlantId) => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const garden = useGarden();
  const ids = useMemo(() => {
    const mine = (garden.data ?? []).map((g) => g.plantId);
    return Array.from(new Set([...mine, ...LAUNCH_PLANT_IDS]));
  }, [garden.data]);
  return (
    <ChipScroll label={t('lb.plant')}>
      {ids.map((id) => <Chip key={id} label={getPlant(id).name[locale]} selected={value === id} onPress={() => onChange(id)} />)}
    </ChipScroll>
  );
}

/** Your own place on the board, for everyone (no subscription, 29 Dec 2026); the public board is the same for all. */
function PlaceCard({ board }: { board: Board }) {
  const t = useT();
  const ins = board.insights;
  if (!board.me?.shown || !ins) return null;
  const stats: Array<{ icon: IconName; label: string; value: string }> = [
    { icon: 'trending-up', label: t('lb.place.history'), value: ins.history.map((n) => `#${n}`).join(' → ') },
    { icon: 'leaderboard-outline', label: t('lb.place.topLabel'), value: t('lb.place.top', { count: ins.topPercent }) },
    { icon: 'arrow-outward', label: t('lb.place.toPassLabel'), value: ins.toPass === null ? t('lb.place.leader') : t('lb.place.toPass', { count: ins.toPass }) },
  ];
  return (
    <ListGroup label={t('lb.place.title')}>
      {stats.map((s) => <GroupRow key={s.label} icon={s.icon} label={s.label} value={s.value} />)}
    </ListGroup>
  );
}

function HowSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useT();
  const lines: Array<{ icon: IconName; text: string }> = [
    { icon: 'seedling-outline', text: t('lb.how.grower') },
    { icon: 'eye-outline', text: t('lb.how.watcher') },
    { icon: 'leaderboard-outline', text: t('lb.how.ties') },
    { icon: 'time-outline', text: t('lb.how.reset') },
    { icon: 'gift-outline', text: t('lb.how.rewards') },
    { icon: 'shield-outline', text: t('lb.how.privacy') },
  ];
  return (
    <Sheet visible={visible} onClose={onClose} title={t('lb.how')}>
      <View style={styles.how}>
        {lines.map((l) => (
          <View key={l.icon} style={styles.howRow}>
            <Icon name={l.icon} size={18} tone="accentText" />
            <Txt style={styles.flex}>{l.text}</Txt>
          </View>
        ))}
        <Button label={t('common.close')} variant="secondary" full onPress={onClose} />
      </View>
    </Sheet>
  );
}

/** Choose (or leave) your society or college board. Only you see which one. */
function JoinSheet({ kind, current, onClose }: { kind: 'society' | 'college' | null; current: { id: string; name: string } | null; onClose: () => void }) {
  const t = useT();
  const groups = useBoardGroups(kind ?? 'society', !!kind);
  const joinM = useJoinBoardGroup();
  const show = useToast((s) => s.show);
  const go = (groupId: string | null, name: string) => {
    if (!kind) return;
    joinM.mutate({ kind, groupId }, {
      onSuccess: () => { show(groupId ? t('lb.join.done', { name }) : t('lb.join.left', { name }), 'done'); onClose(); },
      onError: (e) => show(failureOf(e).message, 'problem'),
    });
  };
  return (
    <Sheet visible={!!kind} onClose={onClose} title={kind ? t(`lb.join.${kind}.sheet`) : ''}>
      <View style={styles.how}>
        <Txt variant="small" tone="textMuted">{t('lb.join.body')}</Txt>
        {groups.isPending ? <LoadingState rows={2} /> : groups.data && groups.data.length ? (
          <ListGroup>
            {groups.data.map((g) => (
              <GroupRow
                key={g.id}
                icon={kind === 'college' ? 'book-outline' : 'home-outline'}
                label={g.name}
                sub={g.members >= BOARD_MIN_PEOPLE ? t('lb.members', { n: g.members }) : t('lb.membersFew', { n: g.members, min: BOARD_MIN_PEOPLE })}
                trailing={current?.id === g.id ? <Icon name="checkmark-circle" size={20} tone="accentText" /> : undefined}
                onPress={() => go(g.id, g.name)}
              />
            ))}
          </ListGroup>
        ) : <Txt tone="textMuted">{t('lb.join.none')}</Txt>}
        {current ? <Button label={t('lb.join.leave')} variant="ghost" full onPress={() => go(null, current.name)} /> : null}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stageHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs },
  rows: { gap: space.xs },
  group: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  foot: { alignItems: 'center', gap: space.xxs },
  how: { gap: space.md },
  howRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
});
