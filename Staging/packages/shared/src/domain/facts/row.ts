import type { PlantId } from '../plants.ts';

/** What a line of the day is: a fact, a grow tip, a thought (an original line, never a borrowed quote), or why it matters. */
export type FactKind = 'fact' | 'tip' | 'line' | 'impact';

/** One line of the library, compactly: id, kind, the plant it is about ('' for none), then English, Tamil, Kannada. */
export type FactRow = readonly [id: string, kind: FactKind, plant: PlantId | '', en: string, ta: string, kn: string];
