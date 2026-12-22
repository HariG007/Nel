// Written by scripts/build-stickers.py. Do not edit by hand.
/* eslint-disable @typescript-eslint/no-require-imports */
/** Canvas size of every sticker image (dp); the sticker body sits inside with room for its shadow. */
export const STICKER_CANVAS = 120;
export const STICKER_BODY = 49;
export const RARE_STICKERS: readonly string[] = ['garden_guardian', 'green_30'];
export const STICKER_ART: Record<string, { on: number; slot: number; shineA: number; shineB: number }> = {
  first_sprout: { on: require('../../assets/stickers/first_sprout.png'), slot: require('../../assets/stickers/first_sprout-slot.png'), shineA: require('../../assets/stickers/first_sprout-shine-a.png'), shineB: require('../../assets/stickers/first_sprout-shine-b.png') },
  week_warrior: { on: require('../../assets/stickers/week_warrior.png'), slot: require('../../assets/stickers/week_warrior-slot.png'), shineA: require('../../assets/stickers/week_warrior-shine-a.png'), shineB: require('../../assets/stickers/week_warrior-shine-b.png') },
  first_harvest: { on: require('../../assets/stickers/first_harvest.png'), slot: require('../../assets/stickers/first_harvest-slot.png'), shineA: require('../../assets/stickers/first_harvest-shine-a.png'), shineB: require('../../assets/stickers/first_harvest-shine-b.png') },
  brave_sower: { on: require('../../assets/stickers/brave_sower.png'), slot: require('../../assets/stickers/brave_sower-slot.png'), shineA: require('../../assets/stickers/brave_sower-shine-a.png'), shineB: require('../../assets/stickers/brave_sower-shine-b.png') },
  sprout_scout: { on: require('../../assets/stickers/sprout_scout.png'), slot: require('../../assets/stickers/sprout_scout-slot.png'), shineA: require('../../assets/stickers/sprout_scout-shine-a.png'), shineB: require('../../assets/stickers/sprout_scout-shine-b.png') },
  garden_guardian: { on: require('../../assets/stickers/garden_guardian.png'), slot: require('../../assets/stickers/garden_guardian-slot.png'), shineA: require('../../assets/stickers/garden_guardian-shine-a.png'), shineB: require('../../assets/stickers/garden_guardian-shine-b.png') },
  green_30: { on: require('../../assets/stickers/green_30.png'), slot: require('../../assets/stickers/green_30-slot.png'), shineA: require('../../assets/stickers/green_30-shine-a.png'), shineB: require('../../assets/stickers/green_30-shine-b.png') },
  mist_captain: { on: require('../../assets/stickers/mist_captain.png'), slot: require('../../assets/stickers/mist_captain-slot.png'), shineA: require('../../assets/stickers/mist_captain-shine-a.png'), shineB: require('../../assets/stickers/mist_captain-shine-b.png') },
  sunrise_cheerer: { on: require('../../assets/stickers/sunrise_cheerer.png'), slot: require('../../assets/stickers/sunrise_cheerer-slot.png'), shineA: require('../../assets/stickers/sunrise_cheerer-shine-a.png'), shineB: require('../../assets/stickers/sunrise_cheerer-shine-b.png') },
  harvest_witness: { on: require('../../assets/stickers/harvest_witness.png'), slot: require('../../assets/stickers/harvest_witness-slot.png'), shineA: require('../../assets/stickers/harvest_witness-shine-a.png'), shineB: require('../../assets/stickers/harvest_witness-shine-b.png') },
  rescue_hero: { on: require('../../assets/stickers/rescue_hero.png'), slot: require('../../assets/stickers/rescue_hero-slot.png'), shineA: require('../../assets/stickers/rescue_hero-shine-a.png'), shineB: require('../../assets/stickers/rescue_hero-shine-b.png') },
  plant_medic: { on: require('../../assets/stickers/plant_medic.png'), slot: require('../../assets/stickers/plant_medic-slot.png'), shineA: require('../../assets/stickers/plant_medic-shine-a.png'), shineB: require('../../assets/stickers/plant_medic-shine-b.png') },
};
