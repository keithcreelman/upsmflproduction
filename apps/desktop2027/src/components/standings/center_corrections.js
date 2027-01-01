// Scores an issue printed that MFL has changed since. The issue keeps the figures it was published with; the reader only says which ones moved.
// An issue's score table names people, not teams, so a row is matched by its other weeks: every score but one has to be that team's exactly, and only
// one team may fit. A row that fits none, or more than one, says nothing.
import {pointsOf} from '../league/season_model.js';
const RANGE=/\bWeeks (\d{1,2})[–-](\d{1,2})\b/,SCORES=/^\d{1,3}\.\d(?: · \d{1,3}\.\d)+$/;
/** The rows of scores in one section's body: [{text, weeks:[12,13,14], scores:[...]}], read under a heading that names the weeks. */
export function printedScores(body){
 const out=[];let weeks=null;
 for(const n of body){
  if(!Array.isArray(n)||n[0]!=='div')continue;
  if(n[1]==='tag'){const m=RANGE.exec(n.slice(2).filter(k=>typeof k==='string').join(''));weeks=m?Array.from({length:m[2]-m[1]+1},(_,i)=>Number(m[1])+i):null;continue;}
  const text=n[1]==='bar'&&weeks?n.find(k=>Array.isArray(k)&&k[1]==='pair')?.find((k,i)=>i>1&&typeof k==='string'&&SCORES.test(k.trim()))?.trim():null;
  if(text){const scores=text.split(' · ').map(Number);if(scores.length===weeks.length&&scores.length>=3)out.push({text,weeks,scores});}
 }
 return out;
}
/** [{text, week, franchiseId, was, now}] for the rows MFL has changed since the issue came out. */
export function changedSince(body,snapshot){
 const teams=new Map();for(const g of snapshot?.matchups??[])for(const id of [g.franchiseA,g.franchiseB]){if(!teams.has(id))teams.set(id,new Map());teams.get(id).set(g.week,pointsOf(g,id));}
 return printedScores(body).flatMap(row=>{
  const near=[...teams].map(([id,by])=>({id,off:row.weeks.flatMap((w,i)=>by.get(w)===row.scores[i]?[]:[{week:w,was:row.scores[i],now:by.get(w)??null}])})).filter(t=>t.off.length<=1);
  return near.length===1&&near[0].off.length&&near[0].off[0].now!==null?[{text:row.text,franchiseId:near[0].id,...near[0].off[0]}]:[];
 });
}
