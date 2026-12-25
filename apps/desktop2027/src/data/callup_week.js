// Whether a scoring week he was active in used one of his call-ups: it did unless his NFL team was off (the league's ruling of October 16, 2026).
// Judged by the team he was on THAT week, never the one he is on today: after a trade, his new team's week off may be a week his old team played.
// One rule for the page (cap_team.js) and for the saved record of a finished season (scripts/lib/taxi_callups.mjs). Pure: nothing is asked here.
import {hadGame} from '../components/game_day/that_week.js';
const NFL_TEAMS=32;
/**
 * points: his score that week, or null. box: his weekly statistics ({weeks: [{week, box: {team}}]}), or null. now: his NFL team today.
 * schedule: {byTeam: {NE: [{week}]}}, or null.   byes: {NE: week}, used without a schedule.
 * -> true: a call-up · false: his team was off · null: not known, and then the whole count isn't. No score and a score of 0 settle nothing.
 */
export function usesWeek({week,points=null,box=null,now=null,schedule=null,byes=null}){
 if(points)return true;
 const team=now&&now!=='FA'?now:null,games=schedule&&Object.values(schedule.byTeam),off=byes&&Object.values(byes);
 // a week nobody was off: his team had a game, whichever it was
 if(team&&(games?games.length===NFL_TEAMS&&games.every(list=>list.some(g=>g.week===week)):off?.length===NFL_TEAMS&&!off.includes(week)))return true;
 return hadGame({week,box,now:team,schedule,byes});
}
