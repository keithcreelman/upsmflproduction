// What each week's byes cost a team, and which free agents would add points to that week's lineup. Pure.
// The points are season averages, not projections: MFL doesn't project weeks that far ahead, and nothing here fills in for it. A player without an average is counted, never given a 0.
import {bestSet,CURRENT_RULES,mostFirst} from '../live/lineup_core.js';
const tenth=n=>Math.round(n*10)/10;
/** Whether it is known that he plays, or is off, that week. */
export const byeKnown=p=>p.bye!=null&&p.nflTeam!=='FA';
/**
 * players: [{id, pos, status, bye}] on the roster.   average(id): points a game this season, or null.   absent: ids who can't play that week for another reason (they count in neither lineup).
 * The same players both times, once as if nobody were off and once without those who are, so the difference is the byes alone.
 * notKnown: active players whose bye isn't known, or who have no NFL team. While there is one, nothing here can be said: every figure is null, never "nothing".
 * -> {week, off: [id], full, without, cost, empty, unknown: [id], notKnown: [id]}. empty: spots nobody could fill that week and could otherwise. unknown: active players without an average. cost is null when an average that decides it is missing.
 */
export function byeCost({players,week,average,absent=[],rules=CURRENT_RULES}){
 const gone=new Set(absent),can=players.filter(p=>p.status==='active'&&!gone.has(p.id)&&Object.hasOwn(rules.ranges,p.pos??'')),order=(a,b)=>mostFirst(average(a.id),average(b.id))||String(a.id).localeCompare(String(b.id));
 const best=list=>bestSet(list,order,{rules}),off=can.filter(p=>p.bye===week),full=best(can),left=best(can.filter(p=>p.bye!==week)),sum=set=>set.map(p=>average(p.id)).reduce((n,v)=>n+(v===null?NaN:v),0);
 const a=sum(full),b=sum(left),empty=full.length-left.length,notKnown=can.filter(p=>!byeKnown(p)).map(p=>p.id),unknown=can.filter(p=>average(p.id)===null).map(p=>p.id);
 if(notKnown.length)return {week,off:off.map(p=>p.id),full:null,without:null,cost:null,empty:null,unknown,notKnown};
 return {week,off:off.map(p=>p.id),full:Number.isFinite(a)?tenth(a):null,without:Number.isFinite(b)?tenth(b):null,cost:!off.length?0:Number.isFinite(a)&&Number.isFinite(b)?tenth(a-b):null,empty,unknown,notKnown};
}
/**
 * Free agents with a game that week who would raise that week's best lineup: those who fill a spot nobody else can first, then highest season average. [{id, pos, average, adds, fills}].
 * free: [{id, pos, team, bye, average, ranked}]. Left out: no NFL team, off that week, a bye that isn't known, or too few games for his average to be ranked.
 */
export function byeFill({players,week,average,free,absent=[],most=6,rules=CURRENT_RULES}){
 const gone=new Set(absent),can=players.filter(p=>p.status==='active'&&!gone.has(p.id)&&Object.hasOwn(rules.ranges,p.pos??'')),here=can.filter(p=>p.bye!==week),worth=new Map(here.map(p=>[p.id,average(p.id)]));
 if(!can.every(byeKnown))return [];   // who would be in that lineup isn't known, so neither is what anyone adds
 const order=(a,b)=>mostFirst(worth.get(a.id)??null,worth.get(b.id)??null)||String(a.id).localeCompare(String(b.id)),best=list=>bestSet(list,order,{rules}),now=best(here),out=[],asked=[];
 for(const f of [...free].filter(f=>f.team&&f.ranked&&f.average!==null&&f.bye!==null&&f.bye!==week&&Object.hasOwn(rules.ranges,f.pos??'')).sort((a,b)=>b.average-a.average||String(a.id).localeCompare(String(b.id)))){
  asked.push(f.pos);if(asked.filter(p=>p===f.pos).length>most)continue;   // the rest at his position have lower averages
  worth.set(f.id,f.average);const then=best([...here,f]),inNow=new Set(now.map(p=>p.id)),inThen=new Set(then.map(p=>p.id)),fills=then.length>now.length;
  const come=then.filter(p=>!inNow.has(p.id)),go=now.filter(p=>!inThen.has(p.id)),known=[...come,...go].every(p=>worth.get(p.id)!==null);   // he takes the place of someone without an average: what he adds isn't known
  const adds=known?tenth(come.reduce((n,p)=>n+worth.get(p.id),0)-go.reduce((n,p)=>n+worth.get(p.id),0)):null;
  if(inThen.has(f.id)&&(fills||adds>0))out.push({id:f.id,pos:f.pos,average:f.average,adds,fills});
 }
 return out.sort((a,b)=>Number(b.fills)-Number(a.fills)||b.average-a.average).slice(0,most);   // so a spot nobody can fill is never pushed off the list by higher averages elsewhere
}
