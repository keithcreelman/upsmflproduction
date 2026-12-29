// Past seasons on the Playoffs tab, checked against the league's one ownership register for accuracy AND completeness: every season, every
// franchise, every champion and runner-up, every change of owner. Names are read from the register while the test runs; none is written here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {APP,srcFiles,read} from './lib/files.mjs';
import {readHistorySources,historyFrom,historyModule,HISTORY_SOURCES} from '../scripts/lib/playoffs_history_snapshot.mjs';
import {readTrades} from '../scripts/build_first_round_trades.mjs';
import {holderAt,trailOf,weekEnds,weekStarts} from '../src/data/playoffs_picks.js';
import {shownOwnerName} from '../scripts/lib/owner_names.mjs';
import {isHeld} from '../scripts/lib/ownership_register.mjs';
import {HELD_TEAM} from '../src/components/league/history_model.js';
import {PLAYOFF_HISTORY} from '../src/data/playoffs_history.js';
const raw=readHistorySources(APP),SEASON=2026,H=historyFrom(raw,SEASON),IDS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0')),YEARS=Array.from({length:16},(_,i)=>2010+i);
const reg=raw.register,alias=n=>reg.owner_aliases[n]??n,ownerOf=(year,id)=>{const r=reg.rows.filter(r=>r.season===year&&r.franchise_id===id);assert.equal(r.length,1,year+' '+id+' has one owner');return alias(r[0].owner);};
const of=year=>H.seasons.find(s=>s.season===year),plain=s=>s.replace(/[^\x20-\x7e\u00c0-\u024f]/g,'').replace(/\s+/g,' ').trim(),copy=()=>structuredClone(raw);
// Two old names wait for the commissioner's word: neutral words stand in for them.
const shown=v=>isHeld(plain(v))?HELD_TEAM:plain(v);

test('every season 2010 to 2025 has exactly one champion and one runner-up, and both match the register',()=>{
 assert.deepEqual(H.seasons.map(s=>s.season),YEARS);assert.equal(reg.finals.length,YEARS.length);
 for(const year of YEARS){
  const s=of(year),f=reg.finals.filter(f=>f.season===year);assert.equal(f.length,1);
  assert.equal(s.champion.franchiseId,f[0].champion_franchise_id);assert.equal(s.champion.owner,shownOwnerName(alias(f[0].champion),reg.owner_aliases));assert.equal(alias(f[0].champion),ownerOf(year,s.champion.franchiseId));
  assert.equal(s.runnerUp.franchiseId,f[0].runner_up_franchise_id);assert.equal(alias(f[0].runner_up),ownerOf(year,s.runnerUp.franchiseId));
  assert.equal(s.teams[s.champion.franchiseId].name,shown(f[0].champion_team));assert.equal(s.teams[s.runnerUp.franchiseId].name,shown(f[0].runner_up_team));
  assert.deepEqual(s.score,f[0].score);
  const final=s.sides.championship.games.find(g=>g.id==='final');assert.deepEqual(final.slots.map(x=>x.id).sort(),[s.champion.franchiseId,s.runnerUp.franchiseId].sort());
  assert.equal(final.slots.find(x=>x.id===s.champion.franchiseId).points,f[0].score[0]);
 }
});
test('2010’s title is that season’s owner’s, and no team of today is given it unless the same owner has it',()=>{
 const s=of(2010),who=ownerOf(2010,s.champion.franchiseId),now=IDS.filter(id=>ownerOf(SEASON,id)===who);
 assert.equal(s.teams[s.champion.franchiseId].name,'R-11');assert.equal(s.champion.franchiseId,'0008');
 assert.deepEqual(now,[],'that owner has no team today');assert.equal(s.teams['0008'].today,null);assert.notEqual(who,ownerOf(SEASON,'0008'),'the franchise number says nothing about the owner');
});
test('every title is counted by owner, across every franchise that owner had',()=>{
 for(const s of H.seasons)assert.deepEqual(s.champion.titles,reg.finals.filter(f=>alias(f.champion)===ownerOf(s.season,s.champion.franchiseId)).map(f=>f.season).sort());
 assert.equal(new Set(H.seasons.flatMap(s=>s.champion.titles)).size,16);
});
test('every franchise has an owner, a team name and a link to today’s team by owner in every season, the current one included',()=>{
 for(const year of [...YEARS,SEASON]){
  const teams=year===SEASON?H.teams:of(year).teams;assert.deepEqual(Object.keys(teams).sort(),IDS);
  for(const id of IDS){const who=ownerOf(year,id),row=reg.rows.find(r=>r.season===year&&r.franchise_id===id);
   assert.equal(teams[id].name,shown(row.team_name));assert.equal(teams[id].today,IDS.find(x=>ownerOf(SEASON,x)===who)??null,year+' '+id);}
 }
});
test('every change of owner is covered: before it the franchise belongs to its earlier owner, never to today’s',()=>{
 let changes=0;
 for(const id of IDS)for(const year of [...YEARS.slice(1),SEASON])if(ownerOf(year-1,id)!==ownerOf(year,id)){
  changes++;const before=of(year-1).teams[id].today,after=(year===SEASON?H.teams:of(year).teams)[id].today;
  assert.ok(before===null||before!==after,'the change at '+id+' in '+year+' shows');
 }
 const listed=IDS.reduce((n,id)=>n+[...YEARS.slice(1),SEASON].filter(y=>ownerOf(y-1,id)!==ownerOf(y,id)).length,0);assert.equal(changes,listed);assert.ok(changes>=20,'the register’s changes were read');
 for(const id of IDS)for(const year of YEARS)if(ownerOf(year,id)!==ownerOf(SEASON,id))assert.notEqual(of(year).teams[id].today,id,id+' in '+year+' isn’t credited to today’s owner');
});
test('“your team” in a past season is the one you owned then, in every season for every team of today',()=>{
 for(const me of IDS)for(const year of YEARS){
  const mine=IDS.filter(id=>of(year).teams[id].today===me),truth=IDS.filter(id=>ownerOf(year,id)===ownerOf(SEASON,me));
  assert.deepEqual(mine,truth);assert.ok(mine.length<=1);
 }
});
test('a missing season, franchise, owner, champion or runner-up stops the build; it never falls back to today’s owner',()=>{
 const breaks=[r=>r.register.rows=r.register.rows.filter(x=>x.season!==2013),r=>r.register.rows=r.register.rows.filter(x=>!(x.season===2016&&x.franchise_id==='0003')),r=>{r.register.rows.find(x=>x.season===2019&&x.franchise_id==='0009').owner='';},
  r=>r.register.finals=r.register.finals.filter(f=>f.season!==2010),r=>r.register.finals.push({...r.register.finals[0]}),r=>{const [a,b]=r.register.finals;[a.champion,b.champion]=[b.champion,a.champion];},
  r=>{const f=r.register.finals[4];f.runner_up=r.register.finals[5].champion===f.runner_up?r.register.finals[6].champion:r.register.finals[5].champion;},r=>{r.register.finals[3].runner_up_franchise_id=r.register.finals[3].champion_franchise_id;},
  r=>r.games.games=r.games.games.filter(g=>g[0]!==2018),r=>{r.finishes.finishes['2020']['0001']=r.finishes.finishes['2020']['0002'];}];
 for(const [i,mutate] of breaks.entries()){const r=copy();mutate(r);assert.throws(()=>historyFrom(r,SEASON),/refused/,'break '+i);}
});
test('brackets: seeds only where they are recorded, and older formats are listed without a winner',()=>{
 for(const year of YEARS){const {championship:c,hawktuah:h}=of(year).sides;
  assert.equal(Boolean(c.seeds),year>=2014);assert.equal(Boolean(h.seeds),year>=2016);
  assert.deepEqual(c.games.map(g=>g.id),year===2010?['g1','g2','g3','g4','final']:['g1','g2','g3','g4','placement','third','final']);
  if(year<2016)assert.ok(h.games.every(g=>/^w/.test(g.id)));
  // each recorded score is used once
  const all=[...c.games,...h.games];assert.equal(all.length,raw.games.games.filter(g=>g[0]===year&&g[6]).length);
 }
});
test('the saved pick trades are exactly the ones in the two recorded sources',async()=>{
 const again=await readTrades(APP);assert.deepEqual(raw.trades,again.trades);assert.ok(again.trades.length>300);
});
test('who held a pick: shown only when the recorded trades lead from the team that earned it to the team that used it',()=>{
 let whole=0,unknown=0;const PLACE=[7,8,9,10,11,12,5,6,4,3,2,1],earner=(year,slot)=>IDS.find(id=>raw.finishes.finishes[year][id]===PLACE[slot-1]);
 for(const s of H.seasons)for(const r of s.draft?.rows??[]){
  const used=raw.drafts.picks.find(p=>p.season===s.season+1&&p.round===1&&p.slot===r.slot);const named=reg.rows.filter(x=>x.season===s.season+1&&plain(x.team_name)===plain(used.franchise_name));
  assert.equal(r.usedBy,used.franchise_id??(named.length===1?named[0].franchise_id:null),'the team on record, or the only one with that name that season');
  if(!r.moves){unknown++;assert.equal(r.earnedBy,earner(s.season,r.slot),'who earned it is known from the finishes, whoever held it');assert.equal(holderAt(r,Infinity),null);continue;}
  whole++;assert.equal(r.earnedBy,earner(s.season,r.slot));assert.equal(holderAt(r,-Infinity),r.earnedBy);assert.equal(holderAt(r,Infinity),r.usedBy);
  for(const [at,from,to] of r.moves)assert.ok(raw.trades.some(t=>t[0]===at&&t[2]===from&&t[3]===to));
 }
 assert.deepEqual([whole,unknown],[171,9]);assert.ok(H.seasons.filter(s=>s.season>=2019).every(s=>s.draft.rows.every(r=>r.moves)),'2020 draft onward is whole');
});
test('a pick’s holder at a moment ignores later trades, and a trail with a gap says nothing',()=>{
 const trades=[[100,'f2020-0001','0001','0002'],[200,'d2020-3','0002','0003']],refs=['f2020-0001','d2020-3'];
 const pick={earnedBy:'0001',moves:trailOf({earnedBy:'0001',refs,usedBy:'0003',trades})};
 assert.deepEqual([50,100,150,200].map(t=>holderAt(pick,t)),['0001','0002','0002','0003']);
 assert.equal(trailOf({earnedBy:'0001',refs,usedBy:'0002',trades}),null,'a different team used it');assert.equal(trailOf({earnedBy:'0004',refs,usedBy:'0003',trades}),null,'the first trade isn’t by its holder');
 assert.equal(holderAt({earnedBy:'0001',moves:null},150),null);
});
test('a season’s weeks begin on a Thursday and end by the next Tuesday morning',()=>{
 assert.equal(new Date(weekStarts(2026,15)*1000).toISOString().slice(0,10),'2026-12-17');assert.equal(new Date(weekStarts(2026,17)*1000).toISOString().slice(0,10),'2026-12-31');
 assert.equal(new Date(weekEnds(2025,17)*1000).toISOString().slice(0,10),'2025-12-30');assert.equal(new Date(weekEnds(2014,16)*1000).toISOString().slice(0,10),'2014-12-23');
});
test('owner names stay out of this app’s files: the shipped file is empty and no register name is written anywhere here',()=>{
 assert.equal(PLAYOFF_HISTORY,null);assert.ok(historyModule(H).startsWith('export const PLAYOFF_HISTORY = {'));assert.equal(Object.keys(HISTORY_SOURCES).length,5);
 const names=[...new Set(reg.rows.flatMap(r=>[r.owner,alias(r.owner)]))].filter(n=>n.includes(' ')),mine=[...srcFiles('.js').filter(f=>/playoffs/.test(f)),...['scripts/lib','scripts','tests','tests/browser','tests/lib'].flatMap(d=>fs.readdirSync(path.join(APP,d)).filter(f=>/playoff|first_round/.test(f)).map(f=>path.join(APP,d,f)))];
 assert.ok(mine.length>=5&&names.length>=12);
 for(const f of mine)for(const n of names)assert.ok(!read(f).includes(n),path.basename(f)+' holds an owner name');
});
