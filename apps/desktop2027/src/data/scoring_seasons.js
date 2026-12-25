// Which scoring rules each season used, so figures from two seasons are never set side by side as if nothing had changed. From the league's own record of
// what its MFL rules said each year (docs/league_context_v1.md, "Rule changes by year"). Pure data, no page code.
// Superflex (a second quarterback may start, since 2022) changed lineups, not how a play scores, so it is named but isn't a change of scoring.
export const SCORING_CHANGES=Object.freeze([
 {season:2012,what:['Tackle scoring changed','Kickoff and punt return yards began to score','Punters stopped scoring for gross punt yards']},
 {season:2016,what:['Field goals began to score by the yard','Misses from 30 to 44 yards began to cost points']},
 {season:2018,what:['Running backs’ catches went from 0.75 to 0.8','Tackles by linemen and defensive backs went up','Passes defended went from 0.5 to 1.5']},
 {season:2025,what:['Tight ends’ catches went from 1 to 1.5','Long return touchdowns score 7 from 50 yards out']}].map(Object.freeze));
export const FIRST_SEASON=2011,SUPERFLEX_FROM=2022,TE_PREMIUM_FROM=2025;
/** What changed after the earlier of two seasons, up to the later one. Empty when both used the same rules. */
export const changesBetween=(a,b)=>SCORING_CHANGES.filter(c=>c.season>Math.min(a,b)&&c.season<=Math.max(a,b));
export const sameScoring=(a,b)=>!changesBetween(a,b).length;
/** The years around a season that used its rules: {from, to}. to is null while they still apply. */
export function scoringYears(season){
 if(!Number.isInteger(season)||season<FIRST_SEASON)return null;
 const from=SCORING_CHANGES.filter(c=>c.season<=season).at(-1)?.season??FIRST_SEASON,next=SCORING_CHANGES.find(c=>c.season>season);
 return {from,to:next?next.season-1:null};
}
/** "Scoring rules of 2018 to 2024", and for the newest "Scoring rules since 2025". */
export function scoringText(season){const y=scoringYears(season);return !y?'Scoring rules not recorded':y.to===null?'Scoring rules since '+y.from:y.from===y.to?'Scoring rules of '+y.from:'Scoring rules of '+y.from+' to '+y.to;}
/** The league's format that season, in the words owners use. */
export const formatText=season=>season>=TE_PREMIUM_FROM?'Superflex + TE premium':season>=SUPERFLEX_FROM?'Superflex':'One quarterback';
