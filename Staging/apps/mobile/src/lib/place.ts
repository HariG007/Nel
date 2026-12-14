import type { FeedItem, MessageKey } from '@nel/shared';

/** Watchers only ever see a city and one of these bands, never a finer location (PRD 15.7). */
export const DISTANCE_BAND: Record<FeedItem['distanceBand'], MessageKey> = {
  same_city: 'band.same_city',
  within_10km: 'band.within_10km',
  within_25km: 'band.within_25km',
};
