import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { space, type BoardRow, type BoardScope, type MessageKey } from '@nel/shared';
import { useBoard } from '../../services';
import { useT } from '../../lib/i18n';
import { Button, EmptyState, Inset, Podium, Stage, Txt, type PodiumEntry } from '../../ui';
import { InviteBlock } from './Extras';

type Tab = 'today' | 'nearby' | 'discover';

/** Each empty tab borrows the board that fits it: rising growers for Today, your city for Nearby, the state for Discover. */
const SCOPE: Record<Tab, BoardScope> = { today: 'rising', nearby: 'city', discover: 'state' };

/**
 * What an empty feed shows (founder, 31 Dec 2026): never a blank page. The month's top three growers on a podium,
 * a line that says why the feed is quiet and what fills it, and one way forward. With nobody on the board either
 * (a brand-new city or app), a calm "be the first" with Snap and an invite. The tabs stay: a stable Watch is easier
 * to learn than tabs that come and go.
 */
export const FeedFallback = memo(function FeedFallback({ tab, city }: { tab: Tab; city: string | null }) {
  const t = useT();
  const board = useBoard({ who: 'grower', scope: SCOPE[tab], plantId: null });
  const rows = (board.data?.rows ?? []).filter((r) => !r.isMe).slice(0, 3);
  const entry = (r: BoardRow | undefined): PodiumEntry | null => r ? {
    key: r.userId, name: r.nickname, score: r.score, rank: r.rank, isMe: false,
    accessibilityLabel: t('lb.podiumA11y', { rank: r.rank, name: r.nickname, score: r.score }),
    onPress: r.canOpen ? () => router.push(`/grower/${encodeURIComponent(r.userId)}`) : undefined,
  } : null;

  if (board.isPending) return <View style={styles.wait} />;
  if (!rows.length) {
    return (
      <>
        <Inset>
          <EmptyState
            icon="seedling"
            title={t('feed.fb.firstTitle')}
            body={t(`feed.fb.firstBody.${tab}` as MessageKey)}
            action={{ label: t('feed.fb.snap'), onPress: () => router.push('/camera') }}
          />
        </Inset>
        <Inset><InviteBlock /></Inset>
      </>
    );
  }
  return (
    <Inset gap={space.sm}>
      <View style={styles.head} testID={`feed-fallback-${tab}`}>
        <Txt variant="h3" accessibilityRole="header">{tab === 'nearby' && city ? t('feed.fb.nearby', { city }) : t(`feed.fb.${tab}` as MessageKey)}</Txt>
        <Txt variant="small" tone="textMuted">{t(`feed.fb.${tab}Sub` as MessageKey)}</Txt>
      </View>
      <Stage>
        <Podium
          entries={[entry(rows[0]), entry(rows[1]), entry(rows[2])]}
          unit={t('lb.pts')}
          youLabel={t('lb.you')}
          emptyLabel={t('lb.open')}
          playKey={`fallback-${tab}`}
        />
      </Stage>
      <Button label={t('feed.fb.board')} variant="secondary" full onPress={() => router.navigate('/leaderboards')} />
    </Inset>
  );
});

const styles = StyleSheet.create({
  head: { gap: 2, paddingTop: space.xs },
  wait: { height: 240 },
});
