import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { color as colors, getPlant, istDayKey, ladderTable, levelFor, nextLevelOpens, radius, space, streakNote, type BadgeItem, type GateNeed, type LevelView, type Locale, type Me, type MessageKey, type Streak } from '@nel/shared';
import { useBadges, useCheerState, useImpact } from '../../services';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { usePrefs } from '../../state/prefs';
import { tapFeedback } from '../../lib/haptics';
import { useWatchNav } from '../../state/watchNav';
import { BadgeGrid, BadgeTile, Button, GroupRow, Icon, ListGroup, Sheet, SheetScrollView, SoilTrough, Sticker, StickerShowcase, Txt } from '../../ui';

const n = (v: number) => v.toLocaleString('en-IN');

/**
 * Your progress as rows (founder's pick Q3, 24 Dec 2026): followers, both streaks, level, badges and impact, each
 * a row whose value is a small visual (a number, an XP pill, a sticker stack, three tiny counts). The streaks open
 * their pages; level, badges and impact open a sheet. The same data as before, nothing written between cards.
 */
export function ProfileRows({ me }: { me: Me }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const seen = usePrefs((s) => s.seenBadges);
  const markSeen = usePrefs((s) => s.markBadgesSeen);
  const cheer = useCheerState();
  const impact = useImpact();
  const shelf = useBadges();
  const openWatch = useWatchNav((s) => s.open);
  const [sheet, setSheet] = useState<'level' | 'impact' | 'badges' | BadgeItem | null>(null);
  const [fromAll, setFromAll] = useState(false);
  const [landing] = useState(() => new Set<string>());

  const unit = (d: number) => (d === 1 ? t('profile.unitDay') : t('profile.unitDays'));
  const noteFor = (st: Streak, start: string) => {
    const note = streakNote(st);
    return note.kind === 'best_yet' ? t('profile.bestYet') : note.kind === 'best' ? t('profile.best', { count: note.days }) : start;
  };
  const freezes = me.streak.freezes;
  const growFoot = freezes === 0 ? t('profile.freezeNone') : freezes === 1 ? t('profile.freezeOne') : t('profile.freezes', { count: freezes });
  const p = cheer.data?.progress;
  const watchFoot = p ? (p.done ? t('profile.countedToday') : t('profile.cheersToday', { count: p.growers, target: p.target })) : '';
  const a11y = (title: string, d: number, note: string, foot?: string) => t('profile.streakA11y', { title, count: d, unit: unit(d), note, foot: foot ?? '' }).replace(/\. $/, '');

  const view = levelView(me);
  const lv = { n: view.n, name: chapterName(t, view.n) };
  const xp = Math.max(0, Math.floor(me.xp));
  const toNext = view.maxed ? t('profile.topLevel')
    : view.waiting ? t('profile.lv.waiting', { n: view.n + 1, list: needList(t, view.needs) })
      : t('profile.toNext', { xp: n(view.xpToNext), n: view.n + 1, name: chapterName(t, view.n + 1) });
  const d = impact.data;
  const helped = d?.helped ?? 0;
  const book = shelf.data;
  const earned = (book?.items ?? []).filter((b) => b.earned);
  const fresh = earned.filter((b) => !seen[b.id]).map((b) => b.id);
  for (const id of fresh) landing.add(id);
  const name = (b: BadgeItem) => t(`badge.${b.id}` as MessageKey);
  const earnedLine = (b: BadgeItem) => (b.earnedAt ? t('profile.badgeEarnedOn', { date: shortDay(istDayKey(new Date(b.earnedAt)), locale) }) : t('profile.badgeEarned'));
  const open = sheet && typeof sheet === 'object' ? sheet : null;
  const closeAll = () => { setSheet(null); setFromAll(false); };
  const back = () => { if (open && fromAll) { setSheet('badges'); return; } closeAll(); };
  const count = (v: string) => <Txt variant="bodyStrong" fixed style={styles.count}>{v}</Txt>;
  const sheetTitle = sheet === 'level' ? t('profile.level', { n: lv.n, name: lv.name }) : sheet === 'impact' ? t('profile.impactTitle') : open ? name(open) : t('profile.badges');

  return (
    <>
      <ListGroup>
        <GroupRow
          icon="people-outline"
          label={t('profile.followRow')}
          extra={count(`${n(me.followers)} · ${n(me.following)}`)}
          accessibilityLabel={t('profile.followA11y', { followers: n(me.followers), following: n(me.following) })}
          onPress={() => router.push({ pathname: '/following', params: { tab: 'followers' } })}
          testID="row-follows"
        />
        <GroupRow
          icon="flame"
          label={t('profile.growerStreak')}
          extra={count(n(me.streak.current))}
          accessibilityLabel={a11y(t('profile.growerStreak'), me.streak.current, noteFor(me.streak, t('profile.startGrow')), growFoot)}
          onPress={() => router.push('/streak')}
          testID="row-grower"
        />
        <GroupRow
          icon="eye-outline"
          label={t('profile.watcherStreak')}
          extra={count(n(me.watcherStreak.current))}
          accessibilityLabel={a11y(t('profile.watcherStreak'), me.watcherStreak.current, noteFor(me.watcherStreak, t('profile.startWatch')), watchFoot)}
          onPress={() => { openWatch('today'); router.navigate('/watch'); }}
          testID="row-watcher"
        />
        <GroupRow
          icon="trophy-outline"
          label={t('profile.levelShort', { n: lv.n })}
          extra={<View style={styles.xp}><Txt variant="caption" tone="accentText" fixed>{t('profile.xp', { xp: n(xp) })}</Txt></View>}
          accessibilityLabel={`${t('profile.level', { n: lv.n, name: lv.name })}. ${t('profile.xp', { xp: n(xp) })}. ${toNext}`}
          onPress={() => setSheet('level')}
          testID="row-level"
        />
        <GroupRow
          icon="sparkles-outline"
          label={t('profile.badges')}
          extra={(
            <View style={styles.stack}>
              {earned.slice(0, 3).map((b, i) => <View key={b.id} style={i > 0 ? styles.overlap : undefined}><Sticker id={b.id} earned size={26} /></View>)}
              {book ? <Txt variant="caption" tone="textMuted" fixed style={styles.stackCount}>{t('profile.badgesCount', { earned: book.earned, total: book.total })}</Txt> : null}
            </View>
          )}
          accessibilityLabel={book ? `${t('profile.badges')}: ${t('profile.badgesCount', { earned: book.earned, total: book.total })}` : t('profile.badges')}
          onPress={() => { setFromAll(false); setSheet('badges'); }}
          testID="row-badges"
        />
        <GroupRow
          icon="seedling-outline"
          label={t('profile.impactTitle')}
          extra={(
            <View style={styles.mini}>
              {([['seedling-outline', me.plantsGrown], ['scissors-outline', me.harvests], ['heart-outline', helped]] as const).map(([ic, v]) => (
                <View key={ic} style={styles.miniItem}><Icon name={ic} size={13} tone="accentText" /><Txt variant="smallStrong" fixed>{n(v)}</Txt></View>
              ))}
            </View>
          )}
          accessibilityLabel={t('profile.impact.a11y', { plants: n(me.plantsGrown), harvests: n(me.harvests), helped: n(helped) })}
          onPress={() => setSheet('impact')}
          testID="row-impact"
        />
      </ListGroup>

      <Sheet visible={sheet !== null} onClose={closeAll} title={sheetTitle} scroll={sheet !== 'badges'}>
        {sheet === 'level' ? (
          <LevelSheet me={me} onClose={closeAll} />
        ) : sheet === 'impact' ? (
          <View style={styles.sheet}>
            <View style={styles.impactRow}>
              {([['seedling-outline', me.plantsGrown, t('profile.impact.plants')], ['scissors-outline', me.harvests, t('profile.impact.harvests')], ['heart-outline', helped, t('impact.helped')]] as const).map(([ic, v, l]) => (
                <View key={ic} style={styles.impactCell} accessible accessibilityLabel={`${n(v)} ${l}`}>
                  <Icon name={ic} size={20} tone="accentText" />
                  <Txt variant="h1" fixed>{n(v)}</Txt>
                  <Txt variant="caption" tone="textMuted" align="center">{l}</Txt>
                </View>
              ))}
            </View>
            {d ? <Txt variant="small" tone="textMuted" align="center">{t('profile.community', { growing: n(d.growingNow), harvests: n(d.harvestsThisMonth) })}</Txt> : null}
            <Button label={t('common.close')} variant="secondary" full onPress={closeAll} />
          </View>
        ) : sheet === 'badges' && book ? (
          <SheetScrollView style={styles.book}>
            <BadgeGrid>
              {book.items.map((b) => {
                const order = [...landing].indexOf(b.id);
                return (
                  <BadgeTile
                    key={b.id}
                    id={b.id}
                    name={name(b)}
                    earned={b.earned}
                    progress={b.progress}
                    caption={b.earned ? t('profile.badgeEarned') : t('profile.badgeProgress', { value: b.value, goal: b.goal })}
                    land={order >= 0 && !seen[b.id]}
                    landDelay={250 + order * 180}
                    onLanded={() => { if (order === 0) tapFeedback('light', lite); markSeen([b.id]); }}
                    accessibilityLabel={b.earned ? t('profile.badgeA11yEarned', { name: name(b) }) : t('profile.badgeA11y', { name: name(b), value: b.value, goal: b.goal })}
                    onPress={() => { setFromAll(true); setSheet(b); }}
                  />
                );
              })}
            </BadgeGrid>
          </SheetScrollView>
        ) : open ? (
          <View style={styles.sheet}>
            <View style={styles.sheetTop}>
              <StickerShowcase key={open.id} id={open.id} earned={open.earned} />
              <Txt variant="smallStrong" tone={open.earned ? 'accentText' : 'textMuted'}>
                {open.earned ? earnedLine(open) : `${t('profile.badgeProgress', { value: open.value, goal: open.goal })} · ${t('profile.badgeLeft', { count: open.goal - open.value })}`}
              </Txt>
            </View>
            <View style={styles.how}>
              <Txt variant="caption" tone="textMuted">{open.group === 'grower' ? t('profile.badgeGrower') : t('profile.badgeWatcher')} · {t('profile.badgeHow')}</Txt>
              <Txt>{t(`badge.${open.id}.how` as MessageKey)}</Txt>
            </View>
            <Button label={fromAll ? t('profile.badgesAll') : t('common.close')} variant="secondary" icon={fromAll ? 'arrow-back' : undefined} full onPress={back} />
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

/** "Tulsi and wheatgrass", "Chilli, Cherry tomato and a 3rd plant slot": a short list in the app language. */
function joinList(items: string[], and: string): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${and} ${items.at(-1)}`;
}

/** A plant's everyday name, without the note in brackets ("Tulsi (holy basil)" is "Tulsi"). */
function plantShort(id: Parameters<typeof getPlant>[0], locale: Locale): string {
  return getPlant(id).name[locale].replace(/\s*\(.*\)\s*$/, '');
}

/**
 * The grower's level: the server's (XP floor and gate, never lower than reached), or for an older server the level by
 * XP alone, so the row never breaks.
 */
function levelView(me: Me): LevelView {
  if (me.level && Number.isFinite(me.level.n)) return me.level;
  const l = levelFor(me.xp);
  const xp = Math.max(0, Math.floor(Number.isFinite(me.xp) ? me.xp : 0));
  const chapter = ladderTable()[Math.max(0, l.n - 1)]?.chapter ?? 'seed';
  return { n: l.n, chapter, name: l.name, minXp: l.minXp, nextAt: l.nextAt, progress: l.progress, xpToNext: l.nextAt === null ? 0 : Math.max(0, l.nextAt - xp), needs: [], waiting: false, maxed: l.nextAt === null };
}

type T = ReturnType<typeof useT>;
/** A level's chapter, in the app language ("Sprout"). */
function chapterName(t: T, n: number): string {
  const rows = ladderTable();
  const row = rows[Math.max(0, Math.min(rows.length - 1, Math.floor(n) - 1))];
  return t(`lv.ch.${row?.chapter ?? 'seed'}` as MessageKey);
}
/** What a gate still needs, in words: "1 more harvest and a 7-day streak". */
export function needList(t: T, needs: readonly GateNeed[]): string {
  const words = needs.map((g) => {
    const left = Math.max(1, g.need - g.have);
    if (g.kind === 'harvests') return left === 1 ? t('profile.lv.need.harvestOne') : t('profile.lv.need.harvests', { n: left });
    if (g.kind === 'plantTypes') return left === 1 ? t('profile.lv.need.typeOne') : t('profile.lv.need.types', { n: left });
    return t('profile.lv.need.streak', { n: g.need });
  });
  return joinList(words, t('profile.lv.and'));
}

/**
 * The Level sheet (founder's pick, 24 Dec 2026): a glass jar on its side that holds soil up to your XP, with
 * sprouts along it; this level and the next at its two ends; the XP and what is left; what the next level opens.
 */
function LevelSheet({ me, onClose }: { me: Me; onClose: () => void }) {
  const t = useT();
  const locale = usePrefs((p) => p.locale);
  const xp = Math.max(0, Math.floor(me.xp));
  const view = levelView(me);
  const lv = { n: view.n, name: chapterName(t, view.n), progress: view.progress };
  const next = view.maxed ? null : { n: view.n + 1, name: chapterName(t, view.n + 1), minXp: view.nextAt ?? xp };
  // What the next XP point opens, only when it is the level above yours (a gate can hold you below it).
  const opensRaw = nextLevelOpens(xp, me.harvests, me.permanentUnlocks);
  const opens = opensRaw && next && opensRaw.level === next.n ? opensRaw : null;
  const slotWord = (k: number) => (k === 3 ? t('profile.lv.slot3') : k === 4 ? t('profile.lv.slot4') : t('profile.lv.slot5'));
  const things = opens ? [...opens.plants.map((id) => plantShort(id, locale)), ...(opens.slot ? [slotWord(opens.slot)] : [])] : [];
  const line = !next
    ? t('profile.topLevel')
    : view.waiting ? t('profile.lv.waiting', { n: next.n, list: needList(t, view.needs) })
      : things.length ? t('profile.lv.opens', { n: next.n, list: joinList(things, t('profile.lv.and')) }) : t('profile.lv.reach', { n: next.n, name: next.name });
  const need = next ? next.minXp : xp;
  return (
    <View style={styles.lvSheet}>
      <SoilTrough progress={lv.progress} accessibilityLabel={next ? t('profile.lv.a11y', { xp: n(xp), need: n(need), name: next.name }) : t('profile.topLevel')} />
      <View style={styles.lvEnds}>
        <Txt variant="caption" tone="accentText">{lv.name}</Txt>
        {next ? <Txt variant="caption" tone="textMuted">{t('profile.lv.nextAt', { name: next.name, xp: n(next.minXp) })}</Txt> : null}
      </View>
      <View style={styles.lvNums}>
        <View style={styles.levelTop}>
          <Txt variant="h1" fixed>{n(xp)}</Txt>
          <Txt variant="unit" tone="textMuted">{next ? t('profile.lv.ofXp', { xp: n(need) }) : t('profile.lv.xp')}</Txt>
        </View>
        {next ? <Txt variant="small" tone="textMuted">{t('profile.lv.toGo', { xp: n(need - xp) })}</Txt> : null}
      </View>
      <View style={styles.lvRule} />
      <View style={styles.lvOpens}>
        <View style={styles.lvDot}><Icon name={opens && next ? 'lock-closed' : 'trophy'} size={16} tone="textMuted" /></View>
        <Txt variant="smallStrong" style={styles.lvFlex}>{line}</Txt>
      </View>
      <Button label={t('climb.open')} full onPress={() => { onClose(); router.push('/climb'); }} />
      <Button label={t('common.close')} variant="secondary" full onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  // The badge book grows with its sheet (scroll it to go full height), like every sheet.
  book: { flexGrow: 0, flexShrink: 1 },
  count: { minWidth: 20, textAlign: 'right' },
  xp: { height: 24, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: colors.accentSoft, justifyContent: 'center' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  overlap: { marginLeft: -8 },
  stackCount: { marginLeft: 6 },
  mini: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  levelTop: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  lvSheet: { gap: space.sm },
  lvEnds: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: -2 },
  lvNums: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: space.xs },
  lvRule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  lvOpens: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.xs },
  lvDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  lvFlex: { flex: 1, minWidth: 0 },
  impactRow: { flexDirection: 'row', gap: space.sm },
  impactCell: { flex: 1, alignItems: 'center', gap: 4 },
  sheet: { gap: space.lg },
  sheetTop: { alignItems: 'center', gap: space.sm },
  how: { gap: space.xxs },
});
