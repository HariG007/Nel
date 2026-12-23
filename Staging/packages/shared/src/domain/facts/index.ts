import type { PlantFact } from '../feedExtras.ts';
import type { FactRow } from './row.ts';
import { PART1 } from './part1.ts';
import { PART2 } from './part2.ts';
import { PART3 } from './part3.ts';
import { PART4 } from './part4.ts';
import { PART5 } from './part5.ts';
import { PART6 } from './part6.ts';
import { PART7 } from './part7.ts';
import { PART8 } from './part8.ts';

export type { FactKind } from './row.ts';

/**
 * The line of the day library (PRD 6.7; founder, 24 Dec 2026): 365 lines, one for each day of a year, in English,
 * Tamil and Kannada. Four kinds, mixed through the year: facts (how plants and soil work), grow tips, thoughts
 * (original lines, never borrowed or attributed quotes) and why it matters (food, farmers, the planet).
 *
 * Every line is a draft until the expert reviews it (`reviewed`), as the PRD asks; the admin owns the live library.
 */
const toFact = ([id, kind, plant, en, ta, kn]: FactRow): PlantFact => ({
  id, kind, plants: plant ? [plant] : [], on: null, reviewed: false, text: { en, ta, kn },
});

export const YEAR_OF_FACTS: readonly PlantFact[] = [PART1, PART2, PART3, PART4, PART5, PART6, PART7, PART8].flat().map(toFact);
