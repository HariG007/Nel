import { StyleSheet, View } from 'react-native';
import { space } from '@nel/shared';
import { failureOf, useAnswerFollowRequest, useFollowRequests } from '../../services';
import { useT } from '../../lib/i18n';
import { useToast } from '../../state/prefs';
import { Avatar, Button, ListGroup, Txt } from '../../ui';

/**
 * Follow requests to a followers-only account, at the top of Watch, Following (PRD 6.2, S10): one row each with
 * Approve and Decline. Declining is silent; the other person is not told. A public account has none, so nothing
 * shows. Only a nickname and a city (or "Area hidden") are shown.
 */
export function FollowRequestsBlock({ inset = true }: { inset?: boolean } = {}) {
  const t = useT();
  const toast = useToast((s) => s.show);
  const requests = useFollowRequests();
  const answer = useAnswerFollowRequest();
  const list = requests.data ?? [];
  if (!list.length) return null;
  const busy = answer.isPending ? answer.variables?.id : undefined;
  const act = (id: string, name: string, approve: boolean) =>
    answer.mutate({ id, approve }, {
      onSuccess: () => toast(approve ? t('requests.approved', { name }) : t('requests.declined', { name }), 'done'),
      onError: (e) => toast(failureOf(e).message, 'problem'),
    });
  return (
    <View style={[styles.wrap, inset && styles.inset]}>
      <View>
        <Txt variant="h3" accessibilityRole="header">{list.length === 1 ? t('requests.titleOne') : t('requests.title', { count: list.length })}</Txt>
        <Txt variant="small" tone="textMuted">{t('requests.why')}</Txt>
      </View>
      <ListGroup>
        {list.map((r) => (
          <View key={r.id} style={styles.row}>
            <View style={styles.who} accessible accessibilityLabel={`${r.nickname}, ${r.city ?? t('requests.areaHidden')}`}>
              <Avatar name={r.nickname} size={40} />
              <View style={styles.flex}>
                <Txt variant="bodyStrong" numberOfLines={1}>{r.nickname}</Txt>
                <Txt variant="small" tone="textMuted" numberOfLines={1}>{r.city ?? t('requests.areaHidden')}</Txt>
              </View>
            </View>
            <View style={styles.actions}>
              <Button
                label={t('requests.approve')}
                accessibilityLabel={t('requests.approveA11y', { name: r.nickname })}
                onPress={() => act(r.id, r.nickname, true)}
                loading={busy === r.id && answer.variables?.approve === true}
                disabled={busy !== undefined}
                style={styles.flex}
              />
              <Button
                label={t('requests.decline')}
                accessibilityLabel={t('requests.declineA11y', { name: r.nickname })}
                variant="secondary"
                onPress={() => act(r.id, r.nickname, false)}
                loading={busy === r.id && answer.variables?.approve === false}
                disabled={busy !== undefined}
                style={styles.flex}
              />
            </View>
          </View>
        ))}
      </ListGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: space.sm },
  inset: { paddingHorizontal: space.gutter, paddingBottom: space.md },
  row: { padding: space.md, gap: space.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.xs },
});
