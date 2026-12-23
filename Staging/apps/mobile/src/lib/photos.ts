import type { ImageSourcePropType } from 'react-native';
import type { PlantId, TalkAnchor } from '@nel/shared';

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
const ART_BY_PLANT: Partial<Record<PlantId, { full: ImageSourcePropType; thumb: ImageSourcePropType }>> = {};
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

/** Width over height of the art, so it is laid out without waiting for the file. */
export const ART_ASPECT = 523 / 900;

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
const ANCHORS_BY_PLANT: Partial<Record<PlantId, readonly TalkAnchor[]>> = {};

export function plantArtAnchors(id: PlantId): readonly TalkAnchor[] {
  return ANCHORS_BY_PLANT[id] ?? ANCHORS_SPROUT;
}


/** The sprout in its pot (Sprout+'s own mark on its plan card): the small cut. */
export const SPROUT_MARK = ART.sproutThumb;

/**
 * The Garden banners' illustrations (supplied by the founder, tuned by scripts/build-banner-art.py): each one's
 * width / height, the height it is drawn at, and how far it peeks past the card's corner.
 */
export const BANNER_ART = {
  camera: { source: require('../../assets/garden/banner-camera.webp') as ImageSourcePropType, ratio: 563 / 480, height: 118, right: -14, bottom: -14 },
  bubbles: { source: require('../../assets/garden/banner-bubbles.webp') as ImageSourcePropType, ratio: 599 / 480, height: 112, right: -14, bottom: -10 },
  podium: { source: require('../../assets/garden/banner-podium.webp') as ImageSourcePropType, ratio: 781 / 480, height: 96, right: -12, bottom: -8 },
} as const;
