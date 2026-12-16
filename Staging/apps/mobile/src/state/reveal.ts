/**
 * The rank reveal plays once per app session (PRD 28a). Memory only: a new session can play it again.
 * The preview controls can reset it to see it again.
 */
let played = false;

export const revealSession = {
  played: (): boolean => played,
  mark: (): void => { played = true; },
  reset: (): void => { played = false; },
};
