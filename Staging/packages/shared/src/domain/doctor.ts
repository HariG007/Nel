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
  | 'fuzz' | 'yellow' | 'leggy' | 'wilting' | 'not_sprouting' | 'no_roots' | 'smell' | 'slimy' | 'bugs' | 'holes'
  | 'lines' | 'stem' | 'brown_tips' | 'flowering' | 'hulls';

export type Problem =
  | 'root_hairs' | 'mold' | 'damping_off' | 'mold_watch' | 'sprout_mold' | 'yellow_covered' | 'yellow_wet'
  | 'yellow_light' | 'onion_tired' | 'leggy' | 'wilting_dry' | 'wilting_rot' | 'too_early' | 'dried_out' | 'no_sprout'
  | 'sprout_slow' | 'roots_soon' | 'roots_slow' | 'cutting_rot' | 'sour' | 'slimy_roots' | 'aphids' | 'thrips'
  | 'caterpillar' | 'leaf_caterpillar' | 'leaf_miner' | 'weevil' | 'burnt_tips' | 'heat_stress' | 'bolting' | 'hulls';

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
  /** When to look again, in plain words; null when there is nothing to check. */
  checkAgain: string | null;
  /** Offer "My crop failed" (no-penalty restart) after this result (PRD 5.5, 16.5). */
  offerRestart: boolean;
  /**
   * Where the facts come from, first the main one. Facts are paraphrased in our own words, never copied (the
   * sources are all-rights-reserved pages, or CC BY-SA for Wikipedia). NEL_GUIDE alone means no public source was
   * found yet: the agri expert must confirm it (decision log, Part 6).
   */
  sources: readonly Source[];
}

/** Our own guide line, not yet backed by a public source. */
export const NEL_GUIDE: Source = { name: 'Nel plant guide, awaiting expert review', url: null };
export const DOCTOR_SOURCES = {
  umnDamping: { name: 'University of Minnesota Extension: damping off', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/yard-and-garden-problems/how-to-prevent-seedling-damping-off' },
  umnSeedlings: { name: 'University of Minnesota Extension: seedling problems', url: 'https://blog-fruit-vegetable-ipm.extension.umn.edu/2020/04/troubleshooting-seedling-issues.html' },
  usuDamping: { name: 'Utah State University Extension: damping-off of leafy greens', url: 'https://extension.usu.edu/vegetableguide/leafy-greens/damping-off' },
  lsuMicro: { name: 'LSU AgCenter: growing microgreens at home', url: 'https://lsuagcenter.com/articles/page1625257098667' },
  wvuMicro: { name: 'West Virginia University Extension: microgreens', url: 'https://extension.wvu.edu/files/d/3a62e41b-3ddb-49e8-b861-ac253ccb8a13/grow-this-microgreens-digital.pdf' },
  usuMicro: { name: 'Utah State University Extension: grow your own microgreens', url: 'https://extension.usu.edu/yardandgarden/research/grow-your-own-microgreens' },
  usask: { name: 'University of Saskatchewan: microgreens', url: 'https://gardening.usask.ca/documents/grow-with-us-pdfs/microgreens_website2025.pdf' },
  etiolation: { name: 'Wikipedia: Etiolation (CC BY-SA)', url: 'https://en.wikipedia.org/wiki/Etiolation' },
  umdWet: { name: 'University of Maryland Extension: overwatered plants', url: 'https://extension.umd.edu/resource/overwatered-indoor-plants' },
  isuWet: { name: 'Iowa State Extension: houseplant problems', url: 'https://yardandgarden.extension.iastate.edu/how-to/diagnosing-houseplant-problems-related-poor-culture' },
  psuSalts: { name: 'Penn State Extension: over-fertilization of potted plants', url: 'https://extension.psu.edu/over-fertilization-of-potted-plants' },
  vtSprouts: { name: 'Virginia Tech Extension: sprout safety', url: 'https://www.pubs.ext.vt.edu/content/pubs_ext_vt_edu/en/FST/FST-344/FST-344.html' },
  ncsuSprouts: { name: 'NC State Extension: bean sprouts', url: 'https://content.ces.ncsu.edu/bean-sprouts-and-other-vegetable-seed-sprouts' },
  msuCuttings: { name: 'Montana State University Extension: stem cuttings', url: 'https://www.montana.edu/extension/lila_extn/winter2026/cloningathome.html' },
  ufCuttings: { name: 'UF/IFAS Extension: rooting tip cuttings', url: 'https://blogs.ifas.ufl.edu/orangeco/2018/05/16/new-plants-from-old-rooting-tip-cuttings/' },
  tnauCoriander: { name: 'TNAU Agritech: coriander', url: 'https://agritech.tnau.ac.in/horticulture/horti_spice%20crops_corinader.html' },
  tnauCorianderAphid: { name: 'TNAU crop pest advisory, October 2023 (coriander aphid)', url: 'https://agritech.tnau.ac.in/crop_protection/pdf/2023/CPPS-Oct.%202023%20PSR.pdf' },
  tnauAphid: { name: 'TNAU Agritech: aphid', url: 'https://agritech.tnau.ac.in/crop_protection/bendi/bendi_9.html' },
  tnauThrips: { name: 'TNAU Agritech: onion thrips', url: 'https://agritech.tnau.ac.in/crop_protection/onion/onion_1.html' },
  tnauAmaranth: { name: 'TNAU Agritech: pests of amaranthus', url: 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop_insect-veg_Amara_pest&disease.html' },
  tnauMiner: { name: 'TNAU Agritech: serpentine leaf miner', url: 'https://agritech.tnau.ac.in/crop_protection/tomato/tomato_2.html' },
  vikasSpinach: { name: 'Vikaspedia: spinach insect pests (IPM)', url: 'https://vikaspedia.in/agriculture/crop-production/integrated-pest-managment/ipm-for-vegetables/ipm-strategies-for-spinach/spinach-insect-and-mite-pests' },
  bolting: { name: 'Wikipedia: Bolting (CC BY-SA)', url: 'https://en.wikipedia.org/wiki/Bolting_(horticulture)' },
} as const satisfies Record<string, Source>;
const S = DOCTOR_SOURCES;

/** How the plant is grown decides which questions make sense (a jar has no soil, a cutting has no seed). */
export type GrowKind = 'micro' | 'sprout' | 'regrow' | 'seedPot' | 'cutting';
export function growKind(plantId: PlantId): GrowKind {
  switch (plantId) {
    case 'mustard': case 'sunflower': case 'methi': case 'radish': return 'micro';
    case 'moong': return 'sprout';
    case 'onion': return 'regrow';
    case 'pudina': return 'cutting';
    default: return 'seedPot';
  }
}

/**
 * The last day a grower should still wait before "not sprouting" (or "no roots") is a problem. Coriander is
 * slow (TNAU: 8 to 15 days); a mint cutting roots in 2 to 4 weeks (Montana State); palak and keerai follow our
 * guide until the expert confirms. Microgreens keep the old rule: two days past their usual sprouting day.
 */
export function waitUntilDay(plantId: PlantId): number {
  switch (plantId) {
    case 'coriander': return 15;
    case 'palak': return 12;
    case 'keerai': return 10;
    case 'pudina': return 21;
    case 'moong': return 1;
    default: return sproutDay(plantId) + 1;
  }
}

/** Show the "nothing yet" symptom until a few days after the wait is over. */
const SHOW_NOT_YET_DAYS = 3;
const LEAFY: readonly PlantId[] = ['coriander', 'palak', 'keerai', 'pudina'];

/** What the grower can pick for this plant today. Order: the most common first. */
export function symptomsFor(plantId: PlantId, day: number): Symptom[] {
  const kind = growKind(plantId);
  const early = day <= waitUntilDay(plantId) + SHOW_NOT_YET_DAYS;
  switch (kind) {
    case 'sprout': return ['smell', 'not_sprouting', 'fuzz'];
    case 'regrow': return ['slimy', 'yellow', 'bugs'];
    case 'cutting': return [...(early ? ['no_roots' as const] : []), 'yellow', 'wilting', 'leggy', 'bugs', 'holes', 'brown_tips'];
    case 'micro': {
      const out: Symptom[] = early ? ['not_sprouting'] : [];
      out.push('fuzz', 'yellow', 'leggy', 'wilting');
      if (plantId === 'sunflower') out.push('hulls');
      return out;
    }
    case 'seedPot': {
      const out: Symptom[] = early ? ['not_sprouting'] : [];
      out.push('fuzz', 'yellow', 'leggy', 'wilting', 'bugs', 'holes');
      if (plantId === 'palak') out.push('lines');
      if (plantId === 'keerai') out.push('stem');
      if (LEAFY.includes(plantId)) out.push('brown_tips');
      if (plantId === 'coriander' || plantId === 'palak') out.push('flowering');
      return out;
    }
  }
}

const q = (id: string, text: string, yes: Step, no: Step): Step => ({ q: { id, text, yes, no } });
const r = (result: Problem): Step => ({ result });

/** The first step after picking a symptom (some depend on the plant and its day). */
export function firstStep(symptom: Symptom, plantId: PlantId, day: number): Step {
  const kind = growKind(plantId);
  switch (symptom) {
    case 'fuzz':
      if (kind === 'sprout') {
        return q('fuzz_tails', 'Is it only fine white hairs along the sprout tails, and do the sprouts smell fresh?', r('root_hairs'), r('sprout_mold'));
      }
      if (kind === 'seedPot') {
        return q('fuzz_collapse', 'Are any seedlings falling over, or thin and dark where they meet the soil?', r('damping_off'),
          q('fuzz_spread', 'Is the fuzz spreading like cobwebs over the soil or onto the seedlings?', r('damping_off'), r('mold_watch')));
      }
      return q('fuzz_roots', 'Is the white fuzz only on the roots, and does it vanish a minute after you mist it?', r('root_hairs'),
        q('fuzz_spread', 'Is it spreading like cobwebs over the soil or stems, or is it grey, green, black or pink?', r('mold'), r('mold_watch')));
    case 'yellow':
      if (kind === 'regrow') return q('onion_water', 'Is the water cloudy or smelly, or do the roots feel slimy?', r('slimy_roots'), r('onion_tired'));
      {
        const wet = q('yellow_wet', 'Is the soil soggy, or is water collecting under the tray or pot?', r('yellow_wet'), r('yellow_light'));
        return kind === 'micro' ? q('yellow_covered', 'Was it kept covered or in the dark until a day or two ago?', r('yellow_covered'), wet) : wet;
      }
    case 'leggy':
      return r('leggy');
    case 'wilting':
      return q('wilt_dry', 'Is the soil or growing mat dry when you touch it?', r('wilting_dry'), r('wilting_rot'));
    case 'not_sprouting':
      if (day <= waitUntilDay(plantId)) return r('too_early');
      if (kind === 'sprout') return r('sprout_slow');
      return q('kept_moist', 'Did the seeds stay damp, but not soggy, every day since sowing?', r('no_sprout'), r('dried_out'));
    case 'no_roots':
      if (day <= waitUntilDay(plantId)) return r('roots_soon');
      return q('stem_soft', 'Is the stem soft, dark or slimy where it sits in the water?', r('cutting_rot'), r('roots_slow'));
    case 'smell':
      return r('sour');
    case 'slimy':
      return r('slimy_roots');
    case 'bugs':
      return r(kind === 'regrow' ? 'thrips' : 'aphids');
    case 'holes':
      return r(plantId === 'keerai' ? 'caterpillar' : 'leaf_caterpillar');
    case 'lines':
      return r('leaf_miner');
    case 'stem':
      return r('weevil');
    case 'brown_tips':
      return q('fed_recently', 'Did you give it fertiliser in the last week?', r('burnt_tips'), r('heat_stress'));
    case 'flowering':
      return r('bolting');
    case 'hulls':
      return r('hulls');
  }
}

const NEEM = 'If they keep coming back, use the neem kernel spray on the Pests card, and wash leaves well before eating.';

const ADVICE: Record<Problem, Advice> = {
  root_hairs: {
    title: 'Root hairs, not mold', level: 'normal',
    likely: 'Fine, even white hairs grow from young roots to help them drink. They look fuzzy in dry air and lie flat when wet.',
    steps: ['Nothing to fix. Keep your usual routine.', 'Look again tomorrow: root hairs stay on the roots and never spread onto the soil, stems or leaves.'],
    discardIf: null, prevent: 'Nothing to prevent: this is healthy growth.', checkAgain: 'Tomorrow, in daylight',
    offerRestart: false, sources: [NEL_GUIDE],
  },
  mold: {
    title: 'Mold on the tray', level: 'discard',
    likely: 'Mold grows when a dense tray stays too wet, too humid or without moving air. On food you eat raw, it is not worth the risk.',
    steps: ['Do not eat any of this tray.', 'Throw the greens and the growing medium away.', 'Wash the tray with hot soapy water and let it dry fully.', 'Start again when you are ready: restarting costs nothing.'],
    discardIf: 'Extension guides advise throwing away any microgreen crop that grows mold.',
    prevent: 'Water less, from below if you can, keep air moving with an open window or a small fan, and sow a little thinner.',
    checkAgain: null, offerRestart: true, sources: [S.lsuMicro, S.wvuMicro],
  },
  damping_off: {
    title: 'Likely damping off', level: 'act',
    likely: 'Soil fungi attack young seedlings in wet, still conditions. They pinch at the soil line and fall over, and it spreads to neighbours.',
    steps: ['Pull out fallen seedlings with the soil around them and throw them away.', 'Let the top of the soil dry before you water again, then water from below if you can.', 'Give the pot moving air and bright light.', 'Do not reuse this soil for seedlings.'],
    discardIf: 'Throw away seedlings that have fallen over. They rarely recover.',
    prevent: 'Next time: a pot with drainage holes, fresh potting mix, thinner sowing and no standing water.',
    checkAgain: 'Tomorrow morning', offerRestart: true, sources: [S.umnDamping, S.usuDamping],
  },
  mold_watch: {
    title: 'Watch it for a day', level: 'watch',
    likely: 'It is not clearly root hairs or mold yet. Wet, still air is what lets mold take hold.',
    steps: ['Water less today and keep air moving around it.', 'Look again tomorrow in daylight. If fuzz spreads onto the soil, stems or leaves, treat it as mold.'],
    discardIf: null, prevent: 'Moving air and a medium that is damp, not wet, keep mold away.',
    checkAgain: 'Tomorrow, in daylight', offerRestart: false, sources: [S.lsuMicro, S.wvuMicro],
  },
  sprout_mold: {
    title: 'Mold on the sprouts', level: 'discard',
    likely: 'Warm, damp jars are ideal for mold and bacteria. Fuzz that is not just fine tail hairs, or any off smell, is a food-safety risk.',
    steps: ['Throw the whole batch away. Do not taste to check.', 'Wash the jar and lid with hot soapy water and dry them.', 'Start a fresh batch with clean beans.'],
    discardIf: 'Always throw away sprouts with mold or an off smell.',
    prevent: 'Rinse at least every 12 hours (every 6 to 8 in hot weather), drain fully and never leave water standing in the jar.',
    checkAgain: null, offerRestart: true, sources: [S.vtSprouts],
  },
  yellow_covered: {
    title: 'Normal after being covered', level: 'normal',
    likely: 'Seedlings grown in the dark have not made their green colour yet. It comes within a day or two of light.',
    steps: ['Give it bright, indirect light today.', 'Check the colour tomorrow.'],
    discardIf: null, prevent: 'Uncover on the day the guide says.', checkAgain: 'Tomorrow', offerRestart: false,
    sources: [S.etiolation, S.usuMicro],
  },
  yellow_wet: {
    title: 'Too much water', level: 'act',
    likely: 'Roots sitting in wet soil run short of air and start to rot, so the lower leaves turn yellow first.',
    steps: ['Pour off standing water and let the top dry a little before watering again.', 'Make sure the tray or pot has open drainage holes.', 'Water less often, a little at a time.'],
    discardIf: null, prevent: 'Water only when the top feels just damp, not wet.', checkAgain: 'In 2 days', offerRestart: false,
    sources: [S.umdWet, S.isuWet],
  },
  yellow_light: {
    title: 'Needs more light (or food for longer crops)', level: 'watch',
    likely: 'Too little light is the usual cause. On longer crops in soil, old lower leaves can also yellow when food runs low.',
    steps: ['Move it to the brightest spot you have, out of harsh afternoon sun.', 'For coriander, palak, keerai or pudina, see the Feeding card on the plant page.'],
    discardIf: null, prevent: 'A few hours of bright light every day.', checkAgain: 'In 3 days', offerRestart: false,
    sources: [NEL_GUIDE],
  },
  onion_tired: {
    title: 'Ready for soil', level: 'watch',
    likely: 'Greens regrown in water live on the food stored in the bulb. After a week or two in water, they pale unless the bulb goes into soil.',
    steps: ['Plant the bulb in a small pot of damp potting mix, with only the greens above the soil.', 'Keep it in bright light and trim off the yellow tips.'],
    discardIf: null, prevent: 'Move it to soil once the roots are about 5 cm long.', checkAgain: 'In a week', offerRestart: false,
    sources: [NEL_GUIDE],
  },
  leggy: {
    title: 'Stretching for light', level: 'watch',
    likely: 'Tall, thin, floppy stems mean the plant is reaching for more light. Stretched seedlings also catch damping off more easily.',
    steps: ['Move it closer to a bright window or a balcony with morning sun.', 'Turn the tray or pot once a day so it grows straight.', 'Water a little less until the stems firm up.'],
    discardIf: null, prevent: 'Give light from the day the guide says, not later.', checkAgain: 'In 2 days', offerRestart: false,
    sources: [S.umnSeedlings],
  },
  wilting_dry: {
    title: 'Thirsty', level: 'act',
    likely: 'The soil or mat dried out, often on hot days. Plants wilt the same way when they are too wet, so the touch test matters.',
    steps: ['Water gently now, from below if you can.', 'Keep it out of harsh midday sun until it perks up.', 'On days above 35°C, check again in the evening.'],
    discardIf: null, prevent: 'Check moisture morning and evening in hot weather.', checkAgain: 'This evening', offerRestart: false,
    sources: [S.umdWet],
  },
  wilting_rot: {
    title: 'Too wet at the roots', level: 'act',
    likely: 'Wilting in wet soil usually means the roots are rotting: damaged roots cannot take up water.',
    steps: ['Stop watering until the top of the soil dries.', 'Check the drainage holes are open.', 'Remove any mushy, dark plants.'],
    discardIf: 'Throw away plants with mushy, dark or bad-smelling roots.',
    prevent: 'Water less often and never let it sit in water.', checkAgain: 'In 2 days', offerRestart: true,
    sources: [S.isuWet, S.umdWet],
  },
  too_early: {
    title: 'Give it a little more time', level: 'normal',
    likely: 'It has not reached its usual sprouting days yet.',
    steps: ['Keep the seeds damp, not wet.', 'Keep your daily snap going: sprouting soon is normal.'],
    discardIf: null, prevent: 'Nothing to change yet.', checkAgain: 'Tomorrow', offerRestart: false,
    sources: [NEL_GUIDE],
  },
  dried_out: {
    title: 'The seeds dried out', level: 'act',
    likely: 'Seeds that dry out after they start to swell stop sprouting. Too little water keeps the seed coat from opening.',
    steps: ['Keep them damp from now on and give them two more days.', 'If nothing comes up, restart with fresh seeds. Restarting costs nothing.'],
    discardIf: null, prevent: 'Keep seeds damp every day: mist trays twice a day, and keep pot soil evenly moist.', checkAgain: 'In 2 days',
    offerRestart: true, sources: [S.lsuMicro],
  },
  no_sprout: {
    title: 'Old seed or rot in the soil', level: 'act',
    likely: 'If seeds stayed damp and still did not come up, they may be old or poor seed. In soggy soil, fungi can also rot seeds before they appear.',
    steps: ['Restart with fresh, food-grade seeds. Restarting has no penalty.', 'Use fresh potting mix and water less.', 'Tell us which seeds you used: it helps us warn other growers about a bad batch.'],
    discardIf: null, prevent: 'Buy fresh, food-grade seeds, soak them as the guide says, and keep the soil damp, not soggy.',
    checkAgain: null, offerRestart: true, sources: [S.usuDamping, S.lsuMicro],
  },
  sprout_slow: {
    title: 'The beans are not waking up', level: 'act',
    likely: 'Moong usually shows tails within a day of soaking. Old beans, beans that dried out or sat in water, or chlorinated tap water can stop them.',
    steps: ['Rinse and drain them now, and keep the jar in a warm, dark spot.', 'If there are no tails by tomorrow, start again with fresh whole moong.', 'Soak in filtered or boiled-and-cooled water if your tap water smells of chlorine.'],
    discardIf: 'Throw them away if they start to smell sour.',
    prevent: 'Soak 6 to 8 hours or overnight, then rinse and drain 2 to 3 times a day.', checkAgain: 'Tomorrow',
    offerRestart: true, sources: [S.ncsuSprouts],
  },
  roots_soon: {
    title: 'Roots are on the way', level: 'normal',
    likely: 'A mint cutting usually grows roots from its leaf joints within 2 to 4 weeks.',
    steps: ['Keep one or two leaf joints under water and no leaves in the water.', 'Change the water when it looks cloudy.', 'Keep it in bright, indirect light.'],
    discardIf: null, prevent: 'Nothing to change yet.', checkAgain: 'In 3 days', offerRestart: false,
    sources: [S.msuCuttings],
  },
  roots_slow: {
    title: 'Give the cutting a fresh start', level: 'watch',
    likely: 'Roots come from the leaf joints. A cutting without a joint under water, or in stale water, is slow to root.',
    steps: ['Trim the stem just below a leaf joint and pull off the leaves that would sit in water.', 'Put it in fresh water with one or two joints under water.', 'Keep it in bright, indirect light and give it another week.'],
    discardIf: null, prevent: 'Use a short, healthy tip cutting, 10 to 15 cm long.', checkAgain: 'In a week', offerRestart: false,
    sources: [S.msuCuttings, S.ufCuttings],
  },
  cutting_rot: {
    title: 'The cutting is rotting', level: 'act',
    likely: 'A stem that turns soft and dark in water is rotting and will not root.',
    steps: ['Throw this cutting away.', 'Take a fresh tip cutting with clean scissors, just below a leaf joint.', 'Use a clean glass, fresh water, and change it when cloudy.'],
    discardIf: 'Throw away cuttings with soft, dark or slimy stems.',
    prevent: 'Keep leaves out of the water and change the water often.', checkAgain: null, offerRestart: true,
    sources: [S.msuCuttings],
  },
  sour: {
    title: 'Spoiled sprouts', level: 'discard',
    likely: 'A sour smell or slimy feel means bacteria have grown. This is a food-safety problem.',
    steps: ['Throw them away. Do not eat them, and do not taste to check.', 'Wash the container with hot soapy water and dry it.', 'Next batch: rinse at least every 12 hours, and every 6 to 8 in hot weather, draining fully each time.'],
    discardIf: 'Always throw away sprouts that smell sour or feel slimy.',
    prevent: 'Children, older people, pregnant women and anyone with a weak immune system should eat sprouts cooked, not raw.',
    checkAgain: null, offerRestart: true, sources: [S.vtSprouts],
  },
  slimy_roots: {
    title: 'Water needs changing more often', level: 'act',
    likely: 'Slimy roots and cloudy water mean the water has gone stale and bacteria are growing.',
    steps: ['Rinse the roots gently and put it in fresh water now.', 'Peel off any slimy outer layer and trim roots that have turned brown and mushy.', 'Change the water every day from now on.'],
    discardIf: 'Throw the bulb away if it is soft and still smells bad after rinsing.',
    prevent: 'Fresh water daily, a glass that is washed each time, and a move to soil after a week or two.', checkAgain: 'Tomorrow',
    offerRestart: false, sources: [NEL_GUIDE],
  },
  aphids: {
    title: 'Likely aphids', level: 'act',
    likely: 'Small soft insects on young shoots and under leaves. Leaves curl and get sticky, sometimes with black sooty mould.',
    steps: ['Wash them off with a gentle stream of water, leaf undersides too.', 'Pinch off badly curled shoots.', 'A yellow sticky card nearby shows if they come back.', NEEM],
    discardIf: null, prevent: 'Check leaf undersides every few days; act early.', checkAgain: 'In 3 days', offerRestart: false,
    sources: [S.tnauAphid, S.tnauCorianderAphid],
  },
  thrips: {
    title: 'Likely thrips', level: 'act',
    likely: 'Tiny pale insects scrape the leaves, leaving white, silvery patches. Badly hit leaves dry from the tip down.',
    steps: ['Spray the leaves with plain water, inside the leaf folds too.', 'Cut off leaves that have dried.', 'A blue or yellow sticky card nearby shows if they come back.', NEEM],
    discardIf: null, prevent: 'Check new leaves every few days, and keep the pot clear of weeds and dead leaves.', checkAgain: 'In 3 days',
    offerRestart: false, sources: [S.tnauThrips],
  },
  caterpillar: {
    title: 'Likely leaf webber caterpillar', level: 'act',
    likely: 'Leaves stuck together with silk threads, with a small green caterpillar feeding inside. Webbed leaves dry up.',
    steps: ['Pick off the webbed leaves with the caterpillars inside and throw them away.', 'Check the plant again every day for a week.'],
    discardIf: null, prevent: 'Daily checks catch them early.', checkAgain: 'Tomorrow', offerRestart: false, sources: [S.tnauAmaranth],
  },
  leaf_caterpillar: {
    title: 'Likely leaf-eating caterpillars', level: 'act',
    likely: 'Young caterpillars scrape leaves until they look papery white. Older ones eat ragged holes.',
    steps: ['Look under the leaves, morning and evening, and pick the caterpillars off by hand.', 'Remove badly eaten leaves.', 'Check again every day for a week.'],
    discardIf: null, prevent: 'Check leaf undersides for eggs and tiny caterpillars every few days.', checkAgain: 'Tomorrow',
    offerRestart: false, sources: [S.vikasSpinach],
  },
  leaf_miner: {
    title: 'Likely leaf miner', level: 'act',
    likely: 'Tiny maggots tunnel between the leaf surfaces and leave wavy, winding lines.',
    steps: ['Pick off leaves with tunnels and throw them away: do not eat them.', NEEM],
    discardIf: null, prevent: 'Remove the first mined leaves as soon as you see them.', checkAgain: 'In 3 days', offerRestart: false,
    sources: [S.tnauMiner, S.vikasSpinach],
  },
  weevil: {
    title: 'Likely stem weevil', level: 'act',
    likely: 'Grubs tunnel through the stem: zig-zag tunnels, swelling and splitting stems.',
    steps: ['Pull out the affected plants with the grubs inside and throw them away.', 'Keep wild amaranth weeds away from your pots.'],
    discardIf: null, prevent: 'Remove affected plants early so it does not spread.', checkAgain: 'In 3 days', offerRestart: false,
    sources: [S.tnauAmaranth],
  },
  burnt_tips: {
    title: 'Too much fertiliser', level: 'act',
    likely: 'Salts from too much fertiliser burn leaf tips and edges and can leave a white crust on the soil.',
    steps: ['Stop feeding for now.', 'Scrape off any white crust, then water until it runs out of the holes. Do it again a few hours later.', 'When you feed again, use less than the label says.'],
    discardIf: null, prevent: 'Feed damp soil, follow the label, and less is safer.', checkAgain: 'In a week', offerRestart: false,
    sources: [S.psuSalts],
  },
  heat_stress: {
    title: 'Heat or dry air', level: 'watch',
    likely: 'Brown, crisp tips without recent feeding usually come from heat and dry air.',
    steps: ['Move it out of harsh afternoon sun.', 'Water early in the morning on hot days.'],
    discardIf: null, prevent: 'Partial shade in hot weather.', checkAgain: 'In 3 days', offerRestart: false, sources: [NEL_GUIDE],
  },
  bolting: {
    title: 'Bolting (flowering early)', level: 'watch',
    likely: 'Heat and long days make coriander and palak flower early. Leaves then turn smaller and stronger tasting.',
    steps: ['Harvest the good leaves now.', 'Pinch off flower stalks if you want a few more leaves.', 'Next time, sow in a cooler spell and give afternoon shade.'],
    discardIf: null, prevent: 'Coriander likes 20 to 25°C: in Tamil Nadu, TNAU suggests sowing in June–July or October–November.',
    checkAgain: null, offerRestart: false, sources: [S.tnauCoriander, S.bolting],
  },
  hulls: {
    title: 'Seed hulls still on', level: 'normal',
    likely: 'Sunflower seed shells often stick to the first leaves.',
    steps: ['Mist the tops: once moist, most hulls drop by themselves.', 'Gently pull off any left before harvest.'],
    discardIf: null, prevent: 'Soak the seeds 8 to 12 hours before sowing.', checkAgain: 'Tomorrow', offerRestart: false,
    sources: [S.usask, S.usuMicro],
  },
};

/** Where one plant needs different words or a better source than the shared advice. */
const FOR_PLANT: Partial<Record<Problem, Partial<Record<PlantId, Partial<Advice>>>>> = {
  too_early: {
    coriander: {
      likely: 'Coriander is slow to come up: 8 to 15 days is normal. Seeds split in two before sowing come up more evenly.',
      sources: [S.tnauCoriander],
    },
  },
  yellow_light: {
    mustard: { likely: 'Too little light is the usual cause.', steps: ['Move the tray to the brightest spot you have, out of harsh afternoon sun.'] },
    sunflower: { likely: 'Too little light is the usual cause.', steps: ['Move the tray to the brightest spot you have, out of harsh afternoon sun.'] },
    methi: { likely: 'Too little light is the usual cause.', steps: ['Move the tray to the brightest spot you have, out of harsh afternoon sun.'] },
    radish: { likely: 'Too little light is the usual cause.', steps: ['Move the tray to the brightest spot you have, out of harsh afternoon sun.'] },
  },
  bolting: {
    palak: { prevent: 'Palak does best in the cooler months; in summer, give it afternoon shade and harvest often.', sources: [S.bolting] },
  },
};

/** The advice for a result, worded for the plant when it needs it. */
export function adviceFor(problem: Problem, plantId?: PlantId): Advice {
  const base = ADVICE[problem];
  const extra = plantId ? FOR_PLANT[problem]?.[plantId] : undefined;
  return extra ? { ...base, ...extra } : base;
}

/** How much a result helped, asked after "This helped": three plain choices (no 1-to-5 scale to think about). */
export const HELP_SCORES = ['little', 'somewhat', 'fully'] as const;
export type HelpScore = (typeof HELP_SCORES)[number];

/** A help score from anywhere (a tap, a stored report, the network); anything else is no score. */
export function parseHelpScore(x: unknown): HelpScore | null {
  return typeof x === 'string' && (HELP_SCORES as readonly string[]).includes(x) ? (x as HelpScore) : null;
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
