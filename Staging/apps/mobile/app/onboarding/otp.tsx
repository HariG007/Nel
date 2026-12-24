import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { OTP } from '@nel/shared';
import { useRequestOtp, useVerifyOtp, failureOf } from '../../src/services';
import { useSession } from '../../src/state/session';
import { useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { afterSignIn, backTo, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { otpErrorText } from '../../src/features/onboarding/errors';
import { Button, Card, FlowScreen, Icon, Note, OtpInput, Txt } from '../../src/ui';

const clock = (s: number) => `0:${String(Math.max(0, s)).padStart(2, '0')}`;

/**
 * S02, part 2: the 6-digit code (PRD 14.3, 16.1). SMS autofill and paste work; the code submits itself when
 * complete. Resend unlocks after 30 seconds; wrong codes count down; five wrong codes lock this code.
 */
export default function OtpScreen() {
  const t = useT();
  const otp = useSession((s) => s.otp);
  const setOtp = useSession((s) => s.setOtp);
  const signIn = useSession((s) => s.signIn);
  const stage = useSession((s) => s.stage);
  const verify = useVerifyOtp();
  const [ok, setOk] = useState(false);
  const resend = useRequestOtp();
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [now, setNow] = useState(Date.now());

  const left = otp ? Math.ceil((otp.sentAt + otp.resendInSec * 1000 - now) / 1000) : 0;
  useEffect(() => {
    if (left <= 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [left > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  if (stage !== 'new') return null;
  if (!otp) return <Redirect href="/onboarding/phone" />;

  const submit = (value: string) => {
    if (value.length !== OTP.length || verify.isPending || locked) return;
    setError(null);
    verify.mutate(
      { requestId: otp.requestId, code: value },
      {
        onSuccess: (s) => {
          // The boxes turn green in a wave, then the next screen.
          setOk(true);
          setTimeout(() => {
            signIn(s.userId);
            useToast.getState().show(t('onb.signedIn'));
            afterSignIn();
          }, 520);
        },
        onError: (e) => {
          const f = failureOf(e);
          setCode('');
          if (f.code === 'otp_wrong') {
            const n = wrong + 1;
            setWrong(n);
            setError(t('onb.otp.wrong', { count: OTP.maxAttempts - n }));
          } else if (f.code === 'otp_locked') {
            setLocked(true);
            setError(null);
          } else {
            setError(otpErrorText(f, t));
          }
        },
      },
    );
  };

  const again = () => {
    resend.mutate(otp.phone, {
      onSuccess: (r) => {
        setOtp({ ...otp, requestId: r.requestId, maskedPhone: r.maskedPhone, sentAt: Date.now(), resendInSec: r.resendInSec });
        setNow(Date.now());
        setCode('');
        setWrong(0);
        setLocked(false);
        setError(null);
        useToast.getState().show(t('onb.otp.resent'));
      },
      onError: (e) => setError(otpErrorText(failureOf(e), t)),
    });
  };

  return (
    <FlowScreen
      fog
      step={{ n: STEP_NUMBER.otp, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.otp, total: TOTAL_STEPS }) }}
      onBack={() => backTo('/onboarding/phone')}
      backLabel={t('onb.back')}
      title={t('onb.otp.title')}
      body={t('onb.otp.sentTo', { phone: otp.maskedPhone })}
      footer={
        <>
          <Button label={t('onb.otp.verify')} size="lg" full loading={verify.isPending} disabled={code.length !== OTP.length || locked} onPress={() => submit(code)} />
          <Button
            label={t('onb.otp.change')}
            variant="ghost"
            full
            onPress={() => {
              setOtp(null);
              backTo('/onboarding/phone');
            }}
          />
        </>
      }
    >
      <OtpInput value={code} onChange={(v) => { setCode(v); if (error) setError(null); }} onComplete={submit} label={t('onb.otp.label')} error={!!error} success={ok} disabled={locked} />

      {error ? (
        <View style={styles.msg} accessibilityLiveRegion="polite">
          <Icon name="alert-circle-outline" size={16} tone="danger" />
          <Txt variant="small" tone="danger" style={styles.flex}>{error}</Txt>
        </View>
      ) : null}

      {locked ? (
        <Card tone="outline">
          <Txt variant="bodyStrong">{t('onb.otp.lockedTitle')}</Txt>
          <Txt variant="small" tone="textMuted">{t('onb.otp.lockedBody')}</Txt>
        </Card>
      ) : null}

      <View style={styles.resend}>
        {left > 0 ? (
          <Txt variant="small" tone="textMuted" accessibilityLiveRegion="polite">{t('onb.otp.resendIn', { time: clock(left) })}</Txt>
        ) : (
          <Button label={t('onb.otp.resend')} variant={locked ? 'primary' : 'secondary'} loading={resend.isPending} onPress={again} />
        )}
      </View>

      <Txt variant="small" tone="textMuted">{t('onb.otp.noSms')}</Txt>
      <Note icon="info-outline">{t('onb.otp.demo')}</Note>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  msg: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: -8 },
  resend: { alignItems: 'flex-start' },
});
