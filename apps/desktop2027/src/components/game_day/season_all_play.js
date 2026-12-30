// All-Play for the season beside the week being played, and what moved since the last time MFL was read. Arithmetic on recorded and live scores only.
import {seasonRows,lineupsOf,isFinal} from '../league/season_model.js';
import {allPlay,valueOf,round} from './week_model.js';
const add=(a,b)=>({w:a.w+b.w,l:a.l+b.l,t:a.t+b.t}),ZERO=Object.freeze({w:0,l:0,t:0});
/** Each finished week's twelve scores; a week that lacks one isn't used, and none after it is. */
function finished(snapshot,before){
 const rows=seasonRows(snapshot),out=[];
 for(let w=1;w<before&&isFinal(snapshot,w);w++){
  const later=w>snapshot.throughWeek?new Map(lineupsOf(snapshot,w).map(r=>[r.franchiseId,r.points])):null,scores=rows.map(r=>({id:r.franchiseId,points:(later?later.get(r.franchiseId):r.weekly[w-1])??null}));
  if(scores.some(s=>!Number.isFinite(s.points)))break;out.push(scores);
 }
 return out;
}
/** {through, teams: Map id → {done, now}}   done: Weeks 1 to `through`, finished   now: the same with this week as it stands, null when this week adds nothing yet */
export function seasonAllPlay(model,key='points'){
 const weeks=finished(model.snapshot,model.week),total=new Map(model.teams.map(t=>[t.id,ZERO])),this_=allPlay(model.teams,key),whole=weeks.length===model.week-1;
 for(const week of weeks)for(const [id,r] of allPlay(week))total.set(id,add(total.get(id)??ZERO,r));
 return {through:weeks.length,teams:new Map(model.teams.map(t=>[t.id,{done:weeks.length?total.get(t.id):null,now:whole&&this_.get(t.id)?add(total.get(t.id),this_.get(t.id)):null}]))};
}
export const share=r=>r&&r.w+r.l+r.t?(r.w+r.t/2)/(r.w+r.l+r.t):null;
/** The gap to the week's best score, best first. */
export function highScore(model){
 const list=model.teams.filter(t=>t.points!==null).sort((a,b)=>b.points-a.points||(a.id<b.id?-1:1));
 return list.map((t,i)=>({id:t.id,points:t.points,rank:1+list.filter(o=>o.points>t.points).length,behind:round(list[0].points-t.points),order:i}));
}
/** What changed between the last two reads of MFL that differ: {since, teams: Map id → {points, places}}. Nothing on the first read, for another week, or once it is final. */
let last=null,kept=null;
export function movement(model){
 const at=model.scores.readAt;if(model.state!=='live'||model.scores.state!=='fresh'||!at)return null;
 const now={week:model.week,at,teams:new Map(highScore(model).map(r=>[r.id,r]))};
 if(!last||last.week!==now.week){last=now;kept=null;return null;}
 if(last.at!==now.at&&[...now.teams].some(([id,r])=>last.teams.get(id)?.points!==r.points)){
  kept={week:now.week,since:last.at,teams:new Map([...now.teams].map(([id,r])=>{const was=last.teams.get(id);return [id,was?{points:round(r.points-was.points),places:was.rank-r.rank}:null];}))};last=now;
 }
 return kept?.week===now.week?kept:null;
}
