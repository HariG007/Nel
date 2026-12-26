import { useMe } from '../src/services';
import { CarePage } from '../src/features/care/CarePage';
import { Screen } from '../src/ui';

/** Care, opened from the side panel (it moved there from the Garden header on 27 Dec 2026). */
export default function CareScreen() {
  const me = useMe();
  return (
    <Screen flush underHeader withTabBar={false}>
      <CarePage me={me.data} />
    </Screen>
  );
}
