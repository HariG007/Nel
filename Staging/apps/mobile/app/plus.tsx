import { useCallback, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { hasSproutPlus, istDayKey, plusOffer, space, type MessageKey, type PlusPlanId, type SubState } from '@nel/shared';
import { failureOf, useMe, usePurchase, useRestorePurchases } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs, useToast } from '../src/state/prefs';
import { shortDay } from '../src/lib/dates';
import { SPROUT_MARK } from '../src/lib/photos';
import {
  Accordion, Banner, BillingSwitch, Button, ErrorState, LoadingState, PlusCompare, PlusIntro, PlusPlanCard, PlusTimeline, Screen, Txt,
  TrustRow, type IconName,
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

/** The four benefits, as the intro's icons (a word or two) and the card's checklist (one short line each). */
const FEATURES: ReadonlyArray<{ icon: IconName; label: MessageKey; line: MessageKey }> = [
  { icon: 'leaf-outline', label: 'plus.f.plants', line: 'plus.b.plants' },
  { icon: 'trending-up', label: 'plus.f.insights', line: 'plus.b.insights' },
  { icon: 'trophy-outline', label: 'plus.f.ranks', line: 'plus.b.boards' },
  { icon: 'movie-outline', label: 'plus.f.reels', line: 'plus.b.extras' },
];

/**
 * S56 Sprout+ (PRD 22.8; redesigned with the founder, 24 Dec 2026, after a pricing reference and Strava's subscribe
 * page). Top to bottom: what Sprout+ is in a line and four icons; Monthly or Yearly; one plan card with the price per
 * month large and what is billed under it; a Today / later timeline with the trial, the charge date and how to cancel;
 * then the buttons, Maybe later the same size as the main one; who takes the money; Restore purchases; and Free next
 * to Sprout+ folded away. Every number comes from `plusOffer`, so the card, the timeline and the button agree.
 *
 * No network beyond the grower's own record (cached): plans and prices are in the app. A purchase carries one key per
 * attempt and the button refuses a second tap while one is in flight, so nothing is ever bought twice, however busy
 * the store or the server is. Points, XP and rank are never sold.
 */
export default function PlusScreen() {
  const t = useT();
  const me = useMe();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const purchase = usePurchase();
  const restore = useRestorePurchases();
  const [plan, setPlan] = useState<PlusPlanId>('monthly');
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
  const check = () => {
    if (restore.isPending) return;
    restore.mutate(undefined, {
      onSuccess: (r) => toast(hasSproutPlus(r.sub) ? t('plus.restored') : t('plus.restoreNone')),
      onError: (e) => toast(failureOf(e).message),
    });
  };
  const openPlay = () => { Linking.openURL(PLAY_SUBSCRIPTIONS).catch(() => toast(t('plus.state.billing_unavailable.title'))); };
  const act = sells ? buy : next === 'check' ? check : openPlay;

  const items = [
    ...FEATURES.map((f) => ({ text: t(f.line) })),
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
      <Screen withTabBar={false} underHeader>
        <PlusIntro
          tag={offer.trial ? t('plus.badge.trial', { days: offer.trialDays }) : undefined}
          title={on ? t('plus.hero.on') : t('plus.head')}
          body={t('plus.sub')}
          features={FEATURES.map((f) => ({ icon: f.icon, label: t(f.label) }))}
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

        {/* Everything about the money is said before any button (PRD 22.8): the price above, then when and how. */}
        {sells ? <PlusTimeline label={t('plus.tl.label')} steps={steps} foot={t('plus.tl.cancel')} /> : null}

        <View style={styles.actions}>
          {next ? (
            <Button
              label={next === 'trial' ? t('plus.ctaTrial', { days: offer.trialDays }) : t(NEXT_LABEL[next])}
              variant={next === 'manage' ? 'secondary' : 'primary'}
              size="lg"
              full
              loading={purchase.isPending || (next === 'check' && restore.isPending)}
              onPress={act}
            />
          ) : null}
          {on ? null : <Button label={t('plus.later')} variant="secondary" size="lg" full onPress={later} />}
          <TrustRow items={[{ icon: 'shield-checkmark', label: t('plus.trust.play') }, { icon: 'lock-closed-outline', label: t('plus.trust.card') }]} />
          <Button label={t('plus.restore')} variant="ghost" full loading={next !== 'check' && restore.isPending} onPress={check} />
        </View>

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

        <View style={styles.notes}>
          <Txt variant="caption" tone="textFaint" align="center">{t('plus.freeNote')}</Txt>
          <Txt variant="caption" tone="textFaint" align="center">{`${t('plus.draft')} ${t('plus.preview')}`}</Txt>
        </View>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  offer: { gap: space.md },
  actions: { gap: space.sm },
  notes: { gap: space.xxs, paddingTop: space.xs },
});
