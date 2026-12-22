import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space, symptomsFor, type GrowDetail, type MessageKey, type Symptom } from '@nel/shared';
import { failureOf, useAskSos, useMe } from '../../services';
import { useToast } from '../../state/prefs';
import { useT } from '../../lib/i18n';
import { cityLabel } from '../../lib/place';
import { Button, ChoiceRow, Sheet, Txt } from '../../ui';

/**
 * Ask for help (Plant SOS, PRD 7.4): pick what you see, or Not sure, and ask. Followers who opted in and growers in
 * your city see the plant, its day and your city, never a finer place. Helpers can only send approved tips.
 */
export function SosAskSheet({ g, visible, preset, onClose }: { g: GrowDetail; visible: boolean; preset?: Symptom | null; onClose: () => void }) {
  const t = useT();
  const me = useMe();
  const ask = useAskSos();
  const [pick, setPick] = useState<Symptom | 'unsure' | null>(preset ?? null);
  const attempt = useRef(0);
  useEffect(() => { if (visible) setPick(preset ?? null); }, [visible, preset]);
  const options = symptomsFor(g.plantId, g.day);

  const send = () => {
    if (!pick) return;
    attempt.current += 1;
    ask.mutate({ growId: g.id, symptom: pick === 'unsure' ? null : pick, key: `${g.id}:sos:${attempt.current}` }, {
      onSuccess: () => { useToast.getState().show(t('sos.asked')); onClose(); },
      onError: (e) => useToast.getState().show(failureOf(e).message),
    });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('sos.askTitle')}>
      <View style={styles.body}>
        <View style={styles.list} accessibilityRole="radiogroup">
          {options.map((s) => (
            <ChoiceRow key={s} label={t(`doctor.sym.${s}` as MessageKey)} selected={pick === s} onPress={() => setPick(s)} />
          ))}
          <ChoiceRow label={t('sos.notSure')} selected={pick === 'unsure'} onPress={() => setPick('unsure')} />
        </View>
        <Txt variant="small" tone="textMuted">
          {me.data?.city ? t('sos.askBody', { city: cityLabel(me.data.city), day: g.day }) : t('sos.askBodyNoCity', { day: g.day })}
        </Txt>
        <Button label={t('sos.askConfirm')} icon="medkit" full disabled={!pick} loading={ask.isPending} onPress={send} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  list: { gap: space.xs },
});
