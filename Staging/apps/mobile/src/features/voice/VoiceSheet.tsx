import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { istDayKey, space, VOICE_MAX, type GrowDetail, type MessageKey } from '@nel/shared';
import { failureOf, useSetVoice } from '../../services';
import { useT } from '../../lib/i18n';
import { useToast } from '../../state/prefs';
import { Button, Sheet, SwitchRow, TextField } from '../../ui';

/**
 * Your plant's voice (PRD 6.8): turn the daily line on or off, or write today's line yourself. Leaving it empty keeps
 * the automatic line; "Use the automatic line" removes your own.
 */
export function VoiceSheet({ g, visible, onClose }: { g: GrowDetail; visible: boolean; onClose: () => void }) {
  const t = useT();
  const toast = useToast((s) => s.show);
  const setVoice = useSetVoice();
  const [text, setText] = useState(g.voice.today ?? '');
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  useEffect(() => { if (visible) { setText(g.voice.today ?? ''); setError(null); } }, [visible, g.voice.today]);
  const todayKey = istDayKey(new Date());
  const auto = g.days.find((d) => d.date === todayKey)?.caption ?? null;
  const key = () => `voice:${g.id}:${Date.now().toString(36)}:${++seq.current}`;
  const fail = (e: unknown) => {
    const f = failureOf(e);
    const reason = f.code?.replace('voice_', '');
    setError(reason === 'too_long' || reason === 'contact' || reason === 'empty' ? t(`voice.err.${reason}` as MessageKey) : f.message);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('voice.title')}>
      <SwitchRow
        icon="chat-outline"
        label={t('voice.on')}
        body={t('voice.onBody')}
        value={g.voice.on}
        disabled={setVoice.isPending}
        onChange={(on) => setVoice.mutate({ growId: g.id, on, key: key() }, {
          onSuccess: () => toast(on ? t('voice.onToast') : t('voice.offToast')),
          onError: fail,
        })}
      />
      {g.voice.on ? (
        <View style={styles.body}>
          <TextField
            label={t('voice.today')}
            value={text}
            onChangeText={(v) => { setText(v); setError(null); }}
            placeholder={g.voice.today ? undefined : auto ?? undefined}
            helper={t('voice.todayHint')}
            error={error}
            maxLength={VOICE_MAX + 20}
          />
          <Button
            label={t('voice.save')}
            full
            disabled={!text.trim() || text.trim() === g.voice.today}
            loading={setVoice.isPending}
            onPress={() => setVoice.mutate({ growId: g.id, today: text, key: key() }, { onSuccess: () => { toast(t('voice.saved')); onClose(); }, onError: fail })}
          />
          {g.voice.today ? (
            <Button
              label={t('voice.auto')}
              variant="ghost"
              full
              onPress={() => setVoice.mutate({ growId: g.id, today: null, key: key() }, { onSuccess: () => { setText(''); toast(t('voice.autoToast')); }, onError: fail })}
            />
          ) : null}
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
});
