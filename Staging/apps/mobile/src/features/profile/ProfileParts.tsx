import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { istDayKey, levelFor, LEVELS, space, streakNote, type BadgeItem, type Me, type MessageKey, type Streak } from '@nel/shared';
import { useBadges, useCheerState, useImpact } from '../../services';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { usePrefs } from '../../state/prefs';
import { tapFeedback } from '../../lib/haptics';
import { useWatchNav } from '../../state/watchNav';
import { BadgeGrid, BadgeStrip, BadgeTile, Button, ProgressCard, Section, Sheet, StickerShowcase, Txt } from '../../ui';

const n = (v: number) => v.toLocaleString('en-IN');

/**
 * Your progress (S46, clubbed 24 Dec 2026): level and XP, both streaks and your impact in one card, the same data
 * as the four cards it replaces. The grower streak opens Streak and freezes; the watcher streak opens Watch, Today.
 */
export function ProfileProgress({ me }: { me: Me }) {
  const t = useT();
  const cheer = useCheerState();
  const impact = useImpact();
  const openWatch = useWatchNav((s) => s.open);
  const unit = (d: number) => (d === 1 ? t('profile.unitDay') : t('profile.unitDays'));
  const noteFor = (s: Streak, start: string) => {
    const note = streakNote(s);
    return note.kind === 'best_yet' ? t('profile.bestYet') : note.kind === 'best' ? t('profile.best', { count: note.days }) : start;
  };
  const freezes = me.streak.freezes;
  const growFoot = freezes === 0 ? t('profile.freezeNone') : freezes === 1 ? t('profile.freezeOne') : t('profile.freezes', { count: freezes });
  const p = cheer.data?.progress;
  const watchFoot = p ? (p.done ? t('profile.countedToday') : t('profile.cheersToday', { count: p.growers, target: p.target })) : noteFor(me.watcherStreak, t('profile.startWatch'));
  const a11y = (title: string, d: number, note: string, foot?: string) => t('profile.streakA11y', { title, count: d, unit: unit(d), note, foot: foot ?? '' }).replace(/\. $/, '');

  const lv = levelFor(me.xp);
  const next = LEVELS.find((l) => l.n === lv.n + 1);
  const xp = Math.max(0, Math.floor(me.xp));
  const d = impact.data;
  const helped = d?.helped ?? 0;
  return (
    <Section title={t('profile.progress')}>
      <ProgressCard
        level={t('profile.level', { n: lv.n, name: lv.name })}
        xp={t('profile.xp', { xp: n(xp) })}
        progress={lv.progress}
        progressLabel={next ? t('profile.levelA11y', { n: next.n }) : t('profile.topLevel')}
        line={lv.nextAt !== null && next ? t('profile.toNext', { xp: n(lv.nextAt - xp), n: next.n, name: next.name }) : t('profile.topLevel')}
        streaks={[
          {
            key: 'grow', icon: 'flame', value: n(me.streak.current), unit: unit(me.streak.current), label: t('profile.growerStreak'),
            foot: growFoot, footIcon: 'snow-outline', lit: me.streak.current > 0, testID: 'progress-grower',
            accessibilityLabel: a11y(t('profile.growerStreak'), me.streak.current, noteFor(me.streak, t('profile.startGrow')), growFoot),
            onPress: () => router.push('/streak'),
          },
          {
            key: 'watch', icon: 'eye', value: n(me.watcherStreak.current), unit: unit(me.watcherStreak.current), label: t('profile.watcherStreak'),
            foot: watchFoot, footIcon: p?.done ? 'checkmark-circle' : 'heart-outline', lit: me.watcherStreak.current > 0, testID: 'progress-watcher',
            accessibilityLabel: a11y(t('profile.watcherStreak'), me.watcherStreak.current, noteFor(me.watcherStreak, t('profile.startWatch')), watchFoot),
            onPress: () => { openWatch('today'); router.navigate('/watch'); },
          },
        ]}
        facts={[
          { key: 'plants', icon: 'seedling-outline', value: n(me.plantsGrown), label: t('profile.impact.plants') },
          { key: 'harvests', icon: 'scissors-outline', value: n(me.harvests), label: t('profile.impact.harvests') },
          { key: 'helped', icon: 'heart-outline', value: n(helped), label: t('impact.helped') },
        ]}
        factsLabel={t('profile.impact.a11y', { plants: n(me.plantsGrown), harvests: n(me.harvests), helped: n(helped) })}
        note={d ? t('profile.community', { growing: n(d.growingNow), harvests: n(d.harvestsThisMonth) }) : undefined}
      />
    </Section>
  );
}

/** How many badges the strip shows before "See all": the earned ones and the closest to earning. */
const STRIP = 6;

/**
 * The badges (PRD 6.4, S46; a strip since 24 Dec 2026): earned first, then the closest to earning, sideways in one
 * card; "See all" opens the whole sticker book in a sheet, and any badge opens how to earn it.
 */
export function ProfileBadges() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const shelf = useBadges();
  const lite = usePrefs((s) => s.lite);
  const seen = usePrefs((s) => s.seenBadges);
  const markSeen = usePrefs((s) => s.markBadgesSeen);
  // The sheet shows the whole book ('all') or one badge; `fromAll` brings Close back to the book.
  const [view, setView] = useState<'all' | BadgeItem | null>(null);
  const [fromAll, setFromAll] = useState(false);
  const d = shelf.data;
  // Stickers earned since you last looked land one after another; the first one gives a light tap.
  const [landing] = useState(() => new Set<string>());
  const fresh = (d?.items ?? []).filter((b) => b.earned && !seen[b.id]).map((b) => b.id);
  for (const id of fresh) landing.add(id);
  const landed = (id: string, first: boolean) => { if (first) tapFeedback('light', lite); markSeen([id]); };
  if (!d) return null; // the profile shows its own loading and error states; badges simply wait
  const name = (b: BadgeItem) => t(`badge.${b.id}` as MessageKey);
  const earnedLine = (b: BadgeItem) => (b.earnedAt ? t('profile.badgeEarnedOn', { date: shortDay(istDayKey(new Date(b.earnedAt)), locale) }) : t('profile.badgeEarned'));
  const strip = [...d.items].sort((a, b) => Number(b.earned) - Number(a.earned) || b.progress - a.progress).slice(0, STRIP);
  const tile = (b: BadgeItem, compact: boolean, onPress: () => void) => {
    const order = [...landing].indexOf(b.id);
    return (
      <BadgeTile
        key={b.id}
        id={b.id}
        name={name(b)}
        earned={b.earned}
        progress={b.progress}
        caption={b.earned ? t('profile.badgeEarned') : t('profile.badgeProgress', { value: b.value, goal: b.goal })}
        land={compact && order >= 0 && !seen[b.id]}
        landDelay={250 + order * 180}
        onLanded={() => landed(b.id, order === 0)}
        accessibilityLabel={b.earned ? t('profile.badgeA11yEarned', { name: name(b) }) : t('profile.badgeA11y', { name: name(b), value: b.value, goal: b.goal })}
        onPress={onPress}
        compact={compact}
      />
    );
  };
  const open = view && view !== 'all' ? view : null;
  const close = () => { if (open && fromAll) { setView('all'); return; } setView(null); setFromAll(false); };
  return (
    <>
      <BadgeStrip
        title={t('profile.badges')}
        count={t('profile.badgesCount', { earned: d.earned, total: d.total })}
        seeAll={t('profile.badgesAll')}
        onSeeAll={() => { setFromAll(false); setView('all'); }}
      >
        {strip.map((b) => tile(b, true, () => { setFromAll(false); setView(b); }))}
      </BadgeStrip>
      <Sheet visible={view !== null} onClose={() => { setView(null); setFromAll(false); }} title={open ? name(open) : t('profile.badges')}>
        {view === 'all' ? (
          <ScrollView style={styles.book} showsVerticalScrollIndicator={false}>
            <BadgeGrid>{d.items.map((b) => tile(b, false, () => { setFromAll(true); setView(b); }))}</BadgeGrid>
          </ScrollView>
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
            <Button label={fromAll ? t('profile.badgesAll') : t('common.close')} variant="secondary" icon={fromAll ? 'arrow-back' : undefined} full onPress={close} />
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  book: { maxHeight: 520 },
  sheet: { gap: space.lg },
  sheetTop: { alignItems: 'center', gap: space.sm },
  how: { gap: space.xxs },
});
