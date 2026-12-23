import { useCallback, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { color as colors, hasSproutPlus, istDayKey, plusOffer, space, type MessageKey, type PlusPlanId, type SubState } from '@nel/shared';
import { failureOf, useMe, usePurchase, useRestorePurchases } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs, useToast } from '../src/state/prefs';
import { shortDay } from '../src/lib/dates';
import { SPROUT_MARK } from '../src/lib/photos';
import {
  Accordion, Banner, BillingSwitch, Button, ErrorState, LoadingState, PlusCompare, PlusIntro, PlusPlanCard, PlusTimeline, Screen, Sheet,
  SwipeButton, Txt, TrustRow,
} from '../src/ui';

const PLAY_SUBSCRIPTIONS = 'https://play.google.com/store/account/subscriptions';

/** What the main button does in each subscription state (PRD 22.8.4): one clear next step. */
type Next = 'trial' | 'subscribe' | 'manage' | 'update' | 'fix' | 'check' | null;
const NEXT: Record<SubState, Next> = {
  free: 'trial', trial: 'manage', active: 'manage', grace: 'update', hold: 'fix', expired: 'subscribe', refunded: 'subscribe', pending: 'check', billing_unavailable: null,
};
const NEXT_LABEL: Record<Exclude<Next, null | 'trial'>, MessageKey> = {
  subscribe: 'plus.cta.subscribe', manage: 'plus.manage', update: 'plus.cta.update', fix: 'plus.cta.fix', check: 'plus.cta.check',
};

/** The four benefits, as the plan card's checklist (one short line each). */
const FEATURES: ReadonlyArray<MessageKey> = ['plus.b.plants', 'plus.b.insights', 'plus.b.boards', 'plus.b.extras'];

/**
 * S56 Sprout+ (PRD 22.8; redesigned with the founder, 24 Dec 2026, after a pricing reference and Strava's subscribe
 * page). Top to bottom: what Sprout+ is in a line; Monthly or Yearly; one plan card with the price per month large,
 * what is billed under it and a light checklist; "How billing works" folded, its closed line already saying the free
 * days, the charge date and the price; Free next to Sprout+, folded; then who takes the money. Pinned at the bottom:
 * swipe to start (so a trial is never started by a stray tap), how to cancel and Restore purchases (it asks first).
 * The header's back arrow is the way out, so there is no separate "Maybe later".
 *
 * Every number comes from `plusOffer`, so the card, the summary, the timeline and the swipe agree. No network beyond
 * the grower's own record (cached): plans and prices are in the app. One purchase key per attempt, and a second swipe
 * or tap while one is in flight is refused, so nothing is ever bought twice however busy the store or the server is.
 * Points, XP and rank are never sold.
 */
export default function PlusScreen() {
  const t = useT();
  const me = useMe();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const purchase = usePurchase();
  const restore = useRestorePurchases();
  const [plan, setPlan] = useState<PlusPlanId>('monthly');
  const [asking, setAsking] = useState(false);
  // One key per attempt, so a retried purchase is never started twice.
  const key = useRef(`buy:${Date.now().toString(36)}`);
  const sub: SubState = me.data?.sub ?? 'free';
  const today = istDayKey(new Date());
  const offer = useMemo(() => plusOffer(plan, sub, today), [plan, sub, today]);
  const later = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/garden')), []);

  const header = <Stack.Screen options={{ title: t('plus.name') }} />;
  if (me.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={4} /></Screen></>;
  if (me.isError) return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} /></Screen></>;

  const on = hasSproutPlus(sub);
  const next = NEXT[sub];
  const sells = next === 'trial' || next === 'subscribe';
  const renewDate = me.data.subRenewsOn ? shortDay(me.data.subRenewsOn, locale) : '';
  const year = offer.period === 'year';

  const buy = () => {
    if (purchase.isPending) return;
    purchase.mutate({ plan, key: key.current }, {
      onSuccess: (r) => {
        toast(r.sub === 'trial' ? t('plus.started') : t('plus.state.active.title'));
        key.current = `buy:${Date.now().toString(36)}`;
        later();
      },
      onError: (e) => toast(failureOf(e).message),
    });
  };
  // Restore asks first (a sheet), then checks Google Play; found, it goes back to where the grower came from.
  const check = () => {
    if (restore.isPending) return;
    restore.mutate(undefined, {
      onSuccess: (r) => {
        setAsking(false);
        if (hasSproutPlus(r.sub)) { toast(t('plus.restored')); later(); } else toast(t('plus.restoreNone'));
      },
      onError: (e) => { setAsking(false); toast(failureOf(e).message); },
    });
  };
  const openPlay = () => { Linking.openURL(PLAY_SUBSCRIPTIONS).catch(() => toast(t('plus.state.billing_unavailable.title'))); };
  const act = sells ? buy : next === 'check' ? check : openPlay;
  const summary = offer.trial
    ? t(year ? 'plus.tl.sumTrialYear' : 'plus.tl.sumTrialMonth', { date: shortDay(offer.chargeOn, locale), price: offer.billed })
    : t('plus.tl.sumPaid', { price: offer.billed, date: shortDay(offer.renewsOn, locale) });
  const mainLabel = next === 'trial' ? t('plus.ctaTrial', { days: offer.trialDays }) : next ? t(NEXT_LABEL[next]) : '';
  // Pinned at the bottom: the one main step (a swipe when it starts a subscription), then how to cancel and Restore.
  const footer = (
    <View style={styles.footer}>
      {sells ? (
        <SwipeButton label={mainLabel} hint={t('plus.swipeHint')} loading={purchase.isPending} onComplete={buy} testID="plus-swipe" />
      ) : next ? (
        <Button label={mainLabel} variant={next === 'manage' ? 'secondary' : 'primary'} size="lg" full loading={next === 'check' && restore.isPending} onPress={act} />
      ) : null}
      <View style={styles.footRow}>
        {sells ? <Txt variant="caption" tone="textMuted" numberOfLines={1} style={styles.footText}>{t('plus.cancelShort')}</Txt> : null}
        {sells ? <View style={styles.footDot} /> : null}
        <Pressable onPress={() => setAsking(true)} accessibilityRole="button" accessibilityLabel={t('plus.restore')} hitSlop={10} testID="plus-restore">
          <Txt variant="smallStrong" tone="text">{t('plus.restore')}</Txt>
        </Pressable>
      </View>
    </View>
  );

  const items = [
    ...FEATURES.map((f) => ({ text: t(f) })),
    { text: t('plus.b.fair'), quiet: true },
  ];
  const steps = offer.trial
    ? [
        { icon: 'lock-open-outline' as const, title: t('plus.tl.today'), body: t('plus.tl.todayTrial') },
        { icon: 'calendar-outline' as const, title: shortDay(offer.chargeOn, locale), body: t(year ? 'plus.tl.chargeYear' : 'plus.tl.chargeMonth', { price: offer.billed }) },
      ]
    : [
        { icon: 'lock-open-outline' as const, title: t('plus.tl.today'), body: t('plus.tl.todayPaid', { price: offer.billed }) },
        { icon: 'calendar-outline' as const, title: shortDay(offer.renewsOn, locale), body: t('plus.tl.renew', { price: offer.billed }) },
      ];

  return (
    <>
      {header}
      <Screen withTabBar={false} underHeader footer={footer} footerSolid>
        <PlusIntro
          tag={offer.trial ? t('plus.badge.trial', { days: offer.trialDays }) : undefined}
          title={on ? t('plus.hero.on') : t('plus.head')}
          body={t('plus.sub')}
        />

        {sub !== 'free' ? (
          <Banner
            tone={on ? 'accent' : 'warning'}
            icon={on ? 'sparkles' : 'info-outline'}
            title={t(`plus.state.${sub}.title` as MessageKey)}
            body={t(`plus.state.${sub}.body` as MessageKey, { date: renewDate })}
          />
        ) : null}

        <View style={styles.offer}>
          {sells ? (
            <BillingSwitch
              label={t('plus.billing.label')}
              value={plan}
              onChange={setPlan}
              options={[
                { key: 'monthly', label: t('plus.monthly') },
                { key: 'yearly', label: t('plus.yearly'), tag: t('plus.saveShort', { pct: plusOffer('yearly', sub, today).savePct }) },
              ]}
            />
          ) : null}
          <PlusPlanCard
            mark={SPROUT_MARK}
            name={sells ? t(year ? 'plus.card.year' : 'plus.card.month') : t('plus.your')}
            body={t('plus.card.body')}
            price={sells ? t('plus.price', { price: offer.perMonth }) : undefined}
            per={sells ? t('plus.per') : undefined}
            billed={sells ? t(year ? 'plus.billed.year' : 'plus.billed.month', { price: offer.billed }) : undefined}
            items={items}
          />
        </View>

        {/* Everything about the money is said before the swipe (PRD 22.8): the price on the card, and here the free
            days, the charge date and the amount even while folded; open, the steps and how to cancel. */}
        {sells ? (
          <Accordion id="plus-billing" icon="calendar-outline" title={t('plus.tl.label')} summary={summary} testID="plus-billing">
            <PlusTimeline label={t('plus.tl.label')} steps={steps} foot={t('plus.tl.cancel')} />
          </Accordion>
        ) : null}

        <Accordion id="plus-compare" icon="leaf-outline" title={t('plus.compare')} summary={t('plus.compare.sum')} testID="plus-compare-fold">
          <PlusCompare
            head={{ free: t('plus.free'), plus: t('plus.name') }}
            rows={[
              { label: t('plus.row.plants'), free: t('plus.row.plantsFree'), plus: t('plus.row.plantsShort') },
              { label: t('plus.row.insights'), free: t('plus.row.insightsFree'), plus: t('plus.row.insightsShort') },
              { label: t('plus.row.boards'), free: t('plus.row.boardsFree'), plus: t('plus.row.boardsShort') },
              { label: t('plus.row.extras'), free: t('plus.row.extrasFree'), plus: t('plus.row.extrasShort') },
              { label: t('plus.row.fair'), free: t('plus.row.fairBoth'), plus: t('plus.row.fairBoth'), same: true },
            ]}
          />
        </Accordion>

        <TrustRow items={[{ icon: 'shield-checkmark', label: t('plus.trust.play') }, { icon: 'lock-closed-outline', label: t('plus.trust.card') }]} />

        <View style={styles.notes}>
          <Txt variant="caption" tone="textFaint" align="center">{t('plus.freeNote')}</Txt>
          <Txt variant="caption" tone="textFaint" align="center">{`${t('plus.draft')} ${t('plus.preview')}`}</Txt>
        </View>
      </Screen>
      <Sheet visible={asking} onClose={() => setAsking(false)} title={t('plus.restore.title')}>
        <Txt tone="textMuted">{t('plus.restore.body')}</Txt>
        <View style={styles.sheetActions}>
          <Button label={t('plus.restore.go')} variant="primary" size="lg" full loading={restore.isPending} onPress={check} />
          <Button label={t('plus.restore.later')} variant="secondary" size="lg" full onPress={() => setAsking(false)} />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  offer: { gap: space.md },
  notes: { gap: space.xxs, paddingTop: space.xs },
  footer: { gap: space.sm, paddingTop: space.xs },
  footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, minHeight: 24 },
  footText: { flexShrink: 1 },
  footDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.textFaint },
  sheetActions: { gap: space.sm, paddingTop: space.md },
});
