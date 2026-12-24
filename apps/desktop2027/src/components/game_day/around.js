// What sits below the lineups on My Matchups: who is still to play, how the two teams compare, the NFL games that matter, and the best lineup in hindsight.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {sectionHref} from '../kit/kit.js';
import {LEAGUE_LINKS} from '../../data/league_links.js';
import {fname} from '../league/season_model.js';
import {HeadToHead} from './matchup.js';
import {stillToPlay,nflGames,kickoffText,placed,POSITIONS,round} from './week_model.js';
import {hindsight} from './rules.js';
import {hadGame} from './that_week.js';
import {Section,Team,Who,one,signed,plural,minutesLeft,none,chip,tone} from './bits.js';
/** Starters whose games haven't begun, by kickoff, for both teams. null once nobody is left. */
export function StillToPlay(model,ids){
 if(!model.games||model.final)return null;const rows=stillToPlay(ids.map(id=>model.team(id)).filter(t=>t?.known));if(!rows.length)return null;
 return h('div',{class:'gd-still'},rows.map(r=>h('div',{class:'gd-kick'},h('h4',null,r.kickoff===null?'Kickoff time not set':kickoffText(r.kickoff)),r.teams.map(t=>h('div',{class:'gd-kick-team'},h('div',null,h('b',null,fname(t.id)),' '+t.players.length,t.projected===null?null:h('span',{class:'gd-soft'},' · projected ',h('span',{class:'gd-proj'},one(t.projected)),t.without?' ('+t.without+' without)':'')),
  h('p',null,t.players.length?t.players.map(p=>p.name).join(', '):'Nobody'))))));
}
export function Compare(model,id,other){
 const start=t=>POSITIONS.map(pos=>{const v=(t?.starterIds??[]).map(x=>t.lines.get(x)).filter(p=>p?.pos===pos&&Number.isFinite(p.who?.ppg)).map(p=>p.who.ppg);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;}),a=start(model.team(id)),b=start(model.team(other)),any=[...a,...b].some(v=>v!==null);
 return Section({id:'compare',title:'How the teams compare',note:h('a',{href:sectionHref('league','Franchises')},'Full reports: League, Franchises')},HeadToHead(model.snapshot,id,other,
  any?[h('h4',null,'Season average of this week’s starters'),DataTable({caption:'Average points of this week’s starters by position',tableClass:'gd-compare',rows:POSITIONS.map((pos,i)=>({pos,a:a[i],b:b[i]})),columns:[{key:'pos',label:'Average per starter',id0:true},...[['a',id],['b',other]].map(([key,t])=>({key,label:fname(t),num:true,render:r=>r[key]===null?none('Not available'):one(r[key])}))]})]:null));
}
/** NFL games with a starter of either team. Scores come from the NFL schedule read once a game is over; until then the clock is what is known. */
export function NflGames({model,ids,results,all,onAll}){
 const list=nflGames(model,ids,{all});if(!list)return null;
 const said=g=>{const r=results?.byTeam?.[g.home]?.find(x=>x.week===model.week)??null,end=r?.final&&r.us!=null&&r.them!=null?r:null;
  return h('li',null,h('div',null,h('b',null,g.away),end?h('b',{class:'num'},String(end.them)):null),h('div',null,h('b',null,g.home),end?h('b',{class:'num'},String(end.us)):null),
   h('span',{class:g.state==='started'?'gd-game is-on':'gd-game'},end||g.state==='final'?'Final':g.state==='over'?'Clock at 0:00':g.state==='started'?g.secondsLeft===null?'Started':minutesLeft(g.secondsLeft):g.kickoff===null?'Time not set':kickoffText(g.kickoff)),
   h('small',null,g.counts.map((c,i)=>c.n+' '+(i?fname(c.id):'mine')).join(' · ')));};
 return Section({id:'nfl',title:'NFL games',note:h('button',{type:'button',class:'ubtn sm','data-fk':'gd-nfl-all','aria-pressed':String(all),on:{click:onAll}},'All games')},list.length?h('ul',{class:'gd-nfl'},list.map(said)):h('p',{class:'gd-soft'},'No starters in this week’s NFL games.'),
  h('p',{class:'gd-soft'},h('a',{href:LEAGUE_LINKS.classic.href,target:'_blank',rel:'noopener noreferrer'},'Classic MFL',h('span',{class:'sr-only'},' (opens a new tab)')),' has its own live scoring page.'));
}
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
 const list=(title,ids)=>ids.length?h('div',null,h('h4',null,title),h('ul',{class:'gd-rows'},ids.map(line).sort((a,b)=>(b.points??-Infinity)-(a.points??-Infinity)).map(p=>h('li',null,Who(p),h('span',{class:'gd-num'},p.points===null?none('No score recorded'):h('span',{class:'gd-pts'},one(p.points))))))):null;
 const games=model.opponents(id).map(o=>{const x=model.team(o)?.points;if(x==null)return null;const was=Math.sign(round((t.points??r.actual.total)-x)),now=Math.sign(round(r.best.total-x));return h('li',null,h('span',null,'vs '+fname(o)),h('span',null,chip(was,true),was===now?' either way':[' becomes ',chip(now,true)]));}).filter(Boolean);
 return Section({id:'hindsight',title:'Best lineup, in hindsight',note:'Uses final scores. Nobody could know this before kickoff.'},h('dl',{class:'gd-facts is-light'},[['Scored',one(r.actual.total)],['Best possible',one(r.best.total)],['Left on the bench',r.left===null?null:one(r.left)]].filter(x=>x[1]!==null).map(([a,b])=>h('div',null,h('dt',null,a),h('dd',null,b)))),
  r.start.length?h('div',{class:'gd-pair'},list('Would have started',r.start),list('Would have sat',r.sit)):h('p',null,'This was the best lineup available.'),
  unsettled?h('p',{class:'gd-soft'},unsettled+' The points are the same either way.'):r.empty?h('p',{class:'gd-soft'},plural(r.empty,'spot')+(r.empty===1?' has':' have')+' nobody who could fill '+(r.empty===1?'it':'them')+' that week.'):null,
  r.actual.allowed?null:h('p',{class:'gd-soft'},'The lineup on record doesn’t keep to that season’s position limits. The best lineup here does.'),
  t.points!==null&&round(t.points)!==round(r.actual.total)?h('p',{class:'gd-soft'},'MFL’s team score for the week is '+one(t.points)+'. These totals add up the players’ own scores.'):null,games.length?h('ul',{class:'gd-either'},games):null);
}
/** Players on the field, the best scores, or before kickoff the best projections. */
export function lead(model,t){
 const lines=(t?.starterIds??[]).map(x=>t.lines.get(x)).filter(Boolean);
 if(model.state==='live')return lines.filter(p=>p.state==='playing').sort((a,b)=>(b.points??-Infinity)-(a.points??-Infinity));
 return (model.final?lines.filter(p=>p.points!==null).sort((a,b)=>b.points-a.points):lines.filter(p=>p.finish!==null).sort((a,b)=>b.finish-a.finish)).slice(0,4);
}
export {Team,placed,plural,signed,tone};
