import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/** A ref that always holds the latest value, so a gesture or an animation's end call never has to be rebuilt. */
export function useLatest<T>(v: T) {
  const r = useRef(v);
  r.current = v;
  return r;
}

/** True while the app is in the foreground. */
export function useAppActive(): boolean {
  const [on, setOn] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setOn(s !== 'background'));
    return () => sub.remove();
  }, []);
  return on;
}
