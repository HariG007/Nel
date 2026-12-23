import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  adviceFor, color as colors, firstStep, tagForSymptom, getPlant, istDayKey, radius, space, symptomsFor,
  type Advice, type MessageKey, type Problem, type Question, type Symptom,
} from '@nel/shared';
import { failureOf, service, useGrow } from '../../src/services';
import { SosAskSheet } from '../../src/features/sos/SosAskSheet';
import { AskGrowerSheet } from '../../src/features/chat/AskGrowerSheet';
import { usePrefs, useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { Button, EmptyState, ErrorState, FlowScreen, FlowSection, Icon, LoadingState, NavRows, Note, Pill, Txt, type IconName } from '../../src/ui';
import { SmoothFill, smoothBox, type SmoothSpec } from '../../src/ui/Smooth';

const DANGER: SmoothSpec = { radius: radius.md, fill: colors.dangerSoft };

const SYMPTOM_ICON: Record<Symptom, IconName> = {
  fuzz: 'snow-outline', yellow: 'leaf-outline', leggy: 'arrow-up-outline', wilting: 'arrow-down-outline', not_sprouting: 'seedling-outline',
  smell: 'alert-circle-outline', slimy: 'water', bugs: 'bug-outline', holes: 'content-cut', lines: 'edit-outline', stem: 'plant-outline',
  brown_tips: 'flame-outline', flowering: 'flower-outline', hulls: 'sunny-outline',
};

const LEVEL: Record<Advice['level'], { tone: 'accent' | 'neutral' | 'warning' | 'danger'; icon: IconName }> = {
  normal: { tone: 'accent', icon: 'checkmark-circle' },
  watch: { tone: 'neutral', icon: 'eye-outline' },
  act: { tone: 'warning', icon: 'alert-circle-outline' },
  discard: { tone: 'danger', icon: 'delete-outline' },
};


type Phase = { kind: 'pick' } | { kind: 'ask'; symptom: Symptom; trail: Question[] } | { kind: 'result'; symptom: Symptom; problem: Problem; trail: Question[] };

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
  const [asking, setAsking] = useState(false);
  const [chatting, setChatting] = useState(false);
  const grow = useGrow(growId);
  const [answered, setAnswered] = useState<boolean | null>(null);
  const plant = getPlant(plantId).name[locale];
  const key = (symptom: Symptom, problem: Problem) => `${growId}:${istDayKey(new Date())}:${symptom}:${problem}`;

  const report = (symptom: Symptom, problem: Problem, helped: boolean | null) => {
    service.reportProblem(growId, { symptom, problem, helped }, key(symptom, problem)).catch(() => undefined);
  };

  const go = (symptom: Symptom, step: ReturnType<typeof firstStep>, trail: Question[]) => {
    setAnswered(null);
    if ('result' in step) {
      report(symptom, step.result, null);
      setPhase({ kind: 'result', symptom, problem: step.result, trail });
    } else {
      setPhase({ kind: 'ask', symptom, trail: [...trail, step.q] });
    }
  };

  // A symptom picked in Search starts at its first question, once, if it fits this plant and day.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !start) return;
    started.current = true;
    const sym = symptomsFor(plantId, day).find((x) => x === start);
    if (sym) go(sym, firstStep(sym, plantId, day), []);
  }, [start]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => {
    if (phase.kind === 'pick') { router.back(); return; }
    const trail = phase.trail;
    if (phase.kind === 'result' && trail.length > 0) { setPhase({ kind: 'ask', symptom: phase.symptom, trail }); return; }
    if (phase.kind === 'ask' && trail.length > 1) { setPhase({ kind: 'ask', symptom: phase.symptom, trail: trail.slice(0, -1) }); return; }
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
            onPress: () => go(sym, firstStep(sym, plantId, day), []),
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
            <Button label={t('doctor.yes')} size="lg" full onPress={() => go(phase.symptom, q.yes, phase.trail)} />
            <Button label={t('doctor.no')} variant="secondary" size="lg" full onPress={() => go(phase.symptom, q.no, phase.trail)} />
          </>
        }
      >
        {englishNote}
      </FlowScreen>
    );
  }

  const a = adviceFor(phase.problem);
  const lv = LEVEL[a.level];
  const helped = (yes: boolean) => {
    setAnswered(yes);
    report(phase.symptom, phase.problem, yes);
    if (yes) toast(t('doctor.thanks'));
  };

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
      {a.discardIf ? (
        <View style={styles.danger} accessibilityRole="alert">
          <SmoothFill {...DANGER} />
          <Icon name="delete-outline" size={18} tone="danger" />
          <Txt variant="smallStrong" tone="danger" style={styles.flex}>{`${t('doctor.discard')}: ${a.discardIf}`}</Txt>
        </View>
      ) : null}
      <FlowSection title={t('doctor.steps')}>
        <View style={styles.steps}>
          {a.steps.map((s, i) => (
            <View key={s} style={styles.stepRow}>
              <View style={styles.num}><Txt variant="smallStrong" fixed>{i + 1}</Txt></View>
              <Txt style={styles.flex}>{s}</Txt>
            </View>
          ))}
        </View>
      </FlowSection>
      <FlowSection title={t('doctor.prevent')}>
        <Txt>{a.prevent}</Txt>
      </FlowSection>
      {answered === false ? (
        <FlowSection title={t('doctor.more')}>
          <NavRows
            items={[
              ...(grow.data ? [{ icon: 'people-outline' as const, label: t('doctor.ask'), sub: t('doctor.ask.sub'), onPress: () => setAsking(true) }] : []),
              ...(grow.data ? [{ icon: 'chat-outline' as const, label: t('chat.askDoctor'), sub: t('chat.askDoctorSub'), onPress: () => setChatting(true) }] : []),
              { icon: 'bug-outline', label: t('ins.pests.link'), onPress: () => router.push({ pathname: '/insight/[id]', params: { id: growId, topic: 'pests' } }) },
              ...(a.offerRestart ? [{ icon: 'book-outline' as const, label: t('hub.failed.action'), sub: t('doctor.failed.sub'), onPress: () => router.push({ pathname: '/failed/[id]', params: { id: growId } }), tone: 'danger' as const }] : []),
            ]}
          />
        </FlowSection>
      ) : null}
      <View style={styles.source}>
        {a.source.url ? (
          <Pressable onPress={() => { Linking.openURL(a.source.url ?? '').catch(() => undefined); }} accessibilityRole="link" accessibilityLabel={`${t('doctor.source')}: ${a.source.name}`}>
            <Txt variant="small" tone="accentText">{`${t('doctor.source')}: ${a.source.name}`}</Txt>
          </Pressable>
        ) : (
          <Txt variant="small" tone="textMuted">{`${t('doctor.source')}: ${a.source.name}`}</Txt>
        )}
        <Txt variant="small" tone="textMuted">{t('doctor.draft')}</Txt>
      </View>
      {englishNote}
      {grow.data ? <SosAskSheet g={grow.data} visible={asking} preset={phase.symptom} onClose={() => setAsking(false)} /> : null}
      {grow.data ? <AskGrowerSheet grow={grow.data} visible={chatting} tag={tagForSymptom(phase.symptom)} onClose={() => setChatting(false)} /> : null}
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  steps: { gap: space.sm },
  stepRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  danger: { ...smoothBox(DANGER), flexDirection: 'row', gap: space.xs, alignItems: 'flex-start', padding: space.sm },
  source: { gap: 4 },
});
