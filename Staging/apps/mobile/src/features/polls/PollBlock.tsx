import { useState } from 'react';
import { hasNotify, resultsVisible, type Poll } from '@nel/shared';
import { failureOf, useNotifyMe, useVote } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { selectFeedback } from '../../lib/haptics';
import { PollCard } from '../../ui';

/** A poll wired to the service (S34): vote, Notify me, and the honest lines, in the app's language. */
export function PollBlock({ poll, onDismiss, testID }: { poll: Poll; onDismiss?: () => void; testID?: string }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const vote = useVote();
  const notify = useNotifyMe();
  const [busy, setBusy] = useState<string | null>(null);
  const now = new Date();
  const results = resultsVisible(poll, now);
  const open = now.toISOString() < poll.closesAt;
  const istDay = new Date(new Date(poll.closesAt).getTime() + 330 * 60_000).toISOString().slice(0, 10);

  const cast = (optionId: string) => {
    if (busy || poll.myVote || !open) return;
    selectFeedback(lite);
    setBusy(optionId);
    vote.mutate({ pollId: poll.id, optionId }, {
      onSettled: () => setBusy(null),
      onError: (err) => {
        const f = failureOf(err);
        useToast.getState().show(f.code === 'already_voted' ? t('pl.votedAlready') : f.code === 'poll_closed' ? t('pl.closedNow') : f.kind === 'offline' || f.kind === 'suspended' ? f.message : t('pl.failed'), 'problem');
      },
    });
  };
  const toggleNotify = () => {
    const on = !poll.notifyMe;
    selectFeedback(lite);
    notify.mutate({ pollId: poll.id, on }, {
      onSuccess: () => { if (on) useToast.getState().show(t('pl.notified'), 'done'); },
      onError: (err) => { const f = failureOf(err); useToast.getState().show(f.kind === 'offline' || f.kind === 'suspended' ? f.message : t('pl.failed'), 'problem'); },
    });
  };
  const th = poll.threshold;
  return (
    <PollCard
      testID={testID}
      caption={open ? t('pl.closes', { date: shortDay(istDay, locale) }) : t('pl.closed')}
      tag={poll.audience === 'growers' ? t('pl.growers') : null}
      question={poll.question}
      options={poll.options}
      myVote={poll.myVote}
      showResults={results}
      busy={busy}
      total={results && poll.totalVotes !== null ? (poll.totalVotes === 1 ? t('pl.votesOne') : t('pl.votes', { count: poll.totalVotes.toLocaleString('en-IN') })) : null}
      notify={hasNotify(poll.kind) && open ? { on: poll.notifyMe, label: t('pl.notify'), onLabel: t('pl.notifyOn'), onToggle: toggleNotify } : null}
      threshold={th && results ? (th.met ? t('pl.thresholdMet', { city: th.city }) : t('pl.threshold', { pct: th.goalPct, city: th.city, notify: th.goalNotify, nowPct: th.nowPct, nowNotify: th.nowNotify })) : null}
      footnote={hasNotify(poll.kind) ? t('pl.noPromise') : null}
      onVote={cast}
      onDismiss={onDismiss}
      dismissLabel={t('pl.notNow')}
    />
  );
}
