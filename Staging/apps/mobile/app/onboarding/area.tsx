import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { cityForPincode, color as colors, isPincode, PILOT_CITIES } from '@nel/shared';
import { useSession } from '../../src/state/session';
import { useT } from '../../src/lib/i18n';
import { approximateArea, openPhoneSettings } from '../../src/lib/location';
import { afterArea, backTo, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { Button, Card, Chip, FlowScreen, Note, PinDrop, Sheet, TextField, Txt } from '../../src/ui';

type Choice = { source: 'gps' | 'pincode' | 'city'; city: string; pincode?: string };

/** Internal label for places outside Karnataka and Tamil Nadu. */
const OUTSIDE = 'Other';

/**
 * S04: where do you grow? (PRD 3.1, 13.2, 15.7, 16.2). Approximate GPS, a pincode or a quick city pick all
 * become a city label on the phone; nothing finer is kept or shown. Skipping makes a browse-only account.
 */
export default function AreaScreen() {
  const t = useT();
  const draft = useSession((s) => s.draft);
  const setDraft = useSession((s) => s.setDraft);
  const saved = draft.area && draft.area.source !== 'skip' && draft.area.city ? (draft.area as Choice) : null;
  const [choice, setChoice] = useState<Choice | null>(saved);
  const [pin, setPin] = useState(saved?.source === 'pincode' ? saved.pincode ?? '' : '');
  const [pinError, setPinError] = useState<string | null>(null);
  const [gps, setGps] = useState<'idle' | 'finding' | 'denied' | 'failed'>('idle');
  const [browseSheet, setBrowseSheet] = useState(false);

  const label = (city: string) => (city === OUTSIDE ? t('onb.area.outsideLabel') : city);
  const source = { gps: t('onb.area.fromGps'), pincode: t('onb.area.fromPin'), city: t('onb.area.fromCity') };

  const locate = async () => {
    setGps('finding');
    // Tapping this is the person's choice to use location, so the consent switch follows it.
    if (draft.consents && !draft.consents.location) setDraft({ consents: { ...draft.consents, location: true } });
    const r = await approximateArea();
    if (!r.ok) {
      setGps(r.reason === 'denied' ? 'denied' : 'failed');
      return;
    }
    setGps('idle');
    setPin('');
    setPinError(null);
    setChoice({ source: 'gps', city: r.area.kind === 'outside' ? OUTSIDE : r.area.city });
  };

  const onPin = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setPin(digits);
    setPinError(null);
    if (digits.length < 6) {
      if (choice?.source === 'pincode') setChoice(null);
      return;
    }
    const hub = isPincode(digits) ? cityForPincode(digits) : null;
    if (!hub) {
      setPinError(t('onb.area.pinInvalid'));
      if (choice?.source === 'pincode') setChoice(null);
      return;
    }
    setChoice({ source: 'pincode', city: hub.city === 'Other' ? OUTSIDE : hub.city, pincode: digits });
  };

  const next = () => {
    if (!choice) return;
    setDraft({ area: choice });
    afterArea();
  };

  return (
    <FlowScreen
      fog
      step={{ n: STEP_NUMBER.area, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.area, total: TOTAL_STEPS }) }}
      onBack={() => backTo('/onboarding/permissions')}
      backLabel={t('onb.back')}
      title={t('onb.area.title')}
      body={t('onb.area.body')}
      footer={
        <>
          <Button label={t('onb.continue')} size="lg" full disabled={!choice} onPress={next} />
          <Button label={t('onb.area.browse')} variant="ghost" full onPress={() => setBrowseSheet(true)} />
        </>
      }
    >
      {choice ? (
        <Card tone="outline" accessibilityLabel={`${t('onb.area.youAre')}: ${label(choice.city)}. ${source[choice.source]}`}>
          <View style={styles.chosen}>
            <PinDrop playKey={`${choice.source}:${choice.city}`} lockLabel={t('onb.area.cityOnly')} />
            <View style={styles.flex}>
              <Txt variant="caption" tone="textMuted">{t('onb.area.youAre')}</Txt>
              <Txt variant="h3">{label(choice.city)}</Txt>
              <Txt variant="small" tone="textMuted">{source[choice.source]}</Txt>
            </View>
          </View>
          {choice.city === OUTSIDE ? <Txt variant="small" tone="textMuted">{t('onb.area.outside')}</Txt> : null}
        </Card>
      ) : null}

      <View style={styles.block}>
        <Button
          label={gps === 'finding' ? t('onb.area.finding') : t('onb.area.gps')}
          icon="location-outline"
          variant="secondary"
          size="lg"
          full
          loading={gps === 'finding'}
          onPress={locate}
        />
        {draft.consents && !draft.consents.location && gps === 'idle' ? <Txt variant="small" tone="textMuted">{t('onb.area.gpsHint')}</Txt> : null}
        {gps === 'denied' || gps === 'failed' ? (
          <View style={styles.warn} accessibilityLiveRegion="polite">
            <Txt variant="small">{gps === 'denied' ? t('onb.area.denied') : t('onb.area.failed')}</Txt>
            {gps === 'denied' && Platform.OS !== 'web' ? <Button label={t('onb.area.settings')} variant="ghost" onPress={openPhoneSettings} /> : null}
          </View>
        ) : null}
      </View>

      <TextField
        label={t('onb.area.pin')}
        value={pin}
        onChangeText={onPin}
        placeholder={t('onb.area.pinPlaceholder')}
        keyboardType="number-pad"
        autoComplete="postal-code"
        textContentType="postalCode"
        maxLength={6}
        helper={choice?.source === 'pincode' ? `${label(choice.city)} · ${t('onb.area.pinHelper')}` : t('onb.area.pinHelper')}
        error={pinError}
      />

      <View style={styles.block}>
        <Txt variant="smallStrong">{t('onb.area.cities')}</Txt>
        <View style={styles.chips}>
          {PILOT_CITIES.map((c) => (
            <Chip
              key={c}
              label={c}
              selected={choice?.source === 'city' && choice.city === c}
              onPress={() => {
                setPin('');
                setPinError(null);
                setChoice({ source: 'city', city: c });
              }}
            />
          ))}
        </View>
      </View>

      <Note icon="lock-closed">{`${t('onb.area.privateTitle')}. ${t('onb.area.privateBody')}`}</Note>

      <Sheet visible={browseSheet} onClose={() => setBrowseSheet(false)} title={t('onb.area.browseTitle')}>
        <Txt tone="textMuted">{t('onb.area.browseBody')}</Txt>
        <Button label={t('onb.area.browseNo')} full onPress={() => setBrowseSheet(false)} />
        <Button
          label={t('onb.area.browseYes')}
          variant="secondary"
          full
          onPress={() => {
            setBrowseSheet(false);
            setDraft({ area: { source: 'skip', city: null } });
            afterArea();
          }}
        />
      </Sheet>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { gap: 8 },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pin: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  warn: { gap: 4 },
});
