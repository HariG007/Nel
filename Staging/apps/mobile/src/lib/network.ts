import { NetworkStateType, useNetworkState } from 'expo-network';
import type { Connection } from '@nel/shared';
import { usePrefs } from '../state/prefs';

/**
 * Wifi, mobile data, offline or unknown, kept live. Data saver autoplays only on wifi (PRD 6.1); the preview can
 * pretend to be on mobile data. Unknown counts as not wifi, so data saver never spends data by guessing.
 */
export function useConnection(): Connection {
  const state = useNetworkState();
  const pretend = usePrefs((s) => s.pretendCellular);
  if (pretend) return 'cellular';
  if (state.isConnected === false) return 'offline';
  switch (state.type) {
    case NetworkStateType.WIFI:
    case NetworkStateType.ETHERNET:
      return 'wifi';
    case NetworkStateType.CELLULAR:
      return 'cellular';
    case NetworkStateType.NONE:
      return 'offline';
    default:
      return 'unknown';
  }
}
