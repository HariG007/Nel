import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, AppState, BackHandler, Easing, Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  color as colors, radius, space, SPLASH_CREDIT_STEPS, SPLASH_MS, SPLASH_XP_MAX, splashSchedule, splashScore, splashStage,
  type MessageKey, type SplashDrop, type SplashResult,
} from '@nel/shared';
import { failureOf, useFinishSplash, useGames, useStartSplash } from '../src/services';
import { useT } from '../src/lib/i18n';
import { usePrefs } from '../src/state/prefs';
import { useSystemFlag } from '../src/lib/a11y';
import { tapFeedback } from '../src/lib/haptics';
import { SplashGame } from '../src/features/play/SplashGame';
import { Button, Icon, Pill, RoundButton, SeedlingPot, Txt } from '../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../src/ui/Smooth';
import { openStepFromError, useStepGate } from '../src/features/steps/StepGate';

const PAUSE: SmoothSpec = { radius: radius.lg, fill: colors.surface };

type Phase = 'intro' | 'count' | 'play' | 'result';
interface Round { roundId: string | null; schedule: SplashDrop[]; practice: boolean }
interface Outcome { score: number; drops: number; golden: number; server: SplashResult | null; note: string | null }

/**
 * S42 Splash (PRD 8.4): catch drops for a thirsty seedling for 30 seconds, once a day for a bonus. The round's drops
 * come from the server's seed and the server scores the caught drops, so the bonus cannot be typed in. Offline, a
 * round is for fun and the bonus waits. Leaving the app pauses the round. Off in Lite mode (PRD 16.x).
 */
export default function SplashScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const lite = usePrefs((s) => s.lite);
  const sounds = usePrefs((s) => s.sound);
  const reduceMotion = useSystemFlag('reduceMotion');
  const games = useGames();
  const start = useStartSplash();
  const finish = useFinishSplash();
  const gate = useStepGate();
  const [phase, setPhase] = useState<Phase>('intro');
  const [round, setRound] = useState<Round | null>(null);
  const [count, setCount] = useState(3);
  const [score, setScore] = useState({ score: 0, combo: 0 });
  const [secs, setSecs] = useState(SPLASH_MS / 1000);
  const msLeft = useRef(SPLASH_MS);
  const [paused, setPaused] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const progress = useRef(new Animated.Value(1)).current;

  const hub = games.data?.splash;
  const bonusOpen = hub?.bonusOpen ?? true;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/play'));

  const begin = () => {
    // A deep link can land here before the fifth snap: the step sheet says why, and nothing starts.
    if (!gate('play')) return;
    tapFeedback('light');
    setStartError(null);
    start.mutate(undefined, {
      onSuccess: (r) => go({ roundId: r.roundId, schedule: splashSchedule(r.seed), practice: false }),
      onError: (e) => {
        if (openStepFromError(e)) return;
        const f = failureOf(e);
        // Offline: a round for fun on a local seed; the bonus waits for a counted one.
        if (f.kind === 'offline') go({ roundId: null, schedule: splashSchedule(`local:${Date.now()}`), practice: true });
        else setStartError(f.kind === 'suspended' ? f.message : t('sp.failedStart'));
      },
    });
  };
  const go = (r: Round) => {
    setRound(r);
    setScore({ score: 0, combo: 0 });
    msLeft.current = SPLASH_MS;
    setSecs(SPLASH_MS / 1000);
    setOutcome(null);
    setPaused(false);
    setCount(3);
    setPhase('count');
  };

  // 3, 2, 1, then the drops.
  useEffect(() => {
    if (phase !== 'count' || paused) return;
    if (count <= 0) { setPhase('play'); return; }
    const id = setTimeout(() => setCount((c) => c - 1), 650);
    return () => clearTimeout(id);
  }, [phase, count, paused]);

  // The time bar runs on the native thread; it stops with the round.
  useEffect(() => {
    if (phase !== 'play') return;
    if (paused) { progress.stopAnimation(); return; }
    const a = Animated.timing(progress, { toValue: 0, duration: Math.max(1, msLeft.current), easing: Easing.linear, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (phase === 'count') progress.setValue(1); }, [phase, progress]);

  // Leaving the app, or Android's back, pauses the round (and the countdown).
  useEffect(() => {
    if (phase !== 'play' && phase !== 'count') return;
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') setPaused(true); });
    const back = Platform.OS === 'android' ? BackHandler.addEventListener('hardwareBackPress', () => { setPaused(true); return true; }) : null;
    return () => { sub.remove(); back?.remove(); };
  }, [phase]);

  const onEnd = useCallback((caught: number[], pausedMs: number) => {
    const r = round;
    if (!r) return;
    const local = splashScore(r.schedule, caught);
    setPhase('result');
    if (r.practice || !r.roundId) {
      setOutcome({ ...local, server: null, note: t('sp.offline') });
      return;
    }
    setOutcome({ ...local, server: null, note: null });
    finish.mutate({ roundId: r.roundId, caught, pausedMs }, {
      onSuccess: (res) => setOutcome({ score: res.score, drops: res.drops, golden: res.golden, server: res, note: null }),
      onError: (e) => setOutcome({ ...local, server: null, note: t('sp.notCounted', { reason: failureOf(e).message }) }),
    });
  }, [round, finish, t]);

  const onScore = useCallback((s: number, combo: number) => setScore({ score: s, combo }), []);
  // The HUD redraws once a second, not on every tick.
  const onTick = useCallback((ms: number) => { msLeft.current = ms; setSecs(Math.ceil(ms / 1000)); }, []);
  const maxCredits = SPLASH_CREDIT_STEPS[0]![1];

  if (lite) {
    return (
      <Shell insets={insets} onClose={close} t={t}>
        <View style={styles.center}>
          <Icon name="game-controller-outline" size={36} tone="textMuted" />
          <Txt variant="h3" align="center">{t('sp.lite')}</Txt>
          <Txt tone="textMuted" align="center">{t('sp.liteBody')}</Txt>
        </View>
      </Shell>
    );
  }

  if (phase === 'intro') {
    return (
      <Shell insets={insets} onClose={close} t={t}>
        <View style={styles.intro}>
          <SeedlingPot width={108} stage={3} />
          <Txt variant="h1" align="center">{t('sp.title')}</Txt>
          <Txt tone="textMuted" align="center" style={styles.how}>{t('sp.how')}</Txt>
          <View style={styles.rules}>
            <Pill label={t('sp.rule.time')} icon="time-outline" />
            <Pill label={t('sp.rule.golden')} icon="water" tone="today" />
            <Pill label={t('sp.rule.daily')} icon="gift-outline" />
          </View>
          <Txt variant="small" tone={bonusOpen ? 'accentText' : 'textMuted'} align="center">
            {bonusOpen ? t('sp.bonusLine', { xp: SPLASH_XP_MAX, credits: maxCredits }) : t('sp.funLine')}
          </Txt>
          {hub && hub.best > 0 ? <Txt variant="caption" tone="textFaint">{t('sp.best', { n: hub.best })}</Txt> : null}
          {startError ? <Txt variant="small" tone="danger" align="center">{startError}</Txt> : null}
        </View>
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
          <Button label={t('sp.start')} accessibilityLabel={`${t('sp.start')} ${t('sp.title')}`} size="lg" full loading={start.isPending} onPress={begin} />
        </View>
      </Shell>
    );
  }

  if (phase === 'result' && outcome) {
    const res = outcome.server;
    const stage = splashStage(outcome.score);
    return (
      <Shell insets={insets} onClose={close} t={t}>
        <View style={styles.intro} testID="splash-result">
          <Txt variant="smallStrong" tone="textMuted">{t('sp.result')}</Txt>
          <View style={styles.scoreRow}>
            <Txt variant="hero" style={styles.num}>{String(outcome.score)}</Txt>
            <Txt variant="unit" tone="textMuted">{t('sp.points')}</Txt>
          </View>
          <Txt variant="small" tone="textMuted">{t('sp.detail', { drops: outcome.drops, golden: outcome.golden })}</Txt>
          <SeedlingPot width={96} stage={stage} />
          <Txt variant="smallStrong">{t(`sp.stage.${stage}` as MessageKey)}</Txt>
          {res ? (
            <View style={styles.rules}>
              {res.newBest ? <Pill label={t('sp.newBest')} tone="accent" icon="star" /> : <Pill label={t('sp.bestWas', { n: res.best })} />}
              {res.reward ? (
                <Pill label={res.reward.credits ? t('sp.reward', { xp: res.reward.xp, credits: res.reward.credits }) : t('sp.rewardXp', { xp: res.reward.xp })} tone="today" icon="gift-outline" />
              ) : null}
            </View>
          ) : finish.isPending ? <Txt variant="caption" tone="textFaint">…</Txt> : null}
          {res && !res.reward ? <Txt variant="small" tone="textMuted" align="center">{outcome.score === 0 ? t('sp.noScore') : t('sp.forFun')}</Txt> : null}
          {outcome.note ? <Txt variant="small" tone="textMuted" align="center">{outcome.note}</Txt> : null}
        </View>
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
          <Button label={t('sp.again')} size="lg" full loading={start.isPending} onPress={begin} />
          <Button label={t('sp.done')} variant="secondary" size="lg" full onPress={close} />
        </View>
      </Shell>
    );
  }

  // Countdown and play.
  return (
    <View style={styles.root}>
      <LinearGradient colors={[colors.gameSkyTop, colors.gameSkyBottom]} style={StyleSheet.absoluteFill} />
      <View style={[styles.hud, { paddingTop: insets.top + space.xs }]}>
        <RoundButton icon="pause" label={t('sp.pause')} onPress={() => setPaused(true)} testID="splash-pause" />
        <View style={styles.hudScore} accessible accessibilityLiveRegion="polite" accessibilityLabel={`${t('sp.score')} ${score.score}`}>
          <Txt variant="h1" style={styles.num}>{String(score.score)}</Txt>
          <Txt variant="caption" tone={score.combo >= 3 ? 'accentText' : 'textFaint'}>{score.combo >= 3 ? t('sp.combo', { n: score.combo }) : t('sp.score')}</Txt>
        </View>
        <View style={styles.timePill} accessible accessibilityLabel={t('sp.left', { s: secs })}>
          <Icon name="time-outline" size={14} tone="textMuted" />
          <Txt variant="smallStrong" style={styles.num}>{t('sp.left', { s: secs })}</Txt>
        </View>
      </View>
      <View style={styles.bar}>
        <Animated.View style={[styles.barFill, { transform: [{ scaleX: progress }] }]} />
      </View>
      <View style={styles.play} accessibilityLabel={t('sp.a11yArea')}>
        {phase === 'play' && round ? (
          <SplashGame
            schedule={round.schedule}
            paused={paused}
            still={reduceMotion}
            lite={lite}
            sounds={sounds}
            onScore={onScore}
            onTick={onTick}
            onEnd={onEnd}
          />
        ) : null}
        {phase === 'count' ? (
          <View style={styles.countWrap} pointerEvents="none">
            <Txt variant="hero" style={styles.count}>{count > 0 ? String(count) : t('sp.go')}</Txt>
          </View>
        ) : null}
      </View>
      {paused ? (
        <View style={styles.pauseVeil} testID="splash-paused">
          <View style={styles.pauseCard}>
            <SmoothFill {...PAUSE} />
            <Txt variant="h2" align="center">{t('sp.paused')}</Txt>
            <Button label={t('sp.resume')} size="lg" full onPress={() => setPaused(false)} />
            <Button label={t('sp.end')} variant="secondary" size="lg" full onPress={() => { setPaused(false); setPhase('intro'); setRound(null); }} />
            <Txt variant="caption" tone="textFaint" align="center">{t('sp.endBody')}</Txt>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Shell({ insets, onClose, t, children }: { insets: { top: number }; onClose: () => void; t: ReturnType<typeof useT>; children: ReactNode }) {
  return (
    <View style={styles.root}>
      <LinearGradient colors={[colors.gameSkyTop, colors.gameSkyBottom]} style={StyleSheet.absoluteFill} />
      <View style={[styles.top, { paddingTop: insets.top + space.xs }]}>
        <RoundButton icon="close" label={t('sp.done')} onPress={onClose} />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.gameSkyTop },
  num: { fontVariant: ['tabular-nums'] },
  top: { paddingHorizontal: space.gutter, flexDirection: 'row' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  intro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.lg },
  how: { maxWidth: 300 },
  rules: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs, paddingVertical: space.xs },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  footer: { paddingHorizontal: space.gutter, gap: space.sm },
  hud: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.gutter, paddingBottom: space.xs },
  hudScore: { alignItems: 'center' },
  timePill: {
    flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 64, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: radius.pill, backgroundColor: colors.notePill, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.notePillEdge,
  },
  bar: { height: 3, marginHorizontal: space.gutter, borderRadius: 2, backgroundColor: colors.chartGrid, overflow: 'hidden' },
  barFill: { flex: 1, backgroundColor: colors.accent, transformOrigin: 'left' },
  play: { flex: 1 },
  countWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  count: { color: colors.accentText, fontSize: 88, lineHeight: 96 },
  pauseVeil: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  pauseCard: { ...smoothBox(PAUSE), width: '100%', maxWidth: 340, padding: space.lg, gap: space.sm },
});
