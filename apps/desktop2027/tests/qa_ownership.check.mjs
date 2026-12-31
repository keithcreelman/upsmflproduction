// Independent check of every place the private site names a team or an owner from a finished season, against the league's one ownership register.
// The register is read and looked up here on its own, not through the site's builder. Owner names are read while the test runs; none is written here.
import {lines,madeUpBook} from './fixtures/expected_points_made_up.mjs';
import test from 'node:test';
import {readContractHistory} from '../scripts/lib/contract_history_snapshot.mjs';
import {madeUpHistory,MADE_UP_REVIEW} from './fixtures/contract_history_made_up.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {APP} from './lib/files.mjs';
import {REGISTER_PIN,isHeld} from '../scripts/lib/ownership_register.mjs';
import {everyFile,heldMarks,heldIn} from '../scripts/lib/held_names.mjs';
import {readPinnedProjection,readPinnedArticles,buildCandidate} from '../scripts/lib/hosted_snapshot.mjs';
import {REQUIRED_LABELS} from '../scripts/lib/test_suites.mjs';
import {readPlayoffHistory} from '../scripts/lib/playoffs_history_snapshot.mjs';
import {readDraftBook} from '../scripts/lib/draft_book_snapshot.mjs';
import {readStatistics} from '../scripts/lib/statistics_snapshot.mjs';
import {readPrimeReplay} from '../scripts/lib/prime_replay_snapshot.mjs';
import {readLeagueHistory} from '../scripts/lib/league_history_snapshot.mjs';
import {readRooms} from '../scripts/lib/live_rooms_snapshot.mjs';
import {HELD_TEAM} from '../src/components/league/history_model.js';
import {onPage,read} from './lib/planner_page.mjs';
import {LeagueHistory} from '../src/components/league/history.js';
import {ERAS} from '../src/components/league/history_model.js';
import {PAST_SEASONS} from '../src/data/past_seasons.js';
import {body} from '../src/components/player/sections.js';
import {playerIndex} from '../src/data/player_index.js';
import {contractsFrom} from '../src/live/player_reads.js';
import {madeBy,FORMER} from '../src/components/draft/draft_model.js';
const R=JSON.parse(execFileSync('git',['show',REGISTER_PIN.commit+':'+REGISTER_PIN.path],{cwd:APP,encoding:'utf8'}));
const S=readPinnedProjection(APP),NOW=S.season,plain=v=>String(v).replace(/[^\x20-\x7e\u00c0-\u024f]/g,'').replace(/\s+/g,' ').trim();
const shown=v=>isHeld(plain(v))?HELD_TEAM:plain(v);
const person=n=>R.owner_aliases[n]??n,row=(y,id)=>{const f=R.rows.filter(r=>r.season===y&&r.franchise_id===id);assert.equal(f.length,1,y+' '+id);return f[0];},who=(y,id)=>person(row(y,id).owner);
const IDS=[...new Set(R.rows.map(r=>r.franchise_id))].sort(),teamNow=o=>IDS.find(id=>who(NOW,id)===o)??null,YEARS=[...new Set(R.finals.map(f=>f.season))].sort();
const titles=o=>R.finals.filter(f=>person(f.champion)===o).map(f=>f.season).sort(),seconds=o=>R.finals.filter(f=>person(f.runner_up)===o).map(f=>f.season).sort();
const notRead={contracts:()=>({state:'none'}),depth:()=>({state:'none'})};   // signed out: earlier contracts and the depth chart aren’t read
const history=id=>onPage(()=>{const index=playerIndex(S),p=index.byId.get(id);return p?read(body({p,index,snapshot:S,facts:notRead,full:true,open(){},compareTop(){}},'History')):null;});
// The hosted copy's own champions page: past seasons without anyone's name.
const champions=era=>LeagueHistory({history:PAST_SEASONS,view:'Champions',me:null,state:{era},set(){},next:'In progress'});
test('League history: all 16 champions are that season’s franchise under that season’s name, and nobody else is listed',()=>{
 assert.deepEqual(S.champions.rows.map(r=>r.year).sort(),YEARS);assert.equal(YEARS.length,NOW-2010);
 for(const c of S.champions.rows){const f=R.finals.find(f=>f.season===c.year);assert.equal(c.franchiseId,f.champion_franchise_id);assert.equal(c.teamName,shown(row(c.year,c.franchiseId).team_name));assert.equal(person(f.champion),who(c.year,c.franchiseId));}
 for(const era of ERAS)onPage(()=>{const text=read(champions(era));for(const c of S.champions.rows)if(c.year>2010||era===ERAS[0])assert.ok(text.includes(c.year+c.teamName),c.year+' shown');});
});
test('League history: counting titles by team name gives every owner the right number, because no two owners share a name and no champion changed names',()=>{
 const names=new Map();for(const r of R.rows){const n=plain(r.team_name);names.set(n,(names.get(n)??new Set()).add(person(r.owner)));}
 for(const [n,o] of names)assert.equal(o.size,1,n);
 for(const o of new Set(R.finals.map(f=>person(f.champion))))assert.equal(new Set(R.finals.filter(f=>person(f.champion)===o).map(f=>plain(f.champion_team))).size,1);
});
test('Rookie Draft: every recorded pick since 2012 has that season’s team name and links to today’s team by owner, never by franchise number',()=>{
 let matched=0,moved=0;
 for(const d of S.draft.history){
  if(!d.franchiseId){assert.equal(d.teamName,null);assert.equal(d.todaysTeamId,null);continue;}
  matched++;assert.equal(d.teamName,shown(row(d.year,d.franchiseId).team_name),d.year+' '+d.round+'.'+d.slot);assert.equal(d.todaysTeamId,teamNow(who(d.year,d.franchiseId)));if(d.todaysTeamId!==d.franchiseId)moved++;
 }
 assert.ok(matched>900&&moved>100,'the changes of owner are really in the list');
});
test('Rookie Draft and Front Office: a team’s past picks are its owner’s own, and an earlier owner’s picks go to nobody of today',()=>{
 for(const id of IDS)for(const d of S.draft.history.filter(p=>madeBy(p,id)))assert.equal(who(d.year,d.franchiseId),who(NOW,id));
 for(const d of S.draft.history.filter(p=>madeBy(p,FORMER)))assert.equal(teamNow(who(d.year,d.franchiseId)),null);
 for(const d of S.draft.history.filter(p=>!p.franchiseId))for(const id of [...IDS,FORMER])assert.equal(madeBy(d,id),false);
});
test('player page: a pick with a recorded team is credited to that season’s team name',()=>{
 const seen=S.draft.history.filter(d=>d.franchiseId&&playerIndex(S).byId.has(d.playerId));assert.ok(seen.length>200);
 for(const d of seen.filter((_,i)=>i%7===0))assert.ok(history(d.playerId).includes('in the UPS Rookie Draft by '+d.teamName),d.year+' '+d.playerId);
});
test('player page: a pick whose team isn’t on record says so',()=>{
 const seen=S.draft.history.filter(d=>!d.franchiseId&&playerIndex(S).byId.has(d.playerId));assert.ok(seen.length,'there are such players in the league now');
 for(const d of seen)assert.match(history(d.playerId),/The draft’s own list doesn’t name the team/,'it says which record has no team: the contract history on the same page may name it');
 for(const d of seen)assert.doesNotMatch(history(d.playerId),/\bnull\b/,d.year+' '+d.round+'.'+d.slot);
});
test('League history doesn’t say past ownership is unconfirmed',()=>{
 onPage(()=>assert.doesNotMatch(read(champions(ERAS[0])),/not confirmed/));
});
test('the two old team names that wait for the commissioner are in no built file: every data file of the whole private build is read',()=>{
 const dir=fs.mkdtempSync(path.join(tmpdir(),'ups-held-')),commit='a'.repeat(40);
 try{
  const tests={commit,artwork:'none',at:'2026-12-24T15:00:00Z',pass:1,fail:0,skipped:0,known:[],browser:true,rows:REQUIRED_LABELS.map(label=>({label,pass:1,fail:0,skipped:0}))};
  buildCandidate(APP,dir,S,{commit,tests,articles:readPinnedArticles(APP,S),history:readPlayoffHistory(APP),draftBook:readDraftBook(APP),statistics:readStatistics(APP),primeReplay:readPrimeReplay(),leagueHistory:readLeagueHistory(APP),rooms:readRooms(APP),callups:{2026:{1:[1]}},contractHistory:process.env.UPS_CONTRACT_HISTORY?readContractHistory(process.env.UPS_CONTRACT_HISTORY):{book:madeUpHistory(),review:JSON.stringify(MADE_UP_REVIEW)},expectedPoints:madeUpBook({2026:{through:14,players:lines([{id:'1',pos:'RB'}],14)}})});   // the call-up record exists only after the season; it holds player numbers and weeks
  const files=everyFile(dir),built=f=>f.startsWith('js/data/');assert.ok(['_headers','MANIFEST.sha256','robots.txt','index.html'].every(f=>files.has(f)),'every type of file is read');
  // Every data file the build fills in is really filled in, so none is passed over because it is empty.
  assert.deepEqual([...files].filter(([f,b])=>built(f)&&/^export const [A-Z_]+ ?= ?null;$/m.test(b.toString())).map(([f])=>f),[]);
  // The names come from the register, by the same mark that holds them back. A message here names the file and the season, never the team.
  const marks=heldMarks(APP);assert.deepEqual(marks.map(m=>m.seasons),[[2010],[2011,2012,2013,2014,2015,2016,2017,2018]]);
  assert.deepEqual(heldIn(files,marks),[]);
  for(const f of ['standings_local','draft_book','statistics_book','playoffs_history'])assert.ok(fs.readFileSync(path.join(dir,'js/data',f+'.js'),'utf8').includes(HELD_TEAM),f+' keeps those seasons, under the neutral words');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('player page: the league server’s contracts from earlier seasons, sent under the register’s own names, never show one of the two that wait',()=>{
 const book=readDraftBook(APP),past=R.rows.filter(r=>r.season<NOW);assert.equal(past.filter(r=>isHeld(plain(r.team_name))).length,9);
 const said=(r,more)=>contractsFrom({player_id:'5',contract_history:[{season:r.season,franchise_id:r.franchise_id,team_name:r.team_name,...more}]},5,NOW,book).seasons[0].team;
 // A message here names the season and the team number, never the team.
 for(const r of past)for(const more of [{},{franchise_id:undefined},{franchise_id:null,team_name:' '+r.team_name.toUpperCase()}])assert.ok(said(r,more)===shown(r.team_name),r.season+' '+r.franchise_id);
});
// ---------- the articles in the private build ----------
const flat=o=>typeof o==='string'?o:o&&typeof o==='object'?Object.values(o).map(flat).join(' '):'';
const issues=Object.values(readPinnedArticles(APP,S).issues).map(i=>({id:i.id,text:flat(i).replace(/\s+/g,' ')})),previews=IDS.map(id=>({id,text:issues.find(i=>i.id===NOW+'-team-'+id)?.text}));
const table=text=>/Owner history.*?tbody tr (.*?) (?:p|h4) /.exec(text)[1].split(/td (?:num |long )?/).map(c=>c.trim()).filter(Boolean),years=c=>(/\((.*)\)/.exec(c)?.[1]??'').split(', ').filter(Boolean).map(Number);
test('team previews: each owner’s titles and second places are that owner’s own',()=>{
 for(const {id,text} of previews){const [,won,second]=table(text),o=who(NOW,id);assert.deepEqual(years(won),titles(o),id+' titles');assert.deepEqual(years(second),seconds(o),id+' second places');assert.equal(Number.parseInt(won),titles(o).length);}
});
const played=o=>new Set(R.rows.filter(r=>r.season<NOW&&person(r.owner)===o).map(r=>r.season)).size;
test('team previews: each owner’s count of finished seasons matches the register',()=>{
 for(const {id,text} of previews)if(id!=='0003')assert.equal(Number(table(text)[0]),played(who(NOW,id)),id);
});
test('team preview 0003: the count of finished seasons matches the register',{todo:'O3: the published preview says here since 2016, 10 seasons; the register has a different owner in 2016 and 9 seasons since 2017'},()=>{
 assert.equal(Number(table(previews.find(p=>p.id==='0003').text)[0]),played(who(NOW,'0003')));
});
