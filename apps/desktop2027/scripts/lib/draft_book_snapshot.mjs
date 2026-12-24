// The Rookie Draft's longer record, for the private build only (src/data/draft_book.js): outcomes of every past pick, whose picks they were, every
// recorded pick trade, and the latest rookie class. Recorded facts only: the hub's own ratings, tiers and expected values are not read.
// Owner names are read from the ownership register here to connect seasons. They never leave this file: an owner no longer in UPS gets a plain key.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {PINS} from './source_pins.mjs';
import {DRAFT_SOURCES} from './draft_snapshot.mjs';
import {REGISTER_PIN,ownershipFrom,plainTeamName} from './ownership_register.mjs';
import {HISTORY_SOURCES} from './playoffs_history_snapshot.mjs';
import {earnersOf,pickRefs} from './pick_earners.mjs';
import {changesFrom} from './ownership_handoffs.mjs';
import {trailOf} from '../../src/data/playoffs_picks.js';
import {position,nflTeam} from '../../src/format/index.js';
export const BOOK_PATH='js/data/draft_book.js',FIRST_DRAFT=2012;
const refuse=why=>{throw Error('Draft book refused: '+why);};
const TEAM=/^00(0[1-9]|1[0-2])$/,num=v=>typeof v==='number'&&Number.isFinite(v)?v:null,said=name=>String(name).split(', ').reverse().join(' ').trim();
const KICKING=['PK','PN'],easternDay=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at*1000));
/** One season of one pick: [points, weeks scored, weeks started in UPS, position finish]. null when the record can't say.
 *  The record keeps 0 for a kicker or punter it never scored, so an empty kicking season is unknown, not 0. */
export function seasonOf(p,y){
 const points=num(p['points_y'+y]),games=num(p['gp_y'+y]),starts=num(p['mfl_starts_y'+y]);
 if(points===null||games===null)return null;
 if(!games&&(points||KICKING.includes(position(p.position))))return null;
 return [Math.round(points*10)/10,games,starts,games?num(p['pts_rank_y'+y]):null];
}
// Where a team's final finish puts its picks, the same in Rounds 1 to 5: the champion last, the best finish outside the top six first.
const SLOT_OF={1:12,2:11,3:10,4:9,5:7,6:8,7:1,8:2,9:3,10:4,11:5,12:6};
/** raw: {history, prospects, register, trades, results, finishes}. season: the one being played. */
export function bookFrom(raw,season){
 const own=ownershipFrom(raw.register,season),alias=raw.register.owner_aliases??{},person=n=>Object.hasOwn(alias,n)?alias[n]:n;
 const rows=raw.register.rows.map(r=>({season:r.season,id:r.franchise_id,name:plainTeamName(r.team_name),who:person(r.owner)})),at=new Map(rows.map(r=>[r.season+'|'+r.id,r])),FR=[...new Set(rows.map(r=>r.id))].sort();
 // Owners who have left: x1, x2 ... in the order they joined, with every season and team name they had.
 const past=new Map();
 for(const r of [...rows].sort((a,b)=>a.season-b.season||a.id.localeCompare(b.id)))if(!own.todaysTeam(r.season,r.id)){if(!past.has(r.who))past.set(r.who,{key:'x'+(past.size+1),teams:[]});past.get(r.who).teams.push([r.season,r.id,r.name]);}
 const ownerOf=(year,id)=>own.todaysTeam(year,id)??past.get(at.get(year+'|'+id)?.who)?.key??refuse('no owner for '+year+' '+id);
 const list=raw.history?.picks,through=season-1,seen=new Set();
 if(!Array.isArray(list)||!list.length)refuse('no past drafts');
 if(!raw.trades?.trades?.length)refuse('no pick trades');
 const moved=raw.trades.trades.flatMap(([t,a,b,gave,got])=>[...gave.map(x=>[t,x,a,b]),...got.map(x=>[t,x,b,a])]);
 // A pick with no franchise on record is credited only when exactly one franchise had that team name that season.
 const usedBy=p=>p.franchise_id??own.franchiseNamed(p.season,p.franchise_name),rounds=new Map();
 const earnedAt=p=>{
  const k=p.season+'-'+p.round,places=raw.finishes?.finishes?.[p.season-1]??refuse('finishes of '+(p.season-1));
  if(!rounds.has(k)){
   const order=Array.from({length:12},(_,i)=>Object.keys(places).find(id=>SLOT_OF[places[id]]===i+1)??refuse('finishes of '+(p.season-1)));
   rounds.set(k,earnersOf({year:p.season,round:p.round,order,picks:list.filter(x=>x.season===p.season&&x.round===p.round).map(x=>({slot:x.slot,usedBy:usedBy(x)})),trades:moved}));
  }
  return rounds.get(k).get(p.slot)??null;
 };
 const picks=list.map(p=>{
  const k=[p.season,p.round,p.slot].join('-');
  if(!Number.isInteger(p.season)||p.season<FIRST_DRAFT||p.season>season||!(p.round>=1&&p.round<=6)||!(p.slot>=1&&p.slot<=12)||seen.has(k))refuse('pick '+k);seen.add(k);
  const id=usedBy(p),matched=id!==null&&p.franchise_id===null;
  if(id!==null&&!TEAM.test(id))refuse('franchise of '+k);
  // Earned by and used by are two facts. The finish says who earned a pick, so that team is named even when a trade in between was never recorded.
  // moves: the trades that lead from one to the other, and null when there were none or the trail is broken (untraced).
  const first=p.round<6?earnedAt(p):null,moves=trailOf({earnedBy:first,refs:pickRefs(p.season,p.round,p.slot,first),usedBy:id,trades:moved});
  return {year:p.season,round:p.round,slot:p.slot,franchiseId:id,matched,earnedBy:first,moves:moves?.length?moves:null,untraced:first!==null&&!moves,owner:id===null?null:ownerOf(p.season,id),seasons:[1,2,3].map(y=>p.season+y-1>through?null:seasonOf(p,y))};
 }).sort((a,b)=>b.year-a.year||a.round-b.round||a.slot-b.slot);
 const meta=raw.prospects?.meta,klass=raw.prospects?.prospects;
 if(!Array.isArray(klass)||!klass.length||!Number.isFinite(Date.parse(meta?.generated_at_utc)))refuse('no rookie class');
 const ids=new Set();
 // Only what MFL and the NFL publish: who he is, where the NFL drafted him, and MFL's average draft position. Other sites' rankings are left out: their terms aren't settled.
 const rookies=klass.map(p=>{
  if(!/^\d{1,7}$/.test(p.player_id)||ids.has(p.player_id)||!p.name)refuse('rookie '+p.player_id);ids.add(p.player_id);
  const adp=num(p.rookie_adp),round=num(p.nfl_draft_round),pick=num(p.nfl_draft_pick_in_round);
  if((round===null)!==(pick===null)||(round===null)!==(p.is_udfa===true))refuse('NFL draft position of '+p.player_id);
  return {id:p.player_id,name:said(p.name),pos:position(p.position)||null,team:nflTeam(p.nfl_team)||null,college:p.college||null,height:p.height||null,weight:num(p.weight),age:num(p.age),nfl:round===null?null:[round,pick],adp,adpDrafts:adp===null?null:num(p.rookie_adp_n_drafts)};
 });
 const T=raw.trades;
 const players={...T.players},known=new Map([...list.map(p=>[p.player_id,[said(p.player_name),p.position||null]]),...klass.map(p=>[p.player_id,[said(p.name),p.position]])]);
 for(const t of T.trades)for(const x of [...t[3],...t[4]])if(x[0]==='p'&&!players[x.slice(1)]&&known.has(x.slice(1)))players[x.slice(1)]=known.get(x.slice(1));
 const teams={};for(let y=2010;y<=season;y++)teams[y]=Object.fromEntries(FR.map(id=>[id,[own.teamName(y,id),ownerOf(y,id)]]));
 const times=[raw.results?.draftResults?.draftUnit?.draftPick??[]].flat().map(p=>Number(p.timestamp)).filter(n=>n>0),days={...T.days};
 if(times.length)days[season]=easternDay(Math.min(...times));
 return {season,through,picks,former:Object.fromEntries([...past.values()].map(p=>[p.key,p.teams])),teams,days,changes:changesFrom(raw.register,T.days,season),
  rookies:{year:season,asOf:meta.generated_at_utc.slice(0,10),rows:rookies},trades:{through:T.through,players,rows:T.trades}};
}
const blob=(cwd,id)=>{const b=execFileSync('git',['cat-file','blob',id],{cwd,maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==id)refuse('source digest');return JSON.parse(b.toString('utf8'));};
const file=(cwd,s)=>{const b=execFileSync('git',['show',s.commit+':'+s.path],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha256').update(b).digest('hex')!==s.sha256)refuse('draft results digest');return JSON.parse(b.toString('utf8'));};
export const readBookSources=cwd=>({history:blob(cwd,PINS.history.blob),prospects:blob(cwd,PINS.prospects.blob),register:blob(cwd,REGISTER_PIN.blob),results:file(cwd,DRAFT_SOURCES.results),finishes:blob(cwd,HISTORY_SOURCES.finishes),
 trades:JSON.parse(readFileSync(new URL('./pick_trades.json',import.meta.url),'utf8'))});
export const readDraftBook=(cwd,season=PINS.season)=>bookFrom(readBookSources(cwd),season);
export const bookModule=book=>'export const DRAFT_BOOK = '+JSON.stringify(book)+';\n';
