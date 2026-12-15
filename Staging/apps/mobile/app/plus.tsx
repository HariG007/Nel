import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  addDays, hasSproutPlus, istDayKey, PLUS_PLANS, PLUS_TRIAL_DAYS, space, type MessageKey, type PlusPlanId, type SubState,
} from '@nel/shared';
import { failureOf, useMe, usePurchase, useRestorePurchases } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs, useToast } from '../src/state/prefs';
import { shortDay } from '../src/lib/dates';
import { Banner, Button, DetailRows, ErrorState, FlowSection, LoadingState, Note, Screen, Segmented, Txt, type IconName, LargeTitle } from '../src/ui';

const PLAY_SUBSCRIPTIONS = 'https://play.google.com/store/account/subscriptions';

/** What the main button does in each subscription state (PRD 22.8.4): one clear next step. */
type Next = 'trial' | 'subscribe' | 'manage' | 'update' | 'fix' | 'check' | null;
const NEXT: Record<SubState, Next> = {
  free: 'trial', trial: 'manage', active: 'manage', grace: 'update', hold: 'fix', expired: 'subscribe', refunded: 'subscribe', pending: 'check', billing_unavailable: null,
};
const NEXT_LABEL: Record<Exclude<Next, null | 'trial'>, MessageKey> = {
  subscribe: 'plus.cta.subscribe', manage: 'plus.manage', update: 'plus.cta.update', fix: 'plus.cta.fix', check: 'plus.cta.check',
};

const ROWS: Array<{ icon: IconName; what: MessageKey; free: MessageKey; plus: MessageKey }> = [
  { icon: 'leaf-outline', what: 'plus.row.plants', free: 'plus.row.plantsFree', plus: 'plus.row.plantsPlus' },
  { icon: 'trending-up', what: 'plus.row.insights', free: 'plus.row.insightsFree', plus: 'plus.row.insightsPlus' },
  { icon: 'trophy-outline', what: 'plus.row.boards', free: 'plus.row.boardsFree', plus: 'plus.row.boardsPlus' },
  { icon: 'movie-outline', what: 'plus.row.extras', free: 'plus.row.extrasFree', plus: 'plus.row.extrasPlus' },
];

/**
 * S56 Sprout+ plans (PRD 22.8). Price in rupees, billing period, trial, renewal date and how to cancel all come before
 * any button; no timers, nothing pre-ticked; "Maybe later" is as visible as Subscribe; Restore purchases is always
 * here. Every subscription state has one message and one next step. Points, XP and rank are never sold.
 */
export default function PlusScreen() {
  const t = useT();
  const me = useMe();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const purchase = usePurchase();
  const restore = useRestorePurchases();
  const [plan, setPlan] = useState<PlusPlanId>('monthly');
  // One key per visit, so a retried purchase is never started twice.
  const key = useRef(`buy:${Date.now().toString(36)}`);

  const header = <Stack.Screen options={{ title: t('plus.name') }} />;
  if (me.isPending) return <>{header}<Screen withTabBar={false} underHeader title={t('plus.name')}><LoadingState rows={4} /></Screen></>;
  if (me.isError) return <>{header}<Screen withTabBar={false} underHeader title={t('plus.name')}><ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} /></Screen></>;

  const sub = me.data.sub;
  const on = hasSproutPlus(sub);
  const next = NEXT[sub];
  const chosen = PLUS_PLANS.find((p) => p.id === plan) ?? PLUS_PLANS[0];
  const today = istDayKey(new Date());
  const firstTime = sub === 'free';
  const startsOn = addDays(today, firstTime ? PLUS_TRIAL_DAYS : chosen.period === 'year' ? 365 : 30);
  const perPeriod = t(chosen.period === 'year' ? 'plus.perPeriod.year' : 'plus.perPeriod.month', { price: chosen.price });
  const price = chosen.period === 'year'
    ? t('plus.priceYear', { price: chosen.price, month: Math.round(chosen.price / 12) })
    : t('plus.priceMonth', { price: chosen.price });
  const renewDate = me.data.subRenewsOn ? shortDay(me.data.subRenewsOn, locale) : '';
  const later = () => (router.canGoBack() ? router.back() : router.replace('/garden'));

  const buy = () => {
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
    restore.mutate(undefined, {
      onSuccess: (r) => toast(hasSproutPlus(r.sub) ? t('plus.restored') : t('plus.restoreNone')),
      onError: (e) => toast(failureOf(e).message),
    });
  };
  const openPlay = () => { Linking.openURL(PLAY_SUBSCRIPTIONS).catch(() => toast(t('plus.state.billing_unavailable.title'))); };
  const act = next === 'trial' || next === 'subscribe' ? buy : next === 'check' ? check : openPlay;
  const sells = next === 'trial' || next === 'subscribe';

  return (
    <>
      {header}
      <Screen withTabBar={false} underHeader>
        <View style={styles.lead}>
          <LargeTitle text={t('plus.name')} />
          <Txt tone="textMuted">{t('plus.lead')}</Txt>
        </View>
        <Note icon="shield-checkmark">{t('plus.fair')}</Note>

        {sub !== 'free' ? (
          <Banner
            tone={on ? 'accent' : 'warning'}
            icon={on ? 'sparkles' : 'info-outline'}
            title={t(`plus.state.${sub}.title` as MessageKey)}
            body={t(`plus.state.${sub}.body` as MessageKey, { date: renewDate })}
          />
        ) : null}

        {sells ? (
          <FlowSection title={t('plus.compare')}>
            <Segmented<PlusPlanId>
              value={plan}
              onChange={setPlan}
              options={[{ key: 'monthly', label: t('plus.monthly') }, { key: 'yearly', label: t('plus.yearly') }]}
            />
            <View style={styles.price} accessible accessibilityLabel={price}>
              <Txt variant="h2">{price}</Txt>
              {firstTime ? <Txt variant="bodyStrong">{t('plus.trial', { days: PLUS_TRIAL_DAYS })}</Txt> : null}
              <Txt tone="textMuted">{t('plus.renews', { date: shortDay(startsOn, locale), price: perPeriod })}</Txt>
              <Txt tone="textMuted">{t('plus.cancel')}</Txt>
            </View>
          </FlowSection>
        ) : null}

        <DetailRows
          items={[
            ...ROWS.map((r) => ({ icon: r.icon, label: t(r.what), text: `${t('plus.free')}: ${t(r.free)}\n${t('plus.name')}: ${t(r.plus)}` })),
            { icon: 'shield-checkmark' as const, label: t('plus.row.fair'), text: t('plus.row.fairBoth') },
          ]}
        />

        <View style={styles.actions}>
          {next ? (
            <Button
              label={next === 'trial' ? t('plus.ctaTrial', { days: PLUS_TRIAL_DAYS }) : t(NEXT_LABEL[next])}
              variant={next === 'manage' ? 'secondary' : 'primary'}
              size="lg"
              full
              loading={purchase.isPending || (next === 'check' && restore.isPending)}
              onPress={act}
            />
          ) : null}
          {on ? null : <Button label={t('plus.later')} variant="secondary" size="lg" full onPress={later} />}
          <Button label={t('plus.restore')} variant="ghost" full loading={next !== 'check' && restore.isPending} onPress={check} />
        </View>

        <View style={styles.notes}>
          <Txt variant="small" tone="textMuted">{t('plus.billing')}</Txt>
          <Txt variant="small" tone="textMuted">{t('plus.draft')}</Txt>
          <Txt variant="small" tone="textMuted">{t('plus.preview')}</Txt>
        </View>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  lead: { gap: space.xs },
  price: { gap: space.xxs },
  actions: { gap: space.sm },
  notes: { gap: space.xs },
});
