// Every finished UPS season for League › History: records, weekly scores, finishes, seeds, divisions, and who owned each team THAT season.
// For the private build only (src/data/league_history.js). Ownership and team names come from the league's one ownership register, read here at build
// or test time: no owner name is in this source. A season, franchise, score or finish the records can't back up stops the build; nothing is filled in.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {PINS} from './source_pins.mjs';
import {ownershipFrom,plainTeamName} from './ownership_register.mjs';
import {HISTORY_SOURCES,FIRST_SEASON} from './playoffs_history_snapshot.mjs';
import {readForecasts} from './forecast_snapshot.mjs';
export const LEAGUE_HISTORY_PATH='js/data/league_history.js';
/** MFL's saved standings for each season, by the hash of its content. */
export const SEASON_SOURCES=Object.freeze({2010:'3cfd65e776ba93fb15c3bc478837bbcfbfc9089a',2011:'67573a6f0d1a468071a984d2123cf9241f6b1494',2012:'15723056e4e2c284435ef623f27b6e9b2fde1f41',2013:'a5ba4af3e03772129f2375b200c557438b1de07d',2014:'1dbb34a45b78d32625fa5faf4c11df9f2df77168',2015:'25b6f5641e7f68a0dda441045a081f24c4fcb853',2016:'5337921f3659cf66d3796552f501521425df46e4',2017:'e20baee7db92906fabcb984ad6ffae6d0b477f7a',2018:'b9a2fe3e96efe88fc5432781c7779b17f5bcc0c2',2019:'e7300461aaa58f5be90e588969962863e7ff194e',2020:'1c4e63e7dba9ec3e4d000875e3d959340619726b',2021:'b9907c7f5d8a68977742ab9c4b9f2826e3ff9843',2022:'d254e6806200558f61a0caa6058727b264efd828',2023:'dbfbeb29617cd93af1cf5a1f0dd3293d2a61905c',2024:'3b20697c05ac4af9b20b63387818b4175652e237',2025:'52aec6a6a7ffcb1559318634498a4898c7737f3c'});
export const ALL_PLAY_SOURCE='4b011f3402f76864b39e7d216ebebd78dd105d66';   // site/standings/allplay_history.json
/** Two old team names wait for the commissioner's word before they are shown (ruling of 2026-12-19). Their seasons and numbers stay; only the name is held. */
export const HELD_NAMES=Object.freeze(['6ef7464253e8f381d9fab21db56265f3c06b0091ce6e7a81e6a30047a054c6d3','598d7c444276ff433fe8dda13772f3f28abd25243ca5e54c130b57a045dd7127']);
export const isHeld=name=>HELD_NAMES.includes(createHash('sha256').update(name.toLowerCase()).digest('hex'));
const refuse=why=>{throw Error('League history refused: '+why);};
export const FRANCHISES=Object.freeze(Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0')));
const cents=v=>Math.round(v*10);
/** {id: [won, lost, tied]} from everyone's weekly scores. */
export function allPlayOf(scores){
 const ids=Object.keys(scores),out=Object.fromEntries(ids.map(id=>[id,[0,0,0]]));
 for(let w=0;w<scores[ids[0]].length;w++)for(const a of ids)for(const b of ids)if(a!==b)out[a][scores[a][w]>scores[b][w]?0:scores[a][w]<scores[b][w]?1:2]++;
 return out;
}
/** raw: {register, standings:{year}, scores:{year}, allPlay, games, finishes, seeds}; season: the one being played now. */
export function leagueHistoryFrom(raw,season){
 const own=ownershipFrom(raw.register,season),alias=raw.register.owner_aliases??{},person=n=>Object.hasOwn(alias,n)?alias[n]:n;
 const held=new Map(raw.register.rows.map(r=>[r.season+'|'+r.franchise_id,r])),owners=[],byName=new Map();
 const ownerOf=(year,id)=>{
  const row=held.get(year+'|'+id)??refuse('no owner on record for '+year+' '+id),name=person(row.owner);
  if(!byName.has(name)){byName.set(name,'o'+String(owners.length+1).padStart(2,'0'));owners.push({id:byName.get(name),name,now:own.todaysTeam(year,id)});}
  return byName.get(name);
 };
 const seasons=[];
 for(let year=FIRST_SEASON;year<season;year++){
  const saved=raw.standings[year]??refuse('no standings for '+year),scores=raw.scores[year]??refuse('no weekly scores for '+year),places=raw.finishes.finishes[year]??refuse('no finishes for '+year);
  if(saved.meta?.season!==year||saved.rows?.length!==12)refuse('standings of '+year);
  const rows=new Map(saved.rows.map(r=>[r.franchise_id,r])),weeks=scores[FRANCHISES[0]]?.length,all=raw.allPlay.seasons[year]??refuse('no All-Play for '+year);
  if(rows.size!==12||FRANCHISES.some(id=>!rows.has(id)||scores[id]?.length!==weeks||scores[id].some(v=>!(v>0)))||Object.keys(scores).length!==12||all.regularWeeks!==weeks)refuse('teams or weeks of '+year);
  if(new Set(Object.values(places)).size!==12||FRANCHISES.some(id=>!(places[id]>=1&&places[id]<=12)))refuse('finishes of '+year);
  const allPlay=allPlayOf(scores);
  // The league's saved All-Play file is wrong for 2010 (Weeks 1 to 6), so that season uses MFL's own scores alone. Every later season has to agree.
  if(year>FIRST_SEASON&&FRANCHISES.some(id=>all.franchises[id].ap[weeks-1].join()!==allPlay[id].join()||cents(scores[id].reduce((a,b)=>a+b,0))!==cents(rows.get(id).points_for)))refuse('scores, points and All-Play disagree in '+year);
  const {franchiseId}=own.champion(year),final=raw.register.finals.find(f=>f.season===year);
  if(places[franchiseId]!==1||places[final.runner_up_franchise_id]!==2)refuse('finishes and title game disagree in '+year);
  const seedOf=new Map();for(const [side,mark] of [['champ',''],['hawk','H']]){const v=raw.seeds.vectors.find(v=>v.id===year+'-'+side);if(v)v.seeds.forEach((id,i)=>seedOf.set(id,mark+(i+1)));}
  const listed=raw.games.games.filter(g=>g[0]===year),paired=raw.games.regular_season_pairings.includes(year),regular=listed.filter(g=>!g[6]);
  if(paired!==regular.length>0)refuse('pairings of '+year);
  for(const [,week,a,b,x,y] of regular)if(!(week>=1&&week<=weeks)||cents(scores[a]?.[week-1])!==cents(x)||cents(scores[b]?.[week-1])!==cents(y))refuse('a pairing and a weekly score disagree in '+year);
  const tally=Object.fromEntries(FRANCHISES.map(id=>[id,[0,0,0]]));for(const [,,a,b,x,y] of regular){tally[a][x>y?0:x<y?1:2]++;tally[b][y>x?0:y<x?1:2]++;}
  const divisions={};
  const list=FRANCHISES.map(id=>{
   const r=rows.get(id),name=own.teamName(year,id),record=[r.overall.w,r.overall.l,r.overall.t];
   if(!record.every(Number.isInteger)||!/^0[0-3]$/.test(r.division))refuse('record of '+year+' '+id);
   if(paired&&tally[id].join()!==record.join())refuse('record and pairings disagree in '+year);
   divisions[r.division]=plainTeamName(r.division_name);
   return {id,team:isHeld(name)?null:name,owner:ownerOf(year,id),record,division:r.division,finish:places[id],seed:seedOf.get(id)??null,scores:[...scores[id]]};
  });
  const size=year<2011?6:3;if(Object.keys(divisions).some(d=>list.filter(r=>r.division===d).length!==size)||Object.keys(divisions).length!==12/size)refuse('divisions of '+year);
  // The two 2010 division names are crude, so they wait with the held team names and the divisions are only numbered.
  seasons.push({season:year,weeks,divisions:year<2011?null:divisions,rows:list,pairings:paired?regular.map(([,week,a,b])=>[week,a,b]):null,playoffs:listed.filter(g=>g[6]).map(([,week,a,b,x,y])=>[week,a,b,x,y])});
 }
 return {through:season-1,season,owners,seasons};
}
const blob=(cwd,id)=>{const b=execFileSync('git',['cat-file','blob',id],{cwd,maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==id)refuse('source digest');return JSON.parse(b.toString('utf8'));};
export const readLeagueHistorySources=cwd=>({register:blob(cwd,HISTORY_SOURCES.register),games:blob(cwd,HISTORY_SOURCES.games),finishes:blob(cwd,HISTORY_SOURCES.finishes),seeds:blob(cwd,HISTORY_SOURCES.seeds),allPlay:blob(cwd,ALL_PLAY_SOURCE),
 standings:Object.fromEntries(Object.entries(SEASON_SOURCES).map(([y,id])=>[y,blob(cwd,id)])),scores:JSON.parse(readFileSync(new URL('./season_scores.json',import.meta.url),'utf8'))});
/** Everything the private file holds: past seasons, and this season's saved forecasts. */
export const readLeagueHistory=(cwd,season=PINS.season)=>({...leagueHistoryFrom(readLeagueHistorySources(cwd),season),forecasts:readForecasts(cwd)});
export const leagueHistoryModule=history=>'export const LEAGUE_HISTORY = '+JSON.stringify(history)+';\n';
