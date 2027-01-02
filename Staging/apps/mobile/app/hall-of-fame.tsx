import { useState } from 'react';
import { cityLabel } from '../src/lib/place';
import { StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { color as colors, radius, space, type BoardRow } from '@nel/shared';
import { failureOf, useHallOfFame } from '../src/services';
import { useT } from '../src/lib/i18n';
import { monthLabel } from '../src/lib/dates';
import { selectFeedback } from '../src/lib/haptics';
import { usePrefs } from '../src/state/prefs';
import { Avatar, BoardRowView, CountUp, EmptyState, ErrorState, Icon, LoadingState, Screen, Section, Segmented, Txt } from '../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../src/ui/Smooth';
import { CertificateList } from '../src/features/certificate/CertificateList';
import { CertificateNudge } from '../src/features/certificate/CertificateNudge';

const WINNER: SmoothSpec = { radius: radius.lg, fill: colors.winnerRow, stroke: colors.gold, strokeWidth: 1 };

type Who = 'grower' | 'watcher';

/**
 * Hall of Fame (PRD 10.3, S47): the top 10 of each closed month, newest first; the winner on a gold card with
 * the crown. Nicknames and cities only. Your own top-3 certificates sit on top (S47b), with a one-time nudge.
 */
export default function HallOfFameScreen() {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const locale = usePrefs((s) => s.locale);
  const params = useLocalSearchParams<{ who?: string }>();
  const [who, setWho] = useState<Who>(params.who === 'watcher' ? 'watcher' : 'grower');
  const hall = useHallOfFame(who);
  const open = (r: BoardRow) => (r.canOpen ? () => router.push(`/grower/${encodeURIComponent(r.userId)}`) : undefined);
  return (
    <>
      <Stack.Screen options={{ title: t('lb.hall') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => hall.refetch()} refreshing={hall.isRefetching}>
        <Segmented
          options={[{ key: 'grower', label: t('lb.growers') }, { key: 'watcher', label: t('lb.watchers') }]}
          value={who}
          onChange={(k) => { selectFeedback(lite); setWho(k); }}
        />
        <Txt variant="small" tone="textMuted">{t('lb.hall.lead')}</Txt>
        <CertificateList who={who} />
        {hall.isPending ? <LoadingState rows={4} /> : hall.isError ? (
          <ErrorState failure={failureOf(hall.error)} onRetry={() => hall.refetch()} />
        ) : !hall.data?.length ? (
          <EmptyState icon="trophy-outline" title={t('lb.hall')} body={t('lb.hall.empty')} />
        ) : hall.data.map((m) => {
          const [first, ...rest] = m.rows;
          return (
            <Section key={m.month} title={monthLabel(m.month, locale)}>
              {/* The winner leads the same list, so the gap under it matches the gaps between the rows. */}
              <View style={styles.rows}>
              {first ? (
                <View style={styles.winner} testID="hall-winner" accessible accessibilityLabel={`${t('lb.hall.winner')}: ${first.nickname}, ${first.score} ${t('lb.pts')}`}>
                  <SmoothFill {...WINNER} />
                  <View style={styles.crownWrap}>
                    <Icon name="crown" size={26} tone="gold" />
                    <View style={styles.ring}><Avatar name={first.nickname} size={56} /></View>
                  </View>
                  <View style={styles.flex}>
                    <Txt variant="caption" tone="winnerInk">{t('lb.hall.winner')}</Txt>
                    <Txt variant="h3" numberOfLines={1}>{first.nickname}</Txt>
                    {first.city ? <Txt variant="small" tone="textMuted" numberOfLines={1}>{cityLabel(first.city)}</Txt> : null}
                  </View>
                  <CountUp value={first.score} run variant="h3" tone="winnerInk" suffix={` ${t('lb.pts')}`} />
                </View>
              ) : null}
                {rest.map((r, i) => (
                  <BoardRowView
                    key={r.userId}
                    rank={r.rank}
                    name={r.nickname}
                    sub={cityLabel(r.city)}
                    score={r.score.toLocaleString('en-IN')}
                    unit={t('lb.pts')}
                    move={null}
                    isMe={r.isMe}
                    youLabel={t('lb.you')}
                    index={i}
                    playKey={`${who}:${m.month}`}
                    onPress={open(r)}
                    accessibilityLabel={t('lb.podiumA11y', { rank: r.rank, name: r.nickname, score: r.score })}
                  />
                ))}
              </View>
            </Section>
          );
        })}
      </Screen>
      <CertificateNudge enabled />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 1 },
  rows: { gap: space.xs },
  winner: { ...smoothBox(WINNER), flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  crownWrap: { alignItems: 'center', marginTop: -space.xs },
  ring: { padding: 3, borderRadius: 34, borderWidth: 3, borderColor: colors.gold, backgroundColor: colors.surface, marginTop: -4 },
});
