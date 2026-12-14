/**
 * Plant Doctor (S22; PRD 4.2, 5.5, 16.5): a short decision tree from what the grower sees to a likely cause and
 * what to do. Advice, never a diagnosis; it never fails a crop by itself.
 *
 * The advice text is English and DRAFT until the agri expert signs it off, like the plant guides (decision of
 * Part 6); the screen around it is translated. Chemical sprays are never suggested for home-grown greens.
 */
import { getPlant, type PlantId } from './plants.ts';
import { sproutDay } from './checkin.ts';

export type Symptom =
  | 'fuzz' | 'yellow' | 'leggy' | 'wilting' | 'not_sprouting' | 'smell' | 'slimy' | 'bugs' | 'holes' | 'lines'
  | 'stem' | 'brown_tips' | 'flowering' | 'hulls';

export type Problem =
  | 'root_hairs' | 'mold' | 'mold_watch' | 'yellow_covered' | 'yellow_wet' | 'yellow_light' | 'leggy' | 'wilting_dry'
  | 'wilting_rot' | 'too_early' | 'dried_out' | 'no_sprout' | 'sour' | 'slimy_roots' | 'aphids' | 'caterpillar'
  | 'leaf_miner' | 'weevil' | 'burnt_tips' | 'heat_stress' | 'bolting' | 'hulls';

/** A yes/no question; each answer leads to another question or a result. */
export interface Question { id: string; text: string; yes: Step; no: Step }
export type Step = { q: Question } | { result: Problem };

export interface Source { name: string; url: string | null }

export interface Advice {
  title: string;
  /** How sure the tree can be: normal (nothing wrong), watch, act now, or throw it away (food safety). */
  level: 'normal' | 'watch' | 'act' | 'discard';
  likely: string;
  steps: string[];
  discardIf: string | null;
  prevent: string;
  /** Offer "My crop failed" (no-penalty restart) after this result (PRD 5.5, 16.5). */
  offerRestart: boolean;
  source: Source;
}

const GUIDE: Source = { name: 'Nel plant guide (PRD 4.1), draft', url: null };
const UMN: Source = { name: 'University of Minnesota Extension: damping off', url: 'https://www.extension.umn.edu/garden/yard-garden/diseases/damping-off/' };
const TNAU_AMARANTH: Source = { name: 'TNAU Agritech: pests of amaranthus', url: 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop_insect-veg_Amara_pest&disease.html' };
const TNAU_APHID: Source = { name: 'TNAU Agritech: aphid', url: 'https://agritech.tnau.ac.in/crop_protection/bendi/bendi_9.html' };
const TNAU_MINER: Source = { name: 'TNAU Agritech: leaf miner', url: 'https://agritech.tnau.ac.in/crop_protection/tomato/tomato_2.html' };

const MICRO: readonly PlantId[] = ['mustard', 'sunflower', 'methi', 'radish'];
const isMicro = (p: PlantId) => MICRO.includes(p);
const LEAFY: readonly PlantId[] = ['coriander', 'palak', 'keerai', 'pudina'];

/** What the grower can pick for this plant today. Order: the most common first. */
export function symptomsFor(plantId: PlantId, day: number): Symptom[] {
  const out: Symptom[] = [];
  const early = day <= sproutDay(plantId) + 3;
  if (plantId === 'moong') {
    out.push('smell', 'not_sprouting', 'fuzz');
    return out;
  }
  if (plantId === 'onion') {
    out.push('slimy', 'yellow', 'wilting', 'bugs');
    return out;
  }
  if (early) out.push('not_sprouting');
  out.push('fuzz', 'yellow', 'leggy', 'wilting');
  if (plantId === 'sunflower') out.push('hulls');
  if (!isMicro(plantId)) out.push('bugs', 'holes');
  if (plantId === 'palak') out.push('lines');
  if (plantId === 'keerai') out.push('stem');
  if (LEAFY.includes(plantId)) out.push('brown_tips');
  if (plantId === 'coriander' || plantId === 'palak') out.push('flowering');
  return out;
}

/** The first step after picking a symptom (some depend on the plant and its day). */
export function firstStep(symptom: Symptom, plantId: PlantId, day: number): Step {
  switch (symptom) {
    case 'fuzz':
      return { q: {
        id: 'fuzz_roots', text: 'Is the white fuzz only on the roots, and does it disappear a minute after you mist it?',
        yes: { result: 'root_hairs' },
        no: { q: { id: 'fuzz_spread', text: 'Is it spreading like cobwebs over the soil or stems, or are seedlings falling over at the soil line?', yes: { result: 'mold' }, no: { result: 'mold_watch' } } },
      } };
    case 'yellow':
      return { q: {
        id: 'yellow_covered', text: 'Was it kept covered or in the dark until a day or two ago?',
        yes: { result: 'yellow_covered' },
        no: { q: { id: 'yellow_wet', text: 'Is the soil soggy, or is water collecting under the tray or pot?', yes: { result: 'yellow_wet' }, no: { result: 'yellow_light' } } },
      } };
    case 'leggy':
      return { result: 'leggy' };
    case 'wilting':
      return { q: { id: 'wilt_dry', text: 'Is the soil or growing mat dry when you touch it?', yes: { result: 'wilting_dry' }, no: { result: 'wilting_rot' } } };
    case 'not_sprouting':
      if (day < sproutDay(plantId) + 2) return { result: 'too_early' };
      return { q: { id: 'kept_moist', text: 'Did the seeds stay damp every day since sowing?', yes: { result: 'no_sprout' }, no: { result: 'dried_out' } } };
    case 'smell':
      return { result: 'sour' };
    case 'slimy':
      return { result: 'slimy_roots' };
    case 'bugs':
      return { result: 'aphids' };
    case 'holes':
      return { result: 'caterpillar' };
    case 'lines':
      return { result: 'leaf_miner' };
    case 'stem':
      return { result: 'weevil' };
    case 'brown_tips':
      return { q: { id: 'fed_recently', text: 'Did you give it fertiliser in the last week?', yes: { result: 'burnt_tips' }, no: { result: 'heat_stress' } } };
    case 'flowering':
      return { result: 'bolting' };
    case 'hulls':
      return { result: 'hulls' };
  }
}

const ADVICE: Record<Problem, Advice> = {
  root_hairs: {
    title: 'Root hairs, not mold', level: 'normal',
    likely: 'Fine white root hairs help young roots drink. They look fuzzy when the air is dry and vanish when misted.',
    steps: ['Nothing to fix. Keep your usual watering.', 'Check again tomorrow: root hairs stay on the roots only.'],
    discardIf: null, prevent: 'No prevention needed. This is healthy growth.', offerRestart: false, source: GUIDE,
  },
  mold: {
    title: 'Likely mold (damping off)', level: 'act',
    likely: 'A fungus or water mould that thrives in wet, crowded trays with still air. It can spread across the tray fast.',
    steps: ['Lift out the affected patch with the soil under it and throw it away.', 'Water less, and only from below if you can.', 'Give the tray moving air: an open window or a small fan nearby.', 'Do not eat any part of the tray that has fuzz on the leaves or stems.'],
    discardIf: 'Throw the whole tray away if the fuzz has reached most of it or it smells musty.',
    prevent: 'Next time: a tray with drainage holes, a fresh clean medium, thinner sowing and moving air.', offerRestart: true, source: UMN,
  },
  mold_watch: {
    title: 'Watch it for a day', level: 'watch',
    likely: 'It is not clearly root hairs or mold yet.',
    steps: ['Mist less today and keep air moving around the tray.', 'Check again tomorrow in daylight. If the fuzz spreads over the soil or stems, treat it as mold.'],
    discardIf: null, prevent: 'Moving air and less water keep mold away.', offerRestart: false, source: GUIDE,
  },
  yellow_covered: {
    title: 'Normal after being covered', level: 'normal',
    likely: 'Seedlings grown in the dark are pale yellow. They turn green within about a day of light.',
    steps: ['Give it bright, indirect light today.', 'Check the colour tomorrow.'],
    discardIf: null, prevent: 'Uncover on the day the guide says.', offerRestart: false, source: GUIDE,
  },
  yellow_wet: {
    title: 'Too much water', level: 'act',
    likely: 'Roots sitting in water cannot breathe, so leaves turn yellow.',
    steps: ['Pour off standing water and let the top dry a little before watering again.', 'Make sure the tray or pot has drainage holes.', 'Water less often, a little at a time.'],
    discardIf: null, prevent: 'Water only when the top feels just damp, not wet.', offerRestart: false, source: GUIDE,
  },
  yellow_light: {
    title: 'Needs more light (or food for longer crops)', level: 'watch',
    likely: 'Too little light is the most common cause. On longer crops in soil, old lower leaves can also yellow when food runs low.',
    steps: ['Move it to the brightest spot you have, out of harsh afternoon sun.', 'For coriander, palak, keerai or pudina, see the Feeding card on the plant page.'],
    discardIf: null, prevent: 'A few hours of bright light every day.', offerRestart: false, source: GUIDE,
  },
  leggy: {
    title: 'Stretching for light', level: 'watch',
    likely: 'Tall, thin, floppy stems mean the plant is reaching for more light.',
    steps: ['Move it closer to a bright window or a balcony with morning sun.', 'Turn the tray once a day so it grows straight.'],
    discardIf: null, prevent: 'Give light from the day the guide says, not later.', offerRestart: false, source: GUIDE,
  },
  wilting_dry: {
    title: 'Thirsty', level: 'act',
    likely: 'The medium dried out, often on hot days.',
    steps: ['Water gently now, from below if you can.', 'Keep it out of harsh midday sun until it perks up.', 'On days above 35°C, check again in the evening.'],
    discardIf: null, prevent: 'Check moisture morning and evening in hot weather.', offerRestart: false, source: GUIDE,
  },
  wilting_rot: {
    title: 'Too wet at the roots', level: 'act',
    likely: 'Wilting in wet soil usually means the roots are rotting from too much water.',
    steps: ['Stop watering until the top of the soil dries.', 'Check the drainage holes are open.', 'Remove any mushy, dark plants.'],
    discardIf: 'Throw away plants with mushy, smelly roots.',
    prevent: 'Water less often; never let it sit in water.', offerRestart: true, source: GUIDE,
  },
  too_early: {
    title: 'Give it a little more time', level: 'normal',
    likely: 'Seeds have not reached their usual sprouting day yet.',
    steps: ['Keep the seeds damp, not wet.', 'Keep your daily snap going: sprouting soon is normal.'],
    discardIf: null, prevent: 'Nothing to change yet.', offerRestart: false, source: GUIDE,
  },
  dried_out: {
    title: 'The seeds dried out', level: 'act',
    likely: 'Seeds stop sprouting if they dry out after they start to swell.',
    steps: ['Keep them damp from now on and give them two more days.', 'If nothing comes up, restart with fresh seeds. Restarting costs nothing.'],
    discardIf: null, prevent: 'Mist twice a day, or cover lightly in the first days if the guide says so.', offerRestart: true, source: GUIDE,
  },
  no_sprout: {
    title: 'Possibly a bad seed batch', level: 'act',
    likely: 'If seeds stayed damp and still did not sprout, they may be old or poor quality.',
    steps: ['Restart with fresh, food-grade seeds. Restarting has no penalty.', 'Tell us which seeds you used: it helps us warn other growers about a bad batch.'],
    discardIf: null, prevent: 'Buy fresh, food-grade seeds and soak them as the guide says.', offerRestart: true, source: GUIDE,
  },
  sour: {
    title: 'Spoiled sprouts', level: 'discard',
    likely: 'A sour smell or slimy feel means bacteria have grown. This is a food-safety problem.',
    steps: ['Throw them away. Do not eat them, and do not taste to check.', 'Wash the container with hot soapy water and dry it.', 'Next batch: rinse two to three times a day and drain fully each time.'],
    discardIf: 'Always throw away sprouts that smell sour or feel slimy.',
    prevent: 'Rinse often, drain fully, keep the container breathable and out of heat.', offerRestart: true, source: GUIDE,
  },
  slimy_roots: {
    title: 'Water needs changing more often', level: 'act',
    likely: 'Slimy roots mean the water is going stale.',
    steps: ['Rinse the roots gently and change the water now.', 'Change it every day from now on.', 'Trim away any roots that have turned brown and mushy.'],
    discardIf: 'Throw away the plant if the bulb itself is soft and smells bad.',
    prevent: 'Fresh water daily and a glass that is cleaned each time.', offerRestart: false, source: GUIDE,
  },
  aphids: {
    title: 'Likely aphids', level: 'act',
    likely: 'Small soft insects on young shoots and leaf undersides. Leaves curl and get sticky, sometimes with black sooty mould.',
    steps: ['Wash them off with a gentle stream of water, leaf undersides too.', 'Pinch off badly curled shoots.', 'A yellow sticky card nearby shows if they come back.', 'If they persist, a neem seed kernel spray can help (see Pests on the plant page). Wash leaves well before eating.'],
    discardIf: null, prevent: 'Check leaf undersides every few days; act early.', offerRestart: false, source: TNAU_APHID,
  },
  caterpillar: {
    title: 'Likely leaf caterpillar', level: 'act',
    likely: 'Leaves stuck together with silk threads, with a small green caterpillar feeding inside; webbed leaves dry up.',
    steps: ['Pick off the webbed leaves with the caterpillars inside and throw them away.', 'Check the plant again every day for a week.'],
    discardIf: null, prevent: 'Daily checks catch them early.', offerRestart: false, source: TNAU_AMARANTH,
  },
  leaf_miner: {
    title: 'Likely leaf miner', level: 'act',
    likely: 'Tiny larvae tunnel inside the leaf and leave wavy, winding lines.',
    steps: ['Pick off and throw away leaves with tunnels.', 'If many leaves have them, a neem seed kernel spray can help (see Pests). Wash leaves before eating.'],
    discardIf: null, prevent: 'Remove the first mined leaves as soon as you see them.', offerRestart: false, source: TNAU_MINER,
  },
  weevil: {
    title: 'Likely stem weevil', level: 'act',
    likely: 'Grubs tunnel through the stem: zig-zag tunnels, swelling and splitting stems.',
    steps: ['Pull out the affected plants and throw them away.', 'Keep wild amaranth weeds away from your pots.'],
    discardIf: null, prevent: 'Remove affected plants early so it does not spread.', offerRestart: false, source: TNAU_AMARANTH,
  },
  burnt_tips: {
    title: 'Too much fertiliser', level: 'act',
    likely: 'Burnt leaf tips and a white crust on the soil usually mean too much fertiliser.',
    steps: ['Stop feeding for now.', 'Water the pot well so the extra drains out of the holes.', 'When you feed again, use less than the label\'s amount.'],
    discardIf: null, prevent: 'Follow the product label; less is safer.', offerRestart: false, source: GUIDE,
  },
  heat_stress: {
    title: 'Heat or dry air', level: 'watch',
    likely: 'Brown, crisp tips without recent feeding usually come from heat and dry air.',
    steps: ['Move it out of harsh afternoon sun.', 'Water early in the morning on hot days.'],
    discardIf: null, prevent: 'Partial shade in hot weather.', offerRestart: false, source: GUIDE,
  },
  bolting: {
    title: 'Bolting (flowering early)', level: 'watch',
    likely: 'Heat makes coriander and palak flower early; leaves then turn smaller and stronger tasting.',
    steps: ['Harvest the good leaves now.', 'Pinch off flower stalks if you want a few more leaves.', 'Next time, sow in a cooler spell or give afternoon shade.'],
    discardIf: null, prevent: 'Partial shade in hot weather and harvest on time.', offerRestart: false, source: GUIDE,
  },
  hulls: {
    title: 'Seed hulls still on', level: 'normal',
    likely: 'Sunflower seed shells often stick to the first leaves.',
    steps: ['Mist the tops; most hulls drop by themselves.', 'Gently pull off any left before harvest.'],
    discardIf: null, prevent: 'Soaking seeds 6 to 8 hours helps the hulls fall away.', offerRestart: false, source: GUIDE,
  },
};

export function adviceFor(problem: Problem): Advice {
  return ADVICE[problem];
}

/** Every reachable result for a plant: used by tests to prove each symptom ends in advice. */
export function resultsFrom(step: Step): Problem[] {
  if ('result' in step) return [step.result];
  return [...resultsFrom(step.q.yes), ...resultsFrom(step.q.no)];
}

/** Plants with a growing guide in the catalogue; unreleased plants get the doctor with their expert guide. */
export function hasDoctor(plantId: PlantId): boolean {
  return getPlant(plantId).guide !== null;
}

export const ALL_PROBLEMS = Object.keys(ADVICE) as Problem[];
