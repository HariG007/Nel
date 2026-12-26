import { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, View } from 'react-native';
import { normalizeIndianMobile, OTP, color as colors, radius, space } from '@nel/shared';
import { useRequestOtp, useVerifyOtp, failureOf } from '../../src/services';
import { useSession, type OtpDraft } from '../../src/state/session';
import { useToast } from '../../src/state/prefs';
import { useT } from '../../src/lib/i18n';
import { afterSignIn, backTo } from '../../src/features/onboarding/flow';
import { otpErrorText } from '../../src/features/onboarding/errors';
import { Button, Card, FlowScreen, Icon, Note, OtpInput, Reveal, TextField, Txt } from '../../src/ui';

const clock = (s: number) => `0:${String(Math.max(0, s)).padStart(2, '0')}`;
/** A code asked for this recently, for the same number, is used again instead of sending another SMS. */
const REUSE_MS = 5 * 60 * 1000;

/**
 * S02: sign in, on one screen (founder's pick A, 25 Dec 2026). Number first; once the code is sent the number folds
 * into a small card with Edit and six boxes take its place. SMS autofill and paste fill them, and the code checks
 * itself on the last digit: no Verify button. The invite code waits behind a small link. Sign-in is not a counted
 * step: the steps start at About you.
 *
 * Safety is the server's (PRD 14.3, 16.1): the code is checked there, short-lived and limited per number, device and
 * address. Here, quick checks only: an Indian mobile number, one request at a time, a wrong code counting down, five
 * wrong codes locking it, and resend after the timer. The number lives in memory only, never on the phone (PRD 15.7).
 */
export default function SignInScreen() {
  const t = useT();
  const otp = useSession((s) => s.otp);
  const setOtp = useSession((s) => s.setOtp);
  const signIn = useSession((s) => s.signIn);
  const stage = useSession((s) => s.stage);
  const send = useRequestOtp();
  const verify = useVerifyOtp();

  const [digits, setDigits] = useState(otp?.phone.replace(/^\+91/, '') ?? '');
  const [numberError, setNumberError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invite, setInvite] = useState('');
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(0);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [ok, setOk] = useState(false);
  const [now, setNow] = useState(Date.now());
  // The code asked for before Edit, so coming back to the same number does not send another SMS.
  const last = useRef<OtpDraft | null>(null);
  const leaving = useRef(false);
  const done = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (done.current) clearTimeout(done.current); }, []);

  const codeStep = !!otp;
  const left = otp ? Math.ceil((otp.sentAt + otp.resendInSec * 1000 - now) / 1000) : 0;
  useEffect(() => {
    if (left <= 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [left > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetCode = () => { setCode(''); setWrong(0); setCodeError(null); setLocked(false); setOk(false); };

  // Edit (and Back on the code step) folds the code away and opens the number again.
  const edit = () => {
    if (verify.isPending || ok) return;
    last.current = otp;
    resetCode();
    setOtp(null);
  };

  // Android's Back on the code step goes back to the number, like the screen's own Back.
  useEffect(() => {
    if (Platform.OS !== 'android' || !codeStep) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { edit(); return true; });
    return () => sub.remove();
  }); // re-registered each render so it always sees the current code

  if (stage !== 'new') return null;

  const sendCode = () => {
    if (send.isPending) return;
    const e164 = normalizeIndianMobile(digits);
    if (!e164) { setNumberError(t('onb.phone.invalid')); return; }
    setNumberError(null);
    const prev = last.current;
    if (prev && prev.phone === e164 && Date.now() - prev.sentAt < REUSE_MS) {
      resetCode();
      setNow(Date.now());
      setOtp(prev);
      return;
    }
    send.mutate(e164, {
      onSuccess: (r) => {
        resetCode();
        setNow(Date.now());
        setOtp({ phone: e164, requestId: r.requestId, maskedPhone: r.maskedPhone, sentAt: Date.now(), resendInSec: r.resendInSec });
      },
      onError: (e) => setNumberError(otpErrorText(failureOf(e), t)),
    });
  };

  const check = (value: string) => {
    if (!otp || value.length !== OTP.length || verify.isPending || locked || ok) return;
    setCodeError(null);
    verify.mutate(
      { requestId: otp.requestId, code: value },
      {
        onSuccess: (s) => {
          // The boxes turn green in a wave, then the first step.
          setOk(true);
          done.current = setTimeout(() => {
            if (leaving.current) return;
            leaving.current = true;
            signIn(s.userId);
            useToast.getState().show(t('onb.signedIn'));
            afterSignIn();
          }, 620);
        },
        onError: (e) => {
          const f = failureOf(e);
          setCode('');
          if (f.code === 'otp_wrong') {
            const n = wrong + 1;
            setWrong(n);
            setCodeError(t('onb.otp.wrong', { count: Math.max(0, OTP.maxAttempts - n) }));
          } else if (f.code === 'otp_locked') {
            setLocked(true);
          } else {
            setCodeError(otpErrorText(f, t));
          }
        },
      },
    );
  };

  const again = () => {
    if (!otp || send.isPending) return;
    send.mutate(otp.phone, {
      onSuccess: (r) => {
        setOtp({ ...otp, requestId: r.requestId, maskedPhone: r.maskedPhone, sentAt: Date.now(), resendInSec: r.resendInSec });
        setNow(Date.now());
        resetCode();
        useToast.getState().show(t('onb.otp.resent'));
      },
      onError: (e) => setCodeError(otpErrorText(failureOf(e), t)),
    });
  };

  if (codeStep && otp) {
    return (
      <FlowScreen
        watermark={t('onb.wm.hello')}
        onBack={edit}
        backLabel={t('onb.otp.editA11y')}
        title={t('onb.otp.title')}
        body={t('onb.otp.auto')}
      >
        <Reveal key="code">
          <View style={styles.gap}>
            <Card style={styles.sent}>
              <View style={styles.tick}><Icon name="checkmark" size={16} tone="accentText" /></View>
              <View style={styles.flex}>
                <Txt variant="caption" tone="textMuted">{t('onb.otp.sentLabel')}</Txt>
                <Txt variant="bodyStrong" testID="onb-sent-to">{otp.maskedPhone}</Txt>
              </View>
              <Pressable
                onPress={edit}
                disabled={verify.isPending || ok}
                accessibilityRole="button"
                accessibilityLabel={t('onb.otp.editA11y')}
                hitSlop={12}
                testID="onb-edit-number"
                style={({ pressed }) => [styles.edit, pressed && styles.pressed]}
              >
                <Txt variant="smallStrong" tone="accentText">{t('onb.otp.edit')}</Txt>
              </Pressable>
            </Card>

            <OtpInput value={code} onChange={(v) => { setCode(v); if (codeError) setCodeError(null); }} onComplete={check} label={t('onb.otp.label')} error={!!codeError} success={ok} disabled={locked || ok} />

            {ok ? (
              <View style={styles.row} accessibilityLiveRegion="polite">
                <Icon name="checkmark" size={16} tone="accentText" />
                <Txt variant="smallStrong" tone="accentText">{t('onb.otp.verified')}</Txt>
              </View>
            ) : codeError ? (
              <View style={styles.row} accessibilityLiveRegion="polite">
                <Icon name="alert-circle-outline" size={16} tone="danger" />
                <Txt variant="small" tone="danger" style={styles.flex}>{codeError}</Txt>
              </View>
            ) : null}

            {locked ? (
              <Card tone="outline">
                <Txt variant="bodyStrong">{t('onb.otp.lockedTitle')}</Txt>
                <Txt variant="small" tone="textMuted">{t('onb.otp.lockedBody')}</Txt>
              </Card>
            ) : null}

            {ok ? null : left > 0 ? (
              <View style={styles.row}>
                <Icon name="time-outline" size={15} tone="textMuted" />
                <Txt variant="small" tone="textMuted" accessibilityLiveRegion="polite">{t('onb.otp.resendIn', { time: clock(left) })}</Txt>
              </View>
            ) : (
              <View style={styles.start}>
                <Button label={t('onb.otp.resend')} variant={locked ? 'primary' : 'secondary'} loading={send.isPending} onPress={again} />
              </View>
            )}

            <Note icon="info-outline">{t('onb.otp.demo')}</Note>
          </View>
        </Reveal>
      </FlowScreen>
    );
  }

  return (
    <FlowScreen
      watermark={t('onb.wm.hello')}
      onBack={() => backTo('/onboarding/welcome')}
      backLabel={t('onb.back')}
      title={t('onb.phone.title')}
      body={t('onb.phone.body')}
      footer={
        <>
          <Button label={t('onb.phone.send')} size="lg" full loading={send.isPending} disabled={digits.length < 10} onPress={sendCode} />
          <Button label={t('onb.phone.google')} variant="ghost" full onPress={() => useToast.getState().show(t('onb.googleSoon'))} />
        </>
      }
    >
      <Reveal key="number">
        <View style={styles.gap}>
          <TextField
            label={t('onb.phone.label')}
            prefix="+91"
            value={digits}
            onChangeText={(v) => {
              setDigits(v.replace(/\D/g, '').slice(0, 10));
              if (numberError) setNumberError(null);
            }}
            placeholder={t('onb.phone.placeholder')}
            keyboardType="phone-pad"
            autoComplete="tel-national"
            textContentType="telephoneNumber"
            maxLength={12}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={sendCode}
            error={numberError}
          />
          <Note icon="lock-closed">{t('onb.phone.privacy')}</Note>
          {inviteOpen ? (
            <Reveal>
              <TextField label={t('onb.phone.invite')} value={invite} onChangeText={(v) => setInvite(v.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16))} autoComplete="off" autoFocus />
            </Reveal>
          ) : (
            <Pressable onPress={() => setInviteOpen(true)} accessibilityRole="button" accessibilityLabel={t('onb.phone.inviteLink')} hitSlop={10} testID="onb-invite-link" style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
              <Txt variant="smallStrong" tone="accentText">{t('onb.phone.inviteLink')}</Txt>
            </Pressable>
          )}
        </View>
      </Reveal>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: space.md },
  sent: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tick: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  edit: { paddingVertical: space.xs, paddingHorizontal: space.sm, borderRadius: radius.pill },
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  start: { alignItems: 'flex-start' },
  link: { alignSelf: 'flex-start', paddingVertical: space.xs },
});
