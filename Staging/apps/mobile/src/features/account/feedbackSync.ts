import { useEffect } from 'react';
import { AppState } from 'react-native';
import { t as translate } from '@nel/shared';
import { sendSavedFeedback } from '../../services';
import { usePrefs, useToast } from '../../state/prefs';
import { useOutbox } from '../../state/outbox';

let running = false;

/** Sends saved feedback oldest first; stops at the first one that cannot go yet. One run at a time. */
async function flush(): Promise<number> {
  if (running) return 0;
  running = true;
  let sent = 0;
  try {
    for (const item of [...useOutbox.getState().items]) {
      const r = await sendSavedFeedback(item.input, item.context);
      if (r === 'later') break;
      useOutbox.getState().remove(item.id);
      if (r === 'sent') sent++;
    }
  } finally {
    running = false;
  }
  return sent;
}

/**
 * Mounted once at the root, beside QueueSync: sends feedback written offline when the app is online again or
 * comes to the front, and says so once.
 */
export function FeedbackSync() {
  const scenario = usePrefs((s) => s.scenario);
  const waiting = useOutbox((s) => s.items.length);
  useEffect(() => {
    const run = () => {
      if (usePrefs.getState().scenario === 'offline' || useOutbox.getState().items.length === 0) return;
      flush().then((n) => {
        if (n > 0) useToast.getState().show(translate(usePrefs.getState().locale, 'fb.sentLater'), 'done');
      }).catch(() => undefined);
    };
    run();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') run(); });
    return () => sub.remove();
  }, [scenario, waiting]);
  return null;
}
