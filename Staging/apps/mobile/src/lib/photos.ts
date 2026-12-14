import type { ImageSourcePropType } from 'react-native';
import type { PlantId } from '@nel/shared';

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
