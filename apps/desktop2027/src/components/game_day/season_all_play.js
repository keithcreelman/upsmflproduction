// All-Play for the season beside the week being played, where that leaves each team, and what moved since the last time MFL was read. Arithmetic on recorded and live scores only.
import {h} from '../../lib/dom.js';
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
/**
 * {through, teams: Map id → {done, now}}   done: Weeks 1 to `through`, finished   now: the same with this week as it stands. Null before anyone has played; from then on a team that hasn't
 * started keeps the record it had, so every team is ranked against the same twelve.
 */
export function seasonAllPlay(model,key='points'){
 const weeks=finished(model.snapshot,model.week),total=new Map(model.teams.map(t=>[t.id,ZERO])),this_=allPlay(model.teams,key),whole=weeks.length===model.week-1,begun=[...this_.values()].some(Boolean),now=id=>!whole||!begun?null:this_.get(id)?add(total.get(id),this_.get(id)):weeks.length?total.get(id):null;
 for(const week of weeks)for(const [id,r] of allPlay(week))total.set(id,add(total.get(id)??ZERO,r));
 return {through:weeks.length,teams:new Map(model.teams.map(t=>[t.id,{done:weeks.length?total.get(t.id):null,now:now(t.id)}]))};
}
export const share=r=>r&&r.w+r.l+r.t?(r.w+r.t/2)/(r.w+r.l+r.t):null;
/** Places by All-Play share, best first; teams level on it share a place. Null for a team without a record. */
export const placesOf=of=>{const v=new Map([...of].map(([id,r])=>[id,share(r)]));return new Map([...v].map(([id,x])=>[id,x===null?null:1+[...v.values()].filter(y=>y!==null&&y>x+1e-9).length]));};
/**
 * Season All-Play as it stands: Map id → {done, now, ahead, was, place, moved, next}
 *   ahead and next are null for everyone when a team has no projected finish: eleven teams can't be ranked as twelve
 *   done: finished weeks    now: with this week as it stands    ahead: with this week as projected    was, place, next: the place each of them gives    moved: places gained since the last finished week
 */
export function seasonPlaces(model){
 const live=seasonAllPlay(model),then=model.final||model.teams.some(t=>valueOf(t,'finish')===null)?null:seasonAllPlay(model,'finish'),pick=(s,k)=>new Map([...(s?.teams??[])].map(([id,r])=>[id,r[k]])),was=placesOf(pick(live,'done')),now=placesOf(pick(live,'now')),next=placesOf(pick(then,'now'));
 return new Map([...live.teams].map(([id,r])=>[id,{...r,ahead:then?.teams.get(id)?.now??null,was:was.get(id)??null,place:now.get(id)??null,next:next.get(id)??null,moved:was.get(id)!=null&&now.get(id)!=null?was.get(id)-now.get(id):0}]));
}
/** ▲2: places gained since the last finished week. Nothing when it hasn't moved. */
export const Moved=n=>n?h('span',{class:'gd-moved '+(n>0?'gd-up':'gd-down')},(n>0?'▲':'▼')+Math.abs(n),h('span',{class:'sr-only'},(n>0?' up ':' down ')+Math.abs(n)+(Math.abs(n)===1?' place':' places'))):null;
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
