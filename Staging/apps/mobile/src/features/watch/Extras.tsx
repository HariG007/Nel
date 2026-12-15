import { useRef } from 'react';
import { Share } from 'react-native';
import { createURL } from 'expo-linking';
import {
  CREDIT_EARN, formatIstClock, getPlant, istDayKey, istMonthShort, STAKE_RESOLVE_HOURS, type MessageKey, type StakePick, type StakeWeather, type WeatherStake,
} from '@nel/shared';
import { failureOf, useFactOfDay, useImpact, usePickStake } from '../../services';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { usePrefs, useToast } from '../../state/prefs';
import { Divider, FactCard, ImpactStrip, InviteRow, StakeCard, type IconName } from '../../ui';

const n = (v: number) => v.toLocaleString('en-IN');

const WEATHER_ICON: Record<StakeWeather, IconName> = { heat: 'thermometer-outline', heavy_rain: 'rainy-outline', humid: 'water-outline' };
const PICK: Record<StakePick, MessageKey> = { survive: 'stake.survive', struggle: 'stake.struggle' };

/** The plant fact of the day (PRD 6.7): under the Watch feed and on My garden. Nothing at all while it loads or fails. */
export function FactBlock({ divided }: { divided?: boolean }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const fact = useFactOfDay();
  const f = fact.data?.fact;
  if (!f) return null;
  const text = f.text[locale];
  return (
    <>
    {divided ? <Divider /> : null}
    <FactCard
      title={t('fact.title')}
      text={text}
      draft={f.reviewed ? undefined : t('fact.draft')}
      shareLabel={t('fact.share')}
      onShare={() => { Share.share({ message: `${text}\n\n${t('fact.shareSuffix')}` }).catch(() => undefined); }}
    />
    </>
  );
}

/** One weather stake (PRD 6.9). Picks close when the resolve window opens; shares show only after your pick. */
export function StakeBlock({ stake: s }: { stake: WeatherStake }) {
  const t = useT();
  const locale = usePrefs((st) => st.locale);
  const pick = usePickStake();
  const key = useRef(`stake:${s.id}:${Date.now().toString(36)}`);
  const plant = getPlant(s.plantId).name[locale];
  const closesAt = new Date(new Date(s.openedAt).getTime() + STAKE_RESOLVE_HOURS.from * 3600_000);
  const closed = Date.now() >= closesAt.getTime();
  const total = s.counts.survive + s.counts.struggle;
  const pct = (k: StakePick) => (total ? t('stake.pct', { pct: Math.round((s.counts[k] / total) * 100) }) : undefined);
  const showShares = !!s.myPick || !!s.resolved || closed;
  const by = shortDay(s.resolvesBy, locale);
  const pickBy = `${istDayKey(closesAt) === istDayKey(new Date()) ? '' : `${shortDay(istDayKey(closesAt), locale)}, `}${formatIstClock(closesAt)}`;

  const note = s.resolved
    ? s.myPick ? t('stake.youPicked', { pick: t(PICK[s.myPick]) }) : t('stake.noPick')
    : s.myPick ? t('stake.picked', { pick: t(PICK[s.myPick]), date: by })
    : closed ? t('stake.closed', { date: by })
    : t('stake.open', { time: pickBy, date: by });
  const result = s.resolved
    ? `${t(s.resolved === 'survive' ? 'stake.survived' : 'stake.struggled')}${s.points ? ` ${s.myPick === s.resolved ? t('stake.right', { points: s.points }) : t('stake.part', { points: s.points })}` : ''}`
    : undefined;

  return (
    <StakeCard
      icon={WEATHER_ICON[s.weather]}
      head={`${s.city} · ${t(`stake.weather.${s.weather}` as MessageKey)} · ${t(`stake.value.${s.weather}` as MessageKey, { value: s.value })} · ${t('stake.city')}`}
      question={t('stake.question', { name: s.growerNickname, plant })}
      options={(['survive', 'struggle'] as const).map((k) => ({ key: k, label: t(PICK[k]), pct: showShares ? pct(k) : undefined }))}
      chosen={s.myPick}
      winner={s.resolved}
      disabled={!!s.myPick || !!s.resolved || closed || pick.isPending}
      note={note}
      result={result}
      onPick={(k) => pick.mutate({ id: s.id, pick: k as StakePick, key: key.current }, {
        onSuccess: () => useToast.getState().show(t('stake.done', { pick: t(PICK[k as StakePick]) })),
        onError: (e) => useToast.getState().show(failureOf(e).message),
      })}
    />
  );
}

/** "Your cheers helped N plants this month", beside two community counters (PRD 6.10). */
export function ImpactBlock() {
  const t = useT();
  const impact = useImpact();
  const locale = usePrefs((s) => s.locale);
  const d = impact.data;
  if (!d) return null;
  // Short labels; the month name keeps "this month" (IST calendar month), the full sentence is read aloud.
  const month = istMonthShort(new Date(), locale);
  return (
    <ImpactStrip
      label={t('impact.a11y', { count: d.helped, growing: n(d.growingNow), harvests: n(d.harvestsThisMonth) })}
      items={[
        { value: n(d.helped), label: t('impact.helped', { month }), icon: 'heart-outline' },
        { value: n(d.growingNow), label: t('impact.growing'), icon: 'seedling-outline' },
        { value: n(d.harvestsThisMonth), label: t('impact.harvests', { month }), icon: 'scissors-outline' },
      ]}
      note={d.helped === 0 ? t('impact.zero') : undefined}
    />
  );
}

/** Invite a friend (cold start, PRD 6.1). The friend lands on Start a plant; the inviter earns credits at their Day 3. */
export function InviteBlock() {
  const t = useT();
  const link = createURL('/grow-next', { queryParams: { ref: 'invite' } });
  return (
    <InviteRow
      title={t('invite.title')}
      body={t('invite.body', { count: CREDIT_EARN.friend_day3 ?? 20 })}
      button={t('invite.button')}
      onPress={() => { Share.share({ message: t('invite.message', { link }) }).catch(() => undefined); }}
    />
  );
}
