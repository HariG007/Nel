/**
 * The service layer every screen talks to. Phase 1 to 5 use the sample-data
 * implementation (mock/mockService.ts); Phase 6 swaps in Supabase behind the
 * same interface, so screens never change.
 */

import type { FertiliserChoice, PlantId } from '../domain/plants.ts';
import type { SubState } from '../domain/entitlement.ts';
import type { Locale } from '../theme/tokens.ts';

export type ServiceErrorKind = 'offline' | 'network' | 'server' | 'not_found' | 'forbidden' | 'rate_limited' | 'validation' | 'suspended';

export interface ServiceError { kind: ServiceErrorKind; message: string; retryable: boolean }

export type Result<T> = { ok: true; data: T } | { ok: false; error: ServiceError };

export type Role = 'grower' | 'watcher';

export interface Me {
  id: string;
  nickname: string;
  role: Role;
  city: string; // the only location ever shown to others
  locale: Locale;
  xp: number;
  harvests: number;
  credits: number;
  streak: { current: number; longest: number; freezes: number };
  sub: SubState;
  permanentUnlocks: PlantId[];
  partnerSuggestions: boolean;
}

export type GrowStatus = 'snap_today' | 'done_today' | 'at_risk' | 'ready_to_harvest' | 'paused' | 'harvested' | 'failed';

export interface Grow {
  id: string;
  plantId: PlantId;
  startedOn: string; // IST day key
  day: number; // Day N of cycle
  totalDays: number;
  status: GrowStatus;
  fertiliser: FertiliserChoice | null;
  nextTask: string;
  photoUrl: string | null;
}

export interface FeedItem {
  id: string;
  growerId: string;
  growerNickname: string;
  city: string;
  distanceBand: 'same_city' | 'within_10km' | 'within_25km';
  plantId: PlantId;
  day: number;
  totalDays: number;
  caption: string; // the plant's daily voice
  cheers: number;
  loopUrl: string | null;
  postedAt: string;
}

export interface BoardRow { rank: number; userId: string; nickname: string; score: number; isMe: boolean }

export interface NelService {
  getMe(): Promise<Result<Me>>;
  getGarden(): Promise<Result<Grow[]>>;
  getFeed(tab: 'today' | 'following' | 'nearby' | 'discover'): Promise<Result<FeedItem[]>>;
  getBoard(scope: 'city' | 'state' | 'friends' | 'plant', who: Role): Promise<Result<BoardRow[]>>;
  setFertiliser(growId: string, choice: FertiliserChoice): Promise<Result<Grow>>;
  setPartnerSuggestions(on: boolean): Promise<Result<Me>>;
}
