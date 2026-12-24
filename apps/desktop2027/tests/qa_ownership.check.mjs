// Independent check of every place the private site names a team or an owner from a finished season, against the league's one ownership register.
// The register is read and looked up here on its own, not through the site's builder. Owner names are read while the test runs; none is written here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {APP} from './lib/files.mjs';
import {REGISTER_PIN} from '../scripts/lib/ownership_register.mjs';
import {readPinnedProjection,readPinnedArticles} from '../scripts/lib/hosted_snapshot.mjs';
import {onPage,read} from './lib/planner_page.mjs';
import {Champions,ERAS} from '../src/components/league/champions.js';
import {body} from '../src/components/player/sections.js';
import {playerIndex} from '../src/data/player_index.js';
import {madeBy,FORMER} from '../src/components/draft/draft_model.js';
const R=JSON.parse(execFileSync('git',['show',REGISTER_PIN.commit+':'+REGISTER_PIN.path],{cwd:APP,encoding:'utf8'}));
const S=readPinnedProjection(APP),NOW=S.season,plain=v=>String(v).replace(/[^\x20-\x7e\u00c0-\u024f]/g,'').replace(/\s+/g,' ').trim();
const person=n=>R.owner_aliases[n]??n,row=(y,id)=>{const f=R.rows.filter(r=>r.season===y&&r.franchise_id===id);assert.equal(f.length,1,y+' '+id);return f[0];},who=(y,id)=>person(row(y,id).owner);
const IDS=[...new Set(R.rows.map(r=>r.franchise_id))].sort(),teamNow=o=>IDS.find(id=>who(NOW,id)===o)??null,YEARS=[...new Set(R.finals.map(f=>f.season))].sort();
const titles=o=>R.finals.filter(f=>person(f.champion)===o).map(f=>f.season).sort(),seconds=o=>R.finals.filter(f=>person(f.runner_up)===o).map(f=>f.season).sort();
const history=id=>onPage(()=>{const index=playerIndex(S),p=index.byId.get(id);return p?read(body({p,index,snapshot:S,facts:{},full:true,open(){},compareTop(){}},'History')):null;});

test('League history: all 16 champions are that season’s franchise under that season’s name, and nobody else is listed',()=>{
 assert.deepEqual(S.champions.rows.map(r=>r.year).sort(),YEARS);assert.equal(YEARS.length,NOW-2010);
 for(const c of S.champions.rows){const f=R.finals.find(f=>f.season===c.year);assert.equal(c.franchiseId,f.champion_franchise_id);assert.equal(c.teamName,plain(row(c.year,c.franchiseId).team_name));assert.equal(person(f.champion),who(c.year,c.franchiseId));}
 for(const era of ERAS)onPage(()=>{const text=read(Champions(S.champions,NOW,era,()=>{}));for(const c of S.champions.rows)if(c.year>2010||era===ERAS[0])assert.ok(text.includes(c.year+c.teamName),c.year+' shown');});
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
  matched++;assert.equal(d.teamName,plain(row(d.year,d.franchiseId).team_name),d.year+' '+d.round+'.'+d.slot);assert.equal(d.todaysTeamId,teamNow(who(d.year,d.franchiseId)));if(d.todaysTeamId!==d.franchiseId)moved++;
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
test('player page: a pick whose team isn’t on record says so',{todo:'O1: the page reads “Drafted 1.09 in the UPS Rookie Draft by null”'},()=>{
 const seen=S.draft.history.filter(d=>!d.franchiseId&&playerIndex(S).byId.has(d.playerId));assert.ok(seen.length,'there are such players in the league now');
 for(const d of seen)assert.doesNotMatch(history(d.playerId),/\bnull\b/,d.year+' '+d.round+'.'+d.slot);
});
test('League history doesn’t say past ownership is unconfirmed',{todo:'O2: the register is the league’s one source for past owners, and Game Day · Playoffs already shows them'},()=>{
 onPage(()=>assert.doesNotMatch(read(Champions(S.champions,NOW,ERAS[0],()=>{})),/not confirmed/));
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
