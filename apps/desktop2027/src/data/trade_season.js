// The two questions about a trade made after the deadline that wait on a league ruling. Both answers are here and nowhere else, so a ruling changes this one line.
//   counts   'this'  players and traded salary both count in the season that is ending, until the league's contracts roll over. What the live league does today.
//            'next'  the whole trade is held to next season's cap, the most traded salary is half of next season's salary, and it waits for that league year.
//   overCap  'accept' once the season is over a team can be over the limit, and accepts that. The cap is off from the end of the season (league_context_v1.md §A1, §G4).
//            'stop'   no trade goes through while a team is over, all year (§A6 as it is written).
// Before the season ends the cap is a hard stop under either answer.
export const AFTER_SEASON = Object.freeze({ counts: 'this', overCap: 'accept' });

const ALLOWED = { counts: ['this', 'next'], overCap: ['accept', 'stop'] };
/** The setting in use, or the one given. An answer nobody defined is an error, never a quiet default. */
export function afterSeason(rules = AFTER_SEASON) {
  for (const [k, allowed] of Object.entries(ALLOWED)) if (!allowed.includes(rules[k])) throw new Error(`trade_season: ${k} can't be ${rules[k]}`);
  return rules;
}
