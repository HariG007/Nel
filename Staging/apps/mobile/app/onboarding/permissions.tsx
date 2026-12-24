import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ConsentKey, MessageKey } from '@nel/shared';
import { useSession, type ConsentChoice } from '../../src/state/session';
import { useT } from '../../src/lib/i18n';
import { afterPermissions, backTo, STEP_NUMBER, TOTAL_STEPS } from '../../src/features/onboarding/flow';
import { Button, FlowScreen, ListGroup, Note, SwitchRow, type IconName } from '../../src/ui';

const ROWS: Array<{ key: ConsentKey; icon: IconName }> = [
  { key: 'camera', icon: 'camera-outline' },
  { key: 'location', icon: 'location-outline' },
  { key: 'notifications', icon: 'bell-outline' },
  { key: 'storage', icon: 'photo-library-outline' },
];

/**
 * S03, part 2: what Nel may use (PRD 15.3). Separate switches, all off until the person turns them on,
 * each with one plain line on why. Camera is needed only to grow; watching works without any of them.
 * The phone's own permission prompt appears later, when a feature first needs it.
 */
export default function PermissionsScreen() {
  const t = useT();
  const draft = useSession((s) => s.draft);
  const setDraft = useSession((s) => s.setDraft);
  const [c, setC] = useState<ConsentChoice>(draft.consents ?? { camera: false, location: false, notifications: false, storage: false });
  const [share, setShare] = useState(draft.sharePhotos);

  return (
    <FlowScreen
      fog
      step={{ n: STEP_NUMBER.permissions, total: TOTAL_STEPS, label: t('onb.step', { n: STEP_NUMBER.permissions, total: TOTAL_STEPS }) }}
      onBack={() => backTo('/onboarding/about')}
      backLabel={t('onb.back')}
      title={t('onb.perm.title')}
      body={t('onb.perm.body')}
      footer={
        <Button
          label={t('onb.continue')}
          size="lg"
          full
          onPress={() => {
            setDraft({ consents: c, sharePhotos: share });
            afterPermissions();
          }}
        />
      }
    >
      <ListGroup>
        {ROWS.map((r) => (
          <SwitchRow
            key={r.key}
            icon={r.icon}
            label={t(`onb.perm.${r.key}` as MessageKey)}
            body={t(`onb.perm.${r.key}Body` as MessageKey)}
            tag={r.key === 'camera' ? t('onb.perm.needed') : undefined}
            value={c[r.key]}
            leaf
            onChange={(v) => setC({ ...c, [r.key]: v })}
          />
        ))}
      </ListGroup>
      {!c.camera ? <Note icon="info-outline">{t('onb.perm.noCamera')}</Note> : null}
      <SwitchRow icon="eye-outline" label={t('onb.perm.share')} body={t('onb.perm.shareBody')} value={share} leaf onChange={setShare} />
      <Note icon="lock-closed">{t('onb.perm.later')}</Note>
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
});
