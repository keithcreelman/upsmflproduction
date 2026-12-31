// What a player's page can say from the statistics saved with the app (2011 on), in the shapes the live answers use. A live answer always comes first; these fill
// in when it isn't here. A season's NFL box scores are kept week by week only for the season being played; earlier ones have the UPS regular season as one sum.
// Pure data, no page code and no reads. Unknown stays null.
import {pastIndex,bookSeasons,boxTotals,pointsAgainst} from './statistics_model.js';
import {isTeamTotal,weekShares} from './shares.js';

const kept=new WeakMap();
const once=(owner,key,make)=>{if(!kept.has(owner))kept.set(owner,new Map());const m=kept.get(owner);if(!m.has(key))m.set(key,make());return m.get(key);};
const now=(book,index)=>book&&book.season===index.season?book.seasons[book.season]:null;

/** His NFL box scores this season, a line a week: {through, weeks: [{week, box}]}. A place past the end of a saved line is a recorded zero.
 *  clubs: only for a player more than one NFL team listed this season, the team each week from the NFL's weekly rosters, null where they don't settle it. */
export function savedBox(book,index,p){
 const s=now(book,index),fields=book?.fields[p.pos];if(!s||!fields)return null;
 const lines=once(s,'lines',()=>new Map(s.players.map(([id,weeks])=>[String(id),weeks]))).get(p.id)??[];
 const runs=book.availability?.season===index.season?book.availability.clubs?.[p.id]:null;
 const clubs=runs?Array.from({length:book.availability.through},(_,i)=>runs.filter(r=>r[0]<=i+1).at(-1)?.[1]||null):null;
 return {...(clubs?{clubs}:{}),through:s.through,weeks:lines.map(w=>({week:w[0],box:lineOf(book,p,fields,w)}))};
}
const lineOf=(book,p,fields,w)=>{const sums=Object.fromEntries(fields.map((k,i)=>[k,i+2<w.length?w[i+2]:0]).filter(([k])=>!isTeamTotal(k)));return {team:w[1],...sums,...weekShares(book,p.id,p.pos,w[0],w[1],sums)};};
/** His part of his NFL team's chances this season over some weeks together, or null when it isn't known (shares.js). */
export const savedChances=(book,index,p,from,to)=>now(book,index)?boxTotals(book,index,from,to)?.byId.get(p.id)?.chances??null:null;
/** Every player's sums at his position through one week, as the season answer gives them: its `games` is how many box scores the sums hold. */
export function savedPool(book,index,pos,through){
 const s=now(book,index);if(!s||!book.fields[pos])return null;
 return once(s,pos+through,()=>{const box=boxTotals(book,index,1,through);
  return box&&{through:box.through,players:[...box.byId].filter(([id,b])=>b.lines&&index.byId.get(id)?.pos===pos).map(([id,b])=>({mfl_id:id,games:b.lines,s:b.totals}))};});
}
/** The season's NFL games by team, with final scores and no kickoff times. */
export function savedGames(book,index){
 const s=now(book,index);if(!s)return null;
 return once(s,'games',()=>{const byTeam={};
  for(const [week,away,home,...score] of s.games)for(const [team,opponent,us,them] of [[away,home,score[0],score[1]],[home,away,score[1],score[0]]]){const done=score.length===2&&week<=s.through;
   (byTeam[team]??=[]).push(Object.freeze({week,opponent,home:team===home,kickoff:null,us:done?us:null,them:done?them:null,final:done}));}
  return {byTeam};});
}
/** What each defense gave up a game this regular season. Rank 1 gives up the most. */
export function savedAllowed(book,index){
 const s=now(book,index);if(!s||!s.through)return null;
 return once(s,'allowed',()=>({prior:false,season:book.season,from:1,to:Math.min(s.regular,s.through),teams:Object.fromEntries(pointsAgainst(book,book.season,'regular').map(r=>[r.team,Object.fromEntries(Object.entries(r.by).filter(([,v])=>v.rank).map(([pos,v])=>[pos,{...v.rank,perGame:v.perGame}]))]))}));
}

// ---------- earlier seasons ----------
const tenth=v=>Math.round(v*10)/10,total=list=>tenth(list.reduce((a,b)=>a+b,0));
const part=weeks=>{const got=weeks.filter(v=>v!==null);return got.length?{games:got.length,points:total(got),best:Math.max(...got)}:null;};
/** The seasons he has a saved score in before this one, newest first: his NFL team and position then, the regular season with its ranks, and the UPS playoffs. */
export function savedSeasons(book,index,p){
 if(!book)return null;
 return bookSeasons(book).filter(y=>y<index.season).map(y=>{const past=pastIndex(book,y,index),q=past.byId.get(p.id);if(!q)return null;
  const regular=part(q.weeks.slice(0,past.regularThrough)),playoffs=part(q.weeks.slice(past.regularThrough));if(!regular&&!playoffs)return null;
  return Object.freeze({season:y,pos:q.pos,team:q.team,games:regular?regular.games:0,points:regular?.points??null,pointsRank:q.pointsRank?.rank??null,averageRank:q.ppgRank?.rank??null,playoffs,weeks:past.regularThrough});}).filter(Boolean);
}
/** This season's playoff weeks for him, or null when he has no score in one. */
export const playoffsNow=(p,index)=>part((p.allWeeks??p.weeks).slice(index.regularThrough,index.through));
/** Everything together: regular-season totals, the best season by points a game (half the weeks or more), and the playoffs. null with fewer than two scored seasons. */
export function careerOf(seasons){
 const got=seasons.filter(s=>s.games);if(got.length<2)return null;
 const games=got.reduce((a,s)=>a+s.games,0),points=total(got.map(s=>s.points)),long=got.filter(s=>s.games>=Math.ceil(s.weeks/2)),best=long.slice().sort((a,b)=>b.points/b.games-a.points/a.games||b.season-a.season)[0]??null,late=seasons.map(s=>s.playoffs).filter(Boolean);
 return {seasons:got.length,games,points,average:points/games,best,playoffs:late.length?{games:late.reduce((a,x)=>a+x.games,0),points:total(late.map(x=>x.points))}:null};
}
/** His line in an earlier season's own index (foes: whom his NFL team of that season played, by regular-season week, null for its bye), for the game log and the statistics of that season. */
export function seasonLine(book,index,p,season){
 const past=book&&season!==index.season?pastIndex(book,season,index):null,q=past?.byId.get(p.id);if(!q)return null;
 const box=boxTotals(book,past,1,past.regularThrough),mine=box?.byId.get(p.id);
 return {index:past,p:q,foes:book.seasons[season]?.foes?.[q.team]??null,totals:mine?.lines?mine.totals:null,chances:mine?.chances??null,pool:box?[...box.byId].filter(([id,b])=>b.lines&&past.byId.get(id)?.pos===q.pos).map(([,b])=>b.totals):null};
}
/** This season's points while a UPS team had him, and the part scored from its starting lineup: [{franchiseId, weeks, points, started, inLineup}], in order. */
export function pointsByTeam(p){
 const out=[];
 p.finishes.forEach((f,i)=>{const line=p.lineups[i];if(!line?.franchiseId)return;let r=out.at(-1);if(r?.franchiseId!==line.franchiseId)out.push(r={franchiseId:line.franchiseId,weeks:0,points:0,started:0,inLineup:0});
  r.weeks++;if(line.started)r.started++;if(f.points!==null){r.points=tenth(r.points+f.points);if(line.started)r.inLineup=tenth(r.inLineup+f.points);}});
 return out;
}
