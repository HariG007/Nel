import { Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { usePrefs } from '../state/prefs';

/*
 * Short sound cues (synthesised by scripts/build-sounds.py). Always quiet, mixed with whatever else is playing
 * (music is never paused or ducked), silent when the phone is on silent (iOS), off in Lite mode or when the person
 * turned sounds off. Every call is best effort: a cue that cannot play is simply skipped.
 */
const CUES = {
  reveal: require('../../assets/sounds/reveal.m4a'),
  refresh: require('../../assets/sounds/refresh.m4a'),
  climb: require('../../assets/sounds/climb.m4a'),
} as const;

export type Cue = keyof typeof CUES;

/** How loud the cues play (0 to 1): a little under half, so they sit under the moment rather than on top of it. */
const VOLUME = 0.42;

let modeSet = false;

async function prepare(): Promise<void> {
  if (modeSet || Platform.OS === 'web') return;
  modeSet = true;
  try {
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false });
  } catch {
    // keep the platform default
  }
}

export interface Playing {
  /** Fade out over a moment and release (a skipped reveal). */
  fade: () => void;
}

const SILENT: Playing = { fade: () => undefined };

export function playCue(cue: Cue): Playing {
  const p = usePrefs.getState();
  if (!p.sound || p.lite) return SILENT;
  let player: AudioPlayer | null = null;
  let released = false;
  const release = () => {
    if (released || !player) return;
    released = true;
    try { player.pause(); } catch { /* already stopped */ }
    try { player.remove(); } catch { /* already released */ }
  };
  try {
    player = createAudioPlayer(CUES[cue]);
    player.volume = VOLUME;
    prepare().finally(() => {
      try { player?.play(); } catch { release(); }
    });
  } catch {
    return SILENT;
  }
  const done = setTimeout(release, 6000);
  return {
    fade: () => {
      if (!player || released) return;
      let v = VOLUME;
      const step = setInterval(() => {
        v -= VOLUME / 8;
        if (v <= 0 || released) {
          clearInterval(step);
          clearTimeout(done);
          release();
          return;
        }
        try { if (player) player.volume = v; } catch { /* gone */ }
      }, 40);
    },
  };
}
