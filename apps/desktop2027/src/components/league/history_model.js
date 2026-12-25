// What League › History says about past seasons, worked out from the recorded scores, records and finishes. Pure data, no page code.
// A result belongs to the person who owned the team that season. A season, team or owner that isn't there is an error, never a guess.
import {HELD_TEAM} from '../../data/past_team_names.js';
export const REDRAFT=2010;                          // UPS's first season was a redraft auction league; dynasty from the next one.
export const ERAS=Object.freeze(['All UPS seasons','Dynasty era 2011–']);
export const HAWKTUAH_FROM=2016;                    // the first season whose other bracket is recorded in today's form
export {HELD_TEAM};
const missing=what=>{throw Error('League history is missing '+what);};
const sum=xs=>xs.reduce((a,b)=>a+b,0),add=(a,b)=>a.map((v,i)=>v+b[i]);
/** Share won, a tie counting half. null when nothing was played. */
export const pct=([w,l,t])=>w+l+t?(w+t/2)/(w+l+t):null;
export const teamLabel=r=>r.team??HELD_TEAM;
export const seasonOf=(history,year)=>history.seasons.find(s=>s.season===year)??missing('the '+year+' season');
export const ownerOf=(history,id)=>history.owners.find(o=>o.id===id)??missing('an owner');
export const eraSeasons=(history,era)=>history.seasons.filter(s=>era!==ERAS[1]||s.season>REDRAFT);
const rowOf=(season,id)=>season.rows.find(r=>r.id===id)??missing('team '+id+' in '+season.season);
/** All-Play for one season: every team's score against every other team's score, each regular-season week. Map id -> [won, lost, tied]. */
const allPlays=new WeakMap();
export function allPlay(season){
 if(!allPlays.has(season)){
  const out=new Map(season.rows.map(r=>[r.id,[0,0,0]]));
  for(const a of season.rows)for(const b of season.rows)if(a!==b)a.scores.forEach((v,w)=>out.get(a.id)[v>b.scores[w]?0:v<b.scores[w]?1:2]++);
  allPlays.set(season,out);
 }
 return allPlays.get(season);
}
/** One season's twelve teams in order of finish. opponent: the average score of the opponents faced, only where every pairing is recorded. */
export function finalTable(season){
 const ap=allPlay(season),best=Array.from({length:season.weeks},(_,w)=>Math.max(...season.rows.map(r=>r.scores[w])));
 return season.rows.map(r=>{
  const points=sum(r.scores),faced=season.pairings?.filter(g=>g[1]===r.id||g[2]===r.id).map(g=>rowOf(season,g[1]===r.id?g[2]:g[1]).scores[g[0]-1])??null;
  return {...r,season:season.season,label:teamLabel(r),points,perWeek:points/season.weeks,allPlay:ap.get(r.id),allPlayPct:pct(ap.get(r.id)),recordPct:pct(r.record),opponent:faced?sum(faced)/faced.length:null,highs:r.scores.filter((v,w)=>v===best[w]).length};
 }).sort((a,b)=>a.finish-b.finish);
}
/** A run of seasons under one team name: [{label, from, to}]. */
export function nameRuns(rows){
 const out=[];for(const r of rows){const last=out.at(-1);if(last&&last.team===r.team&&last.to===r.season-1)last.to=r.season;else out.push({team:r.team,label:teamLabel(r),from:r.season,to:r.season});}
 return out;
}
/** One person's seasons, wherever they were played: titles, finishes, records. Owners with no season in the era are left out. */
export function careers(history,era=ERAS[0],{unsettled=false}={}){
 const rows=eraSeasons(history,era).flatMap(finalTable);
 return history.owners.map(owner=>{
  if(owner.unsettled&&!unsettled)return null;                   // a season nobody is credited with yet is in no career
  const own=rows.filter(r=>r.owner===owner.id).sort((a,b)=>a.season-b.season);if(!own.length)return null;
  const record=own.map(r=>r.record).reduce(add),ap=own.map(r=>r.allPlay).reduce(add),best=own.reduce((a,b)=>b.finish<a.finish?b:a);
  return {owner,rows:own,names:nameRuns(own),seasons:own.length,from:own[0].season,to:own.at(-1).season,titles:own.filter(r=>r.finish===1).map(r=>r.season),runnerUps:own.filter(r=>r.finish===2).map(r=>r.season),
   topThree:own.filter(r=>r.finish<=3).length,bracket:own.filter(r=>r.finish<=6).length,hawktuahWins:own.filter(r=>r.season>=HAWKTUAH_FROM&&r.finish===7).map(r=>r.season),
   record,recordPct:pct(record),allPlay:ap,allPlayPct:pct(ap),average:sum(own.map(r=>r.finish))/own.length,best};
 }).filter(Boolean).sort((a,b)=>b.titles.length-a.titles.length||b.allPlayPct-a.allPlayPct);
}
/** Every champion, newest first, with which title it was for that person. */
export function champions(history,era=ERAS[0]){
 const tables=eraSeasons(history,era).map(finalTable);
 return tables.map(([won,second],i)=>({...won,nth:tables.slice(0,i+1).filter(t=>t[0].owner===won.owner).length,owner:ownerOf(history,won.owner),runnerUp:{...second,owner:ownerOf(history,second.owner)}})).reverse();
}
/** [{owner, years, names}] for everyone with a title, most first, then the latest title. */
export function titleCounts(rows){
 const by=new Map();for(const r of rows)by.set(r.owner.id,[...(by.get(r.owner.id)??[]),r]);
 return [...by.values()].map(list=>({owner:list[0].owner,years:list.map(r=>r.season).sort((a,b)=>a-b),names:[...new Set(list.map(r=>r.label))]})).sort((a,b)=>b.years.length-a.years.length||b.years.at(-1)-a.years.at(-1));
}
const top=(rows,by,n)=>{const list=[...rows].sort(by),edge=list[n-1];return edge?list.filter((r,i)=>i<n||by(edge,r)===0):list;};
/** When the league changed what a week is worth (docs/league_context_v1.md, Major eras). Weekly scores are only ranked inside one of these. */
export const SCORING_ERAS=Object.freeze([
 {name:'2025 on',from:2025,to:Infinity,note:'Tight ends score 1.5 a catch'},
 {name:'2022–2024',from:2022,to:2024,note:'A second quarterback can start'},
 {name:'2011–2021',from:2011,to:2021,note:'One quarterback. Scoring also changed in 2012, 2016 and 2018, and lineups grew in 2015'},
 {name:'2010',from:REDRAFT,to:REDRAFT,note:'Redraft auction season'}].map(Object.freeze));
/** The highest regular-season weeks of each scoring era, newest era first: [{...week row, scoring: era name}]. An era with no season here is left out. */
export function highsByEra(history,era=ERAS[0],n=3){
 const weeks=eraSeasons(history,era).flatMap(finalTable).flatMap(r=>r.scores.map((score,i)=>({...r,score,week:i+1})));
 return SCORING_ERAS.flatMap(e=>top(weeks.filter(w=>w.season>=e.from&&w.season<=e.to),(a,b)=>b.score-a.score,n).map(w=>({...w,scoring:e.name})));
}
/** Best and hardest regular seasons, and single weeks. Level marks are all listed. */
export function records(history,era=ERAS[0],n=5){
 const seasons=eraSeasons(history,era),rows=seasons.flatMap(finalTable),weeks=rows.flatMap(r=>r.scores.map((score,i)=>({...r,score,week:i+1})));
 return {best:top(rows,(a,b)=>b.allPlayPct-a.allPlayPct,n),worst:top(rows,(a,b)=>a.allPlayPct-b.allPlayPct,n),wins:top(rows.filter(r=>r.season>REDRAFT),(a,b)=>b.recordPct-a.recordPct,n),
  high:top(weeks,(a,b)=>b.score-a.score,n),low:top(weeks,(a,b)=>a.score-b.score,n),highs:top(rows,(a,b)=>b.highs-a.highs,n)};
}
/** One person against everyone else. Regular-season games count only where the pairings are recorded; every playoff game is. */
export function rivalries(history,ownerId,era=ERAS[0]){
 const out=new Map(),seasons=eraSeasons(history,era);
 for(const s of seasons){
  const mine=s.rows.find(r=>r.owner===ownerId);if(!mine||ownerOf(history,ownerId).unsettled)continue;
  const meet=(week,otherId,x,y,playoff)=>{
   const other=rowOf(s,otherId);if(ownerOf(history,other.owner).unsettled)return;if(!out.has(other.owner))out.set(other.owner,{owner:ownerOf(history,other.owner),regular:[0,0,0],playoff:[0,0,0],games:[]});
   const r=out.get(other.owner);r[playoff?'playoff':'regular'][x>y?0:x<y?1:2]++;r.games.push({season:s.season,week,mine:teamLabel(mine),theirs:teamLabel(other),x,y,playoff});
  };
  for(const [week,a,b] of s.pairings??[])if(a===mine.id||b===mine.id){const them=a===mine.id?b:a;meet(week,them,mine.scores[week-1],rowOf(s,them).scores[week-1],false);}
  for(const [week,a,b,x,y] of s.playoffs)if(a===mine.id||b===mine.id)a===mine.id?meet(week,b,x,y,true):meet(week,a,y,x,true);
 }
 return [...out.values()].map(r=>{const total=add(r.regular,r.playoff);return {...r,total,count:sum(total),seasons:[...new Set(r.games.map(g=>g.season))],mine:[...new Set(r.games.map(g=>g.mine))],theirs:[...new Set(r.games.map(g=>g.theirs))]};})
  .sort((a,b)=>b.count-a.count||b.games.at(-1).season-a.games.at(-1).season);
}
/** Games against a team whose owner that season is still being confirmed. They are in nobody's series: [{season, team, count}]. */
export function heldGames(history,ownerId,era=ERAS[0]){
 if(ownerOf(history,ownerId).unsettled)return [];
 return eraSeasons(history,era).flatMap(s=>{const mine=s.rows.find(r=>r.owner===ownerId);if(!mine)return [];
  return s.rows.filter(r=>ownerOf(history,r.owner).unsettled).flatMap(r=>{const met=g=>g.includes(mine.id)&&g.includes(r.id),count=[...(s.pairings??[]),...s.playoffs].map(g=>g.slice(1,3)).filter(met).length;return count?[{season:s.season,team:teamLabel(r),count}]:[];});});
}
export const pairedSeasons=(history,era=ERAS[0])=>eraSeasons(history,era).filter(s=>s.pairings).map(s=>s.season);
/** "2012 and 2020–2025" */
export function yearsText(years){
 const runs=[];for(const y of [...years].sort((a,b)=>a-b)){const last=runs.at(-1);if(last&&last[1]===y-1)last[1]=y;else runs.push([y,y]);}
 const parts=runs.map(([a,b])=>a===b?String(a):a+'–'+b);return parts.length>1?parts.slice(0,-1).join(', ')+' and '+parts.at(-1):parts[0]??'';
}
export const cycleStart=season=>Math.floor((season-2011)/3)*3+2011;
/** Divisions are set for three seasons at a time. Strength is the combined All-Play of the division's three teams. */
export function divisionSeasons(history){
 return history.seasons.filter(s=>s.divisions).flatMap(s=>{const table=finalTable(s);return Object.entries(s.divisions).map(([id,name])=>{
  const teams=table.filter(r=>r.division===id).sort((a,b)=>b.allPlayPct-a.allPlayPct),ap=teams.map(r=>r.allPlay).reduce(add);
  return {season:s.season,id,name,teams,allPlay:ap,strength:pct(ap),points:sum(teams.map(r=>r.points)),champion:teams.find(r=>r.finish===1)??null};
 });});
}
export const byStrength=(a,b)=>b.strength-a.strength||b.allPlay[0]-a.allPlay[0]||b.points-a.points;
/** One division cycle: each division over its seasons, and every owner's combined three seasons. */
export function divisionCycle(history,start){
 const seasons=history.seasons.filter(s=>s.divisions&&cycleStart(s.season)===start),rows=divisionSeasons({...history,seasons});if(!seasons.length)missing('the division cycle from '+start);
 const names=[...new Set(rows.map(r=>r.id))].sort().map(id=>{const own=rows.filter(r=>r.id===id),ap=own.map(r=>r.allPlay).reduce(add);return {id,name:own.at(-1).name,seasons:own,allPlay:ap,strength:pct(ap),points:sum(own.map(r=>r.points)),titles:own.filter(r=>r.champion).map(r=>r.season)};}).sort(byStrength);
 return {start,end:start+2,through:seasons.at(-1).season,divisions:names,owners:careers({...history,seasons},ERAS[0],{unsettled:true}).sort((a,b)=>b.allPlayPct-a.allPlayPct)};
}
export const cycleStarts=history=>[...new Set(history.seasons.filter(s=>s.divisions).map(s=>cycleStart(s.season)))].sort((a,b)=>b-a);
const plain=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
/** Finds people by their own name or by any team name they used. A held name is never matched. */
export function searchOwners(list,text){
 const q=plain(text).trim();if(!q)return list;
 return list.filter(c=>c.owner.name&&plain(c.owner.name).includes(q)||c.names.some(n=>n.team&&plain(n.team).includes(q)));
}
/** Franchise ids whose titles were won by more than one owner: [{id, list}], each title oldest first. */
export function sharedTitles(history,era=ERAS[0]){
 const by=new Map();for(const r of champions(history,era).reverse())by.set(r.id,[...(by.get(r.id)??[]),r]);
 return [...by].map(([id,list])=>({id,list})).filter(x=>new Set(x.list.map(r=>r.owner.id)).size>1);
}
/** Each MFL franchise id with everyone who held it, oldest first: [{id, titles, runs: [{owner, from, to, labels}]}]. */
export function franchiseOwners(history){
 const out=new Map();
 for(const s of history.seasons)for(const r of s.rows){
  if(!out.has(r.id))out.set(r.id,{id:r.id,titles:[],runs:[]});const f=out.get(r.id),last=f.runs.at(-1),label=teamLabel(r);
  if(r.finish===1)f.titles.push(s.season);
  if(last?.owner===r.owner){last.to=s.season;if(!last.labels.includes(label))last.labels.push(label);}else f.runs.push({owner:r.owner,from:s.season,to:s.season,labels:[label]});
 }
 return [...out.values()].sort((a,b)=>a.id<b.id?-1:1);
}
