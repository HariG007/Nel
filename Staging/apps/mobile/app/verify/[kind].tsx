import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { isVerified, maskContact, normalizeContact, VERIFY, type ContactKind } from '@nel/shared';
import { failureOf, useConfirmContactCode, useMe, useRequestContactCode, type ServiceFailure } from '../../src/services';
import { useT } from '../../src/lib/i18n';
import { successFeedback } from '../../src/lib/haptics';
import { otpErrorText } from '../../src/features/onboarding/errors';
import { usePrefs, useToast } from '../../src/state/prefs';
import { Button, Card, FlowScreen, Icon, Note, OtpInput, TextField, Txt } from '../../src/ui';

const clock = (s: number) => `0:${String(Math.max(0, s)).padStart(2, '0')}`;

type Sent = { requestId: string; value: string; masked: string; sentAt: number; resendInSec: number };

/**
 * S46b Confirm a number or an email (PRD 14.3 rules): type it, get a 6-digit code, enter it. The code submits
 * itself when complete, a new one can be asked for after 30 seconds, five wrong tries lock it, and at most five
 * codes go out a day. The value is checked here for shape and again by the server, which alone decides; only the
 * masked value is ever shown back.
 */
export default function VerifyContact() {
  const t = useT();
  const lite = usePrefs((s) => s.lite);
  const { kind: raw } = useLocalSearchParams<{ kind: string }>();
  const kind: ContactKind | null = raw === 'phone' || raw === 'email' ? raw : null;
  const me = useMe();
  const send = useRequestContactCode();
  const confirm = useConfirmContactCode();
  const c = me.data?.contact;

  // Start from what is on record but not yet confirmed (a confirmed one is changed by typing a new one).
  const onRecord = c && kind ? (kind === 'phone' ? c.phone : c.email) : null;
  const confirmedOnRecord = !!onRecord && !!c && (kind === 'phone' ? c.phoneVerified : c.emailVerified);
  const [value, setValue] = useState('');
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !c) return;
    seeded.current = true;
    if (onRecord && !confirmedOnRecord) setValue(kind === 'phone' ? onRecord.replace(/^\+91/, '') : onRecord);
  }, [c, onRecord, confirmedOnRecord, kind]);

  const [step, setStep] = useState<'enter' | 'code'>('enter');
  const [sent, setSent] = useState<Sent | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [wrong, setWrong] = useState(0);
  const [locked, setLocked] = useState(false);
  const [ok, setOk] = useState(false);
  const [now, setNow] = useState(Date.now());
  const left = sent ? Math.ceil((sent.sentAt + sent.resendInSec * 1000 - now) / 1000) : 0;
  useEffect(() => {
    if (left <= 0) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [left > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (leaving.current) clearTimeout(leaving.current); }, []);

  if (!kind) return <Redirect href="/verify" />;

  const words = (f: ServiceFailure): string => {
    switch (f.code) {
      case 'email_invalid': return t('vf.emailInvalid');
      case 'contact_taken': return t('vf.taken');
      case 'already_verified': return t('vf.same');
      case 'code_daily_cap': return t('vf.cap');
      default: return otpErrorText(f, t);
    }
  };

  const request = (v: string, again: boolean) => {
    if (send.isPending) return;
    send.mutate({ kind, value: v }, {
      onSuccess: (r) => {
        setSent({ requestId: r.requestId, value: v, masked: r.masked, sentAt: Date.now(), resendInSec: r.resendInSec });
        setNow(Date.now());
        setCode('');
        setWrong(0);
        setLocked(false);
        setError(null);
        setStep('code');
        if (again) useToast.getState().show(t('onb.otp.resent'), 'done');
      },
      onError: (e) => setError(words(failureOf(e))),
    });
  };

  const submitValue = () => {
    const v = normalizeContact(kind, value);
    if (!v) { setError(t(kind === 'phone' ? 'onb.phone.invalid' : 'vf.emailInvalid')); return; }
    if (confirmedOnRecord && v === onRecord) { setError(t('vf.same')); return; }
    setError(null);
    // The same value with a code still valid: back to the code instead of sending another.
    if (sent && sent.value === v && Date.now() - sent.sentAt < VERIFY.expirySec * 1000 && !locked) { setStep('code'); return; }
    request(v, false);
  };

  const submitCode = (v: string) => {
    if (!sent || v.length !== VERIFY.length || confirm.isPending || locked || ok) return;
    setError(null);
    confirm.mutate({ requestId: sent.requestId, code: v }, {
      onSuccess: (m) => {
        setOk(true);
        successFeedback(lite);
        const all = isVerified(m.contact);
        leaving.current = setTimeout(() => {
          useToast.getState().show(all ? t('vf.nowVerified') : t(kind === 'phone' ? 'vf.donePhone' : 'vf.doneEmail'), 'done');
          if (router.canGoBack()) router.back(); else router.replace('/verify');
        }, 560);
      },
      onError: (e) => {
        const f = failureOf(e);
        setCode('');
        if (f.code === 'otp_wrong') {
          const n = wrong + 1;
          setWrong(n);
          setError(t('onb.otp.wrong', { count: VERIFY.maxAttempts - n }));
        } else if (f.code === 'otp_locked') {
          setLocked(true);
          setError(null);
        } else {
          setError(words(f));
        }
      },
    });
  };

  const back = () => {
    if (step === 'code' && !ok) { setStep('enter'); setError(null); setCode(''); return; }
    if (router.canGoBack()) router.back(); else router.replace('/verify');
  };

  const errorLine = error ? (
    <View style={styles.msg} accessibilityLiveRegion="polite">
      <Icon name="alert-circle-outline" size={16} tone="danger" />
      <Txt variant="small" tone="danger" style={styles.flex}>{error}</Txt>
    </View>
  ) : null;

  if (step === 'code' && sent) {
    return (
      <FlowScreen
        onBack={back}
        backLabel={t('onb.back')}
        title={t('vf.codeTitle')}
        body={t('vf.sentTo', { to: sent.masked })}
        footer={
          <>
            <Button label={t('vf.verify')} size="lg" full loading={confirm.isPending} disabled={code.length !== VERIFY.length || locked || ok} onPress={() => submitCode(code)} />
            <Button label={t('vf.change')} variant="ghost" full onPress={back} />
          </>
        }
      >
        <OtpInput value={code} onChange={(v) => { setCode(v); if (error) setError(null); }} onComplete={submitCode} label={t('onb.otp.label')} error={!!error} success={ok} disabled={locked || ok} />
        {errorLine}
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
            <Button label={t('onb.otp.resend')} variant={locked ? 'primary' : 'secondary'} loading={send.isPending} onPress={() => request(sent.value, true)} />
          )}
        </View>
        <Txt variant="small" tone="textMuted">{t(kind === 'phone' ? 'onb.otp.noSms' : 'vf.noEmail')}</Txt>
        <Note icon="info-outline">{t('onb.otp.demo')}</Note>
      </FlowScreen>
    );
  }

  const isPhone = kind === 'phone';
  return (
    <FlowScreen
      onBack={back}
      backLabel={t('onb.back')}
      title={t(isPhone ? 'vf.phoneTitle' : 'vf.emailTitle')}
      body={t(isPhone ? 'vf.phoneBody' : 'vf.emailBody')}
      footer={<Button label={t('vf.send')} size="lg" full loading={send.isPending} disabled={isPhone ? value.length < 10 : value.trim().length < 6} onPress={submitValue} />}
    >
      {confirmedOnRecord && onRecord ? (
        <View style={styles.current} accessible accessibilityLabel={`${t('vf.current')}: ${maskContact(kind, onRecord)}. ${t('vf.confirmed')}`}>
          <Icon name="verified" size={16} tone="accent" />
          <Txt variant="small" tone="textMuted" style={styles.flex}>{t('vf.current')}: {maskContact(kind, onRecord)}</Txt>
        </View>
      ) : null}
      {isPhone ? (
        <TextField
          label={t('onb.phone.label')}
          prefix="+91"
          value={value}
          onChangeText={(v) => { setValue(v.replace(/\D/g, '').slice(0, 10)); if (error) setError(null); }}
          keyboardType="number-pad"
          maxLength={10}
          autoComplete="tel"
          textContentType="telephoneNumber"
          returnKeyType="done"
          onSubmitEditing={submitValue}
          error={error}
          autoFocus
          testID="verify-input"
        />
      ) : (
        <TextField
          label={t('vf.emailLabel')}
          placeholder={t('vf.emailPh')}
          value={value}
          onChangeText={(v) => { setValue(v.replace(/\s/g, '').slice(0, 254)); if (error) setError(null); }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={submitValue}
          maxLength={254}
          error={error}
          autoFocus
          testID="verify-input"
        />
      )}
      <Note icon="lock-closed-outline">{t('vf.privacyShort')}</Note>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  msg: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: -8 },
  resend: { alignItems: 'flex-start' },
  current: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
