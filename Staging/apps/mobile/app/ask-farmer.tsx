import { Stack } from 'expo-router';
import { useQnaBoard } from '../src/services';
import { useT } from '../src/lib/i18n';
import { Screen } from '../src/ui';
import { AskPanel } from '../src/features/learn/AskPanel';

/**
 * Ask a farmer on its own (links, notifications). In the app it lives as a tab of the Learning Hub (30 Dec 2026);
 * both show the same board (see AskPanel).
 */
export default function AskFarmerScreen() {
  const t = useT();
  const board = useQnaBoard();
  return (
    <>
      <Stack.Screen options={{ title: t('qna.title') }} />
      <Screen withTabBar={false} underHeader onRefresh={() => board.refetch()} refreshing={board.isRefetching}>
        <AskPanel />
      </Screen>
    </>
  );
}
