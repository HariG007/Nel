import type { ImageSourcePropType } from 'react-native';
import type { MascotId } from '@nel/shared';

/**
 * The mascots (page-mascot by Kamran Ahmed, MIT; see assets/mascots/SOURCES.md). Each has two 3 × 3 sheets, re-encoded at
 * 864 px for the app: head directions (up-left … down-right, centre in the middle) and expressions, plus a small
 * face for lists and the drawer.
 */
export const MASCOT_ART: Record<MascotId, { looks: ImageSourcePropType; moods: ImageSourcePropType; face: ImageSourcePropType }> = {
  frog: { looks: require('../../assets/mascots/frog-directions.webp'), moods: require('../../assets/mascots/frog-reactions.webp'), face: require('../../assets/mascots/frog-face.webp') },
  bunny: { looks: require('../../assets/mascots/bunny-directions.webp'), moods: require('../../assets/mascots/bunny-reactions.webp'), face: require('../../assets/mascots/bunny-face.webp') },
  hedgehog: { looks: require('../../assets/mascots/hedgehog-directions.webp'), moods: require('../../assets/mascots/hedgehog-reactions.webp'), face: require('../../assets/mascots/hedgehog-face.webp') },
};

/** Cells of the expressions sheet. */
export const MOOD = { blink: 0, heart: 1, sparkle: 2, surprised: 3, wink: 4, bashful: 5, sleepy: 6, dizzy: 7, delighted: 8 } as const;
export const LOOK_CENTRE = 4;
