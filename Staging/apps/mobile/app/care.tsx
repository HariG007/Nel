import { useMe } from '../src/services';
import { CarePage } from '../src/features/care/CarePage';
import { Screen } from '../src/ui';

/** Care, opened from the Garden header's Care button. */
export default function CareScreen() {
  const me = useMe();
  return (
    <Screen flush underHeader withTabBar={false}>
      <CarePage me={me.data} />
    </Screen>
  );
}
