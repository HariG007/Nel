import { memo, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  canSpend, color as colors, CREDIT_EARN, CREDIT_PRICE, entryKind, groupByDay, LEDGER_FILTERS, space,
  type CreditReason, type GiftRequest, type LedgerEntry, type LedgerFilter, type Me, type MessageKey, type Wallet,
} from '@nel/shared';
import { failureOf, useBuyFreeze, useGiftFreeze, useLedgerPages, useMe, useWallet } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { clockText, shortDay } from '../src/lib/dates';
import { selectFeedback, tapFeedback } from '../src/lib/haptics';
import {
  Avatar, Banner, Button, Card, CreditCard, EmptyState, ErrorState, formatCredits, GroupLabel, GroupRow, Icon, ListGroup, LoadingState,
  Pill, Row, Screen, Section, Segmented, Sheet, Txt, WeekBars, type IconName,
} from '../src/ui';

type T = ReturnType<typeof useT>;
const MINUS = '−';

const REASON_ICON: Record<CreditReason, IconName> = {
  first_harvest: 'trophy-outline', harvest: 'grass', streak_7: 'flame-outline', honest_failure: 'leaf-outline', tip_helped: 'bulb-outline',
  friend_day3: 'person-add-outline', festival_quest: 'sparkles-outline', watcher_streak_week: 'eye-outline', poll_vote: 'checklist-outline',
  spend_freeze: 'snow-outline', spend_gift_freeze: 'gift-outline', spend_reel_template: 'movie-outline', spend_garden_item: 'flower-outline',
  spend_game_energy: 'game-controller-outline', spend_tier_unlock: 'lock-open-outline', spend_partner_coupon: 'storefront-outline',
  gift_refund: 'replay', fraud_reversal: 'shield-outline', admin_adjustment: 'gift-outline',
};

/** The ways to earn, in the order people meet them (PRD 10.2). */
const EARN_LIST: Array<{ key: string; icon: IconName; amount: string }> = [
  { key: 'first_harvest', icon: 'trophy-outline', amount: `+${CREDIT_EARN.first_harvest}` },
  { key: 'harvest', icon: 'grass', amount: `+${CREDIT_EARN.harvest}` },
  { key: 'streak_7', icon: 'flame-outline', amount: `+${CREDIT_EARN.streak_7}` },
  { key: 'friend_day3', icon: 'person-add-outline', amount: `+${CREDIT_EARN.friend_day3}` },
  { key: 'watcher_streak_week', icon: 'eye-outline', amount: `+${CREDIT_EARN.watcher_streak_week}` },
  { key: 'honest_failure', icon: 'leaf-outline', amount: `+${CREDIT_EARN.honest_failure}` },
  { key: 'tip_helped', icon: 'bulb-outline', amount: `+${CREDIT_EARN.tip_helped}` },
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
 * this month and the last 8 weeks, streaks of people you follow that you can save with a gifted Freeze, and the
 * full history a page at a time. A balance below zero (after a correction) pauses spending. No cash value.
 */
export default function WalletScreen() {
  const t = useT();
  const me = useMe();
  const wallet = useWallet();
  const w = wallet.data;
  const [sheet, setSheet] = useState<null | 'earn' | 'use' | 'how'>(null);
  const [buying, setBuying] = useState(false);
  const [gift, setGift] = useState<GiftRequest | null>(null);

  const refresh = () => { wallet.refetch(); me.refetch(); };
  return (
    <>
      <Stack.Screen options={{ title: t('wl.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={refresh} refreshing={wallet.isRefetching}>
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
            onEarn={() => { tapFeedback('light'); setSheet('earn'); }}
            onUse={() => { tapFeedback('light'); setSheet('use'); }}
            onHow={() => setSheet('how')}
            onGift={setGift}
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
              sub={w.freezes.held >= w.freezes.cap ? t('wl.use.freezeFull', { cap: w.freezes.cap }) : t('wl.use.freezeHeld', { held: w.freezes.held, cap: w.freezes.cap })}
              disabled={w.freezes.held >= w.freezes.cap}
              trailing={<Pill label={t('wl.price', { count: w.freezes.price })} tone={w.freezes.held >= w.freezes.cap ? 'neutral' : 'accent'} />}
              onPress={() => { setSheet(null); setBuying(true); }}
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

      {w ? <BuySheet visible={buying} wallet={w} onClose={() => setBuying(false)} /> : null}
      {w ? <GiftSheet request={gift} wallet={w} onClose={() => setGift(null)} /> : null}
    </>
  );
}

function cardWords(t: T) {
  return { label: t('wl.card.label'), unit: t('wl.card.unit'), sinceLabel: t('wl.card.since'), pausedLabel: t('wl.card.paused') };
}

function WalletBody({ w, me, onEarn, onUse, onHow, onGift }: {
  w: Wallet; me: Me | undefined; onEarn: () => void; onUse: () => void; onHow: () => void; onGift: (r: GiftRequest) => void;
}) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const holder = me?.nickname ?? '';
  const weekLabels = useMemo(() => w.weeks.map((wk, i) => {
    const month = wk.start.slice(0, 7);
    const showMonth = i === 0 || w.weeks[i - 1]!.start.slice(0, 7) !== month;
    const full = shortDay(wk.start, locale);                 // "7 Dec" in the app language
    const day = String(Number(wk.start.slice(8, 10)));
    return { day, month: showMonth ? full.replace(day, '').replace(/^[\s.]+|[\s.]+$/g, '') || null : null };
  }), [w.weeks, locale]);
  // Asks you can answer, and ones you cannot yet for a reason worth saying (recently gifted, credits, paused).
  const asks = w.giftRequests.filter((r) => r.check.ok || r.check.reason === 'recently_gifted' || r.check.reason === 'credits' || r.check.reason === 'negative');
  const chartA11y = w.weeks.map((wk) => t('wl.week.a11y', { date: shortDay(wk.start, locale), earned: wk.earned, spent: wk.spent })).join('. ');
  return (
    <>
      <CreditCard
        balance={w.balance}
        holder={holder}
        since={sinceText(me)}
        negative={w.negative}
        {...cardWords(t)}
        accessibilityLabel={t('wl.card.a11y', { name: holder, count: formatCredits(w.balance) })}
      />
      <View style={styles.actions}>
        <Button label={t('wl.earn')} icon="add-circle" variant="secondary" onPress={onEarn} style={styles.flex} />
        <Button label={t('wl.use')} icon="sparkles-outline" onPress={onUse} style={styles.flex} />
      </View>

      {w.negative ? <Banner icon="pause" title={t('wl.neg.title')} body={t('wl.neg.body')} /> : null}

      {asks.length ? (
        <Section title={t('wl.gift.title')}>
          <ListGroup>
            {asks.map((r) => <GiftRow key={r.growerId} r={r} price={w.giftPrice} onGift={() => onGift(r)} />)}
          </ListGroup>
        </Section>
      ) : null}

      <Section title={t('wl.month')}>
        <Card>
          <View style={styles.month}>
            <MonthFigure label={t('wl.in')} value={w.monthEarned ? `+${formatCredits(w.monthEarned)}` : '0'} tone="accentText" dot="in" />
            <MonthFigure label={t('wl.out')} value={w.monthSpent ? `${MINUS}${formatCredits(w.monthSpent)}` : '0'} tone="text" dot="out" />
          </View>
          <Txt variant="small" tone="textMuted">{t('wl.weeks')}</Txt>
          <WeekBars weeks={w.weeks} labels={weekLabels} accessibilityLabel={chartA11y} />
        </Card>
      </Section>

      <Activity onEarn={onEarn} />

      <View style={styles.foot}>
        <Txt variant="small" tone="textMuted" align="center">{t('wl.note')}</Txt>
        <Button label={t('wl.how')} variant="ghost" icon="info-outline" onPress={onHow} />
      </View>
    </>
  );
}

function MonthFigure({ label, value, tone, dot }: { label: string; value: string; tone: 'accentText' | 'text'; dot: 'in' | 'out' }) {
  return (
    <View style={styles.figure} accessible accessibilityLabel={`${label} ${value}`}>
      <View style={styles.figureHead}>
        <View style={[styles.legend, dot === 'in' ? styles.legendIn : styles.legendOut]} />
        <Txt variant="small" tone="textMuted">{label}</Txt>
      </View>
      <Txt variant="h2" tone={tone}>{value}</Txt>
    </View>
  );
}

function GiftRow({ r, price, onGift }: { r: GiftRequest; price: number; onGift: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const c = r.check;
  const why = c.ok ? null
    : c.reason === 'recently_gifted' ? t('wl.gift.recent', { date: c.nextOn ? shortDay(c.nextOn, locale) : '' })
    : c.reason === 'credits' ? t('wl.gift.credits', { count: price })
    : c.reason === 'negative' ? t('wl.gift.paused')
    : null;
  return (
    <View style={styles.giftRow} accessible={false}>
      <Avatar name={r.nickname} size={40} />
      <View style={styles.flex}>
        <Txt variant="bodyStrong" numberOfLines={1}>{r.nickname}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={2}>{why ?? t('wl.gift.sub', { count: r.streak })}</Txt>
      </View>
      <Button label={t('wl.gift.button', { count: price })} icon="gift-outline" variant={c.ok ? 'primary' : 'secondary'} disabled={!c.ok} onPress={onGift} accessibilityLabel={`${t('wl.gift.button', { count: price })}, ${r.nickname}`} />
    </View>
  );
}

/** The history: All, Earned or Spent; grouped by day; 20 at a time. */
function Activity({ onEarn }: { onEarn: () => void }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const pages = useLedgerPages(filter);
  const entries = useMemo(() => (pages.data?.pages ?? []).flatMap((p) => p.entries), [pages.data]);
  const groups = useMemo(() => groupByDay(entries, new Date()), [entries]);
  return (
    <Section title={t('wl.activity')}>
      <Segmented
        options={LEDGER_FILTERS.map((k) => ({ key: k, label: t(`wl.filter.${k}`) }))}
        value={filter}
        onChange={(k) => { selectFeedback(lite); setFilter(k); }}
      />
      {pages.isPending ? (
        <LoadingState rows={4} />
      ) : pages.isError && !entries.length ? (
        <ErrorState failure={failureOf(pages.error)} onRetry={() => pages.refetch()} />
      ) : !entries.length ? (
        filter === 'all'
          ? <EmptyState title={t('wl.empty.title')} body={t('wl.empty.body')} action={{ label: t('wl.earn'), onPress: onEarn }} />
          : <Txt tone="textMuted" align="center" style={styles.none}>{t('wl.empty.filter')}</Txt>
      ) : (
        <>
          {groups.map((g) => (
            <View key={g.key} style={styles.day}>
              <GroupLabel text={g.label === 'today' ? t('wl.today') : g.label === 'yesterday' ? t('wl.yesterday') : shortDay(g.key, locale)} />
              <ListGroup>
                {g.items.map((e) => <EntryRow key={e.id} e={e} />)}
              </ListGroup>
            </View>
          ))}
          {pages.hasNextPage ? (
            <Button label={t('wl.more')} variant="secondary" loading={pages.isFetchingNextPage} onPress={() => { if (!pages.isFetchingNextPage) pages.fetchNextPage(); }} />
          ) : null}
        </>
      )}
    </Section>
  );
}

const EntryRow = memo(function EntryRow({ e }: { e: LedgerEntry }) {
  const t = useT();
  const kind = entryKind(e);
  const at = new Date(e.at);
  const ist = new Date(at.getTime() + 330 * 60_000);
  const time = clockText(ist.getUTCHours(), ist.getUTCMinutes());
  const title = entryTitle(t, e);
  const amount = signed(e.amount);
  return (
    <GroupRow
      icon={REASON_ICON[e.reason] ?? 'wallet-outline'}
      label={title}
      sub={time}
      accessibilityLabel={`${title}, ${amount}, ${time}`}
      trailing={<Txt variant="bodyStrong" tone={kind === 'correction' ? 'danger' : e.amount > 0 ? 'accentText' : 'text'}>{amount}</Txt>}
    />
  );
});

/** Buy a Streak Freeze: the price, what is left after, and why not when it cannot be bought. */
function BuySheet({ visible, wallet, onClose }: { visible: boolean; wallet: Wallet; onClose: () => void }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const buy = useBuyFreeze();
  const key = useRef(`freeze:${Date.now()}`);
  const [problem, setProblem] = useState<string | null>(null);
  const price = wallet.freezes.price;
  const check = canSpend(wallet.balance, price);
  const full = wallet.freezes.held >= wallet.freezes.cap;
  const blocked = full ? t('wl.err.cap') : !check.ok ? (check.reason === 'negative' ? t('wl.err.negative') : t('wl.err.credits', { count: check.short })) : null;
  const close = () => { setProblem(null); buy.reset(); key.current = `freeze:${Date.now()}`; onClose(); };
  const confirm = async () => {
    if (blocked || buy.isPending) return;
    setProblem(null);
    try {
      await buy.mutateAsync({ key: key.current });
      tapFeedback('medium', lite);
      useToast.getState().show(t('wl.buy.done'));
      close();
    } catch (err) {
      const f = failureOf(err);
      setProblem(f.code === 'freeze_cap' ? t('wl.err.cap') : f.code === 'negative_balance' ? t('wl.err.negative') : f.code === 'not_enough_credits' ? t('wl.err.credits', { count: Math.max(1, price - wallet.balance) }) : t('wl.err.failed'));
    }
  };
  return (
    <Sheet visible={visible} onClose={close} title={t('wl.buy.title')}>
      <Txt tone="textMuted">{t('wl.buy.body')}</Txt>
      <PriceLine price={price} after={check.ok ? check.after : null} />
      {blocked || problem ? <Problem text={(blocked ?? problem)!} /> : null}
      <Button label={t('wl.buy.cta', { count: price })} icon="snow-outline" onPress={confirm} loading={buy.isPending} disabled={!!blocked} full size="lg" />
      <Button label={t('wl.cancel')} variant="ghost" onPress={close} full />
    </Sheet>
  );
}

function GiftSheet({ request, wallet, onClose }: { request: GiftRequest | null; wallet: Wallet; onClose: () => void }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const send = useGiftFreeze();
  const key = useRef(`gift:${Date.now()}`);
  const [problem, setProblem] = useState<string | null>(null);
  const r = request;
  const close = () => { setProblem(null); send.reset(); key.current = `gift:${Date.now()}`; onClose(); };
  const check = canSpend(wallet.balance, wallet.giftPrice);
  const confirm = async () => {
    if (!r || send.isPending) return;
    setProblem(null);
    try {
      const out = await send.mutateAsync({ growerId: r.growerId, key: `${key.current}:${r.growerId}` });
      tapFeedback('medium', lite);
      useToast.getState().show(t('wl.gift.sent', { name: out.nickname }));
      close();
    } catch (err) {
      const f = failureOf(err);
      setProblem(f.code === 'negative' ? t('wl.err.negative') : f.code === 'not_enough_credits' ? t('wl.err.credits', { count: Math.max(1, wallet.giftPrice - wallet.balance) }) : f.message || t('wl.err.failed'));
    }
  };
  return (
    <Sheet visible={!!r} onClose={close} title={r ? t('wl.gift.confirm.title', { name: r.nickname }) : ''}>
      {r ? (
        <>
          <Row gap={12}>
            <Avatar name={r.nickname} size={44} />
            <View style={styles.flex}>
              <Txt variant="bodyStrong">{r.nickname}</Txt>
              <Txt variant="small" tone="textMuted">{t('wl.gift.sub', { count: r.streak })}</Txt>
            </View>
          </Row>
          <Txt tone="textMuted">{t('wl.gift.confirm.body', { name: r.nickname, days: r.streak })}</Txt>
          <PriceLine price={wallet.giftPrice} after={check.ok ? check.after : null} />
          {problem ? <Problem text={problem} /> : null}
          <Button label={t('wl.gift.confirm.cta', { count: wallet.giftPrice })} icon="gift-outline" onPress={confirm} loading={send.isPending} disabled={!r.check.ok} full size="lg" />
          <Button label={t('wl.cancel')} variant="ghost" onPress={close} full />
        </>
      ) : null}
    </Sheet>
  );
}

function PriceLine({ price, after }: { price: number; after: number | null }) {
  const t = useT();
  return (
    <View style={styles.price}>
      <Row gap={6}>
        <Icon name="wallet-outline" size={18} tone="textMuted" />
        <Txt variant="bodyStrong">{t('wl.price', { count: price })}</Txt>
      </Row>
      {after !== null ? <Txt variant="small" tone="textMuted">{t('wl.after', { count: formatCredits(after) })}</Txt> : null}
    </View>
  );
}

function Problem({ text }: { text: string }) {
  return (
    <View style={styles.problem} accessibilityLiveRegion="polite">
      <Icon name="alert-circle-outline" size={16} tone="danger" />
      <Txt variant="small" tone="danger" style={styles.flex}>{text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: space.sm },
  month: { flexDirection: 'row', gap: space.md, marginBottom: space.sm },
  figure: { flex: 1, gap: 2 },
  figureHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legend: { width: 8, height: 8, borderRadius: 4 },
  legendIn: { backgroundColor: colors.accent },
  legendOut: { backgroundColor: colors.walletSpent },
  giftRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: 12 },
  day: { gap: space.xs },
  none: { paddingVertical: space.lg },
  foot: { alignItems: 'center', gap: space.xs, paddingTop: space.sm },
  howRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: colors.accent },
  price: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  problem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
