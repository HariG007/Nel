import type { MessageKey, PlantId } from '@nel/shared';

/** Short category for plant cards and filters. */
export const PLANT_CATEGORY: Record<PlantId, MessageKey> = {
  mustard: 'cat.microgreens', sunflower: 'cat.microgreens', methi: 'cat.microgreens', radish: 'cat.microgreens', wheatgrass: 'cat.microgreens',
  moong: 'cat.sprouts', onion: 'cat.regrow', coriander: 'cat.herb', pudina: 'cat.herb', tulsi: 'cat.herb', curry: 'cat.herb', lemongrass: 'cat.herb',
  palak: 'cat.greens', keerai: 'cat.greens', chilli: 'cat.fruiting', ctomato: 'cat.fruiting', okra: 'cat.fruiting', brinjal: 'cat.fruiting',
};
