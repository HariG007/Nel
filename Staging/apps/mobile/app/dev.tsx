import { useQueryClient } from '@tanstack/react-query';
import { LOCALES, LOCALE_LABEL, type Scenario } from '@nel/shared';
import { service } from '../src/services';
import { usePrefs, useToast } from '../src/state/prefs';
import { Button, Card, Chip, Row, Screen, Section, Txt } from '../src/ui';

const SCENARIOS: Array<{ key: Scenario; label: string }> = [
  { key: 'normal', label: 'Normal' },
  { key: 'slow', label: 'Loading' },
  { key: 'empty', label: 'Empty' },
  { key: 'error', label: 'Error' },
  { key: 'offline', label: 'Offline' },
  { key: 'suspended', label: 'Account paused' },
];

/** Staging only: flips sample-data states and accessibility settings on the phone. Removed from production builds in Phase 8. */
export default function DevPanel() {
  const qc = useQueryClient();
  const p = usePrefs();
  return (
    <Screen underHeader withTabBar={false}>
      <Txt tone="textMuted">Changes apply to every screen right away. Go back and look at My Garden, Watch and Profile.</Txt>
      <Section title="Sample data state">
        <Row wrap gap={8}>
          {SCENARIOS.map((s) => <Chip key={s.key} label={s.label} selected={p.scenario === s.key} onPress={() => p.setScenario(s.key)} />)}
        </Row>
      </Section>
      <Section title="Language">
        <Row wrap gap={8}>
          {LOCALES.map((l) => <Chip key={l} label={LOCALE_LABEL[l]} selected={p.locale === l} onPress={() => p.setLocale(l)} />)}
        </Row>
        <Txt variant="small" tone="textMuted">Tamil and Kannada are draft translations until native speakers review them.</Txt>
      </Section>
      <Section title="Accessibility">
        <Row wrap gap={8}>
          <Chip label="Large text" icon="text-outline" selected={p.largeText} onPress={() => p.setLargeText(!p.largeText)} />
          <Chip label="Lite mode" icon="flash-off-outline" selected={p.lite} onPress={() => p.setLite(!p.lite)} />
        </Row>
      </Section>
      <Card tone="outline">
        <Txt variant="bodyStrong">Reset sample data</Txt>
        <Txt variant="small" tone="textMuted">Puts the sample garden, profile and feed back to the start.</Txt>
        <Button
          label="Reset"
          variant="secondary"
          onPress={() => {
            service.reset();
            p.setScenario('normal');
            qc.invalidateQueries().catch(() => undefined);
            useToast.getState().show('Sample data reset');
          }}
        />
      </Card>
    </Screen>
  );
}
