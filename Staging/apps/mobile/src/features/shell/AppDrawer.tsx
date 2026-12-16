import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, usePathname, type Href } from 'expo-router';
import Constants from 'expo-constants';
import { hasSproutPlus, levelFor, space } from '@nel/shared';
import { useMe } from '../../services';
import { drawerProgress, useDrawer } from '../../state/drawer';
import { useT } from '../../lib/i18n';
import { Avatar, GroupLabel, GroupRow, ListGroup, Pill, RoundButton, SidePanel, Txt, type IconName } from '../../ui';

interface Item { key: string; icon: IconName; label: string; to?: Href; value?: string }

/**
 * The side drawer behind the menu button on the tab screens (PRD extras that do not earn a tab): who you are,
 * then Inbox, Sprout Credits and Leaderboards; Sprout+ and streak tools; Settings and Help; and in staging the
 * preview controls. Places not built yet are listed, disabled, with "Soon". Only the city is ever shown.
 */
export function AppDrawer() {
  const t = useT();
  const open = useDrawer((s) => s.open);
  const hide = useDrawer((s) => s.hide);
  const setShown = useDrawer((s) => s.setShown);
  const me = useMe();
  const m = me.data;
  const lv = m ? levelFor(m.xp) : null;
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
      { key: 'inbox', icon: 'inbox-outline', label: t('drawer.inbox') },
      { key: 'credits', icon: 'wallet-outline', label: t('drawer.credits'), value: m ? String(m.credits) : undefined },
      { key: 'boards', icon: 'leaderboard-outline', label: t('drawer.leaderboards'), to: '/leaderboards' },
    ],
    [
      { key: 'plus', icon: 'sparkles-outline', label: t('drawer.plus'), to: '/plus', value: m && hasSproutPlus(m.sub) ? t('drawer.plusOn') : undefined },
      { key: 'streak', icon: 'flame-outline', label: t('drawer.streak'), to: '/streak' },
    ],
    [
      { key: 'settings', icon: 'settings-outline', label: t('drawer.settings') },
      { key: 'help', icon: 'help-outline', label: t('drawer.help') },
    ],
  ];
  return (
    <SidePanel
      visible={open}
      onClose={hide}
      closeLabel={t('nav.closeMenu')}
      progress={drawerProgress}
      onShownChange={setShown}
      footer={<Txt variant="caption" tone="textFaint">Nel staging {Constants.expoConfig?.version ?? ''}</Txt>}
    >
      <View style={styles.head}>
        <RoundButton icon="close" label={t('nav.closeMenu')} onPress={hide} />
      </View>
      {m && lv ? (
        <View style={styles.me} accessible accessibilityLabel={`${m.nickname}, ${m.city}. ${t('drawer.level', { n: lv.n, xp: m.xp })}`}>
          <Avatar name={m.nickname} size={52} />
          <View style={styles.flex}>
            <Txt variant="h3" numberOfLines={1}>{m.nickname}</Txt>
            <Txt variant="small" tone="textMuted" numberOfLines={1}>{m.city}</Txt>
            <Txt variant="small" tone="textMuted" numberOfLines={1}>{t('drawer.level', { n: lv.n, xp: m.xp })}</Txt>
          </View>
        </View>
      ) : null}
      {groups.map((g, i) => <ListGroup key={i}>{g.map(row)}</ListGroup>)}
      <GroupLabel text={t('drawer.staging')} />
      <ListGroup>
        {row({ key: 'dev', icon: 'options-outline', label: t('drawer.preview'), to: '/dev' })}
        {row({ key: 'gallery', icon: 'color-palette-outline', label: t('drawer.gallery'), to: '/gallery' })}
      </ListGroup>
    </SidePanel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', paddingHorizontal: space.xxs, paddingBottom: space.xs },
  me: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs, paddingBottom: space.sm },
});
