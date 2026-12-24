import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { checkAge, checkNickname, defaultMascot, dobToDayKey, istDayKey, maskDob } from '@nel/shared';
import { useSession } from '../../src/state/session';
import { useT } from '../../src/lib/i18n';
import { afterAbout, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { Button, ChoiceRow, FlowScreen, Sheet, TextField, Txt } from '../../src/ui';
import { CharacterPick } from '../../src/features/onboarding/CharacterPick';
import { color as colors } from '@nel/shared';

/** "05 / 08 / 1995" from a saved day key, so the field shows what was typed before. */
const fromDayKey = (k: string | null) => (k ? maskDob(`${k.slice(8, 10)}${k.slice(5, 7)}${k.slice(0, 4)}`) : '');

/**
 * S03, part 1: your character (one tap, what others see instead of a photo), date of birth (18+ gate, PRD 2.4),
 * nickname (no real name, PRD 6.2) and the Terms.
 * Nothing is pre-ticked (PRD 15.3). Under 18 goes to a kind stop screen.
 */
export default function AboutScreen() {
  const t = useT();
  const draft = useSession((s) => s.draft);
  const setDraft = useSession((s) => s.setDraft);
  const userId = useSession((s) => s.userId);
  const mascot = draft.mascot ?? defaultMascot(userId ?? 'new');
  const [dob, setDob] = useState(fromDayKey(draft.dob));
  const [nick, setNick] = useState(draft.nickname);
  const [terms, setTerms] = useState(draft.termsAccepted);
  const [errors, setErrors] = useState<{ dob?: string; nick?: string; terms?: string }>({});
  const [sheet, setSheet] = useState(false);

  const submit = () => {
    const next: typeof errors = {};
    const day = dobToDayKey(dob);
    const age = day ? checkAge(day, istDayKey(new Date())) : { ok: false as const, reason: 'invalid' as const };
    if (!age.ok && age.reason === 'under_18') {
      router.push('/onboarding/too-young');
      return;
    }
    if (!age.ok) next.dob = age.reason === 'future' ? t('onb.dob.future') : t('onb.dob.invalid');
    const n = checkNickname(nick);
    if (!n.ok) next.nick = { too_short: t('onb.nick.short'), too_long: t('onb.nick.long'), characters: t('onb.nick.chars'), looks_like_phone: t('onb.nick.phone') }[n.reason];
    if (!terms) next.terms = t('onb.terms.needed');
    setErrors(next);
    if (Object.keys(next).length || !day || !n.ok) return;
    setDraft({ dob: day, nickname: n.value, termsAccepted: true });
    afterAbout();
  };

  return (
    <FlowScreen
      fog
      step={{ n: STEP_NUMBER.about, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.about, total: TOTAL_STEPS }) }}
      title={t('onb.about.title')}
      body={t('onb.about.body')}
      footer={
        <>
          <Button label={t('onb.continue')} size="lg" full disabled={dob.replace(/\D/g, '').length < 8 || !nick.trim()} onPress={submit} />
          <Button label={t('onb.under18')} variant="ghost" full onPress={() => router.push('/onboarding/too-young')} />
        </>
      }
    >
      <CharacterPick value={mascot} onChange={(m) => setDraft({ mascot: m })} />
      <TextField
        label={t('onb.dob.label')}
        value={dob}
        onChangeText={(v) => {
          setDob(maskDob(v));
          if (errors.dob) setErrors({ ...errors, dob: undefined });
        }}
        placeholder={t('onb.dob.placeholder')}
        keyboardType="number-pad"
        autoComplete="birthdate-full"
        maxLength={14}
        helper={t('onb.dob.helper')}
        error={errors.dob}
      />
      <TextField
        label={t('onb.nick.label')}
        value={nick}
        onChangeText={(v) => {
          setNick(v);
          if (errors.nick) setErrors({ ...errors, nick: undefined });
        }}
        placeholder={t('onb.nick.placeholder')}
        autoComplete="nickname"
        textContentType="nickname"
        maxLength={24}
        helper={t('onb.nick.helper')}
        error={errors.nick}
      />
      <View style={styles.terms}>
        <ChoiceRow
          role="checkbox"
          label={t('onb.terms.accept')}
          selected={terms}
          onPress={() => {
            setTerms(!terms);
            if (errors.terms) setErrors({ ...errors, terms: undefined });
          }}
        />
        {errors.terms ? <Txt variant="small" tone="danger">{errors.terms}</Txt> : null}
        <Button label={t('onb.terms.read')} variant="ghost" icon="book-outline" onPress={() => setSheet(true)} />
      </View>

      <Sheet visible={sheet} onClose={() => setSheet(false)} title={t('onb.terms.sheetTitle')}>
        <View style={styles.points}>
          {(['onb.terms.p1', 'onb.terms.p2', 'onb.terms.p3', 'onb.terms.p4', 'onb.terms.p5'] as const).map((k) => (
            <View key={k} style={styles.point}>
              <View style={styles.dot} />
              <Txt style={styles.flex}>{t(k)}</Txt>
            </View>
          ))}
          <Txt variant="small" tone="textMuted">{t('onb.terms.full')}</Txt>
        </View>
        <Button label={t('common.done')} full onPress={() => setSheet(false)} />
      </Sheet>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  terms: { gap: 8 },
  points: { gap: 12 },
  point: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 9, backgroundColor: colors.text },
});
