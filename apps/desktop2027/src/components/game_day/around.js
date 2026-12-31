// What sits below the lineups on My Matchup: who is still to play, how the two teams compare, the NFL games that matter, and the best lineup in hindsight.
import {h} from '../../lib/dom.js';
import {sectionHref} from '../kit/kit.js';
import {record} from '../../format/index.js';
import {openPlayerProfile} from '../player/profile.js';
import {fname,seasonRows,meetings,resultOf,pointsOf} from '../league/season_model.js';
import {stillToPlay,kickoffText,POSITIONS,round} from './week_model.js';
import {hindsight} from './rules.js';
import {hadGame} from './that_week.js';
import {Section,Listing,one,signed,plural,none} from './bits.js';
/** Starters whose games haven't begun, by kickoff, for both teams. null once nobody is left. */
export function StillToPlay(model,ids){
 if(!model.games||model.final||model.scores.state==='none')return null;const rows=stillToPlay(ids.map(id=>model.team(id)).filter(t=>t?.known));if(!rows.length)return null;
 return h('div',{class:'gd-still'},rows.map(r=>h('div',{class:'gd-kick'},h('h4',null,r.kickoff===null?'Kickoff time not set':kickoffText(r.kickoff)),r.teams.map(t=>h('div',{class:'gd-kick-team'},h('div',{class:'gd-soft'},fname(t.id)+' ',h('b',null,String(t.players.length)),t.projected===null?null:[' · proj ',h('span',{class:'gd-proj'},one(t.projected)),t.without?' ('+t.without+' without)':'']),
  h('p',null,t.players.length?t.players.flatMap((p,i)=>[i?', ':null,p.name,p.injury?[' ',Listing(p.injury)]:null]):'None'))))));
}
/** Two teams side by side: the season so far, then what this week's starters average by position, and their earlier meetings this season. */
export function Compare(model,id,other){
 const {snapshot}=model,rows=seasonRows(snapshot),sides=[id,other],row=t=>rows.find(r=>r.franchiseId===t),past=meetings(snapshot,id,other);
 const start=t=>POSITIONS.map(pos=>{const v=(t?.starterIds??[]).map(x=>t.lines.get(x)).filter(p=>p?.pos===pos&&Number.isFinite(p.who?.ppg)).map(p=>p.who.ppg);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;}),avg=sides.map(t=>start(model.team(t))),any=avg.flat().some(v=>v!==null);
 const line=(label,get)=>h('tr',null,h('th',{scope:'row'},label),sides.map((t,i)=>{const v=get(t,i);return h('td',null,v??none('Not available'));}));
 return Section({id:'compare',title:'How the teams compare',note:h('a',{href:sectionHref('league','Franchises')},'Full report: League, Franchises')},
  h('table',{class:'gd-compare'},h('caption',{class:'sr-only'},fname(id)+' and '+fname(other)+' compared'),h('thead',null,h('tr',null,h('th',{scope:'col'},'Season so far'),sides.map(t=>h('th',{scope:'col'},fname(t))))),
   h('tbody',null,row(id).seed||row(other).seed?line('Seed',t=>row(t).seed):null,line('Record',t=>record(row(t).wins,row(t).losses,row(t).ties)),line('All-Play',t=>record(row(t).allPlayWins,row(t).allPlayLosses,row(t).allPlayTies)),line('Points a week',t=>Number.isFinite(row(t).perWeek)?one(row(t).perWeek):null)),
   any?h('tbody',null,h('tr',{class:'gd-group-row'},h('th',{scope:'colgroup',colspan:3},'Points per start, by position')),POSITIONS.map((pos,p)=>line(pos,(t,i)=>avg[i][p]===null?null:one(avg[i][p])))):null),
  past.length?h('p',{class:'gd-foot'},'Met this season: ',past.map((g,i)=>[i?'; ':null,'Week '+g.week+', '+fname(id)+' '+({W:'won',L:'lost',T:'tied'}[resultOf(g,id)])+' '+one(pointsOf(g,id))+' to '+one(pointsOf(g,other))]),'.'):null);
}
/** What these players scored together. By the time a swap is shown, a player without a score is known to have had no game, so he adds nothing. */
const scored=list=>[...list].map(p=>p.points).filter(Number.isFinite).reduce((n,x)=>n+x,0);
/** The best lineup a finished week allowed, from that week's own roster and rules. When that can't be known, it says why.
 *  A player without a score may have been on a bye, and the recorded week doesn't say which NFL team he was on then, so that_week.js works it out.
 *  answered(name, args): what a read brought back, null while it is out.   ask(needs): asks for reads once. Only the players the answer depends on are asked about. */
export function Hindsight(model,id,{answered=()=>null,ask=null}={}){
 const t=model.team(id);if(!model.final||!t?.known)return null;
 const box=x=>['playerBox',{playerId:x}],schedule=answered('nflGames',{})?.data??null,line=x=>t.lines.get(x),known=p=>hadGame({week:model.week,score:p.points??p.who?.weeks?.[model.week-1]??null,box:answered(...box(p.id))?.data??null,now:p.who?.team??null,schedule,byes:model.snapshot.rosters?.byes??null});
 const r=hindsight({season:model.snapshot.season,week:model.week,final:true,source:'weekly_results',roster:t.members.map(p=>({id:p.id,pos:p.pos,points:p.points,hadGame:known(p),starter:p.starting}))}),open=r.unsure??[],who=open.map(x=>line(x).name).join(', ');
 if(open.length)ask?.([['nflGames',{}],...open.map(box)]);const checking=ask&&open.some(x=>!answered(...box(x)));
 const unsettled=!open.length?null:checking?'Checking whether '+who+' had a game that week…':'It couldn’t be settled whether '+who+' had a game that week: '+(open.length===1?'he has':'they have')+' no score, and the records don’t show '+(open.length===1?'his NFL team':'their NFL teams')+' then.';
 if(!r.ok)return Section({id:'hindsight',title:'Best lineup, in hindsight'},h('p',{class:'gd-soft'},unsettled?(checking?'':'Not available. ')+unsettled:'Not available. '+r.reason));
 const games=model.opponents(id).map(o=>{const x=model.team(o)?.points;if(x==null)return null;const w=v=>['L','T','W'][Math.sign(round(v-x))+1],was=w(t.points??r.actual.total),now=w(r.best.total);return h('li',null,h('span',null,'vs '+fname(o)),h('b',null,was===now?was+' either way':was+' becomes '+now));}).filter(Boolean);
 return Section({id:'hindsight',title:'Best lineup, in hindsight'},h('p',{class:'gd-foot'},'Uses the scores after the games. Nobody could know this before kickoff.'),
  h('p',{class:'gd-hind'},h('b',null,one(r.actual.total)),' scored ',h('b',null,one(r.best.total)),' best possible',r.left===null?null:[' ',h('b',null,signed(r.left)),' left on the bench']),
  r.start.length||r.sit.length?h('ul',{class:'gd-swaps'},swaps(r.start.map(line),r.sit.map(line)).map(c=>h('li',null,h('span',null,c.in.length?named(c.in):null,c.in.length&&c.out.length?h('span',{class:'gd-soft'},' for '):c.in.length?h('span',{class:'gd-soft'},' into an empty spot'):null,c.out.length?named(c.out):null,c.in.length?null:h('span',{class:'gd-soft'},' to the bench')),h('b',null,signed(round(scored(c.in)-scored(c.out))))))):h('p',null,'This was the best lineup available.'),
  games.length?h('ul',{class:'gd-swaps'},games):null,
  unsettled?h('p',{class:'gd-soft'},unsettled+' The points are the same either way.'):r.empty?h('p',{class:'gd-soft'},plural(r.empty,'spot')+(r.empty===1?' has':' have')+' nobody who could fill '+(r.empty===1?'it':'them')+' that week.'):null,
  r.actual.allowed?null:h('p',{class:'gd-soft'},'The lineup on record doesn’t keep to that season’s position limits. The best lineup here does.'),
  t.points!==null&&round(t.points)!==round(r.actual.total)?h('p',{class:'gd-soft'},'MFL’s team score for the week is '+one(t.points)+'. These totals add up the players’ own scores.'):null);
}
const named=list=>list.flatMap((p,i)=>[i?', ':null,h('button',{type:'button',class:'ubtn fo-player','data-player':p.id,on:{click:e=>openPlayerProfile(p.id,e.currentTarget)}},p.name),p.points===null?h('span',{class:'gd-soft'},' (no score)'):null]);
/** Who came in beside who went out: the same position first, then the same unit; whoever is left stands together, so the gains always add up. */
export function swaps(start,sit){
 const unit=p=>['DL','LB','DB'].includes(p.pos)?'D':['PK','PN'].includes(p.pos)?p.pos:'O',ins=[...start].sort((a,b)=>(b.points??-Infinity)-(a.points??-Infinity)),outs=[...sit].sort((a,b)=>(a.points??-Infinity)-(b.points??-Infinity)),done=[];
 for(const same of [(a,b)=>a.pos===b.pos,(a,b)=>unit(a)===unit(b)])for(const p of [...ins]){const o=outs.find(x=>same(p,x));if(!o)continue;done.push({in:[p],out:[o]});ins.splice(ins.indexOf(p),1);outs.splice(outs.indexOf(o),1);}
 return ins.length&&outs.length?[...done,{in:ins,out:outs}]:[...done,...ins.map(p=>({in:[p],out:[]})),...outs.map(p=>({in:[],out:[p]}))];
}
/** Players on the field, the best scores, or before kickoff the best projections. */
export function lead(model,t){
 const lines=(t?.starterIds??[]).map(x=>t.lines.get(x)).filter(Boolean);
 if(model.state==='live')return lines.filter(p=>p.state==='playing').sort((a,b)=>(b.points??-Infinity)-(a.points??-Infinity));
 return (model.final?lines.filter(p=>p.points!==null).sort((a,b)=>b.points-a.points):lines.filter(p=>p.finish!==null).sort((a,b)=>b.finish-a.finish)).slice(0,4);
}
