// Small pieces every player view shares: the weekly finish strip, the injury tag, the watchlist star and the comparison picks.
import {h} from '../../lib/dom.js';
import {FranchiseCell} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {Identity} from '../identity/identity.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerName,contractText,positionText} from '../../data/player_index.js';
import {etClock} from '../../live/when.js';
import {watchlist,AWAY} from '../../data/watch_store.js';
import {shift} from '../../data/compare_model.js';
import {researchChanged} from '../../data/research_event.js';
import {listingText} from '../../data/injury_list.js';
import {Face,tablePhotos} from './portrait.js';
import {readText,missingLine,weeksText} from '../standings/as_of.js';

export {watchlist};
export const COMPARE_LIMIT=4;
export const points=v=>v===null?'No score':v.toFixed(1);
/** MFL's projection for the week being played. A dash is "MFL has none", never a zero. */
export const projectedText=v=>v==null?'–':v.toFixed(1);
export const projectedCell=v=>v==null?h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},'No projection')):v.toFixed(1);
/** Where the projections come from and when they were read, or null when this copy has none for the week. */
export const projectedNote=index=>index?.projections?'Projected points are MFL’s estimates for Week '+index.projections.week+', read '+etClock(index.projections.readAt)+'. They are not scores. A dash means MFL has none.':null;
/** Projected total of a group: what is known, and how many have none. total is null when nobody has one. */
export function projectedTotal(players){
 const known=players.filter(p=>p?.projected!=null);
 return {total:known.length?Math.round(known.reduce((n,p)=>n+Math.round(p.projected*10),0))/10:null,without:players.length-known.length};
}
export const totalText=({total,without})=>total===null?'–':total.toFixed(1)+(without?' ('+without+' without)':'');
/** Which weeks each kind of figure covers, for a page that shows both. */
export const periodNote=index=>index.through===index.regularThrough?'Points, games, ranks and weekly finishes are '+weeksText(1,index.through)+'.':'Points, games and ranks are the regular season, '+weeksText(1,index.regularThrough)+'. Weekly finishes and Last 4 run through Week '+index.through+'.';
/** How far free agents' scores go, when they were read and any finished week that isn't in yet. Null in a copy that has only their weeks in UPS lineups. */
export const freeAgentScores=index=>index?.everyoneThrough?(index.basis==='everyone'?'Scores cover every NFL player':'Free agents’ scores cover every week')+' through Week '+index.everyoneThrough+', on a UPS team or not'+(index.everyoneReads?(index.everyoneReads.length>1?'. ':', ')+readText(index.everyoneReads):'')+'.'+(index.missing?' '+missingLine(index)+'.':''):null;
export const rankText=r=>r?String(r.rank):'Not ranked';
export const rankOf=(r,pos)=>r?r.rank+' of '+r.of+' '+pos:'Not ranked';
const tone=f=>f.points===null&&!f.bye?'blank':f.place===null?'missing':f.points===0?'zero':f.points<0?'negative':f.place<=12?'top':f.place<=24?'middle':'lower';
const cellText=f=>f.bye?'B':f.points===null?'–':f.points===0?'0':f.points<0?'−':f.place===null?'·':String(f.place);
const cellWords=(f,pos)=>'Week '+f.week+': '+(f.bye?'NFL bye':f.points===null?'no score':f.points.toFixed(1)+' points'+(f.place===null?', not ranked':', '+f.place+' of '+f.of+' '+pos));
/** True when any week through the latest finished one has a score, playoff weeks included. */
export const hasScore=p=>p.finishes.some(f=>f.points!==null);
/** One cell a week with the finish printed in it. The whole strip reads as one image so a screen reader hears it once. */
export function WeekStrip(p){
 const words=p.finishes.map(f=>cellWords(f,p.pos??'players'));
 return h('span',{class:'research-strip',role:'img','aria-label':words.join('; ')},p.finishes.map((f,i)=>h('span',{class:'research-week '+tone(f),title:words[i],'aria-hidden':'true'},cellText(f))));
}
const swatch=(kind,text,words)=>h('span',{class:'player-key'},h('span',{class:'research-week '+kind,'aria-hidden':'true'},text),words);
export const WeekLegend=()=>h('p',{class:'player-legend cap'},swatch('top','5','Top 12 that week (the number is the weekly finish)'),swatch('middle','18','13–24'),swatch('lower','40','Below 24'),swatch('zero','0','Scored zero'),swatch('missing','B','Team bye'),swatch('missing','·','Scored, not ranked that week'),swatch('blank','–','No MFL score (not a bye, not a zero)'));

/** MFL's listing, in its own words. Nothing is shown for a player who isn't listed: that is not proof he is healthy. */
export const InjuryTag=p=>p.injury?h('span',{class:'player-tag '+(/^IR/.test(p.injury.status)?'is-ir':/^(Out|Suspended|Holdout)$/.test(p.injury.status)?'is-out':p.injury.status==='RETIRED'?'is-past':'is-maybe'),title:[listingText(p.injury.status),p.injury.detail].filter(Boolean).join(' · ')},listingText(p.injury.status)):null;
export const teamLine=p=>[p.team??(p.noTeam?'No NFL team':null),p.bye?'bye '+p.bye:null].filter(Boolean).join(' · ');
export const salaryOf=p=>p.contract?p.contract.currentSalary:null;
export const contractOf=p=>contractText(p.contract)??(p.franchiseId?null:'No contract');
export const SalaryCell=(p,compact=true)=>!p.franchiseId&&!p.contract?h('span',{class:'muted'},'None'):Money({value:salaryOf(p),compact});
/** The UPS team as its mark, with the name for screen readers and on hover. */
export function TeamMark(p){
 if(!p.franchiseId)return h('span',{class:'muted'},'Free agent');
 const f=franchiseById(p.franchiseId);
 return h('span',{class:'player-mark',title:f.name},Identity({franchise:f,slot:'tableCell'}));
}
export const TeamName=id=>FranchiseCell({franchise:franchiseById(id)});
/** tag: false where the page has a column of its own for the injury listing. */
export function PlayerButton(p,onOpen,{pos=false,tag=true}={}){
 return h('span',{class:'player-name'},tablePhotos.on?Face(p):null,h('button',{type:'button',class:'ubtn fo-player','data-player':p.id,on:{click:e=>onOpen(p,e.currentTarget)}},playerName(p)),
  h('span',{class:'player-sub'},[pos?positionText(p):null,teamLine(p)].filter(Boolean).join(' · ')),tag?InjuryTag(p):null);
}

// ---------- watchlist and comparison picks ----------
export function StarButton(p,watch,onChange){
 const b=h('button',{type:'button',class:'research-star','data-star':p.id,'aria-label':'Watchlist: '+playerName(p),on:{click:()=>{watch.toggle(p.id);paint();if(onChange)onChange(p);}}});
 if(watch.locked){b.disabled=true;b.title=AWAY;b.setAttribute('aria-label','Watchlist: '+playerName(p)+'. '+AWAY);}
 const paint=()=>{const on=watch.has(p.id);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));};
 paint();return b;
}
const picks=new Map();
/** Up to four players picked for comparison, in the owner's order, kept for this visit. */
export function comparison(franchiseId){
 const list=()=>picks.get(franchiseId)??[],keep=ids=>{picks.set(franchiseId,ids);researchChanged();};
 return {ids:()=>[...list()],has:id=>list().includes(id),get size(){return list().length;},get full(){return list().length>=COMPARE_LIMIT;},
  add(id){if(list().includes(id))return true;if(list().length>=COMPARE_LIMIT)return false;keep([...list(),id]);return true;},remove(id){keep(list().filter(x=>x!==id));},clear(){keep([]);},
  move(id,by){keep(shift(list(),id,by));},replace(id,other){if(list().includes(other))return false;keep(list().map(x=>x===id?other:x));return true;}};
}
