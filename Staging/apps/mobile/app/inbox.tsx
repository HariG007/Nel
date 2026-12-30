import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams, type Href } from 'expo-router';
import {
  formatClock, groupByDay, inboxView, INBOX_FILTERS, istHhmm, nextDigest, planDigest, safeInboxLink, space, unreadCount,
  type Grow, type InboxFilter, type InboxItem, type InboxKind, type Settings,
} from '@nel/shared';
import { failureOf, useChats, useConsents, useGarden, useInbox, useMarkAllRead, useMarkRead, useSettings } from '../src/services';
import { MessagesList } from '../src/features/chat/MessagesList';
import { usePrefs, useToast } from '../src/state/prefs';
import { useT } from '../src/lib/i18n';
import { shortDay } from '../src/lib/dates';
import { selectFeedback, tapFeedback } from '../src/lib/haptics';
import {
  Banner, DigestCard, EmptyState, ErrorState, InboxCard, LoadingState, RoundButton, Row, Screen, Segmented, Txt,
  type IconName, type InboxLine,
} from '../src/ui';

/** The Inbox's tabs: its own two filters, then Messages (grower chats, PRD 7.13). */
type Tab = InboxFilter | 'messages';

const KIND_ICON: Record<InboxKind, IconName> = {
  care: 'water-outline', harvest_reveal: 'grass', streak: 'flame-outline', social: 'people-outline',
  poll: 'checklist-outline', system: 'sparkles-outline', partner: 'storefront-outline', snap: 'send-outline',
};

/** Checked in today: every plant still to snap today already has its snap. */
function checkedInToday(grows: readonly Grow[] | undefined): boolean {
  const live = (grows ?? []).filter((g) => g.status === 'snap_today' || g.status === 'at_risk' || g.status === 'done_today');
  return live.length > 0 && live.every((g) => g.status === 'done_today');
}

/**
 * S49 Inbox (PRD 9; Part 27): everything Nel has to tell you, newest first, a quiet card per day. Only the daily
 * digest is ever pushed (with care reminders set on the phone); the rest waits here. Opening a row marks it read
 * and goes where it points. The digest line on top says when the next one goes out and what it would lead with.
 */
export default function InboxScreen() {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const inbox = useInbox();
  const settings = useSettings();
  const consents = useConsents();
  const garden = useGarden();
  const markAll = useMarkAllRead();
  const chats = useChats();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [filter, setFilter] = useState<Tab>(params.tab === 'messages' ? 'messages' : 'all');
  const items = inbox.data;
  const unread = items ? unreadCount(items) : 0;
  const chatUnread = (chats.data ?? []).reduce((n, c) => n + (c.unread > 0 || c.status === 'request_in' ? 1 : 0), 0);
  const onMessages = filter === 'messages';

  const refresh = () => { inbox.refetch(); settings.refetch(); consents.refetch(); chats.refetch(); };
  const readAll = () => {
    if (!unread || markAll.isPending) return;
    tapFeedback('light', lite);
    markAll.mutate(undefined, {
      onSuccess: () => useToast.getState().show(t('in.marked'), 'done'),
      onError: () => useToast.getState().show(t('nt.failed'), 'problem'),
    });
  };
  // The tabs show once the inbox answered (or failed), so Messages stays reachable when updates cannot load.
  const ready = !inbox.isPending;
  return (
    <>
      <Stack.Screen
        options={{
          title: t('in.title'),
          headerRight: () => (
            <Row gap={6}>
              <RoundButton icon="checkmark-done" label={t('in.markAll')} onPress={readAll} disabled={!unread || onMessages} testID="inbox-read-all" />
              <RoundButton icon="settings-outline" label={t('in.settings')} onPress={() => router.push('/notifications')} testID="inbox-settings" />
            </Row>
          ),
        }}
      />
      <Screen
        withTabBar={false}
        underHeader
        onRefresh={refresh}
        refreshing={inbox.isRefetching}
        sticky={ready ? (
          <Segmented
            options={[
              ...INBOX_FILTERS.map((k) => ({ key: k as Tab, label: k === 'unread' && unread ? t('in.unreadN', { count: unread }) : t(`in.${k}`) })),
              { key: 'messages' as Tab, label: chatUnread ? t('in.messagesN', { count: chatUnread }) : t('in.messages') },
            ]}
            value={filter}
            onChange={(k) => { selectFeedback(lite); setFilter(k); }}
          />
        ) : undefined}
        after={!ready ? undefined : onMessages ? <MessagesList /> : !items ? undefined : items.length > 0 ? <Days items={items} filter={filter} /> : <EmptyState title={t('in.empty.title')} body={t('in.empty.body')} />}
      >
        {onMessages ? null : inbox.isPending ? (
          <LoadingState rows={4} />
        ) : inbox.isError && !items ? (
          <ErrorState failure={failureOf(inbox.error)} onRetry={refresh} />
        ) : items ? (
          <>
            {consents.data && !consents.data.notifications ? (
              <Banner icon="notifications-off" title={t('in.off.title')} body={t('in.off.body')} onPress={() => router.push('/notifications')} />
            ) : settings.data ? (
              <Digest items={items} settings={settings.data} grows={garden.data} />
            ) : null}
          </>
        ) : null}
      </Screen>
    </>
  );
}

function Digest({ items, settings, grows }: { items: InboxItem[]; settings: Settings; grows: Grow[] | undefined }) {
  const t = useT();
  const now = new Date();
  const next = nextDigest(now, settings.digestTime);
  const plan = planDigest(items, { now, enabled: settings.notify, checkedInToday: checkedInToday(grows) });
  const when = t(next.today ? 'in.nextToday' : 'in.nextTomorrow', { time: formatClock(next.time) });
  const detail = !plan.lead ? t('in.nothing')
    : plan.count === 1 ? t('in.waitingOne', { lead: plan.lead.title })
    : t('in.waiting', { count: plan.count, lead: plan.lead.title });
  return <DigestCard title={t('in.next')} when={when} detail={detail} onPress={() => router.push('/notifications')} testID="inbox-digest" />;
}

/** The rows for one filter, a card per day. */
function Days({ items, filter }: { items: InboxItem[]; filter: Tab }) {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const markRead = useMarkRead();
  const days = useMemo(() => {
    const open = (it: InboxItem) => {
      selectFeedback(lite);
      if (!it.read) markRead.mutate(it.id);
      const to = safeInboxLink(it.link);
      if (to) router.push(to as Href);
    };
    return groupByDay(inboxView(items, filter === 'unread' ? 'unread' : 'all'), new Date()).map((g) => ({
      key: g.key,
      day: g.label === 'today' ? t('in.today') : g.label === 'yesterday' ? t('in.yesterday') : shortDay(g.key, locale),
      lines: g.items.map((it): InboxLine => ({
        key: it.id,
        icon: KIND_ICON[it.kind] ?? 'bell-outline',
        title: it.title,
        body: it.body,
        time: formatClock(istHhmm(it.at)),
        unread: !it.read,
        unreadLabel: t('in.unreadDot'),
        onPress: () => open(it),
      })),
    }));
    // markRead.mutate is stable across renders.
  }, [items, filter, t, locale, lite]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!days.length) return <Txt tone="textMuted" align="center" style={styles.none}>{t('in.emptyUnread')}</Txt>;
  return <View style={styles.days}>{days.map((d) => <InboxCard key={d.key} day={d.day} lines={d.lines} />)}</View>;
}

const styles = StyleSheet.create({
  days: { gap: space.xs },
  none: { paddingVertical: space.lg },
});
