// One player's measures over the weeks shown, and the order rows are put in. Pure: no page code.
import {franchiseById} from '../../data/sim_franchises.js';
export const TREND_WEEKS=4,TREND_MINIMUM=3;
export const mean=list=>list.length?list.reduce((a,b)=>a+b,0)/list.length:null;
const median=list=>{if(!list.length)return null;const s=[...list].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const scored=(p,from,to)=>p.weeks.slice(from,to).filter(v=>v!==null);
/** The measures behind the Statistics tables for one player. Finishes are ranks among the players who had a UPS score that week. */
export function statLine(p){
 const got=scored(p),places=p.finishes.filter(f=>f.place!==null).map(f=>f.place),ranked=!p.pos||places.length===got.length,avg=mean(got),n=p.weeks.length;
 const last=scored(p,n-TREND_WEEKS,n),before=scored(p,Math.max(0,n-2*TREND_WEEKS),n-TREND_WEEKS),ok=last.length>=TREND_MINIMUM&&before.length>=TREND_MINIMUM;
 return {p,games:p.games,
  // A free agent's weeks off a UPS roster have no finish, so counting his finishes would undercount him.
  top12:ranked?places.filter(x=>x<=12).length:null,top24:ranked?places.filter(x=>x<=24).length:null,median:ranked?median(places):null,under10:got.filter(v=>v<10).length,low:got.length?Math.min(...got):null,high:got.length?Math.max(...got):null,
  spread:got.length>1?Math.sqrt(got.reduce((a,v)=>a+(v-avg)**2,0)/got.length):null,recent:ok?mean(last):null,before:ok?mean(before):null,change:ok?mean(last)-mean(before):null};
}
const VALUE={pointsRank:r=>r.p.pointsRank?.rank??null,ppgRank:r=>r.p.ppgRank?.rank??null,name:r=>r.p.name,team:r=>r.p.franchiseId?franchiseById(r.p.franchiseId).name:null,position:r=>r.p.pos,games:r=>r.games||null,points:r=>r.p.points,ppg:r=>r.p.ppg};
const valueOf=key=>VALUE[key]??(key.startsWith('u:')?r=>r.use?.[key]??null:key.startsWith('s:')?r=>r.stat?.(key)??null:/^w\d+$/.test(key)?r=>r.p.finishes.find(f=>f.week===Number(key.slice(1)))?.points??null:r=>r[key]??null);
/** Unknown values go last either way. then: a second column for equal values; after that the name, then the player number. */
export function sortLines(lines,{key,dir,then=null,ties=[]}){
 const by=[{key,dir},then,...ties].filter(Boolean).map(s=>({v:valueOf(s.key),sign:s.dir==='desc'?-1:1}));
 return lines.slice().sort((a,b)=>{
  for(const {v,sign} of by){const x=v(a),y=v(b);if(x===null||y===null){if(x!==y)return x===null?1:-1;}else if(x!==y)return (typeof x==='string'?x.localeCompare(y):x-y)*sign;}
  return (a.p.name??'').localeCompare(b.p.name??'')||a.p.id.localeCompare(b.p.id,'en',{numeric:true});});
}
/** Percentile, as today's scoring report defines it: the share of the group, counting the player, with this figure or less. A null value gets null. */
export function percentiles(values){const known=values.filter(v=>v!==null);return values.map(v=>v===null?null:known.filter(x=>x<=v+1e-9).length/known.length*100);}
/** The highest single weeks: player, week, points, and the team that had the player and whether it started them. */
export function bestWeeks(players,limit){
 return players.flatMap(p=>p.finishes.filter(f=>f.points!==null).map(f=>({p,week:f.week,points:f.points,place:f.place,line:p.lineups[f.week-1]}))).sort((a,b)=>b.points-a.points||a.week-b.week||a.p.id.localeCompare(b.p.id)).slice(0,limit);
}
/** Best started and best benched week for every team. */
export function teamBests(players,teams){
 const all=bestWeeks(players,Infinity);
 return teams.map(id=>({franchiseId:id,started:all.find(r=>r.line?.franchiseId===id&&r.line.started)??null,benched:all.find(r=>r.line?.franchiseId===id&&!r.line.started)??null}));
}
