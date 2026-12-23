/**
 * Geometry for the plant's talking node on the plant page (a dot on a leaf, a line, a speech bubble). Pure and
 * seeded, so a plant says its lines in the same order every time, and so it can be tested without a phone. (The
 * soil bed under the pot is a pre-rendered image: scripts/build-soil.py.)
 */
import { seeded } from './celebrate.ts';

// ── The plant talks ───────────────────────────────────────────────────────────────────────────────────────────

/** A point on an illustration the plant speaks from, as fractions of the art's box (0,0 top left; 1,1 bottom right). */
export interface TalkAnchor { x: number; y: number }

/**
 * Where the bubble and its line go. The bubble sits in the band above the art, pulled towards the anchor's side
 * and kept `margin` inside the stage; the line runs from the anchor to the bubble's lower edge, above the anchor.
 */
export function talkLayout(o: {
  stageW: number; anchorX: number; anchorY: number; bubbleW: number; bubbleH: number; top: number; margin?: number; pull?: number;
}): { left: number; top: number; line: { x: number; y: number; length: number; angle: number } } {
  const margin = o.margin ?? 12;
  const pull = o.pull ?? 22;
  const side = o.anchorX < o.stageW / 2 ? -1 : 1;
  const maxLeft = Math.max(margin, o.stageW - margin - o.bubbleW);
  const left = Math.min(maxLeft, Math.max(margin, o.anchorX - o.bubbleW / 2 + side * pull));
  const inset = Math.min(18, o.bubbleW / 2);
  const bx = Math.min(left + o.bubbleW - inset, Math.max(left + inset, o.anchorX));
  const by = o.top + o.bubbleH;
  const dx = bx - o.anchorX;
  const dy = by - o.anchorY;
  return {
    left: Math.round(left),
    top: o.top,
    line: { x: o.anchorX, y: o.anchorY, length: Math.max(0, Math.round(Math.hypot(dx, dy))), angle: Math.atan2(dy, dx) },
  };
}

/** The order a plant says its lines in: a shuffle seeded by the plant, so plants side by side say different things. */
export function talkOrder(count: number, seed: number): number[] {
  const order = Array.from({ length: Math.max(0, count) }, (_, i) => i);
  const rnd = seeded(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

/**
 * How a line is typed out: letter by letter in scripts written letter by letter, and word by word (keeping the
 * space) in Tamil and Kannada, where letters join into clusters that must not be split.
 */
export function talkUnits(text: string): string[] {
  if (!text) return [];
  if (/[\u0B80-\u0BFF\u0C80-\u0CFF]/.test(text)) {
    const words = text.split(' ');
    return words.map((w, i) => (i < words.length - 1 ? `${w} ` : w)).filter((w) => w.length > 0);
  }
  return Array.from(text);
}
