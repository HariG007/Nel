import { Share, StyleSheet, View } from 'react-native';
import { createURL } from 'expo-linking';
import { router } from 'expo-router';
import {
  CREDIT_EARN, space, getPlant, type FactKind, type MessageKey,
} from '@nel/shared';
import { useFactOfDay, useReveals } from '../../services';
import { useT } from '../../lib/i18n';
import { shortDay } from '../../lib/dates';
import { usePrefs } from '../../state/prefs';
import { Divider, FactCard, GroupRow, InviteRow, ListGroup, Txt, type IconName } from '../../ui';
import { plantArt, plantArtRatio } from '../../lib/photos';


/** What a line with no plant is about, by its kind: its byline name and icon. */
const KIND: Record<FactKind, { name: MessageKey; icon: IconName }> = {
  fact: { name: 'fact.kind.fact', icon: 'sparkles-outline' },
  tip: { name: 'fact.kind.tip', icon: 'bulb-outline' },
  line: { name: 'fact.kind.line', icon: 'heart-outline' },
  impact: { name: 'fact.kind.impact', icon: 'leaf-outline' },
};

/**
 * The plant fact of the day (PRD 6.7) as the quote card (F1): under the Watch feed (`divided`, with the feed's side
 * padding) and on My garden. Nothing at all while it loads or fails.
 */
export function FactBlock({ divided }: { divided?: boolean }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const fact = useFactOfDay();
  const f = fact.data?.fact;
  if (!f) return null;
  const text = f.text[locale];
  const plant = f.plants[0];
  const about = plant
    ? { name: getPlant(plant).name[locale], art: { source: plantArt(plant), ratio: plantArtRatio(plant) } }
    : { name: t(KIND[f.kind].name), icon: KIND[f.kind].icon };
  return (
    <>
      {divided ? <Divider /> : null}
      <View style={divided ? styles.inFeed : null}>
        <FactCard
          text={text}
          about={about}
          byline={t('fact.byline', { date: shortDay(fact.data!.day, locale) })}
          shareLabel={t('fact.share')}
          onShare={() => { Share.share({ message: `${text}\n\n${t('fact.shareSuffix')}` }).catch(() => undefined); }}
        />
      </View>
    </>
  );
}

/**
 * Harvest and Learning reveals (PRD 7.2) for plants you follow, from the last week: one row each,
 * opening the reveal. Until the Inbox lands this is where the "Harvest reveal" notification leads.
 */
export function RevealBlock() {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const reveals = useReveals();
  const items = reveals.data ?? [];
  if (!items.length) return null;
  return (
    <View style={styles.reveals}>
      <Txt variant="h3" accessibilityRole="header">{t('reveal.section')}</Txt>
      <ListGroup>
        {items.map((r) => {
          const plant = getPlant(r.plantId).name[locale];
          const failed = r.outcome === 'failed';
          return (
            <GroupRow
              key={r.growId}
              icon={failed ? 'book-outline' : 'scissors-outline'}
              label={failed ? t('reveal.rowFailed', { name: r.growerNickname, plant }) : t('reveal.rowReady', { name: r.growerNickname, plant })}
              sub={failed ? t('reveal.learnTitle') : t('reveal.title')}
              onPress={() => router.push({ pathname: '/reveal/[id]', params: { id: r.growId } })}
            />
          );
        })}
      </ListGroup>
    </View>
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

const styles = StyleSheet.create({
  inFeed: { paddingHorizontal: space.gutter, paddingVertical: space.md },
  // Room before whatever follows (Growers to follow, Today's Sprouts): the group ends a section.
  reveals: { paddingHorizontal: space.gutter, gap: space.sm, paddingBottom: space.lg },
});
