import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  adviceFor, color as colors, firstStep, tagForSymptom, getPlant, istDayKey, radius, space, symptomsFor,
  type Advice, type HelpScore, type MessageKey, type Problem, type Question, type Symptom,
} from '@nel/shared';
import { failureOf, service, useGrow } from '../../src/services';
import { AskGrowerSheet } from '../../src/features/chat/AskGrowerSheet';
import { HelpRating } from '../../src/features/doctor/HelpRating';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { Button, Card, EmptyState, ErrorState, FlowScreen, FlowSection, Icon, LoadingState, NavRows, Note, Pill, Segmented, Txt, type IconName } from '../../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../src/ui/Smooth';

const DANGER: SmoothSpec = { radius: radius.md, fill: colors.dangerSoft };

const SYMPTOM_ICON: Record<Symptom, IconName> = {
  fuzz: 'snow-outline', yellow: 'leaf-outline', leggy: 'arrow-up-outline', wilting: 'arrow-down-outline', not_sprouting: 'seedling-outline', no_roots: 'water-outline',
  smell: 'alert-circle-outline', slimy: 'water', bugs: 'bug-outline', holes: 'content-cut', lines: 'edit-outline', stem: 'plant-outline',
  brown_tips: 'flame-outline', flowering: 'flower-outline', hulls: 'sunny-outline',
};

const LEVEL: Record<Advice['level'], { tone: 'accent' | 'neutral' | 'warning' | 'danger'; icon: IconName }> = {
  normal: { tone: 'accent', icon: 'checkmark-circle' },
  watch: { tone: 'neutral', icon: 'eye-outline' },
  act: { tone: 'warning', icon: 'alert-circle-outline' },
  discard: { tone: 'danger', icon: 'delete-outline' },
};


/** `answers[i]` is the grower's answer to `trail[i]`; a result's trail is fully answered. */
type Phase =
  | { kind: 'pick' }
  | { kind: 'ask'; symptom: Symptom; trail: Question[]; answers: boolean[] }
  | { kind: 'result'; symptom: Symptom; problem: Problem; trail: Question[]; answers: boolean[] };
type Tab = 'now' | 'next' | 'why';

/**
 * S22 Plant Doctor (PRD 4.2, 5.5, 16.5): pick what you see, answer one or two yes/no questions, get the likely
 * cause and what to do. Advice, not a diagnosis; it never fails a crop by itself. Results are reported (city
 * level) for "Struggles near you" and bad-seed-batch notes.
 */
export default function PlantDoctor() {
  const t = useT();
  // symptom: opened from Search with what the grower typed (Part 34), so the first step is already picked.
  const { id, symptom } = useLocalSearchParams<{ id: string; symptom?: string }>();
  const grow = useGrow(id ?? '');
  if (grow.isPending || grow.isError) {
    const f = grow.isError ? failureOf(grow.error) : null;
    return (
      <FlowScreen onBack={() => router.back()} backLabel={t('common.back')} title={t('hub.doctor')}>
        {!f ? <LoadingState rows={3} />
          : f.kind === 'not_found'
            ? <EmptyState icon="leaf-outline" title={t('hub.gone.title')} body={t('hub.gone.body')} action={{ label: t('queue.back'), onPress: () => router.replace('/garden') }} />
            : <ErrorState failure={f} onRetry={() => grow.refetch()} />}
      </FlowScreen>
    );
  }
  return <Doctor growId={grow.data.id} plantId={grow.data.plantId} day={grow.data.day} start={symptom} />;
}

function Doctor({ growId, plantId, day, start }: { growId: string; plantId: Parameters<typeof symptomsFor>[0]; day: number; start?: string }) {
  const t = useT();
  const locale = usePrefs((s) => s.locale);
  const toast = useToast((s) => s.show);
  const [phase, setPhase] = useState<Phase>({ kind: 'pick' });
  const [chatting, setChatting] = useState(false);
  const grow = useGrow(growId);
  const [answered, setAnswered] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('now');
  const [rating, setRating] = useState(false);
  const plant = getPlant(plantId).name[locale];
  const key = (symptom: Symptom, problem: Problem) => `${growId}:${istDayKey(new Date())}:${symptom}:${problem}`;

  const report = (symptom: Symptom, problem: Problem, helped: boolean | null, score: HelpScore | null = null) => {
    service.reportProblem(growId, { symptom, problem, helped, score }, key(symptom, problem)).catch(() => undefined);
  };

  const go = (symptom: Symptom, step: ReturnType<typeof firstStep>, trail: Question[], answers: boolean[]) => {
    setAnswered(null);
    if ('result' in step) {
      report(symptom, step.result, null);
      setTab('now');
      setPhase({ kind: 'result', symptom, problem: step.result, trail, answers });
    } else {
      setPhase({ kind: 'ask', symptom, trail: [...trail, step.q], answers });
    }
  };

  // A symptom picked in Search starts at its first question, once, if it fits this plant and day.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !start) return;
    started.current = true;
    const sym = symptomsFor(plantId, day).find((x) => x === start);
    if (sym) go(sym, firstStep(sym, plantId, day), [], []);
  }, [start]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => {
    if (phase.kind === 'pick') { router.back(); return; }
    const { trail, answers } = phase;
    // Back from a result re-asks the last question, so its answer is dropped.
    if (phase.kind === 'result' && trail.length > 0) { setPhase({ kind: 'ask', symptom: phase.symptom, trail, answers: answers.slice(0, trail.length - 1) }); return; }
    if (phase.kind === 'ask' && trail.length > 1) { setPhase({ kind: 'ask', symptom: phase.symptom, trail: trail.slice(0, -1), answers: answers.slice(0, trail.length - 2) }); return; }
    setPhase({ kind: 'pick' });
  };

  const stepN = phase.kind === 'pick' ? 1 : phase.kind === 'ask' ? 2 : 3;
  const stepInfo = { n: stepN, total: 3, label: t('doctor.step', { n: stepN }) };
  const englishNote = locale !== 'en' ? <Note icon="info-outline">{t('doctor.englishNote')}</Note> : null;

  if (phase.kind === 'pick') {
    return (
      <FlowScreen step={stepInfo} onBack={back} backLabel={t('common.back')} title={t('doctor.pick.title')} body={t('doctor.pick.body', { plant })}>
        <NavRows
          items={symptomsFor(plantId, day).map((sym) => ({
            icon: SYMPTOM_ICON[sym],
            label: t(`doctor.sym.${sym}` as MessageKey),
            onPress: () => go(sym, firstStep(sym, plantId, day), [], []),
          }))}
        />
      </FlowScreen>
    );
  }

  if (phase.kind === 'ask') {
    const q = phase.trail[phase.trail.length - 1];
    if (!q) return null;
    return (
      <FlowScreen
        step={stepInfo}
        onBack={back}
        backLabel={t('common.back')}
        title={q.text}
        body={t(`doctor.sym.${phase.symptom}` as MessageKey)}
        footer={
          <>
            <Button label={t('doctor.yes')} size="lg" full onPress={() => go(phase.symptom, q.yes, phase.trail, [...phase.answers, true])} />
            <Button label={t('doctor.no')} variant="secondary" size="lg" full onPress={() => go(phase.symptom, q.no, phase.trail, [...phase.answers, false])} />
          </>
        }
      >
        {englishNote}
      </FlowScreen>
    );
  }

  const a = adviceFor(phase.problem, plantId);
  const lv = LEVEL[a.level];
  // "This helped" counts at once; the sheet then asks how much (optional). "Still a problem" opens More help.
  const helped = (yes: boolean) => {
    setAnswered(yes);
    report(phase.symptom, phase.problem, yes);
    if (yes) setRating(true);
  };
  const rated = (score: HelpScore | null) => {
    setRating(false);
    if (score) report(phase.symptom, phase.problem, true, score);
    toast(t('doctor.thanks'), 'done');
    router.back();
  };
  const tabs: ReadonlyArray<{ key: Tab; label: string }> = [
    { key: 'now', label: t('doctor.tab.now') },
    { key: 'next', label: t('doctor.tab.next') },
    { key: 'why', label: t('doctor.tab.why') },
  ];

  return (
    <FlowScreen
      step={stepInfo}
      onBack={back}
      backLabel={t('common.back')}
      top={<Pill label={t(`doctor.level.${a.level}` as MessageKey)} tone={lv.tone} icon={lv.icon} />}
      title={a.title}
      body={a.likely}
      footer={
        answered === null ? (
          <>
            <Button label={t('doctor.helped')} icon="checkmark" size="lg" full onPress={() => helped(true)} />
            <Button label={t('doctor.notYet')} variant="ghost" full onPress={() => helped(false)} />
          </>
        ) : (
          <Button label={answered ? t('common.done') : t('doctor.again')} variant={answered ? 'primary' : 'secondary'} size="lg" full onPress={() => (answered ? router.back() : setPhase({ kind: 'pick' }))} />
        )
      }
    >
      <View style={styles.tabs}>
        <Segmented options={tabs} value={tab} onChange={setTab} />
        {tab === 'now' ? (
          <View style={styles.gapSm} testID="doctor-now">
            {a.discardIf ? (
              <View style={styles.danger} accessibilityRole="alert">
                <SmoothFill {...DANGER} />
                <Icon name="delete-outline" size={18} tone="danger" />
                <Txt variant="smallStrong" tone="danger" style={styles.flex}>{`${t('doctor.discard')}: ${a.discardIf}`}</Txt>
              </View>
            ) : null}
            <Card>
              <View style={styles.steps} accessibilityLabel={t('doctor.steps')}>
                {a.steps.map((s, i) => (
                  <View key={s} style={styles.stepRow}>
                    <View style={styles.num}><Txt variant="smallStrong" fixed>{i + 1}</Txt></View>
                    <Txt style={styles.flex}>{s}</Txt>
                  </View>
                ))}
                {a.checkAgain ? (
                  <View style={[styles.stepRow, styles.check]}>
                    <View style={styles.numOutline}><Icon name="time-outline" size={16} tone="textMuted" /></View>
                    <Txt style={styles.flex}><Txt variant="bodyStrong">{t('doctor.checkAgain')}</Txt>{` · ${a.checkAgain}`}</Txt>
                  </View>
                ) : null}
              </View>
            </Card>
          </View>
        ) : tab === 'next' ? (
          <Card>
            <View style={styles.stepRow} testID="doctor-next">
              <Icon name="leaf-outline" size={20} tone="accentText" />
              <Txt style={styles.flex}>{a.prevent}</Txt>
            </View>
          </Card>
        ) : (
          <View style={styles.gapSm} testID="doctor-why">
            <Card>
              <View style={styles.gapSm}>
                <Txt variant="caption" tone="textFaint">{t('doctor.youSaw')}</Txt>
                <Txt variant="bodyStrong">{t(`doctor.sym.${phase.symptom}` as MessageKey)}</Txt>
                {phase.trail.length > 0 ? <Txt variant="caption" tone="textFaint" style={styles.capGap}>{t('doctor.answers')}</Txt> : null}
                {phase.trail.map((q, i) => (
                  <View key={q.id} style={styles.answer}>
                    <Txt variant="small" tone="textMuted" style={styles.flex}>{q.text}</Txt>
                    <Txt variant="smallStrong">{t(phase.answers[i] ? 'doctor.answer.yes' : 'doctor.answer.no')}</Txt>
                  </View>
                ))}
              </View>
            </Card>
            <Card>
              <View style={styles.gapSm}>
                <Txt variant="caption" tone="textFaint">{t('doctor.basedOn')}</Txt>
                {a.sources.map((src) =>
                  src.url ? (
                    <Pressable key={src.name} style={styles.srcRow} hitSlop={6} onPress={() => { Linking.openURL(src.url ?? '').catch(() => undefined); }} accessibilityRole="link" accessibilityLabel={`${t('doctor.source')}: ${src.name}`}>
                      <Icon name="verified" size={18} tone="accentText" />
                      <Txt variant="smallStrong" tone="accentText" style={styles.flex}>{src.name}</Txt>
                      <Icon name="open-outside" size={16} tone="textMuted" />
                    </Pressable>
                  ) : (
                    <View key={src.name} style={styles.srcRow}>
                      <Icon name="book-outline" size={18} tone="textMuted" />
                      <Txt variant="small" tone="textMuted" style={styles.flex}>{t('doctor.ownGuide')}</Txt>
                    </View>
                  ),
                )}
              </View>
            </Card>
            <Txt variant="small" tone="textMuted">{t('doctor.notDiagnosis')}</Txt>
          </View>
        )}
      </View>
      {answered === false ? (
        <FlowSection title={t('doctor.more')}>
          <NavRows
            items={[
              ...(grow.data ? [{ icon: 'chat-outline' as const, label: t('chat.askDoctor'), sub: t('chat.askDoctorSub'), onPress: () => setChatting(true) }] : []),
              { icon: 'bug-outline', label: t('ins.pests.link'), onPress: () => router.push({ pathname: '/insight/[id]', params: { id: growId, topic: 'pests' } }) },
              ...(a.offerRestart ? [{ icon: 'book-outline' as const, label: t('hub.failed.action'), sub: t('doctor.failed.sub'), onPress: () => router.push({ pathname: '/failed/[id]', params: { id: growId } }), tone: 'danger' as const }] : []),
            ]}
          />
        </FlowSection>
      ) : null}
      {englishNote}
      {grow.data ? <AskGrowerSheet grow={grow.data} visible={chatting} tag={tagForSymptom(phase.symptom)} onClose={() => setChatting(false)} /> : null}
      <HelpRating visible={rating} onClose={() => setRating(false)} onDone={rated} />
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  steps: { gap: space.md },
  stepRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  // Step numbers: grey well, black figure; green stays for the state pill and links.
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'center' },
  numOutline: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  check: { paddingTop: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  danger: { ...smoothBox(DANGER), flexDirection: 'row', gap: space.xs, alignItems: 'flex-start', padding: space.sm },
  tabs: { gap: space.sm },
  gapSm: { gap: space.sm },
  capGap: { marginTop: space.xs },
  answer: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  srcRow: { flexDirection: 'row', gap: space.xs, alignItems: 'center', minHeight: 32 },
});
