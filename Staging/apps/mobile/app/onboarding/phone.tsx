import { useState } from 'react';
import { router } from 'expo-router';
import { normalizeIndianMobile } from '@nel/shared';
import { useRequestOtp, failureOf } from '../../src/services';
import { useSession } from '../../src/state/session';
import { useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { backTo, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { otpErrorText } from '../../src/features/onboarding/errors';
import { Button, FlowScreen, Note, OrDivider, TextField } from '../../src/ui';

/**
 * S02, part 1: mobile number. Indian numbers only (+91). The number is kept in memory for the code screen
 * and never saved on the phone (PRD 15.7).
 */
export default function PhoneScreen() {
  const t = useT();
  const send = useRequestOtp();
  const setOtp = useSession((s) => s.setOtp);
  const existing = useSession((s) => s.otp);
  const [digits, setDigits] = useState(existing?.phone.replace(/^\+91/, '') ?? '');
  const [invite, setInvite] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const e164 = normalizeIndianMobile(digits);
    if (!e164) {
      setError(t('onb.phone.invalid'));
      return;
    }
    setError(null);
    // Same number with a code still valid: go straight to the code screen instead of sending another SMS.
    if (existing && existing.phone === e164 && Date.now() - existing.sentAt < 5 * 60 * 1000) {
      router.push('/onboarding/otp');
      return;
    }
    send.mutate(e164, {
      onSuccess: (r) => {
        setOtp({ phone: e164, requestId: r.requestId, maskedPhone: r.maskedPhone, sentAt: Date.now(), resendInSec: r.resendInSec });
        router.push('/onboarding/otp');
      },
      onError: (e) => setError(otpErrorText(failureOf(e), t)),
    });
  };

  return (
    <FlowScreen
      fog
      step={{ n: STEP_NUMBER.phone, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.phone, total: TOTAL_STEPS }) }}
      onBack={() => backTo('/onboarding/welcome')}
      backLabel={t('onb.back')}
      title={t('onb.phone.title')}
      body={t('onb.phone.body')}
      footer={<Button label={t('onb.phone.send')} size="lg" full loading={send.isPending} disabled={digits.length < 10} onPress={submit} />}
    >
      <TextField
        label={t('onb.phone.label')}
        prefix="+91"
        value={digits}
        onChangeText={(v) => {
          setDigits(v.replace(/\D/g, '').slice(0, 10));
          if (error) setError(null);
        }}
        placeholder={t('onb.phone.placeholder')}
        keyboardType="phone-pad"
        autoComplete="tel-national"
        textContentType="telephoneNumber"
        maxLength={12}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={submit}
        error={error}
      />
      <Note icon="lock-closed">{t('onb.phone.privacy')}</Note>
      <OrDivider label={t('onb.phone.or')} />
      <TextField label={t('onb.phone.invite')} value={invite} onChangeText={(v) => setInvite(v.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16))} autoComplete="off" />
      <Button label={t('onb.phone.google')} variant="secondary" size="lg" full onPress={() => useToast.getState().show(t('onb.googleSoon'))} />
    </FlowScreen>
  );
}
