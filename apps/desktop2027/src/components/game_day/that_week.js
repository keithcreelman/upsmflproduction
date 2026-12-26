// Did a player's NFL team play in a finished week? His team today can't say: he may have been on another one then, with another bye. Pure: nothing is asked or drawn here.
import {nflTeam} from '../../format/index.js';
/**
 * → true (his team had a game), false (it was off), or null (not settled, and the page says so).
 * score: a recorded score for that week, or null.   box: his weekly statistics ({weeks: [{week, box: {team}}]}), or null when they weren't read.
 * now: his NFL team today.   schedule: the season's games ({byTeam: {NE: [{week}]}}), or null.   byes: {NE: week}, used only when the schedule wasn't read.
 * A score, or statistics for that week, settle it. Otherwise the teams he played for just before and just after do, when both had a game or both were off.
 */
export function hadGame({week,score=null,box=null,now=null,schedule=null,byes=null}){
 if(Number.isFinite(score))return true;
 const seen=(box?.weeks??[]).filter(w=>w.box&&Number.isInteger(w.week)).sort((a,b)=>a.week-b.week);if(seen.some(w=>w.week===week))return true;
 const team=w=>w?.box.team?nflTeam(w.box.team):null,before=team(seen.filter(w=>w.week<week).at(-1)),next=seen.find(w=>w.week>week),after=next?team(next):now&&now!=='FA'?nflTeam(now):null;
 const covered=Object.values(schedule?.byTeam??{}).some(list=>list.some(g=>g.week===week));
 const had=t=>!t?null:covered?schedule.byTeam[t]?schedule.byTeam[t].some(g=>g.week===week):null:Number.isInteger(byes?.[t])?byes[t]!==week:null;
 const a=had(before),b=had(after);return a!==null&&a===b?a:null;
}
