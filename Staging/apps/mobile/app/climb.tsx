import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { climbWindow, font, headlineReward, space, type LevelView, type MessageKey, type PathNode } from '@nel/shared';
import { failureOf, useLadder, useMe } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs } from '../src/state/prefs';
import { EmptyState, ErrorState, LoadingState, Screen, Txt } from '../src/ui';
import { ClimbScene } from '../src/features/climb/ClimbScene';
import { ClimbCard, type CardIcon, type CardMark } from '../src/features/climb/ClimbCard';
import { needList } from '../src/features/profile/ProfileParts';

/**
 * Your climb (founder's picks, 1 Jan 2027): your level and chapter, then six brick steps with the vine that has
 * climbed them and you as a pin above your step, then one card about the next level (what it gives, how far it is).
 * Tapping a step points the card at it. The steps come from the server's ladder (server-driven levels), windowed
 * around you by a tested rule (climbWindow in @nel/shared).
 */
export default function ClimbScreen() {
  const t = useT();
  const q = useLadder();
  const me = useMe();
  const header = <Stack.Screen options={{ title: t('climb.title') }} />;
  if (q.isPending) return <>{header}<Screen withTabBar={false} underHeader><LoadingState rows={3} /></Screen></>;
  if (q.isError || !q.data) return <>{header}<Screen withTabBar={false} underHeader><ErrorState failure={failureOf(q.error)} onRetry={() => q.refetch()} /></Screen></>;
  const view = q.data.level;
  const win = climbWindow(q.data.levels ?? [], view?.n ?? 1);
  if (!view || !win.steps.length) {
    return <>{header}<Screen withTabBar={false} underHeader><EmptyState title={t('climb.empty.title')} body={t('climb.empty.body')} /></Screen></>;
  }
  return <>{header}<Body view={view} steps={win.steps} you={win.you} name={me.data?.nickname ?? ''} /></>;
}

type T = ReturnType<typeof useT>;
/** Numbers as the rest of the app writes them (Indian grouping, Latin digits in every language). */
const fmt = (v: number, _locale: string) => Math.max(0, Math.round(Number.isFinite(v) ? v : 0)).toLocaleString('en-IN');

function Body({ view, steps, you, name }: { view: LevelView; steps: PathNode[]; you: number; name: string }) {
  const t = useT();
  const locale = usePrefs((p) => p.locale);
  // The card starts on the level ahead (or yours at the top of the ladder).
  const first = Math.min(steps.length - 1, you + (view.maxed ? 0 : 1));
  const [picked, setPicked] = useState<{ key: number; i: number } | null>(null);
  const sel = picked && picked.key === view.n && picked.i < steps.length ? picked.i : first;
  const onSelect = useCallback((i: number) => setPicked({ key: view.n, i }), [view.n]);
  const [anchor, setAnchor] = useState<number | null>(null);

  const pct = Math.round(Math.max(0, Math.min(1, view.progress)) * 100);
  const pctLabel = t('climb.pct', { n: pct });
  const chapter = t(`lv.ch.${view.chapter}` as MessageKey);
  const stepLabel = useCallback((s: PathNode) => `${t('climb.step.a11y', { n: s.n, state: t(`climb.state.${s.state}` as MessageKey) })} ${rewardText(t, s, locale)}`, [t, locale]);
  const pinLabel = view.maxed ? t('climb.pin.top', { n: view.n }) : t('climb.pin.a11y', { n: view.n, pct, next: view.n + 1 });
  const card = useMemo(() => cardFor(t, steps[sel]!, view, locale, pctLabel), [t, steps, sel, view, locale, pctLabel]);
  const hand = locale === 'en';

  return (
    <Screen withTabBar={false} underHeader grow>
      <View style={styles.page}>
        <View style={styles.hero}>
          <Txt variant="h1">{t('climb.level', { n: view.n })}</Txt>
          <Txt variant="lead" tone="accentText" style={hand ? styles.hand : undefined}>{chapter}</Txt>
        </View>
        <ClimbScene
          steps={steps}
          you={you}
          progress={view.maxed ? 1 : view.progress}
          selected={sel}
          onSelect={onSelect}
          onAnchor={setAnchor}
          name={name}
          pctLabel={view.maxed ? t('climb.top.short') : pctLabel}
          pinLabel={pinLabel}
          stepLabel={stepLabel}
          playKey={String(view.n)}
        />
        <ClimbCard icon={card.icon} title={card.title} sub={card.sub} mark={card.mark} notchX={anchor} summary={`${card.title}. ${card.sub}`} />
      </View>
    </Screen>
  );
}

/** "+30 credits at Level 7", "New plants at Level 8", "A 4th plant slot at Level 6", or just "Level 9". */
function rewardText(t: T, s: PathNode, locale: string): string {
  const h = headlineReward(s);
  if (h.kind === 'credits') return t('climb.reward.credits', { n: fmt(h.credits, locale), level: s.n });
  if (h.kind === 'plants') return t('climb.reward.plants', { level: s.n });
  if (h.kind === 'slot') return t('climb.reward.slot', { slot: h.slot, level: s.n });
  return t('climb.level', { n: s.n });
}

function cardFor(t: T, s: PathNode, view: LevelView, locale: string, pctLabel: string): { icon: CardIcon; title: string; sub: string; mark: CardMark } {
  const h = headlineReward(s);
  const icon: CardIcon = h.kind === 'credits' ? 'credits' : h.kind === 'plants' ? 'plants' : h.kind === 'slot' ? 'slot' : 'flag';
  const title = rewardText(t, s, locale);
  if (s.state === 'done') return { icon, title, sub: t('climb.sub.done'), mark: { kind: 'done' } };
  if (s.state === 'current') return { icon, title, sub: view.maxed ? t('profile.topLevel') : t('climb.sub.here'), mark: { kind: 'here' } };
  if (s.state === 'next') {
    const sub = view.waiting && view.needs.length ? t('climb.sub.needs', { list: needList(t, view.needs) }) : t('climb.sub.toGo', { xp: fmt(view.xpToNext, locale) });
    return { icon, title, sub, mark: { kind: 'ring', progress: view.progress, label: pctLabel } };
  }
  return { icon, title, sub: t('climb.sub.at', { xp: fmt(s.minXp, locale) }), mark: { kind: 'locked' } };
}

const styles = StyleSheet.create({
  page: { flex: 1, gap: space.md, paddingBottom: space.md },
  hero: { gap: 2, paddingTop: space.xs },
  hand: { fontFamily: font.hand },
});
