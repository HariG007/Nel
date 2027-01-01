import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, usePathname, type Href } from 'expo-router';
import Constants from 'expo-constants';
import { color as colors, isVerified, levelFor, radius, space, unreadCount } from '@nel/shared';
import { useChats, useInbox, useMe } from '../../services';
import { drawerProgress, useDrawer } from '../../state/drawer';
import { useT } from '../../lib/i18n';
import { Avatar, formatCredits, GroupLabel, GroupRow, Icon, ListGroup, Pill, RoundButton, SidePanel, Txt, VerifiedSeal, type IconName } from '../../ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../ui/Smooth';

const ME: SmoothSpec = { radius: radius.group, fill: colors.surface };

interface Item { key: string; icon: IconName; label: string; to?: Href; value?: string }

/**
 * The side drawer behind the menu button on the tab screens (PRD extras that do not earn a tab): who you are, first
 * (the card opens your profile), then Inbox and Sprout Credits; insights, streak tools and Care; Settings and Help; and in staging the
 * preview controls. Places not built yet are listed, disabled, with "Soon". Only the city is ever shown.
 */
export function AppDrawer() {
  const t = useT();
  const open = useDrawer((s) => s.open);
  const hide = useDrawer((s) => s.hide);
  const setShown = useDrawer((s) => s.setShown);
  const me = useMe();
  const m = me.data;
  // The server's level (gates included) when it sends one; the level by XP alone otherwise.
  const lv = m ? (m.level && Number.isFinite(m.level.n) ? { n: m.level.n } : levelFor(m.xp)) : null;
  const inbox = useInbox();
  const chats = useChats();
  // Unread updates plus chats waiting on me (a new reply or a request), as the Inbox's tabs count them.
  const unread = (inbox.data ? unreadCount(inbox.data) : 0) + (chats.data ?? []).filter((c) => c.unread > 0 || c.status === 'request_in').length;
  const path = usePathname();
  // Any navigation (a tab change, a deep link, Back) closes the drawer, so it is never left over another page.
  useEffect(() => { hide(); }, [path, hide]);

  const go = (to: Href) => {
    hide();
    router.push(to);
  };
  const row = (it: Item) =>
    it.to ? (
      <GroupRow key={it.key} icon={it.icon} label={it.label} value={it.value} onPress={() => go(it.to as Href)} />
    ) : (
      <GroupRow
        key={it.key}
        icon={it.icon}
        label={it.label}
        value={it.value}
        disabled
        accessibilityLabel={`${it.label}, ${t('drawer.soon')}`}
        trailing={<Pill label={t('drawer.soon')} />}
      />
    );

  const groups: Item[][] = [
    [
      { key: 'inbox', icon: 'inbox-outline', label: t('drawer.inbox'), to: '/inbox', value: unread ? t('drawer.inboxUnread', { count: unread }) : undefined },
      { key: 'credits', icon: 'wallet-outline', label: t('drawer.credits'), to: '/wallet', value: m ? formatCredits(m.credits) : undefined },
    ],
    [
      { key: 'insights', icon: 'insights', label: t('mi.drawer'), to: '/my-insights' },
      { key: 'streak', icon: 'flame-outline', label: t('drawer.streak'), to: '/streak' },
      // Your climb (founder, 1 Jan 2027): the brick steps, easy to find from the menu.
      { key: 'climb', icon: 'trending-up', label: t('climb.title'), to: '/climb', value: lv ? t('climb.level', { n: lv.n }) : undefined },
      // My snaps (founder, 29 Dec 2026; renamed 1 Jan 2027): daily snaps live on this phone.
      { key: 'journal', icon: 'journal-outline', label: t('journal.title'), to: '/journal' },
      // Care moved again (founder, 30 Dec 2026): the info button in the Profile header opens it as a sheet.
      { key: 'learn', icon: 'school-outline', label: t('lh.title'), to: '/learn' },
      // Grow shop (founder, 29 Dec 2026): Nel's picks on Amazon, no prices.
      { key: 'shop', icon: 'bag-outline', label: t('drawer.shop'), to: '/shop' },
    ],
    [
      { key: 'settings', icon: 'settings-outline', label: t('drawer.settings'), to: '/settings' },
      { key: 'help', icon: 'help-outline', label: t('drawer.help'), to: '/help' },
    ],
  ];
  return (
    <SidePanel
      visible={open}
      onClose={hide}
      closeLabel={t('nav.closeMenu')}
      progress={drawerProgress}
      onShownChange={setShown}
    >
      <View style={styles.head}>
        <RoundButton icon="close" label={t('nav.closeMenu')} onPress={hide} />
      </View>
      {/* You, first in the list (founder, 27 Dec 2026: scrolls with the rest, not pinned at the bottom): opens your
          profile (S46). Shown even before your details load. */}
      <Pressable
        onPress={() => go('/profile')}
        accessibilityRole="button"
        accessibilityLabel={m && lv ? t('drawer.profileA11y', { name: m.nickname, level: t('drawer.level', { n: lv.n, xp: m.xp }) }) : t('drawer.profile')}
        testID="drawer-profile"
        style={({ pressed }) => [styles.me, pressed && styles.pressed]}
      >
        <SmoothFill {...ME} />
        <Avatar name={m?.nickname ?? ''} size={52} mascot={m?.mascot} />
        <View style={styles.flex}>
          <View style={styles.nameRow}>
            <Txt variant="h3" numberOfLines={1} style={styles.shrink}>{m?.nickname ?? t('drawer.profile')}</Txt>
            {m && isVerified(m.contact) ? <VerifiedSeal size={16} label={t('profile.verifiedA11y')} /> : null}
          </View>
          {m && lv ? <Txt variant="small" tone="textMuted" numberOfLines={1}>{t('drawer.level', { n: lv.n, xp: m.xp })}</Txt> : null}
          <Txt variant="smallStrong" tone="accentText" numberOfLines={1}>{t('drawer.profile')}</Txt>
        </View>
        <Icon name="chevron-forward" size={20} tone="textMuted" />
      </Pressable>
      {groups.map((g, i) => <ListGroup key={i}>{g.map(row)}</ListGroup>)}
      <GroupLabel text={t('drawer.staging')} />
      <ListGroup>
        {row({ key: 'dev', icon: 'options-outline', label: t('drawer.preview'), to: '/dev' })}
        {row({ key: 'gallery', icon: 'color-palette-outline', label: t('drawer.gallery'), to: '/gallery' })}
      </ListGroup>
      <Txt variant="caption" tone="textFaint" style={styles.version}>Nel staging {Constants.expoConfig?.version ?? ''}</Txt>
    </SidePanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1 },
  head: { flexDirection: 'row', paddingHorizontal: space.xxs, paddingBottom: space.xs },
  me: { ...smoothBox(ME), flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm },
  version: { paddingHorizontal: space.xs, paddingTop: space.xs },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
});
