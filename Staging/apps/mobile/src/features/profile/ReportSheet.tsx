import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { REPORT_REASONS, space, type MessageKey, type ReportReason } from '@nel/shared';
import { failureOf, useReport } from '../../services';
import { useT } from '../../lib/i18n';
import { useToast } from '../../state/prefs';
import { Button, ChoiceRow, Note, Sheet, SheetFooter, SheetScrollView, SwitchRow, Txt } from '../../ui';

/** Report (PRD 16.6): one reason, optionally block too. "Someone may be at risk" shows who to call right away. */
export function ReportSheet({ visible, target, onClose, onBlock, hideBlock = false }: {
  visible: boolean; target: { id: string; name: string }; onClose: () => void; onBlock: () => void;
  /** Content (a Learning Hub item) has no one to block. */
  hideBlock?: boolean;
}) {
  const t = useT();
  const report = useReport();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [alsoBlock, setAlsoBlock] = useState(false);
  const key = useRef(`report:${target.id}:${Date.now().toString(36)}`);
  const close = () => { setReason(null); setAlsoBlock(false); onClose(); };
  const send = () => {
    if (!reason) return;
    report.mutate({ targetId: target.id, reason, key: key.current }, {
      onSuccess: () => {
        useToast.getState().show(t('report.done'));
        if (alsoBlock) onBlock();
        close();
      },
      onError: (e) => useToast.getState().show(failureOf(e).message),
    });
  };
  return (
    <Sheet visible={visible} onClose={close} title={t('report.title', { name: target.name })} scroll={false}>
      <SheetScrollView style={styles.scroll} contentContainerStyle={styles.sheet} showsVerticalScrollIndicator={false}>
        <View style={styles.list} accessibilityRole="radiogroup">
          {REPORT_REASONS.map((r) => (
            <ChoiceRow key={r} label={t(`report.reason.${r}` as MessageKey)} selected={reason === r} onPress={() => setReason(r)} />
          ))}
        </View>
        {reason === 'self_harm' ? (
          <Note icon="alert-circle-outline">{`${t('report.helpTitle')} ${t('report.helpBody')}`}</Note>
        ) : null}
        {hideBlock ? null : <SwitchRow label={t('report.alsoBlock', { name: target.name })} value={alsoBlock} onChange={setAlsoBlock} />}
        <Txt variant="small" tone="textMuted">{t('grower.reportSub')}</Txt>
      </SheetScrollView>
      {/* The button stays in view however long the list is (Large text, Tamil, Kannada). */}
      <SheetFooter style={styles.footer}>
        <Button label={t('report.send')} variant="danger" full disabled={!reason} loading={report.isPending} onPress={send} />
      </SheetFooter>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.xs },
  sheet: { gap: space.md },
  scroll: { flexGrow: 0, flexShrink: 1 },
  footer: { paddingTop: space.sm },
});
