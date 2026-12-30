import type { ImageSourcePropType } from 'react-native';
import { color as colors, type PlantId, type TalkAnchor } from '@nel/shared';

/**
 * Sample photos (Unsplash License: free to use, no attribution required). Source pages are listed in
 * assets/sample/SOURCES.md. They stand in for growers' own daily snaps until Phase 2.
 */
export const photos = {
  hero: require('../../assets/sample/hero-field.jpg') as ImageSourcePropType,
  micro1: require('../../assets/sample/micro-1.jpg') as ImageSourcePropType,
  micro2: require('../../assets/sample/micro-2.jpg') as ImageSourcePropType,
  coriander: require('../../assets/sample/coriander.jpg') as ImageSourcePropType,
  herb: require('../../assets/sample/herb.jpg') as ImageSourcePropType,
  balcony1: require('../../assets/sample/balcony-1.jpg') as ImageSourcePropType,
  balcony2: require('../../assets/sample/balcony-2.jpg') as ImageSourcePropType,
};

/**
 * A shared post's photo: the sample feed names bundled photos as `sample:<name>`; real posts carry the address
 * of the small copy the grower uploaded. Anything else (an unknown sample, an empty value) gives null, and the
 * card shows the plant's art.
 */
export function postPhoto(uri: string): ImageSourcePropType | null {
  if (uri.startsWith('sample:')) return (photos as Record<string, ImageSourcePropType>)[uri.slice(7)] ?? null;
  return /^(https:|file:|blob:|data:image\/)/.test(uri) ? { uri } : null;
}

const BY_PLANT: Partial<Record<PlantId, ImageSourcePropType>> = {
  mustard: photos.micro1,
  radish: photos.micro1,
  methi: photos.herb,
  sunflower: photos.micro1,
  moong: photos.micro1,
  coriander: photos.coriander,
  palak: photos.coriander,
  keerai: photos.coriander,
  pudina: photos.herb,
  onion: photos.herb,
  tulsi: photos.herb,
  curry: photos.herb,
  wheatgrass: photos.coriander,
  chilli: photos.balcony2,
  brinjal: photos.balcony2,
  ctomato: photos.balcony1,
  okra: photos.hero,
  lemongrass: photos.hero,
};

export function plantPhoto(id: PlantId): ImageSourcePropType {
  return BY_PLANT[id] ?? photos.balcony1;
}

/**
 * The plant's illustration (its "profile picture" on cards and the plant page). One sprout for every plant until
 * the per-plant art arrives; then add each file here. Local, so it costs no data and shows in Lite mode too.
 * Source: supplied by the founder (assets/plants/SOURCES.md).
 */
const ART = {
  sprout: require('../../assets/plants/sprout.webp') as ImageSourcePropType,
  sproutThumb: require('../../assets/plants/sprout-thumb.webp') as ImageSourcePropType,
};
/** Founder-supplied per-plant art (scripts/build-plant-art.py): both cuts and the drawing's width / height. */
const ART_BY_PLANT: Partial<Record<PlantId, { full: ImageSourcePropType; thumb: ImageSourcePropType; ratio: number }>> = {
  radish: { full: require('../../assets/plants/radish.webp'), thumb: require('../../assets/plants/radish-thumb.webp'), ratio: 1063 / 1217 },
  coriander: { full: require('../../assets/plants/coriander.webp'), thumb: require('../../assets/plants/coriander-thumb.webp'), ratio: 1094 / 1205 },
  // Lossless WebP (founder, 27 Dec 2026): every pixel of the supplied art, bundled, so it shows at once with no network.
  // When the backend serves plant art, a remote source can replace these per plant.
  methi: { full: require('../../assets/plants/methi.webp'), thumb: require('../../assets/plants/methi-thumb.webp'), ratio: 1132 / 1252 },
  moong: { full: require('../../assets/plants/moong.webp'), thumb: require('../../assets/plants/moong-thumb.webp'), ratio: 966 / 1253 },
};
/**
 * The tile behind a plant's art (founder's pick 12, 30 Dec 2026): a soft wash of its own pot's colour. Plants still
 * on the shared sprout art stand in its clay pot. A locked plant's tile is a quiet neutral.
 */
const TILE_BY_PLANT: Partial<Record<PlantId, string>> = {
  moong: colors.tileBlue,
  methi: colors.tileYellow,
  coriander: colors.tileSand,
  radish: colors.tileSand,
};
export function plantTile(id: PlantId, locked = false): string {
  if (locked) return colors.tileLocked;
  return TILE_BY_PLANT[id] ?? colors.tileClay;
}

/**
 * The soil bed the pot stands in, and the grains in front of the pot's foot (drawn over it), pre-rendered by
 * scripts/build-soil.py at 1x, 2x and 3x: one small image each, nothing drawn on the phone.
 */
export const SOIL = {
  bed: require('../../assets/plants/soil-bed.webp') as ImageSourcePropType,
  front: require('../../assets/plants/soil-front.webp') as ImageSourcePropType,
  /** Size in dp, and where the pot's saucer ends inside it (keep in step with build-soil.py: BW, BH, SY). */
  width: 330,
  height: 104,
  footY: 66,
};

/** Width over height of the sprout art, so it is laid out without waiting for the file. */
export const ART_ASPECT = 523 / 900;

/**
 * A locked plant's art: pre-blurred on a canvas padded by LOCKED_PAD of the art's height on every side
 * (scripts/build-locked-art.py), so the blur fades out softly and the phone blurs nothing.
 */
export const LOCKED_PAD = 0.12;
const LOCKED_ART: Partial<Record<PlantId, ImageSourcePropType>> = {
  radish: require('../../assets/plants/radish-locked.webp'),
  coriander: require('../../assets/plants/coriander-locked.webp'),
  methi: require('../../assets/plants/methi-locked.webp'),
  moong: require('../../assets/plants/moong-locked.webp'),
};
const SPROUT_LOCKED = require('../../assets/plants/sprout-locked.webp') as ImageSourcePropType;
export function plantArtLocked(id: PlantId): ImageSourcePropType {
  return LOCKED_ART[id] ?? SPROUT_LOCKED;
}

/** Width over height of a plant's own art (the sprout's until it has its own). */
export function plantArtRatio(id: PlantId): number {
  return ART_BY_PLANT[id]?.ratio ?? ART_ASPECT;
}

export function plantArt(id: PlantId, size: 'full' | 'thumb' = 'full'): ImageSourcePropType {
  const a = ART_BY_PLANT[id];
  if (a) return a[size];
  return size === 'full' ? ART.sprout : ART.sproutThumb;
}

/**
 * Where on an illustration the plant speaks from (PlantTalk): points on the top edge of its highest leaves, as
 * fractions of the art's box (0,0 top left). The plant speaks upwards into the band above the art, so each line
 * fits on one line in a pill with a short callout (founder, 23 Dec 2026), and the order moves between the leaves.
 * New art brings its own list in ANCHORS_BY_PLANT; without one, the sprout's.
 */
const ANCHORS_SPROUT: readonly TalkAnchor[] = [
  { x: 0.42, y: 0.045 }, // the top left leaf, its middle
  { x: 0.7, y: 0.04 }, // the top right leaf, its middle
  { x: 0.34, y: 0.05 }, // the top left leaf, towards its tip
  { x: 0.62, y: 0.075 }, // the top right leaf, near its base
];
const ANCHORS_BY_PLANT: Partial<Record<PlantId, readonly TalkAnchor[]>> = {
  radish: [{ x: 0.42, y: 0.05 }, { x: 0.62, y: 0.08 }, { x: 0.3, y: 0.11 }, { x: 0.74, y: 0.09 }],
  coriander: [{ x: 0.42, y: 0.055 }, { x: 0.62, y: 0.05 }, { x: 0.3, y: 0.125 }, { x: 0.74, y: 0.105 }],
  methi: [{ x: 0.42, y: 0.042 }, { x: 0.62, y: 0.08 }, { x: 0.3, y: 0.07 }, { x: 0.74, y: 0.12 }],
  moong: [{ x: 0.55, y: 0.022 }, { x: 0.7, y: 0.152 }, { x: 0.25, y: 0.138 }, { x: 0.42, y: 0.046 }],
};

export function plantArtAnchors(id: PlantId): readonly TalkAnchor[] {
  return ANCHORS_BY_PLANT[id] ?? ANCHORS_SPROUT;
}



/**
 * The Garden banners' illustrations (supplied by the founder, tuned by scripts/build-banner-art.py): each one's
 * width / height, the height it is drawn at, and how far it peeks past the card's corner.
 */
export const BANNER_ART = {
  // Smaller and tucked into the corner, cut by the card's foot, a touch see-through (founder, 24 Dec 2026): the
  // words lead, the art is a quiet accent.
  camera: { source: require('../../assets/garden/banner-camera.webp') as ImageSourcePropType, ratio: 563 / 480, height: 94, right: -12, bottom: -22, opacity: 0.9 },
  bubbles: { source: require('../../assets/garden/banner-bubbles.webp') as ImageSourcePropType, ratio: 599 / 480, height: 88, right: -14, bottom: -18, opacity: 0.9 },
  podium: { source: require('../../assets/garden/banner-podium.webp') as ImageSourcePropType, ratio: 781 / 480, height: 76, right: -10, bottom: -16, opacity: 0.92 },
} as const;
