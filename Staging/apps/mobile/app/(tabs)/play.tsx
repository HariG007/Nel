import { useT } from '../../src/lib/i18n';
import { EmptyState, Screen } from '../../src/ui';

/** Keeps the final five-tab layout. Games are Phase 2 of the product roadmap (PRD 8). */
export default function PlayScreen() {
  const t = useT();
  return (
    <Screen nav="menu" title={t('tab.play')}>
      <EmptyState icon="game-controller-outline" title="Games arrive after launch" body="Spot the Difference, Virtual Garden, Seed Merge and Water Splash come in a later phase." />
    </Screen>
  );
}
