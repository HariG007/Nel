import { useEffect, useState } from 'react';
import { InteractionManager } from 'react-native';

/**
 * Long lists in scroll pages (PRD 17.11: 60 fps on mid-range phones): the first rows paint at once, the rest mount
 * in small batches once the tab switch or push has finished, one batch a frame, so opening a page never waits on
 * rows below the fold. A new list (count or key) starts again from the first rows.
 */
export function useProgressive(count: number, key: string, first = 4, step = 4): number {
  const [shown, setShown] = useState(Math.min(count, first));
  useEffect(() => {
    setShown(Math.min(count, first));
    if (count <= first) return;
    let raf = 0;
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      const grow = () => {
        if (cancelled) return;
        setShown((n) => {
          const next = Math.min(count, n + step);
          if (next < count) raf = requestAnimationFrame(grow);
          return next;
        });
      };
      raf = requestAnimationFrame(grow);
    });
    return () => { cancelled = true; task.cancel(); cancelAnimationFrame(raf); };
  }, [count, key, first, step]);
  return Math.min(shown, count);
}
