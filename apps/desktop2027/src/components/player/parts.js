// Small pieces every player view shares: the weekly finish strip, the injury tag, the watchlist star and the comparison picks.
import {h} from '../../lib/dom.js';
import {store} from '../../core/store.js';
import {FranchiseCell} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {Identity} from '../identity/identity.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {playerName,contractText} from '../../data/player_index.js';

export const COMPARE_LIMIT=4;
export const points=v=>v===null?'No score':v.toFixed(1);
export const rankText=r=>r?String(r.rank):'Not ranked';
export const rankOf=(r,pos)=>r?r.rank+' of '+r.of+' '+pos:'Not ranked';
const tone=f=>f.place===null?'missing':f.points===0?'zero':f.points<0?'negative':f.place<=12?'top':f.place<=24?'middle':'lower';
const cellText=f=>f.bye?'B':f.points===null?'–':f.points===0?'0':f.points<0?'−':f.place===null?'·':String(f.place);
const cellWords=(f,pos)=>'Week '+f.week+': '+(f.bye?'NFL bye':f.points===null?'no UPS score':f.points.toFixed(1)+' points'+(f.place===null?'':', '+f.place+' of '+f.of+' '+pos));
/** One cell a week with the finish printed in it. The whole strip reads as one image so a screen reader hears it once. */
export function WeekStrip(p){
 const words=p.finishes.map(f=>cellWords(f,p.pos??'players'));
 return h('span',{class:'research-strip',role:'img','aria-label':words.join('; ')},p.finishes.map((f,i)=>h('span',{class:'research-week '+tone(f),title:words[i],'aria-hidden':'true'},cellText(f))));
}
const swatch=(kind,text,words)=>h('span',{class:'player-key'},h('span',{class:'research-week '+kind,'aria-hidden':'true'},text),words);
export const WeekLegend=()=>h('p',{class:'player-legend cap'},swatch('top','5','Top 12 that week'),swatch('middle','18','13–24'),swatch('lower','40','Below 24'),swatch('zero','0','Scored zero'),swatch('missing','B','NFL bye'),swatch('missing','–','No UPS score, not a zero'));

/** MFL's listing, in its own words. Nothing is shown for a player who isn't listed: that is not proof he is healthy. */
export const InjuryTag=p=>p.injury?h('span',{class:'player-tag',title:[p.injury.status,p.injury.detail].filter(Boolean).join(' · ')},p.injury.status):null;
export const teamLine=p=>[p.team,p.bye?'bye '+p.bye:null].filter(Boolean).join(' · ');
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
export function PlayerButton(p,onOpen,{pos=false}={}){
 return h('span',{class:'player-name'},h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>onOpen(p,e.currentTarget)}},playerName(p)),
  h('span',{class:'player-sub'},[pos?p.pos??p.rawPos??'Position not listed':null,teamLine(p)].filter(Boolean).join(' · ')),InjuryTag(p));
}

// ---------- watchlist and comparison picks ----------
/** Players starred in this browser for one franchise. Real players are kept apart from the sample watchlist. */
export function watchlist(franchiseId){
 const key='watchlist.'+franchiseId;
 const ids=()=>{const v=store.get(key,[]);return new Set(Array.isArray(v)?v.filter(x=>typeof x==='string'):[]);};
 return {ids,has:id=>ids().has(id),toggle(id){const list=ids();if(!list.delete(id))list.add(id);store.set(key,[...list]);return list.has(id);}};
}
export function StarButton(p,watch,onChange){
 const b=h('button',{type:'button',class:'research-star','data-star':p.id,'aria-label':'Watchlist: '+playerName(p),on:{click:()=>{watch.toggle(p.id);paint();if(onChange)onChange(p);}}});
 const paint=()=>{const on=watch.has(p.id);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));};
 paint();return b;
}
const picks=new Map();
/** Up to four players picked for comparison, kept for this visit. */
export function comparison(franchiseId){
 if(!picks.has(franchiseId))picks.set(franchiseId,new Set());
 const set=picks.get(franchiseId);
 return {ids:()=>[...set],has:id=>set.has(id),get size(){return set.size;},get full(){return set.size>=COMPARE_LIMIT;},
  add(id){if(set.has(id))return true;if(set.size>=COMPARE_LIMIT)return false;set.add(id);return true;},remove(id){set.delete(id);},clear(){set.clear();}};
}
