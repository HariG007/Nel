import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  color as colors, CREDIT_EARN, CREDIT_PRICE, LADDER, entryKind, groupByDay, LEDGER_FILTERS, space,
  type CreditReason, type LedgerEntry, type LedgerFilter, type Me, type MessageKey, type Wallet,
} from '@nel/shared';
import { failureOf, useLedgerPages, useMe, useWallet } from '../src/services';
import { usePrefs } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { shortDay } from '../src/lib/dates';
import { selectFeedback, tapFeedback } from '../src/lib/haptics';
import {
  ActivityCard, Banner, Button, Card, CardPocket, CreditCard, EmptyState, ErrorState, formatCredits, GroupRow, ListGroup, LoadingState,
  Accordion, LinkCard, Pill, RoundButton, Screen, Segmented, Sheet, Txt, WeekBars, type ActivityLine, type IconName,
} from '../src/ui';
import { useStepGate } from '../src/features/steps/StepGate';

type T = ReturnType<typeof useT>;
const MINUS = '−';

const REASON_ICON: Record<CreditReason, IconName> = {
  first_harvest: 'trophy-outline', harvest: 'grass', streak_7: 'flame-outline', honest_failure: 'leaf-outline', tip_helped: 'bulb-outline',
  friend_day3: 'person-add-outline', festival_quest: 'sparkles-outline', watcher_streak_week: 'eye-outline', poll_vote: 'checklist-outline', game_bonus: 'game-controller-outline', level_up: 'trending-up',
  spend_freeze: 'snow-outline', spend_gift_freeze: 'gift-outline', spend_reel_template: 'movie-outline', spend_garden_item: 'flower-outline',
  spend_game_energy: 'game-controller-outline', spend_tier_unlock: 'lock-open-outline', spend_partner_coupon: 'storefront-outline',
  gift_refund: 'replay', fraud_reversal: 'shield-outline', admin_adjustment: 'gift-outline',
};

/** The ways to earn, in the order people meet them (PRD 10.2). */
const EARN_LIST: Array<{ key: string; icon: IconName; amount: string }> = [
  { key: 'first_harvest', icon: 'trophy-outline', amount: `+${CREDIT_EARN.first_harvest}` },
  // A harvest pays more for a longer crop (ladder.ts): shown as a range.
  { key: 'harvest', icon: 'grass', amount: `+${LADDER.credits.harvestShort}–${LADDER.credits.harvestLong}` },
  { key: 'level_up', icon: 'trending-up', amount: `+${LADDER.credits.levelEasy}–${LADDER.credits.levelMax + LADDER.credits.chapterBonus}` },
  { key: 'streak_7', icon: 'flame-outline', amount: `+${CREDIT_EARN.streak_7}` },
  { key: 'friend_day3', icon: 'person-add-outline', amount: `+${CREDIT_EARN.friend_day3}` },
  { key: 'watcher_streak_week', icon: 'eye-outline', amount: `+${CREDIT_EARN.watcher_streak_week}` },
  { key: 'honest_failure', icon: 'leaf-outline', amount: `+${CREDIT_EARN.honest_failure}` },
  { key: 'festival_quest', icon: 'sparkles-outline', amount: '+30–100' },
];

/** What a history row says: the reason in words, with who it was about when there is someone. */
function entryTitle(t: T, e: LedgerEntry): string {
  const name = e.meta?.nickname;
  switch (e.reason) {
    case 'tip_helped': return name ? t('wl.r.tip_helped', { name }) : t('wl.r.tip_anon');
    case 'friend_day3': return name ? t('wl.r.friend_day3', { name }) : t('wl.r.friend_anon');
    case 'spend_gift_freeze': return name ? t('wl.r.spend_gift_freeze', { name }) : t('wl.r.gift_anon');
    case 'gift_refund': return name ? t('wl.r.gift_refund', { name }) : t('wl.r.refund_anon');
    case 'admin_adjustment': return e.ref.startsWith('welcome:') ? t('wl.r.welcome') : t('wl.r.admin_adjustment');
    default: return t(`wl.r.${e.reason}` as MessageKey);
  }
}

function signed(n: number): string {
  return n > 0 ? `+${formatCredits(n)}` : `${MINUS}${formatCredits(-n)}`;
}

/** "Member since" on the card: the month they joined, as on a bank card ("12/26"). */
function sinceText(me: Me | undefined): string {
  const d = me?.joinedOn ?? '';
  return /^\d{4}-\d{2}/.test(d) ? `${d.slice(5, 7)}/${d.slice(2, 4)}` : '';
}

/**
 * S48 Sprout Credits (PRD 10.2, 16.8; Part 26): the card with your balance, ways to earn and to use credits,
 * this month and the last 8 weeks, and the full history a page at a time. Freezes are free, one a month (founder,
 * 29 Dec 2026): never bought or gifted. A balance below zero (after a correction) pauses spending. No cash value.
 */
export default function WalletScreen() {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const gate = useStepGate();
  const me = useMe();
  const wallet = useWallet();
  const w = wallet.data;
  const [sheet, setSheet] = useState<null | 'earn' | 'use' | 'how'>(null);
  const [filter, setFilter] = useState<LedgerFilter>('all');

  const refresh = () => { wallet.refetch(); me.refetch(); };
  const ready = !!w && !wallet.isPending;
  return (
    <>
      <Stack.Screen
        options={{
          title: t('wl.title'),
          headerRight: () => <RoundButton icon="info-outline" label={t('wl.how')} onPress={() => setSheet('how')} testID="wallet-info" />,
        }}
      />
      <Screen
        withTabBar={false}
        underHeader
        onRefresh={refresh}
        refreshing={wallet.isRefetching}
        sticky={ready ? (
          <View style={styles.stickyHead}>
            <Txt variant="h3" accessibilityRole="header">{t('wl.activity')}</Txt>
            <Segmented
              options={LEDGER_FILTERS.map((k) => ({ key: k, label: t(`wl.filter.${k}`) }))}
              value={filter}
              onChange={(k) => { selectFeedback(lite); setFilter(k); }}
            />
          </View>
        ) : undefined}
        after={ready ? <Activity filter={filter} onEarn={() => setSheet('earn')} /> : undefined}
      >
        {wallet.isPending ? (
          <>
            <CreditCard balance={null} holder={me.data?.nickname ?? ''} since={sinceText(me.data)} negative={false} {...cardWords(t)} accessibilityLabel={t('wl.title')} />
            <LoadingState rows={3} />
          </>
        ) : wallet.isError && !w ? (
          <ErrorState failure={failureOf(wallet.error)} onRetry={refresh} />
        ) : w ? (
          <WalletBody
            w={w}
            me={me.data}
            onEarn={() => { tapFeedback('light', lite); setSheet('earn'); }}
            onUse={() => { if (!gate('spend')) return; tapFeedback('light', lite); setSheet('use'); }}
          />
        ) : null}
      </Screen>

      <Sheet visible={sheet === 'earn'} onClose={() => setSheet(null)} title={t('wl.earn')}>
        <ListGroup>
          {EARN_LIST.map((x) => (
            <GroupRow key={x.key} icon={x.icon} label={t(`wl.e.${x.key}` as MessageKey)} trailing={<Txt variant="bodyStrong" tone="accentText">{x.amount}</Txt>} />
          ))}
        </ListGroup>
      </Sheet>

      {w ? (
        <Sheet visible={sheet === 'use'} onClose={() => setSheet(null)} title={t('wl.use')}>
          <ListGroup>
            <GroupRow
              icon="snow-outline"
              label={t('wl.use.freeze')}
              sub={t('wl.use.freezeFree', { held: w.freezes.held, cap: w.freezes.cap })}
              trailing={<Pill label={t('wl.free')} />}
              onPress={() => { setSheet(null); router.push('/streak'); }}
            />
            <GroupRow
              icon="lock-open-outline"
              label={t('wl.use.unlock')}
              sub={t('wl.use.unlockSub', { count: CREDIT_PRICE.tier[1] })}
              onPress={() => { setSheet(null); router.push('/grow-next'); }}
            />
            <GroupRow icon="sparkles-outline" label={t('wl.use.soon')} sub={t('wl.use.soonSub')} disabled trailing={<Pill label={t('wl.soon')} />} />
          </ListGroup>
        </Sheet>
      ) : null}

      <Sheet visible={sheet === 'how'} onClose={() => setSheet(null)} title={t('wl.how')}>
        {(['wl.how.1', 'wl.how.2', 'wl.how.3', 'wl.how.4'] as const).map((k) => (
          <View key={k} style={styles.howRow}>
            <View style={styles.dot} />
            <Txt style={styles.flex}>{t(k)}</Txt>
          </View>
        ))}
      </Sheet>

    </>
  );
}

function cardWords(t: T) {
  return { label: t('wl.card.label'), unit: t('wl.card.unit'), sinceLabel: t('wl.card.since'), pausedLabel: t('wl.card.paused') };
}

function WalletBody({ w, me, onEarn, onUse }: {
  w: Wallet; me: Me | undefined; onEarn: () => void; onUse: () => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const holder = me?.nickname ?? '';
  const [week, setWeek] = useState(w.weeks.length - 1);
  const weekLabels = useMemo(() => w.weeks.map((wk, i) => {
    const month = wk.start.slice(0, 7);
    const showMonth = i === 0 || w.weeks[i - 1]!.start.slice(0, 7) !== month;
    const full = shortDay(wk.start, locale);                 // "7 Dec" in the app language
    const day = String(Number(wk.start.slice(8, 10)));
    return { day, month: showMonth ? full.replace(day, '').replace(/^[\s.]+|[\s.]+$/g, '') || null : null };
  }), [w.weeks, locale]);
  const weekName = (i: number) => (i === w.weeks.length - 1 ? t('wl.thisWeek') : t('wl.weekOf', { date: shortDay(w.weeks[i]!.start, locale) }));
  const weekA11y = (i: number) => t('wl.week.a11y', { date: weekName(i), earned: w.weeks[i]!.earned, spent: w.weeks[i]!.spent });
  const chosen = w.weeks[Math.min(week, w.weeks.length - 1)]!;
  const weeksSummary = useMemo(() => {
    let earned = 0; let spent = 0;
    for (const wk of w.weeks) { earned += Math.max(0, wk.earned || 0); spent += Math.max(0, wk.spent || 0); }
    return t('wl.weeks.summary', { earned: earned ? `+${formatCredits(earned)}` : '0', spent: spent ? `${MINUS}${formatCredits(spent)}` : '0' });
  }, [w.weeks, t]);
  return (
    <>
      <View>
        <CreditCard
          balance={w.balance}
          holder={holder}
          since={sinceText(me)}
          negative={w.negative}
          {...cardWords(t)}
          accessibilityLabel={t('wl.card.a11y', { name: holder, count: formatCredits(w.balance) })}
        />
        <CardPocket
          caption={t('wl.month')}
          inLabel={t('wl.inMonth')}
          inValue={w.monthEarned ? `+${formatCredits(w.monthEarned)}` : '0'}
          outLabel={t('wl.outMonth')}
          outValue={w.monthSpent ? `${MINUS}${formatCredits(w.monthSpent)}` : '0'}
        />
      </View>
      {/* One main action; earning lives in its own quiet card under the 8 weeks (founder, 2 Jan 2027). */}
      <Button label={t('wl.use')} icon="sparkles-outline" onPress={onUse} full />

      {w.negative ? <Banner icon="pause" title={t('wl.neg.title')} body={t('wl.neg.body')} /> : null}

      {/* Folded by default (founder, 2 Jan 2027): the header still says what the 8 weeks add up to. */}
      <Accordion id="wallet-weeks" icon="bar-chart-outline" title={t('wl.weeks')} summary={weeksSummary} testID="wallet-weeks">
        <View style={styles.weekHead} accessibilityLiveRegion="polite">
          <Txt variant="smallStrong" style={styles.flex} numberOfLines={1}>{weekName(week)}</Txt>
          <Txt variant="smallStrong" tone="accentText">{chosen.earned ? `+${formatCredits(chosen.earned)}` : '0'}</Txt>
          <Txt variant="small" tone="textFaint">{'\u00b7'}</Txt>
          <Txt variant="smallStrong">{chosen.spent ? `${MINUS}${formatCredits(chosen.spent)}` : '0'}</Txt>
        </View>
        <WeekBars weeks={w.weeks} labels={weekLabels} selected={week} onSelect={setWeek} weekA11y={weekA11y} />
      </Accordion>
      <LinkCard icon="leaf" title={t('wl.earn')} summary={t('wl.earn.summary')} onPress={onEarn} testID="wallet-earn" />
    </>
  );
}

/** The history for one filter: a quiet card per day, 20 entries at a time. */
function Activity({ filter, onEarn }: { filter: LedgerFilter; onEarn: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const pages = useLedgerPages(filter);
  const entries = useMemo(() => (pages.data?.pages ?? []).flatMap((p) => p.entries), [pages.data]);
  const days = useMemo(() => groupByDay(entries, new Date()).map((g) => ({
    key: g.key,
    day: g.label === 'today' ? t('wl.today') : g.label === 'yesterday' ? t('wl.yesterday') : shortDay(g.key, locale),
    lines: g.items.map((e): ActivityLine => {
      const kind = entryKind(e);
      return {
        key: e.id,
        icon: REASON_ICON[e.reason] ?? 'wallet-outline',
        title: entryTitle(t, e),
        amount: signed(e.amount),
        tone: kind === 'correction' ? 'danger' : e.amount > 0 ? 'accentText' : 'text',
        soft: e.amount > 0,
      };
    }),
  })), [entries, t, locale]);
  if (pages.isPending) return <LoadingState rows={4} />;
  if (pages.isError && !entries.length) return <ErrorState failure={failureOf(pages.error)} onRetry={() => pages.refetch()} />;
  if (!entries.length) {
    return filter === 'all'
      ? <EmptyState title={t('wl.empty.title')} body={t('wl.empty.body')} action={{ label: t('wl.earn'), onPress: onEarn }} />
      : <Txt tone="textMuted" align="center" style={styles.none}>{t('wl.empty.filter')}</Txt>;
  }
  return (
    <>
      <View style={styles.days}>
        {days.map((d) => <ActivityCard key={d.key} day={d.day} lines={d.lines} />)}
      </View>
      {pages.hasNextPage ? (
        <Button label={t('wl.more')} variant="secondary" loading={pages.isFetchingNextPage} onPress={() => { if (!pages.isFetchingNextPage) pages.fetchNextPage(); }} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stickyHead: { gap: space.sm },
  days: { gap: space.xs },
  weekHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: space.sm },
  none: { paddingVertical: space.lg },
  howRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: colors.accent },
});
