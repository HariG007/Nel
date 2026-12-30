import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  color as colors, getPlant, HOLD_MS, istDayKey, journalLatest, pictureFingerprint, QUEUE_HOURS, queueRoom, SAMPLE_WIDTH, space,
  type CaptureAssessment, type CaptureIssue, type CaptureTarget, type MessageKey, type Pixels,
} from '@nel/shared';
import { failureOf, ServiceFailure, useCaptureContext, useCheckInMutation, type CameraContext } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { useCheckIn } from '../src/state/checkin';
import { useQueue } from '../src/state/queue';
import { useJournal } from '../src/state/journal';
import { thumbUri } from '../src/lib/journalFs';
import { useT } from '../src/lib/i18n';
import { readPixels } from '../src/lib/frames';
import { checkSnap, takeHoldFrames } from '../src/features/checkin/capture';
import { openPhoneSettings, presenceCheck } from '../src/lib/location';
import { tapFeedback } from '../src/lib/haptics';
import {
  Button, CameraBusy, CameraButton, CameraNote, CameraPill, ChoiceGroup, ChoiceRow, EmptyState, ErrorState, GhostLayer, GuideFrame, Icon, LoadingState, Screen, Sheet,
  ShutterButton, Txt,
} from '../src/ui';

type Phase = 'idle' | 'holding' | 'checking' | 'sending';

const close = () => (router.canGoBack() ? router.back() : router.replace('/garden'));

/** Plants at risk come first, then the order the garden shows. */
const order = (t: CaptureTarget[]) => [...t].sort((a, b) => Number(b.status === 'at_risk') - Number(a.status === 'at_risk'));

/**
 * S30: the daily snap (PRD 5.1, 13, 16.3). Live camera only, no gallery. Hold the shutter for 3 seconds: three
 * frames (start, middle, end) give the photo and the motion check. Quick checks on the phone guide a retake;
 * the server re-checks everything and decides.
 */
export default function CameraRoute() {
  const t = useT();
  const ctx = useCaptureContext();
  const [perm, requestPerm] = useCameraPermissions();

  if (ctx.isPending || !perm) return <Frame><LoadingState rows={2} /></Frame>;
  if (ctx.isError) return <Frame><ErrorState failure={failureOf(ctx.error)} onRetry={() => ctx.refetch()} /></Frame>;
  if (ctx.data.targets.length === 0) {
    const queued = useQueue.getState().items.some((i) => i.state === 'waiting' || i.state === 'failed');
    return (
      <Frame>
        {ctx.data.offline && queued
          ? <EmptyState icon="cloud-offline-outline" title={t('queue.camTitle')} body={t('queue.camBody')} action={{ label: t('queue.see'), onPress: () => router.replace('/queue') }} />
          : ctx.data.doneToday > 0
          ? <EmptyState icon="checkmark-circle" title={t('cam.none.title')} body={t('cam.none.body')} action={{ label: t('common.done'), onPress: close }} />
          : <EmptyState icon="seedling-outline" title={t('cam.empty.title')} body={t('cam.empty.body')} action={{ label: t('cam.empty.action'), onPress: () => router.replace('/grow-next') }} />}
      </Frame>
    );
  }
  if (!perm.granted) {
    return (
      <Frame>
        <View style={styles.permission}>
          <View style={styles.permIcon}><Icon name="camera-outline" size={32} tone="accentText" /></View>
          {perm.canAskAgain ? (
            <>
              <Txt variant="h2" align="center">{t('cam.ask.title')}</Txt>
              <Txt tone="textMuted" align="center">{t('cam.ask.body')}</Txt>
              <Button label={t('cam.ask.allow')} icon="camera" size="lg" full onPress={() => { requestPerm().catch(() => undefined); }} />
            </>
          ) : (
            <>
              <Txt variant="h2" align="center">{t('state.permission.camera.title')}</Txt>
              <Txt tone="textMuted" align="center">{Platform.OS === 'web' ? t('cam.denied.web') : t('state.permission.camera.body')}</Txt>
              {Platform.OS !== 'web' ? <Button label={t('state.permission.openSettings')} size="lg" full onPress={openPhoneSettings} /> : null}
            </>
          )}
          <Txt variant="small" tone="textMuted" align="center">{t('cam.denied.note')}</Txt>
          <Button label={t('cam.denied.watch')} variant="ghost" full onPress={() => router.replace('/watch')} />
        </View>
      </Frame>
    );
  }
  return <LiveCamera ctx={ctx.data} onExpired={() => ctx.refetch()} />;
}

/** Plain beige page for the states before the live picture (loading, empty, permission). */
function Frame({ children }: { children: ReactNode }) {
  const t = useT();
  return (
    <Screen withTabBar={false}>
      <View style={styles.frameHead}><CloseLink label={t('common.close')} /></View>
      {children}
    </Screen>
  );
}

function CloseLink({ label }: { label: string }) {
  return <Button label={label} variant="ghost" icon="close" onPress={close} />;
}

function LiveCamera({ ctx, onExpired }: { ctx: CameraContext; onExpired: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const locale = usePrefs((s) => s.locale);
  const lite = usePrefs((s) => s.lite);
  const toast = useToast((s) => s.show);
  const params = useLocalSearchParams<{ growId?: string }>();
  const checkIn = useCheckInMutation();
  const queueCount = useQueue((s) => s.items.length);

  const targets = useMemo(() => order(ctx.targets), [ctx.targets]);
  const [growId, setGrowId] = useState(() => targets.find((g) => g.growId === params.growId)?.growId ?? targets[0]?.growId ?? '');
  const target = targets.find((g) => g.growId === growId) ?? targets[0];
  const [showGhost, setShowGhost] = useState(true);
  const [phase, setPhase] = useState<Phase>('idle');
  const [left, setLeft] = useState(3);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [mountKey, setMountKey] = useState(0);
  const [active, setActive] = useState(true);
  const [picker, setPicker] = useState(false);
  const [issue, setIssue] = useState<{ a: CaptureAssessment; send: () => void } | null>(null);
  const [where, setWhere] = useState<'pass' | 'weak' | 'off'>('off');

  const cam = useRef<CameraView>(null);
  const run = useRef(0); // bumps to cancel a hold in progress
  const startedAt = useRef(0);
  const attempt = useRef(0);
  const a11yRun = useRef(false);
  const ghostPx = useRef<Pixels | null>(null);

  // The preview only runs while this screen is in front and the app is open (battery, privacy).
  useFocusEffect(useCallback(() => {
    setActive(true);
    return () => { setActive(false); run.current++; a11yRun.current = false; setPhase((p) => (p === 'holding' ? 'idle' : p)); };
  }, []));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      setActive(s === 'active');
      if (s !== 'active') { run.current++; a11yRun.current = false; setPhase((p) => (p === 'holding' ? 'idle' : p)); }
    });
    return () => sub.remove();
  }, []);
  useEffect(() => { presenceCheck().then(setWhere).catch(() => setWhere('weak')); }, []);

  // The last snap of this plant, from the journal on this phone (founder, 29 Dec 2026: daily photos never leave
  // it), for the outline guide and match; the server's copy only as a fallback (staging, an older journal).
  const journal = useJournal((s) => s.index);
  useEffect(() => { void useJournal.getState().load(); }, []);
  const ghostUri = useMemo(() => {
    if (!target) return null;
    const last = journalLatest(journal, target.growId, istDayKey(new Date()));
    return (last ? thumbUri(last.thumb) : null) ?? target.ghostUrl ?? null;
  }, [journal, target]);
  const width = lite ? SAMPLE_WIDTH.lite : SAMPLE_WIDTH.normal;
  useEffect(() => {
    ghostPx.current = null;
    if (ghostUri) readPixels(ghostUri, width).then((px) => { ghostPx.current = px; }).catch(() => undefined);
  }, [ghostUri, width]);

  if (!target) return null;
  const plant = getPlant(target.plantId).name[locale];
  const hasGhost = !target.firstSnap && !!ghostUri;

  const send = async (a: CaptureAssessment, photo: string, clipOk: boolean) => {
    setIssue(null);
    attempt.current += 1;
    // The picture fingerprint goes to the server instead of the photo; the photo goes into the journal below.
    const print = await readPixels(photo, 36).then((px) => (px ? pictureFingerprint(px) : null)).catch(() => null);
    const keepInJournal = (counted: boolean | null) => {
      void useJournal.getState().save({
        growId: target.growId, plantId: target.plantId, day: istDayKey(new Date()), growDay: target.day,
        takenAt: new Date().toISOString(), sourceUri: photo, print, counted,
      });
    };
    const others = targets.filter((g) => g.growId !== target.growId);
    const next = others[0] ? { growId: others[0].growId, plantId: others[0].plantId } : null;
    const capture = {
      session: ctx.session, capturedAt: new Date().toISOString(), offline: ctx.offline,
      lightOk: a.light !== 'low', sharpOk: a.sharp, plantFound: a.plantFound, motionOk: a.motion, clipOk, glare: a.glare,
      anchorScore: a.anchorScore, locationPass: where, photoUri: photo, print,
    };
    const advice = a.issues.filter((i) => i !== 'checks_skipped');
    const base = { growId: target.growId, plantId: target.plantId, day: target.day, photoUri: photo, advice, next };

    // Offline: keep it on the phone; it sends by itself when the app is back online (PRD 13.2, 16.3).
    if (ctx.offline) {
      const queue = useQueue.getState();
      if (queueRoom(queue.items.length) === 'full') { setPhase('idle'); toast(t('queue.full'), 'problem'); return; }
      const id = `q_${ctx.session}_${target.growId}_${attempt.current}`;
      queue.add({
        id, key: `${ctx.session}:${target.growId}:offline:${attempt.current}`, growId: target.growId, plantId: target.plantId, day: target.day,
        takenAt: Date.now(), capture: { ...capture, elapsedMs: queue.elapsedSinceSession() },
      });
      keepInJournal(null);
      useCheckIn.getState().setLast({ ...base, outcome: { kind: 'queued', expiresInHours: QUEUE_HOURS }, queueId: id });
      tapFeedback('medium', lite);
      router.replace('/check-in');
      return;
    }

    setPhase('sending');
    try {
      const outcome = await checkIn.mutateAsync({ growId: target.growId, key: `${ctx.session}:${target.growId}:${attempt.current}`, capture });
      if (outcome.kind !== 'rejected') {
        useQueue.getState().markDone(target.growId);
        keepInJournal(outcome.kind === 'review' ? null : true);
      }
      useCheckIn.getState().setLast({ ...base, outcome, queueId: null });
      tapFeedback('medium', lite);
      router.replace('/check-in');
    } catch (e) {
      setPhase('idle');
      if (e instanceof ServiceFailure && e.code === 'session_expired') { toast(t('cam.expired')); onExpired(); return; }
      toast(failureOf(e).message, 'problem');
    }
  };

  /** Runs the 3-second hold, then the quick checks; a retake hint stops before anything is sent. */
  const startHold = async () => {
    if (!ready || phase !== 'idle' || !cam.current) return;
    const token = ++run.current;
    startedAt.current = Date.now();
    setPhase('holding');
    setLeft(3);
    tapFeedback('light', lite);
    const tick = setInterval(() => setLeft(Math.max(1, 3 - Math.floor((Date.now() - startedAt.current) / 1000))), 250);
    const uris = await takeHoldFrames(() => cam.current, { lite, startedAt: startedAt.current, cancelled: () => run.current !== token }).finally(() => clearInterval(tick));
    if (uris === 'cancelled') return;
    a11yRun.current = false;
    setPhase('checking');
    const snap = await checkSnap(uris, target, hasGhost ? ghostPx.current : null, width);
    if (!snap) {
      setPhase('idle');
      toast(t('cam.saveFailed'), 'problem');
      return;
    }
    const { assessment: a, photo, clipOk } = snap;
    if (a.retake) {
      setPhase('idle');
      setIssue({ a, send: () => { send(a, photo, clipOk).catch(() => undefined); } });
      return;
    }
    await send(a, photo, clipOk);
  };

  const endHold = () => {
    if (a11yRun.current || phase !== 'holding') return;
    if (Date.now() - startedAt.current < HOLD_MS - 150) {
      run.current++;
      setPhase('idle');
      toast(t('cam.tooShort'));
    }
  };

  const status = phase === 'holding' ? t('cam.holding', { s: left }) : t('cam.hold');
  const guide = target.firstSnap ? t('cam.anchorHint') : hasGhost ? t('cam.ghostHint') : t('cam.noGhost');
  const first = issue?.a.issues[0] as CaptureIssue | undefined;

  return (
    <View style={styles.page}>
      {!broken ? (
        <CameraView
          key={mountKey}
          ref={cam}
          style={StyleSheet.absoluteFill}
          facing="back"
          mode="picture"
          active={active}
          animateShutter={false}
          onCameraReady={() => setReady(true)}
          onMountError={() => setBroken(true)}
        />
      ) : null}
      {!broken && hasGhost && showGhost && ghostUri ? <GhostLayer source={{ uri: ghostUri }} /> : null}

      <View style={[StyleSheet.absoluteFill, styles.layer, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.md }]} pointerEvents="box-none">
        <View style={styles.bar}>
          <CameraButton icon="close" label={t('common.close')} onPress={close} />
          <View style={styles.barMid}>
            <CameraPill
              label={plant}
              sub={t('common.dayOf', { n: target.day, total: target.totalDays })}
              onPress={targets.length > 1 ? () => setPicker(true) : undefined}
              accessibilityLabel={targets.length > 1 ? `${t('cam.pick')}: ${plant}` : undefined}
            />
          </View>
          <CameraButton icon={showGhost ? 'eye' : 'eye-outline'} label={t('cam.ghost')} selected={hasGhost && showGhost} disabled={!hasGhost} onPress={() => setShowGhost((v) => !v)} />
        </View>
        <View style={styles.pills}>
          <CameraPill icon="lock-closed-outline" label={t('cam.liveOnly')} />
          {target.firstSnap ? <CameraPill icon="location-outline" label={t('cam.firstSnap')} /> : null}
          {ctx.morning ? <CameraPill tone="today" icon="sunny" label={t('cam.morning')} /> : null}
        </View>
        {ctx.offline ? (
          <CameraNote icon="cloud-offline-outline" sub={queueRoom(queueCount) === 'nearly_full' ? t('queue.nearlyFull') : undefined}>{t('cam.offline')}</CameraNote>
        ) : null}

        {!broken ? <GuideFrame dashed={!hasGhost} /> : (
          <View style={[styles.flex, styles.center]}>
            <Icon name="camera-outline" size={36} tone="onCamera" />
            <Txt variant="h2" tone="onCamera" align="center">{t('cam.unavailable.title')}</Txt>
            <Txt tone="onCameraMuted" align="center">{t('cam.unavailable.body')}</Txt>
            <Button label={t('common.retry')} variant="accent" onPress={() => { setBroken(false); setReady(false); setMountKey((k) => k + 1); }} />
          </View>
        )}

        <View style={styles.bottom}>
          <CameraNote sub={lite ? undefined : t('cam.tips')}>{guide}</CameraNote>
          <ShutterButton
            holding={phase === 'holding'}
            durationMs={HOLD_MS}
            disabled={!ready || broken || phase === 'checking' || phase === 'sending'}
            label={t('cam.shutter')}
            hint={t('cam.hold')}
            status={status}
            onHoldStart={() => { startHold().catch(() => setPhase('idle')); }}
            onHoldEnd={endHold}
            onActivate={() => { a11yRun.current = true; startHold().catch(() => setPhase('idle')); }}
          />
        </View>
      </View>

      {phase === 'checking' || phase === 'sending' ? <CameraBusy label={t('cam.checking')} /> : null}

      <Sheet visible={picker} onClose={() => setPicker(false)} title={t('cam.pick')}>
        <ChoiceGroup>
          {targets.map((g) => (
            <ChoiceRow
              key={g.growId}
              label={getPlant(g.plantId).name[locale]}
              sub={t('common.dayOf', { n: g.day, total: g.totalDays })}
              selected={g.growId === target.growId}
              onPress={() => { setGrowId(g.growId); setShowGhost(true); setPicker(false); }}
            />
          ))}
        </ChoiceGroup>
      </Sheet>

      <Sheet visible={!!issue} onClose={() => setIssue(null)} title={first ? t(`cam.issue.${first}` as MessageKey) : ''}>
        {first ? <Txt tone="textMuted">{t(`cam.issue.${first}.body` as MessageKey)}</Txt> : null}
        <Button label={t('cam.retake')} icon="camera" size="lg" full onPress={() => setIssue(null)} />
        <Button label={t('cam.sendAnyway')} variant="ghost" full onPress={() => issue?.send()} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.cameraBg },
  center: { alignItems: 'center', justifyContent: 'center', gap: space.sm },
  layer: { paddingHorizontal: space.gutter, gap: space.sm },
  flex: { flex: 1 },
  frameHead: { alignItems: 'flex-end' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  barMid: { flex: 1, alignItems: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, justifyContent: 'center' },
  bottom: { gap: space.md, alignItems: 'center' },
  permission: { alignItems: 'center', gap: space.md, paddingTop: space.xl },
  permIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
});
