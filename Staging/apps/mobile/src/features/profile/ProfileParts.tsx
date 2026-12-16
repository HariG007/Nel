import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { istDayKey, levelFor, LEVELS, space, streakNote, type BadgeItem, type Me, type MessageKey, type Streak } from '@nel/shared';
import { useBadges, useCheerState, useImpact } from '../../services';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { usePrefs } from '../../state/prefs';
import { tapFeedback } from '../../lib/haptics';
import { useWatchNav } from '../../state/watchNav';
import {
  BadgeGrid, BadgeTile, Button, ImpactStrip, LevelCard, Section, Sheet, StickerShowcase, StreakCard, Txt,
} from '../../ui';

const n = (v: number) => v.toLocaleString('en-IN');

/**
 * Both streaks (PRD 5.2, 6.4): the grower streak with its Freezes, and the watcher streak with today's cheers.
 * The grower card opens Streak and freezes; the watcher card opens Watch, Today.
 */
export function ProfileStreaks({ me }: { me: Me }) {
  const t = useT();
  const cheer = useCheerState();
  const openWatch = useWatchNav((s) => s.open);
  const unit = (d: number) => (d === 1 ? t('profile.unitDay') : t('profile.unitDays'));
  const noteFor = (s: Streak, start: string) => {
    const note = streakNote(s);
    return note.kind === 'best_yet' ? { text: t('profile.bestYet'), accent: true }
      : note.kind === 'best' ? { text: t('profile.best', { count: note.days }), accent: false }
      : { text: start, accent: false };
  };
  const grow = noteFor(me.streak, t('profile.startGrow'));
  const watch = noteFor(me.watcherStreak, t('profile.startWatch'));
  const freezes = me.streak.freezes;
  const growFoot = freezes === 0 ? t('profile.freezeNone') : freezes === 1 ? t('profile.freezeOne') : t('profile.freezes', { count: freezes });
  const p = cheer.data?.progress;
  const watchFoot = p ? (p.done ? t('profile.countedToday') : t('profile.cheersToday', { count: p.growers, target: p.target })) : undefined;
  const a11y = (title: string, d: number, note: string, foot?: string) => t('profile.streakA11y', { title, count: d, unit: unit(d), note, foot: foot ?? '' }).replace(/\. $/, '');
  return (
    <Section title={t('profile.streaks')}>
      <View style={styles.pair}>
        <StreakCard
          icon="flame"
          title={t('profile.growerStreak')}
          days={me.streak.current}
          unit={unit(me.streak.current)}
          note={grow.text}
          noteAccent={grow.accent}
          foot={growFoot}
          footIcon="snow-outline"
          accessibilityLabel={a11y(t('profile.growerStreak'), me.streak.current, grow.text, growFoot)}
          onPress={() => router.push('/streak')}
        />
        <StreakCard
          icon="eye"
          title={t('profile.watcherStreak')}
          days={me.watcherStreak.current}
          unit={unit(me.watcherStreak.current)}
          note={watch.text}
          noteAccent={watch.accent}
          foot={watchFoot}
          footIcon={p?.done ? 'checkmark-circle' : 'heart-outline'}
          accessibilityLabel={a11y(t('profile.watcherStreak'), me.watcherStreak.current, watch.text, watchFoot)}
          onPress={() => { openWatch('today'); router.navigate('/watch'); }}
        />
      </View>
    </Section>
  );
}

/** Level and XP (PRD 10.1): one card with the next level's name and how far it is. */
export function ProfileLevel({ xp }: { xp: number }) {
  const t = useT();
  const lv = levelFor(xp);
  const next = LEVELS.find((l) => l.n === lv.n + 1);
  return (
    <LevelCard
      level={t('profile.level', { n: lv.n, name: lv.name })}
      xp={t('profile.xp', { xp: n(Math.max(0, Math.floor(xp))) })}
      progress={lv.progress}
      progressLabel={next ? t('profile.levelA11y', { n: next.n }) : t('profile.topLevel')}
      line={lv.nextAt !== null && next ? t('profile.toNext', { xp: n(lv.nextAt - Math.max(0, Math.floor(xp))), n: next.n, name: next.name }) : t('profile.topLevel')}
    />
  );
}

/**
 * Your impact (S46): what you grew and how your cheers helped, with the community's numbers as one quiet line.
 * Moved here from Watch, Today, where it competed with the feed.
 */
export function ProfileImpact({ me }: { me: Me }) {
  const t = useT();
  const impact = useImpact();
  const d = impact.data;
  const helped = d?.helped ?? 0;
  return (
    <Section title={t('impact.title')}>
      <ImpactStrip
        inset={false}
        label={t('profile.impact.a11y', { plants: n(me.plantsGrown), harvests: n(me.harvests), helped: n(helped) })}
        items={[
          { value: n(me.plantsGrown), label: t('profile.impact.plants'), icon: 'seedling-outline' },
          { value: n(me.harvests), label: t('profile.impact.harvests'), icon: 'scissors-outline' },
          { value: n(helped), label: t('impact.helped'), icon: 'heart-outline' },
        ]}
      />
      {d ? <Txt variant="small" tone="textMuted">{t('profile.community', { growing: n(d.growingNow), harvests: n(d.harvestsThisMonth) })}</Txt> : null}
    </Section>
  );
}

/** The badge shelf (PRD 6.4, S46): earned first, then under way; each opens how to earn it. */
export function ProfileBadges() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const shelf = useBadges();
  const lite = usePrefs((s) => s.lite);
  const seen = usePrefs((s) => s.seenBadges);
  const markSeen = usePrefs((s) => s.markBadgesSeen);
  const [open, setOpen] = useState<BadgeItem | null>(null);
  const d = shelf.data;
  // Stickers earned since you last looked land one after another; the first one gives a light tap.
  const [landing] = useState(() => new Set<string>());
  const fresh = (d?.items ?? []).filter((b) => b.earned && !seen[b.id]).map((b) => b.id);
  for (const id of fresh) landing.add(id);
  const landed = (id: string, first: boolean) => { if (first) tapFeedback('light', lite); markSeen([id]); };
  if (!d) return null; // the profile shows its own loading and error states; badges simply wait
  const name = (b: BadgeItem) => t(`badge.${b.id}` as MessageKey);
  const earnedLine = (b: BadgeItem) => (b.earnedAt ? t('profile.badgeEarnedOn', { date: shortDay(istDayKey(new Date(b.earnedAt)), locale) }) : t('profile.badgeEarned'));
  return (
    <Section title={t('profile.badges')} action={<Txt variant="smallStrong" tone="textMuted">{t('profile.badgesCount', { earned: d.earned, total: d.total })}</Txt>}>
      <BadgeGrid>
        {d.items.map((b) => {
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
              onLanded={() => landed(b.id, order === 0)}
              accessibilityLabel={b.earned ? t('profile.badgeA11yEarned', { name: name(b) }) : t('profile.badgeA11y', { name: name(b), value: b.value, goal: b.goal })}
              onPress={() => setOpen(b)}
            />
          );
        })}
      </BadgeGrid>
      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open ? name(open) : ''}>
        {open ? (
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
            <Button label={t('common.close')} variant="secondary" full onPress={() => setOpen(null)} />
          </View>
        ) : null}
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  sheet: { gap: space.lg },
  sheetTop: { alignItems: 'center', gap: space.sm },
  how: { gap: space.xxs },
});
