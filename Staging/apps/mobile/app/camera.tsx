import { useState } from 'react';
import { router } from 'expo-router';
import { Button, Chip, EmptyState, PermissionState, Row, Screen } from '../src/ui';

/** Placeholder until Phase 2 (live camera needs a development build). Shows the permission-denied state too. */
export default function CameraScreen() {
  const [denied, setDenied] = useState(false);
  return (
    <Screen withTabBar={false}>
      <Row wrap gap={8}>
        <Chip label="Camera allowed" selected={!denied} onPress={() => setDenied(false)} />
        <Chip label="Camera denied" selected={denied} onPress={() => setDenied(true)} />
      </Row>
      {denied ? (
        <PermissionState kind="camera" />
      ) : (
        <EmptyState icon="camera-outline" title="Live camera arrives in Phase 2" body="Daily snaps use the live camera with a ghost outline of yesterday's tray. Gallery uploads are never allowed." />
      )}
      <Button label="Close" variant="secondary" full onPress={() => (router.canGoBack() ? router.back() : router.replace('/garden'))} />
    </Screen>
  );
}
