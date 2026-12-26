// What came of this season's auction purchases and trades, career totals, and how much each position has scored in each scoring era.
// Facts only: nothing here grades a purchase or a trade, and no figure stands for "value". Pure data, no page code. Unknown stays null, never 0.
import {POSITIONS} from '../format/index.js';
import {etDay} from '../live/when.js';
import {figures} from './player_index.js';
const tenth=v=>Math.round(v*10)/10,AUCTIONS=Object.freeze({freeAgentAuction:'Free Agent Auction',expiredRookieAuction:'Expired Rookie Auction'});
const playersIn=refs=>refs.filter(r=>r[0]==='p').map(r=>r.slice(1));
/** What he did for one team from a week on: weeks on its active roster, starts, and the points he scored in those starts. Only the regular season. */
function forTeam(p,franchiseId,index,from=1){
 let weeks=0,starts=0,points=0;
 p?.lineups.slice(0,index.regularThrough).forEach((l,i)=>{if(i+1<from||l?.franchiseId!==franchiseId)return;weeks++;if(l.started){starts++;if(p.allWeeks[i]!==null)points+=p.allWeeks[i];}});
 return p?{weeks,starts,points:tenth(points)}:null;
}
const named=(snapshot,index,id)=>index.byId.get(id)??null;
const labels=snapshot=>new Map((snapshot.transactions?.players??[]).map(p=>[p.playerId,p]));
/** Every player won in this season's two player auctions: [{id, p, name, kind, auction, at, day, bid, franchiseId, season: {games, points, ppg}, team: {weeks, starts, points}, now}]. now: the UPS team that has him today, or null. */
export function auctionOutcomes(snapshot,index){
 const names=labels(snapshot);
 return (snapshot.transactions?.rows??[]).filter(r=>AUCTIONS[r.kind]).flatMap(r=>playersIn(r.added).map(id=>{const p=named(snapshot,index,id);
  return {id,p,name:p?.name??names.get(id)?.name??null,pos:p?.pos??null,kind:r.kind,auction:AUCTIONS[r.kind],at:r.at,day:etDay(r.at*1000),bid:r.amount,franchiseId:r.franchiseId,season:p?figures(p.allWeeks.slice(0,index.regularThrough)):null,team:forTeam(p,r.franchiseId,index),now:p?.franchiseId??null};}));
}
/** The day each week's first game is played, counted back from the day the UPS playoffs start in the league calendar. Null without that date. */
export function weekStarts(snapshot,index,regular=index.regularThrough){
 const row=snapshot.calendar?.rows?.find(r=>r.key==='playoffs1'&&r.season===index.season&&r.start);if(!row)return null;
 const first=Date.parse(row.start+'T12:00:00Z')-regular*7*864e5;
 return Array.from({length:regular},(_,i)=>new Date(first+i*7*864e5).toISOString().slice(0,10));
}
/**
 * Every player who changed teams in a trade this season: [{id, p, name, pos, at, day, from, to, week, before, after, team, now}].
 * week: the first week that starts after the trade day, null when the regular season has none left. before and after are {games, points, ppg} in the weeks on
 * each side of it, before null for a trade made ahead of Week 1. team: what he did for the team that received him.
 */
export function tradeOutcomes(snapshot,index,regular=index.regularThrough){
 const names=labels(snapshot),starts=weekStarts(snapshot,index,regular);if(!starts)return null;
 return (snapshot.transactions?.rows??[]).filter(r=>r.kind==='trade').flatMap(r=>[[r.added,r.partnerId,r.franchiseId],[r.removed,r.franchiseId,r.partnerId]].flatMap(([refs,from,to])=>playersIn(refs).map(id=>{
  const p=named(snapshot,index,id),day=etDay(r.at*1000),i=starts.findIndex(d=>d>day),week=i<0||i+1>index.regularThrough?null:i+1,scored=p?.allWeeks.slice(0,index.regularThrough);
  return {id,p,name:p?.name??names.get(id)?.name??null,pos:p?.pos??null,at:r.at,day,from,to,week,before:!p||week===1?null:figures(scored.slice(0,(week??index.regularThrough+1)-1)),after:p&&week!==null?figures(scored.slice(week-1)):null,team:week===null?null:forTeam(p,to,index,week),now:p?.franchiseId??null};
 })));
}

// ---------- careers ----------
/** The highest regular-season totals over every loaded season: [{id, name, pos, points, games, seasons, first, last, best: {season, points}}]. `size` rows and everyone tied with the last. */
export function careerRecords(book,index,{positions=POSITIONS,size=15}={}){
 const by=new Map(),add=(id,season,pos,name,f)=>{if(!f.games)return;const r=by.get(id)??{id,name,pos,points:0,games:0,seasons:0,first:season,last:season,best:null};
  r.points+=f.points;r.games+=f.games;r.seasons++;r.pos=pos;r.name=name??r.name;r.last=season;if(!r.best||f.points>r.best.points)r.best={season,points:f.points};by.set(id,r);};
 for(let y=book.first;y<book.season;y++){const s=book.seasons[y];for(const [number,group,,points] of s.players)add(String(number),y,book.groups[group],book.names[number]??null,figures(points.slice(0,s.regular)));}
 for(const p of index.players)add(p.id,index.season,p.pos,p.name,figures(p.allWeeks.slice(0,index.regularThrough)));
 const list=[...by.values()].filter(r=>positions.includes(r.pos)).map(r=>({...r,points:tenth(r.points)})).sort((a,b)=>b.points-a.points||a.id.localeCompare(b.id)),last=list[size-1]?.points??-Infinity;
 return list.filter(r=>r.points>=last);
}

// ---------- position by scoring era ----------
/** Seasons that used the same scoring and the same limit on starting quarterbacks, from the league's own rule history (docs/league_context_v1.md, section 4). `what`: what was different from the seasons before. */
export const ERAS=Object.freeze([
 {from:2011,to:2011,what:'The first dynasty season. Punters scored for every yard punted.'},
 {from:2012,to:2015,what:'Punters stopped scoring for total yards. Tackles, return yards and a bonus for a 60-point game were added. From 2015 every lineup needed two running backs.'},
 {from:2016,to:2017,what:'Field goals score by the yard.'},
 {from:2018,to:2021,what:'Tackles by linemen and defensive backs and passes defended score more, and a running back’s catch went from 0.75 to 0.8. Lineups start seven defenders, up from five.'},
 {from:2022,to:2024,what:'A lineup can start two quarterbacks. Scoring didn’t change.'},
 {from:2025,to:2026,what:'A tight end’s catch scores 1.5. Return and defensive touchdowns score the same at every position.'}
].map(Object.freeze));
/** The ways the table can read a position. [key, name, what it is]. */
export const ERA_MEASURES=Object.freeze([['top12','Average of the top 12','The average points per game of the season’s 12 highest-scoring players at the position, by points per game.'],
 ['12','12th player','Points per game of the 12th player at the position.'],['24','24th player','Points per game of the 24th player at the position.'],['36','36th player','Points per game of the 36th player at the position.']]);
const kept=new WeakMap();
/** {season: {position: [points per game, highest first]}} for players scored in at least half of that regular season's weeks. */
function lists(book,index){
 if(kept.has(index))return kept.get(index);
 const out={},put=(y,pos,f,least)=>{if(pos&&f.games>=least)((out[y]??={})[pos]??=[]).push(f.ppg);};
 for(let y=book.first;y<book.season;y++){const s=book.seasons[y],least=Math.ceil(s.regular/2);for(const [,group,,points] of s.players)put(y,book.groups[group],figures(points.slice(0,s.regular)),least);}
 for(const p of index.players)put(index.season,p.pos,figures(p.allWeeks.slice(0,index.regularThrough)),Math.ceil(index.regularThrough/2));
 for(const y of Object.values(out))for(const l of Object.values(y))l.sort((a,b)=>b-a);
 kept.set(index,out);return out;
}
const read=(list,measure)=>measure==='top12'?list?.length>=12?list.slice(0,12).reduce((a,b)=>a+b,0)/12:null:list?.[Number(measure)-1]??null;
/** One row a position: {pos, values: [points per game or null for each column]}. An era is the plain average of its seasons. */
export function positionEras(book,index,measure='top12',each='era'){
 const by=lists(book,index),seasons=Object.keys(by).map(Number),columns=each==='era'?ERAS.map(e=>({...e,seasons:seasons.filter(y=>y>=e.from&&y<=e.to)})).filter(e=>e.seasons.length):seasons.map(y=>({from:y,to:y,seasons:[y]}));
 const rows=POSITIONS.map(pos=>({pos,values:columns.map(c=>{const v=c.seasons.map(y=>read(by[y][pos],measure));return v.includes(null)?null:v.reduce((a,b)=>a+b,0)/v.length;})}));
 return {columns,rows};
}
