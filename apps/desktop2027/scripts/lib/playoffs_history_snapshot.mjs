// Every finished season's brackets, champion, runner-up and next first round, for the private build only (src/data/playoffs_history.js).
// Ownership, team names, champions and title scores come from the league's one ownership register. Owner names are read from it here, at build or
// test time, and appear only in the result: never in this source. A season, franchise or champion the register can't back up stops the build.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {PINS} from './source_pins.mjs';
import {shownOwnerName} from './owner_names.mjs';
import {REGISTER_PIN,ownershipFrom,plainTeamName} from './ownership_register.mjs';
import {PICKS,formatOf} from '../../src/data/playoffs_rules.js';
import {trailOf} from '../../src/data/playoffs_picks.js';
export const FIRST_SEASON=2010,HISTORY_PATH='js/data/playoffs_history.js';
// Saved files, each by the hash of its content.
export const HISTORY_SOURCES=Object.freeze({
 games:'dc3df6b7fc8f52a684b2854c6f8e5ddd327d48f9',      // site/standings/h2h_history.json: every playoff score
 seeds:'74002c238300b70a240a7da9d2bd7f73760e95c4',      // tests/fixtures/bracket_reseed_vectors.json: recorded six-team brackets with seeds
 finishes:'6b2d742b02c65f68af512e428f05a36a0bed0254',   // tests/fixtures/final_finish_history_2010_2025.json: places 1 to 12
 drafts:PINS.history.blob,register:REGISTER_PIN.blob});
const refuse=why=>{throw Error('Playoff history refused: '+why);};
const ids=g=>[g.a.id,g.b.id],inside=(g,id)=>ids(g).includes(id);
const won=g=>g.a.points>g.b.points?g.a.id:g.b.points>g.a.points?g.b.id:refuse('a tied playoff game');
const lost=g=>ids(g).find(id=>id!==won(g));
/** Walks back from a final: the two semifinals its teams won, then the Round 1 games those teams won. No seed or finish is used. */
export function traceBack(games,final,weeks){
 const of=(week,id)=>games.find(g=>g.week===week&&inside(g,id)),semis=[of(weeks[1],won(final)),of(weeks[1],lost(final))];
 if(!semis[0]||!semis[1]||semis[0]===semis[1]||semis.some(g=>!inside(final,won(g))))refuse('semifinals');
 const round1=[],byes=[];
 for(const semi of semis)for(const id of ids(semi)){const g=of(weeks[0],id);if(!g)byes.push(id);else if(won(g)!==id)refuse('a Round 1 loser in a semifinal');else round1.push(g);}
 if(round1.length!==2||byes.length!==2)refuse('Round 1');
 const between=(week,pair)=>games.find(g=>g.week===week&&pair.every(id=>inside(g,id)))??null;
 return {round1,byes,semis,final,placement:between(weeks[1],round1.map(lost)),third:between(weeks[2],semis.map(lost))};
}
function bracket(games,final,weeks,seeds){
 const t=traceBack(games,final,weeks);
 if(seeds){
  const at=id=>seeds.indexOf(id);
  if(new Set(seeds).size!==6||[...t.byes].sort().join()!==seeds.slice(0,2).sort().join())refuse('byes and seeds disagree');
  t.byes.sort((a,b)=>at(a)-at(b));t.round1.sort((x,y)=>(inside(x,seeds[2])?0:1)-(inside(y,seeds[2])?0:1));t.semis.sort((x,y)=>(inside(x,seeds[1])?0:1)-(inside(y,seeds[1])?0:1));
  if(![[2,5],[3,4]].every(([a,b],i)=>inside(t.round1[i],seeds[a])&&inside(t.round1[i],seeds[b])))refuse('Round 1 and seeds disagree');
 }
 const all=[['g1',t.round1[0]],['g2',t.round1[1]],['g3',t.semis[0]],['g4',t.semis[1]],['placement',t.placement],['third',t.third],['final',t.final]];
 return {seeds:seeds??null,byes:t.byes,games:all.filter(([,g])=>g).map(([id,g])=>{
  const first=seeds?seeds.indexOf(g.a.id)<seeds.indexOf(g.b.id):g.a.points>g.b.points;
  return {id,week:g.week,slots:(first?[g.a,g.b]:[g.b,g.a]).map(x=>({...x}))};
 })};
}
/** raw: {register, games, seeds, finishes, drafts, trades}; season: the one being played now. */
export function historyFrom(raw,season){
 const own=ownershipFrom(raw.register,season),alias=raw.register.owner_aliases??{},person=n=>Object.hasOwn(alias,n)?alias[n]:n;
 const rows=new Map(raw.register.rows.map(r=>[r.season+'|'+r.franchise_id,r])),vectors=new Map(raw.seeds.vectors.map(v=>[v.id,v]));
 const FR=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0')),finals=new Map();
 for(let year=FIRST_SEASON;year<season;year++){
  const found=raw.register.finals.filter(f=>f.season===year);if(found.length!==1)refuse('champion of '+year);
  const f=found[0];own.champion(year);
  const second=rows.get(year+'|'+f.runner_up_franchise_id)??refuse('runner-up of '+year);
  if(person(f.runner_up)!==person(second.owner)||plainTeamName(f.runner_up_team)!==plainTeamName(second.team_name)||f.runner_up_franchise_id===f.champion_franchise_id)refuse('runner-up of '+year);
  finals.set(year,f);
 }
 if(raw.register.finals.some(f=>!finals.has(f.season)))refuse('a champion outside the finished seasons');
 const teamsOf=year=>Object.fromEntries(FR.map(id=>[id,{name:own.teamName(year,id),today:own.todaysTeam(year,id)}]));
 const seasons=[];
 for(let year=FIRST_SEASON;year<season;year++){
  const f=finals.get(year),format=formatOf(year)??refuse('format of '+year),weeks=[0,1,2].map(i=>format.firstWeek+i);
  const games=raw.games.games.filter(g=>g[0]===year&&g[6]).map(([,week,a,b,x,y])=>({week,a:{id:a,points:x},b:{id:b,points:y}}));
  if(!games.length||games.some(g=>!weeks.includes(g.week)||ids(g).some(id=>!FR.includes(id))))refuse('playoff games of '+year);
  const final=games.find(g=>g.week===weeks[2]&&inside(g,f.champion_franchise_id)&&inside(g,f.runner_up_franchise_id))??refuse('title game of '+year);
  if(won(final)!==f.champion_franchise_id)refuse('title game winner of '+year);
  // Title scores are the register's: it was checked against the league's site. The saved game list differs once, by half a point.
  const saved=Math.max(final.a.points,final.b.points);for(const s of [final.a,final.b])s.points=f.score[s.id===f.champion_franchise_id?0:1];
  const v=vectors.get(year+'-champ'),title=bracket(games,final,weeks,v?[...v.seeds]:null);
  if(v&&(v.expected.champion!==won(final)||v.expected.runner_up!==lost(final)))refuse('recorded bracket of '+year);
  const mine=new Set(title.games.flatMap(g=>g.slots.map(s=>s.id))),rest=games.filter(g=>!ids(g).every(id=>mine.has(id))),h=vectors.get(year+'-hawk');
  let other;
  if(h){const last=rest.find(g=>g.week===weeks[2]&&h.expected.final.every(id=>inside(g,id)))??refuse('other final of '+year);
   other=bracket(rest,last,weeks,[...h.seeds]);if(h.expected.champion!==won(last))refuse('other bracket of '+year);
  }else other={seeds:null,byes:[],games:rest.map((g,i)=>({id:'w'+i,week:g.week,slots:[{...g.a},{...g.b}]}))};
  const place=raw.finishes.finishes[year]??refuse('finishes of '+year),slotOf={1:12,2:11,3:10,4:9,5:7,6:8,7:1,8:2,9:3,10:4,11:5,12:6},earned=new Map(FR.map(id=>[slotOf[place[id]],id]));
  if(earned.size!==12&&format.draft)refuse('finishes of '+year);
  for(const [side,b] of [['championship',title],...(h?[['hawktuah',other]]:[])])for(const g of b.games)if(PICKS[side][g.id]){
   const [a,c]=g.slots,top=a.points>c.points?a.id:c.id,low=top===a.id?c.id:a.id;
   if(earned.get(PICKS[side][g.id][0])!==top||earned.get(PICKS[side][g.id][1])!==low)refuse('games and finishes disagree in '+year);
  }
  const drafted=year+1,picks=raw.drafts.picks.filter(p=>p.season===drafted&&p.round===1).sort((a,b)=>a.slot-b.slot)
   // The workbook lists some picks by team name only. It is credited when exactly one team had that name that season, as Rookie Draft does.
   .map(p=>({...p,franchise_id:p.franchise_id??own.franchiseNamed(drafted,p.franchise_name)}));
  if(format.draft&&(picks.length!==12||picks.some((p,i)=>p.slot!==i+1||p.franchise_id!=null&&!FR.includes(p.franchise_id))))refuse('first round of '+drafted);
  const draft=!format.draft?null:{year:drafted,rows:picks.map(p=>{
   const earnedBy=earned.get(p.slot),moves=trailOf({earnedBy,refs:['f'+drafted+'-'+earnedBy,'d'+drafted+'-'+p.slot],usedBy:p.franchise_id,trades:raw.trades});
   return {slot:p.slot,earnedBy:earnedBy??null,moves,usedBy:p.franchise_id??null,player:p.franchise_id&&p.player_id?{id:String(p.player_id),name:p.player_name.split(', ').reverse().join(' '),position:p.position}:null};
  })};
  const owner=rows.get(year+'|'+f.champion_franchise_id).owner,titles=[...finals].filter(([,x])=>person(x.champion)===person(owner)).map(([y])=>y);
  seasons.push({season:year,weeks,sides:{championship:title,hawktuah:other},teams:teamsOf(year),
   champion:{franchiseId:f.champion_franchise_id,owner:shownOwnerName(person(owner),alias),titles},runnerUp:{franchiseId:f.runner_up_franchise_id},score:[...f.score],otherScore:saved===f.score[0]?null:saved,draft});
 }
 return {through:season-1,season,teams:teamsOf(season),seasons};
}
const blob=(cwd,id)=>{const b=execFileSync('git',['cat-file','blob',id],{cwd,maxBuffer:32*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==id)refuse('source digest');return JSON.parse(b.toString('utf8'));};
export const readHistorySources=cwd=>({...Object.fromEntries(Object.entries(HISTORY_SOURCES).map(([k,id])=>[k,blob(cwd,id)])),
 trades:JSON.parse(readFileSync(new URL('./first_round_trades.json',import.meta.url),'utf8')).trades});
export const readPlayoffHistory=(cwd,season=PINS.season)=>historyFrom(readHistorySources(cwd),season);
export const historyModule=history=>'export const PLAYOFF_HISTORY = '+JSON.stringify(history)+';\n';
