import { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { router, Stack } from 'expo-router';
import {
  addDays, color as colors, hasSproutPlus, istDayKey, PLUS_PLANS, PLUS_TRIAL_DAYS, space, type MessageKey, type PlusPlanId, type SubState,
} from '@nel/shared';
import { failureOf, useMe, usePurchase, useRestorePurchases } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs, useToast } from '../src/state/prefs';
import { shortDay } from '../src/lib/dates';
import { Banner, Button, ErrorState, Icon, LoadingState, PlanCard, PlusHero, Screen, Section, Txt, type IconName } from '../src/ui';

const PLAY_SUBSCRIPTIONS = 'https://play.google.com/store/account/subscriptions';

/** What the main button does in each subscription state (PRD 22.8.4): one clear next step. */
type Next = 'trial' | 'subscribe' | 'manage' | 'update' | 'fix' | 'check' | null;
const NEXT: Record<SubState, Next> = {
  free: 'trial', trial: 'manage', active: 'manage', grace: 'update', hold: 'fix', expired: 'subscribe', refunded: 'subscribe', pending: 'check', billing_unavailable: null,
};
const NEXT_LABEL: Record<Exclude<Next, null | 'trial'>, MessageKey> = {
  subscribe: 'plus.cta.subscribe', manage: 'plus.manage', update: 'plus.cta.update', fix: 'plus.cta.fix', check: 'plus.cta.check',
};

const BENEFITS: Array<{ icon: IconName; text: MessageKey }> = [
  { icon: 'leaf-outline', text: 'plus.b.plants' },
  { icon: 'trending-up', text: 'plus.b.insights' },
  { icon: 'trophy-outline', text: 'plus.b.boards' },
  { icon: 'movie-outline', text: 'plus.b.extras' },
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
  if (me.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={4} /></Screen></>;
  if (me.isError) return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(me.error)} onRetry={() => me.refetch()} /></Screen></>;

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

  const monthly = PLUS_PLANS.find((p) => p.id === 'monthly')!;
  const yearly = PLUS_PLANS.find((p) => p.id === 'yearly')!;
  const save = Math.round((1 - yearly.price / (monthly.price * 12)) * 100);
  // Everything about the price is said before any button (PRD 22.8): price, trial, renewal, how to cancel.
  const terms = [`${price}.`, firstTime ? t('plus.trial', { days: PLUS_TRIAL_DAYS }) : null, t('plus.renews', { date: shortDay(startsOn, locale), price: perPeriod }), t('plus.cancel')]
    .filter(Boolean).join(' ');

  return (
    <>
      {header}
      <Screen withTabBar={false} underHeader>
        <PlusHero
          title={on ? t('plus.hero.on') : t('plus.hero.title')}
          body={t('plus.lead')}
          badge={firstTime ? t('plus.badge.trial', { days: PLUS_TRIAL_DAYS }) : undefined}
        />

        {sub !== 'free' ? (
          <Banner
            tone={on ? 'accent' : 'warning'}
            icon={on ? 'sparkles' : 'info-outline'}
            title={t(`plus.state.${sub}.title` as MessageKey)}
            body={t(`plus.state.${sub}.body` as MessageKey, { date: renewDate })}
          />
        ) : null}

        <View style={styles.benefits}>
          {BENEFITS.map((b) => (
            <View key={b.text} style={styles.benefit}>
              <View style={styles.check}><Icon name={b.icon} size={16} tone="accentText" /></View>
              <Txt style={styles.flex}>{t(b.text)}</Txt>
            </View>
          ))}
          <View style={styles.benefit}>
            <View style={[styles.check, styles.checkQuiet]}><Icon name="shield-checkmark" size={16} tone="textMuted" /></View>
            <Txt tone="textMuted" variant="small" style={styles.flex}>{t('plus.fair')}</Txt>
          </View>
        </View>

        {sells ? (
          <Section title={t('plus.choose')}>
            <View style={styles.plans} accessibilityRole="radiogroup">
              <PlanCard name={t('plus.monthly')} price={t('plus.priceMonth', { price: monthly.price })} selected={plan === 'monthly'} onPress={() => setPlan('monthly')} />
              <PlanCard
                name={t('plus.yearly')}
                price={t('plus.perPeriod.year', { price: yearly.price })}
                note={t('plus.aboutMonth', { month: Math.round(yearly.price / 12) })}
                tag={save > 0 ? t('plus.save', { pct: save }) : undefined}
                selected={plan === 'yearly'}
                onPress={() => setPlan('yearly')}
              />
            </View>
            <Txt variant="small" tone="textMuted" accessibilityLiveRegion="polite">{terms}</Txt>
          </Section>
        ) : null}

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
          <Txt variant="caption" tone="textFaint" align="center">{t('plus.freeNote')}</Txt>
          <Txt variant="caption" tone="textFaint" align="center">{t('plus.billing')}</Txt>
          <Txt variant="caption" tone="textFaint" align="center">{`${t('plus.draft')} ${t('plus.preview')}`}</Txt>
        </View>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  benefits: { gap: space.sm, paddingHorizontal: space.xxs },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  check: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  checkQuiet: { backgroundColor: colors.surface },
  plans: { flexDirection: 'row', gap: space.sm, paddingTop: space.xs },
  actions: { gap: space.sm },
  notes: { gap: space.xxs, paddingTop: space.xs },
});
