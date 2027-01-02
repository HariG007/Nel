import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { color as colors, radius, space, stepLock, type GamesHub, type MessageKey, type SoonGame } from '@nel/shared';
import { failureOf, useGameInterest } from '../../services';
import { useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { tapFeedback } from '../../lib/haptics';
import { Cloud, Drop, Icon, Pill, SeedlingPot, Txt, type IconName } from '../../ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../ui/Smooth';
import { useStepGate, useSteps } from '../steps/StepGate';

const LIST: SmoothSpec = { radius: radius.group, fill: colors.surface };

const SOON_ICON: Record<SoonGame, IconName> = { spot: 'eye-outline', garden: 'flower-outline', merge: 'sparkles-outline' };

/** The Splash card on Play (S41): the sky, a seedling, today's bonus state and your best. Tapping opens the game. */
export function SplashHero({ hub, lite }: { hub: GamesHub['splash'] | undefined; lite: boolean }) {
  const t = useT();
  const bonus = hub?.bonusOpen ?? true;
  const gate = useStepGate();
  const badge = stepLock('play', useSteps())?.badge;
  const left = badge && badge.kind === 'moreSnaps' ? badge.n : 0;
  // Before the fifth snap the card says how many are left; a tap explains (the step sheet).
  const status = lite ? t('sp.lite') : left > 0 ? (left === 1 ? t('step.badge.oneMore') : t('step.badge.more', { count: left }))
    : bonus ? t('sp.bonusReady') : t('sp.bonusDone');
  const open = () => { if (!gate('play')) return; tapFeedback('light'); router.push('/splash'); };
  return (
    <Pressable
      onPress={open}
      disabled={lite}
      accessibilityRole="button"
      accessibilityState={{ disabled: lite }}
      accessibilityLabel={`${t('sp.title')}. ${t('sp.line')} ${status}`}
      testID="splash-hero"
      style={({ pressed }) => [styles.hero, pressed && styles.pressed]}
    >
      <LinearGradient colors={[colors.gameSkyTop, colors.gameSkyBottom]} style={StyleSheet.absoluteFill} />
      <View style={styles.art} pointerEvents="none">
        <View style={styles.cloud}><Cloud width={86} /></View>
        <View style={[styles.drop, { top: 44, right: 64 }]}><Drop size={12} /></View>
        <View style={[styles.drop, { top: 66, right: 30 }]}><Drop size={10} golden /></View>
        <View style={[styles.drop, { top: 30, right: 22 }]}><Drop size={9} /></View>
        <View style={styles.pot}><SeedlingPot width={64} stage={hub && hub.best >= 22 ? 4 : 3} /></View>
      </View>
      <View style={styles.copy}>
        <Txt variant="caption" tone="textMuted">{t('sp.games')}</Txt>
        <Txt variant="h2">{t('sp.title')}</Txt>
        <Txt variant="small" tone="textMuted" numberOfLines={3} style={styles.line}>{t('sp.line')}</Txt>
        <View style={styles.foot}>
          <Pill label={status} tone={lite || left > 0 ? 'neutral' : bonus ? 'today' : 'neutral'} icon={lite ? undefined : left > 0 ? 'lock-closed' : bonus ? 'gift-outline' : 'checkmark'} />
          {hub && hub.best > 0 ? <Txt variant="caption" tone="textFaint">{t('sp.best', { n: hub.best })}</Txt> : null}
        </View>
      </View>
    </Pressable>
  );
}

/** Games on the way (PRD 8.5): each says what it is in one line; "Notify me" counts interest once. */
export function SoonGames({ soon }: { soon: GamesHub['soon'] }) {
  const t = useT();
  const interest = useGameInterest();
  const notify = (id: SoonGame) => {
    tapFeedback('light');
    interest.mutate(id, { onError: (e) => useToast.getState().show(failureOf(e).message, 'problem') });
  };
  return (
    <View style={styles.list}>
      <SmoothFill {...LIST} />
      {soon.map((g, n) => (
        <View key={g.id} style={[styles.row, n > 0 && styles.rowLine]} testID={`soon-${g.id}`}>
          <View style={styles.dot}><Icon name={SOON_ICON[g.id]} size={20} tone="accentText" /></View>
          <View style={styles.flex}>
            <Txt variant="bodyStrong">{t(`sp.g.${g.id}` as MessageKey)}</Txt>
            <Txt variant="small" tone="textMuted">{t(`sp.g.${g.id}Line` as MessageKey)}</Txt>
            <Pressable
              onPress={() => notify(g.id)}
              disabled={g.interested}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityState={{ disabled: g.interested }}
              accessibilityLabel={`${g.interested ? t('sp.notified') : t('sp.notify')}: ${t(`sp.g.${g.id}` as MessageKey)}`}
              testID={`soon-${g.id}-notify`}
              style={({ pressed }) => [styles.notify, g.interested && styles.notified, pressed && styles.pressed]}
            >
              <Icon name={g.interested ? 'checkmark' : 'bell-outline'} size={14} tone={g.interested ? 'accentText' : 'text'} />
              <Txt variant="smallStrong" tone={g.interested ? 'accentText' : 'text'} numberOfLines={1}>{g.interested ? t('sp.notified') : t('sp.notify')}</Txt>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  pressed: { transform: [{ scale: 0.98 }] },
  hero: { borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', minHeight: 176, padding: space.lg, justifyContent: 'flex-end' },
  art: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  cloud: { position: 'absolute', top: 14, right: 18, opacity: 0.95 },
  drop: { position: 'absolute' },
  pot: { position: 'absolute', right: 28, bottom: 0 },
  copy: { gap: 2, paddingRight: 104 },
  line: { maxWidth: 230 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm, flexWrap: 'wrap' },
  list: { ...smoothBox(LIST), overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingHorizontal: space.md, paddingVertical: space.md },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  dot: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  notify: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, minHeight: 32, marginTop: space.xs, paddingHorizontal: 12, borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.bg,
  },
  notified: { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft },
});
