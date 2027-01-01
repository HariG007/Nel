/**
 * Growers to follow on Watch (founder, 1 Jan 2027): five picks a session, shown one at a time; Skip or Follow
 * moves to the next, and a skipped grower is not suggested again. Pure: the app keeps the session and the skips.
 */

export const SUGGEST_PER_SESSION = 5;
/** Coming back after this long away starts a new session (fresh picks), as does opening the app or signing in. */
export const SESSION_GAP_MS = 30 * 60 * 1000;
/** Skips kept on the phone; the oldest drop off first so the list never grows without end. */
export const SKIP_CAP = 300;

export interface SuggestCandidate {
  growerId: string;
  language: string;
  city: string | null;
  welcomeCrew: boolean;
}

/** A new session when there was none, the clock went backwards, or the app was away for the gap or longer. */
export function isNewSession(lastActiveMs: number | null, nowMs: number): boolean {
  if (lastActiveMs === null || !Number.isFinite(lastActiveMs) || !Number.isFinite(nowMs)) return true;
  if (nowMs < lastActiveMs) return true;
  return nowMs - lastActiveMs >= SESSION_GAP_MS;
}

/**
 * The session's picks, in order: one Welcome Crew grower first when there is one (they greet new growers, PRD
 * 6.1), then by my language, then my city, keeping the server's order otherwise. Never me, anyone I follow or
 * asked to follow, or anyone skipped; each grower once.
 */
export function pickSuggestions(
  pool: readonly SuggestCandidate[],
  me: { id: string; locale: string; city: string | null },
  exclude: { followed: ReadonlySet<string>; skipped: ReadonlySet<string> },
  n: number = SUGGEST_PER_SESSION,
): string[] {
  const seen = new Set<string>();
  const ok: Array<SuggestCandidate & { at: number }> = [];
  pool.forEach((c, at) => {
    if (!c || typeof c.growerId !== 'string' || !c.growerId || seen.has(c.growerId)) return;
    seen.add(c.growerId);
    if (c.growerId === me.id || exclude.followed.has(c.growerId) || exclude.skipped.has(c.growerId)) return;
    ok.push({ ...c, at });
  });
  const score = (c: SuggestCandidate) => Number(c.language === me.locale) * 2 + Number(!!me.city && c.city === me.city);
  ok.sort((a, b) => score(b) - score(a) || a.at - b.at);
  const crew = ok.find((c) => c.welcomeCrew);
  const ordered = crew ? [crew, ...ok.filter((c) => c !== crew)] : ok;
  return ordered.slice(0, Math.max(0, Math.floor(n))).map((c) => c.growerId);
}

/** Remember a skip: once, newest last, capped. */
export function rememberSkip(skipped: readonly string[], growerId: string, cap: number = SKIP_CAP): string[] {
  if (!growerId) return [...skipped];
  const next = [...skipped.filter((id) => id !== growerId), growerId];
  return next.length > cap ? next.slice(next.length - cap) : next;
}
