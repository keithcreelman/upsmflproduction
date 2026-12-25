// The question about a trade made after the deadline that waits on a league ruling. The answer is here and nowhere else, so a ruling changes this one line.
//   counts   'this'  players and traded salary both count in the season that is ending, until the league's contracts roll over. What the live league does today.
//            'next'  the whole trade is held to next season's cap, the most traded salary is half of next season's salary, and it waits for that league year.
// Being over the cap is settled and has no setting. It never blocks a trade: while the cap applies, each team over it accepts its own exact amount (ruling of
// September 28, 2026), and from the end of the fantasy season to the Free Agent Auction the cap is off (DR-CAP-OFFSEASON-02).
export const AFTER_SEASON = Object.freeze({ counts: 'this' });

const ALLOWED = { counts: ['this', 'next'] };
/** The setting in use, or the one given. An answer nobody defined is an error, never a quiet default. */
export function afterSeason(rules = AFTER_SEASON) {
  for (const [k, allowed] of Object.entries(ALLOWED)) if (!allowed.includes(rules[k])) throw new Error(`trade_season: ${k} can't be ${rules[k]}`);
  return rules;
}
