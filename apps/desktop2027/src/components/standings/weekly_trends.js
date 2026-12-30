// League › Standings › Weekly and Trends. Weekly: every score with its place that week, each week's All-Play, or each week's record. Trends: the season
// so far as lines, and who is scoring more or less than they were. Everything is worked out from the recorded weekly scores; nothing is projected.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {record,EN_DASH} from '../../format/index.js';
import {has,resultOf,fname} from '../league/season_model.js';
import {Mark,Seg,go} from '../league/parts.js';
import {Spark,Lines} from '../league/lines.js';
import {halfUpText} from '../../data/half_up.js';
export const WEEKLY_MODES=Object.freeze(['Score and weekly rank','Weekly All-Play','Record by week']);
export const share=n=>n==null?'Not available':n===1?'1.000':n.toFixed(3).slice(1);
const RECENT=4,pct=(w,l,t)=>w+l+t?(w+t/2)/(w+l+t):null;
const team={key:'franchiseId',label:'Franchise',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>FranchiseCell({franchise:franchiseById(r.franchiseId)})};
/** Each team's weeks: [{score, place, low, wins, losses, ties, record: [w, l, t], pct}]. pct is All-Play from Week 1 through that week. */
export function weekFacts(snapshot,rows,through){
 return new Map(rows.map(r=>{let w=0,l=0,t=0;return [r.franchiseId,Array.from({length:through},(_,i)=>{
  const score=r.weekly[i],others=rows.filter(o=>o!==r&&o.weekly[i]!=null).map(o=>o.weekly[i]);if(score==null)return {score:null,place:null,pct:pct(w,l,t)};
  const wins=others.filter(v=>v<score).length,losses=others.filter(v=>v>score).length,ties=others.length-wins-losses;w+=wins;l+=losses;t+=ties;
  const games=snapshot.matchups.filter(g=>g.week===i+1&&has(g,r.franchiseId)),count=x=>games.filter(g=>resultOf(g,r.franchiseId)===x).length;
  return {score,place:losses+1,low:wins===0,wins,losses,ties,record:[count('W'),count('L'),count('T')],pct:pct(w,l,t)};})];}));
}
/** Every team's place in the season's All-Play after each week. Level teams share it. */
export const seasonPlaces=(facts,through)=>new Map([...facts].map(([id,weeks])=>[id,Array.from({length:through},(_,i)=>weeks[i].pct==null?null:1+[...facts.values()].filter(o=>o[i].pct!=null&&o[i].pct>weeks[i].pct+1e-9).length)]));
export const WeeklyModes=(value,onChange)=>Seg({label:'What each week shows',options:WEEKLY_MODES,value,id:'lg-mode-',onChange});
export function Weekly(snapshot,rows,me,mode=WEEKLY_MODES[0]){
 const through=snapshot.throughWeek,facts=weekFacts(snapshot,rows,through),of=r=>facts.get(r.franchiseId),mineKey=r=>r.franchiseId===me;
 const sr=text=>h('span',{class:'sr-only'},text);
 const cell={[WEEKLY_MODES[0]]:f=>f.score==null?EN_DASH:h('span',{class:'wk'+(f.place===1?' is-top':f.low?' is-low':'')},h('b',null,f.score.toFixed(1)),h('small',null,'#'+f.place),f.place===1?sr(' top score of the week'):f.low?sr(' lowest score of the week'):null),
  [WEEKLY_MODES[1]]:f=>f.score==null?EN_DASH:h('span',{class:'wk'+(f.place===1?' is-top':f.low?' is-low':'')},h('b',null,record(f.wins,f.losses,f.ties))),
  [WEEKLY_MODES[2]]:f=>f.score==null?EN_DASH:h('span',{class:'wk'},h('b',null,record(...f.record)))}[mode];
 const by={[WEEKLY_MODES[0]]:f=>f.score,[WEEKLY_MODES[1]]:f=>f.wins,[WEEKLY_MODES[2]]:f=>f.score==null?null:pct(...f.record)}[mode],season=mode===WEEKLY_MODES[2];
 return [DataTable({caption:mode+', Weeks 1 to '+through,tableClass:'lg-weekly',rows,mineKey,columns:[team,...Array.from({length:through},(_,i)=>({key:'w'+(i+1),label:'Wk '+(i+1),num:true,sortable:true,sortValue:r=>by(of(r)[i]),render:r=>cell(of(r)[i])})),
   {key:'trend',label:'Season All-Play %, week by week',render:r=>Spark(of(r).map(f=>f.pct),fname(r.franchiseId)+', All-Play % after each week, from '+share(of(r)[0].pct)+' to '+share(r.allPlayPct),mineKey(r))},
   season?{key:'recordPct',label:'Season',num:true,sortable:true,render:r=>h('b',null,record(r.wins,r.losses,r.ties))}:{key:'allPlayPct',label:'Season',num:true,sortable:true,render:r=>h('b',null,share(r.allPlayPct))}]}),
  h('div',{class:'lg-legend'},mode===WEEKLY_MODES[0]?h('span',null,'#1 is the week’s top score (shaded). The lowest is underlined. The place is that week’s All-Play place. '):mode===WEEKLY_MODES[1]?h('span',null,'Each week’s score against the other eleven. '):h('span',null,'The matchups MFL scheduled that week. Most weeks have two or three opponents. '),Mark('calculated'),
   h('span',null,'Green line: '+fname(me)),go('How All-Play works','rules-help/standings'))];
}
export function Trends(snapshot,rows,me){
 const through=snapshot.throughWeek,facts=weekFacts(snapshot,rows,through),places=seasonPlaces(facts,through),mineKey=r=>r.franchiseId===me,span=Math.min(RECENT,through-1);
 if(through<2)return [h('p',{class:'muted'},'Trends start once two weeks are final.')];
 const avg=xs=>{const k=xs.filter(v=>v!=null);return k.length?k.reduce((a,b)=>a+b,0)/k.length:null;},one=v=>v==null?'Not available':halfUpText(v),signed=v=>v==null?'Not available':h('span',{class:v>=.05?'lg-up':v<=-.05?'lg-down':null},(v>=.05?'+':v<=-.05?'−':'')+halfUpText(Math.abs(v)));
 const data=rows.map(r=>{const f=facts.get(r.franchiseId),late=f.slice(-span).filter(w=>w.score!==null),early=avg(r.weekly.slice(0,-span)),now=avg(r.weekly.slice(-span)),p=places.get(r.franchiseId);return {...r,early,now,change:early==null||now==null?null:now-early,late:['wins','losses','ties'].map(k=>late.reduce((n,x)=>n+x[k],0)),high:Math.min(...p.filter(Boolean)),lowest:Math.max(...p.filter(Boolean)),place:p.at(-1),places:p};});
 const chart=(title,note,props)=>h('section',{class:'hp'},h('h3',null,title,h('small',null,note)),Lines({mine:me,...props}));
 const series=pick=>rows.map(r=>({id:r.franchiseId,name:fname(r.franchiseId),values:pick(r.franchiseId)}));
 return [h('div',{class:'lg-two'},chart('All-Play %, week by week','after each week',{label:'All-Play % after each week for all twelve teams, with '+fname(me)+' picked out. The figures are in the table below and in Weekly.',series:series(id=>facts.get(id).map(f=>f.pct)),ticks:[0,.25,.5,.75,1],tick:share0}),
   chart('Season place, week by week','by All-Play %',{label:'Season All-Play place after each week for all twelve teams, with '+fname(me)+' picked out',series:series(id=>places.get(id)),ticks:[1,4,8,12],tick:String,flip:true})),
  h('p',{class:'lg-legend'},Mark('calculated'),h('span',null,'Green line: '+fname(me)+'. The other lines are the other eleven teams, Weeks 1 to '+through+'.')),
  DataTable({caption:'Recent weeks against the rest of the season',tableClass:'lg-trends',rows:data,sort:{key:'change',dir:'desc'},mineKey,columns:[team,{key:'early',label:'Pts / week',sub:'Weeks 1 to '+(through-span),num:true,sortable:true,render:r=>one(r.early)},{key:'now',label:'Pts / week',sub:'last '+span+' weeks',num:true,sortable:true,render:r=>h('b',null,one(r.now))},{key:'change',label:'Change',num:true,sortable:true,render:r=>signed(r.change)},
   {key:'late',label:'All-Play',sub:'last '+span+' weeks',num:true,sortable:true,sortValue:r=>pct(...r.late),render:r=>record(...r.late)},{key:'allPlayPct',label:'All-Play %',sub:'season',num:true,sortable:true,render:r=>share(r.allPlayPct)},{key:'place',label:'Season place',sub:'by All-Play %',num:true,sortable:true,render:r=>String(r.place)},{key:'range',label:'Highest and lowest',sub:'after any week',num:true,render:r=>r.high+' and '+r.lowest}]}),
  h('p',{class:'muted cap'},'What has happened, not a forecast. Saved forecasts are in Forecast history.')];
}
const share0=v=>v===0?'.000':share(v);
