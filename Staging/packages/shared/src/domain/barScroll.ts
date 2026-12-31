/**
 * The bottom tab bar on Watch hides while the feed scrolls down and comes back once the person has been
 * scrolling up for half a second (founder, 31 Dec 2026). A pure step function: the screen feeds it every
 * scroll offset and runs the one command it returns; the half-second wait is the screen's single timer.
 *
 * - At the top of the feed (or pulled past it), and at its end, the bar always shows.
 * - Finger jitter never flips it: a direction counts only after BAR_SCROLL.travelPx of travel that way.
 * - Down hides at once and cancels a pending show; up arms the show, which fires after showAfterMs
 *   unless the feed turns down again first.
 * - Bad input (NaN, Infinity, a negative end) changes nothing.
 */

export const BAR_SCROLL = { topPx: 24, endPx: 24, travelPx: 12, showAfterMs: 500 } as const;

export interface BarScrollState {
  y: number;
  dir: -1 | 0 | 1;
  travel: number;
  hidden: boolean;
  /** A show is waiting on the timer. */
  armed: boolean;
}

/** What the screen does after a step: nothing, hide or show the bar, start or cancel the show timer. */
export type BarCmd = 'none' | 'hide' | 'show' | 'arm' | 'disarm';

export const BAR_START: BarScrollState = { y: 0, dir: 0, travel: 0, hidden: false, armed: false };

/** Back to shown at offset y (a page change, the screen leaving); `show` when the bar was hidden. */
export function barReset(s: BarScrollState, y = 0): { next: BarScrollState; cmd: BarCmd } {
  const at = Number.isFinite(y) ? y : 0;
  return { next: { ...BAR_START, y: at }, cmd: s.hidden ? 'show' : s.armed ? 'disarm' : 'none' };
}

/**
 * One scroll event. `y` is the content offset; `maxY` the largest offset the content allows
 * (content height minus viewport height), or Infinity when unknown.
 */
export function barScroll(s: BarScrollState, y: number, maxY: number = Infinity): { next: BarScrollState; cmd: BarCmd } {
  if (!Number.isFinite(y)) return { next: s, cmd: 'none' };
  const end = typeof maxY === 'number' && !Number.isNaN(maxY) && maxY > 0 ? maxY : Infinity;
  // The top (pull to refresh is negative) and the end of a feed that scrolls: always shown.
  if (y <= BAR_SCROLL.topPx || (end !== Infinity && end > BAR_SCROLL.topPx && y >= end - BAR_SCROLL.endPx)) {
    return barReset(s, y);
  }
  const dy = y - s.y;
  const dir: -1 | 0 | 1 = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  if (dir === 0) return { next: s, cmd: 'none' };
  const travel = (dir === s.dir ? s.travel : 0) + Math.abs(dy);
  const moved: BarScrollState = { ...s, y, dir, travel };
  if (travel < BAR_SCROLL.travelPx) return { next: moved, cmd: 'none' };
  if (dir > 0) {
    if (!s.hidden) return { next: { ...moved, hidden: true, armed: false }, cmd: 'hide' };
    if (s.armed) return { next: { ...moved, armed: false }, cmd: 'disarm' };
    return { next: moved, cmd: 'none' };
  }
  if (s.hidden && !s.armed) return { next: { ...moved, armed: true }, cmd: 'arm' };
  return { next: moved, cmd: 'none' };
}

/** The show timer fired: shows only if a show was still waiting (a late timer after a cancel does nothing). */
export function barTimerFired(s: BarScrollState): { next: BarScrollState; cmd: BarCmd } {
  if (!s.armed) return { next: s, cmd: 'none' };
  return { next: { ...s, armed: false, hidden: false, travel: 0 }, cmd: 'show' };
}
