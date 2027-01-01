import test from 'node:test';
import assert from 'node:assert/strict';
import * as w from '../src/data/watchlist_model.js';
import {csvCell} from '../src/data/table_file.js';

const NAME=id=>({1:'Sample One',2:'Sample Two',3:'Sample Three'})[id]??null,TEAM=id=>'Team '+id,known=id=>['1','2','3'].includes(id);
const fact=o=>({name:'Sample One',season:2026,team:'SEA',noTeam:false,franchiseId:'0001',rosterStatus:'ROSTER',endSeason:2027,...o});
const row=(o={})=>({tags:[],note:'',added:'2026-11-02',edited:'2026-12-10',since:'2026-11-02',then:fact(),...o});
const details=(players,own=[])=>({own,players});

test('tags and notes read back only when they are right, and nothing wrong is guessed',()=>{
 assert.equal(w.readTag('fa auction'),'fa');assert.equal(w.readTag('  Bye-week   cover '),'Bye-week cover');assert.equal(w.readTag('x'.repeat(25)),null);assert.equal(w.readTag(''),null);
 assert.equal(w.readNote('a\r\nb\u0007c'),'a\nb c');assert.equal(w.readNote('x'.repeat(501)),null);
 const d=w.readDetails({own:['Mine','fa','Mine'],players:{1:{tags:['fa','Mine','Gone'],note:'hi',added:'bad',edited:'2026-12-10',then:{team:'SEA',extra:1}},x:{tags:[]},2:'no'}});
 assert.deepEqual(d.own,['Mine']);assert.deepEqual(Object.keys(d.players),['1']);assert.deepEqual(d.players[1].tags,['fa','Mine']);assert.equal(d.players[1].added,null);assert.equal(d.players[1].then.team,'SEA');assert.equal('extra' in d.players[1].then,false);
 for(const v of [null,3,'x',[],{players:[]}])assert.deepEqual(w.readDetails(v),{own:[],players:{}});
});
test('the owner’s order: a player moved up or down lands on the number asked for, and tag counts follow the list',()=>{
 assert.deepEqual(w.moveTo(['1','2','3'],'3',1),['3','1','2']);assert.deepEqual(w.moveTo(['1','2','3'],'1',2),['2','1','3']);assert.deepEqual(w.moveTo(['1','2','3'],'1',99),['2','3','1']);assert.deepEqual(w.moveTo(['1'],'9',1),['1']);
 const n=w.tagCounts(['1'],details({1:row({tags:['fa','Mine']}),2:row({tags:['fa']})},['Mine']));assert.equal(n.get('fa'),1,'someone no longer on the list isn’t counted');assert.equal(n.get('Mine'),1);assert.equal(n.get('era'),0);
});
test('what changed since a player was added: team, roster place, NFL team across seasons and contract; the unknown is never a change',()=>{
 const c=(a,b)=>w.changesOf(fact(a),fact(b),TEAM);
 assert.deepEqual(c({},{}),[]);assert.deepEqual(c({season:2025},{team:'KC'}),['NFL team changed: SEA (2025) → KC (2026)']);assert.deepEqual(c({},{team:'KC'}),['NFL team changed: SEA → KC']);
 assert.deepEqual(c({},{rosterStatus:'INJURED_RESERVE'}),['Moved to IR (MFL)']);assert.deepEqual(c({},{franchiseId:'0002',rosterStatus:'TAXI_SQUAD'}),['Moved from Team 0001 to Team 0002']);
 assert.deepEqual(c({},{franchiseId:null,rosterStatus:null,endSeason:null}),['Left Team 0001; now a free agent']);assert.deepEqual(c({franchiseId:null,endSeason:null},{}),['Joined Team 0001']);assert.deepEqual(c({},{endSeason:2028}),['Contract now through 2028 (was 2027)']);
 assert.deepEqual(c({team:null},{}),[],'no team was recorded then');assert.deepEqual(c({},{team:null}),[]);assert.deepEqual(c({},{team:null,noTeam:true}),['NFL team changed: SEA → no NFL team']);assert.deepEqual(w.changesOf(null,fact(),TEAM),[]);assert.deepEqual(w.changesOf(fact(),null,TEAM),[],'a player missing from the list is not a change');
});
test('a saved file comes back the same, as JSON and as CSV, and names no team, owner or sign-in',()=>{
 const ids=['2','1'],d=details({1:row({tags:['fa','Mine'],note:'=HYPERLINK("x"), "quoted"\nline two'}),2:row({note:'plain'})},['Mine']);
 for(const text of [w.toJson(ids,d,NAME,'2026-12-24'),w.toCsv(ids,d,NAME)]){
  const f=w.readFile(text,known);assert.equal(f.ok,true,f.why);assert.deepEqual(f.records.map(r=>[r.id,r.priority,r.problem]),[['2',1,null],['1',2,null]]);assert.deepEqual(f.records[1].tags,['fa','Mine']);assert.equal(f.records[1].note,d.players[1].note);assert.equal(f.records[1].neutral,true);assert.equal(f.records[1].added,'2026-11-02');
  assert.doesNotMatch(text,/0001|ROSTER|franchise|password|token/i);
 }
 assert.match(w.toCsv(ids,d,NAME),/"'=HYPERLINK/,'a spreadsheet sees text, not a formula');assert.equal(csvCell('+1'),"'+1");
});
test('a file that isn’t right says why and changes nothing; one bad row doesn’t stop the others',()=>{
 for(const [text,why] of [['',/empty/],['{',/damaged/],['{"format":"other"}',/isn’t a UPS watchlist/],[JSON.stringify({format:w.FORMAT,version:2,players:[{}]}),/version 2/],['a,b\n1,2',/no “MFL player ID”/],['MFL player ID\n"1',/damaged/],[JSON.stringify({format:w.FORMAT,version:1,players:[]}),/no players/]])assert.match(w.readFile(text,known).why,why);
 const f=w.readFile(JSON.stringify({format:w.FORMAT,version:1,players:[{id:'1'},{id:'99999'},{id:'1'},{},null,{id:'2',note:'x'.repeat(501)},{id:'3',tags:['y'.repeat(30)]}]}),known);
 assert.deepEqual(f.records.map(r=>r.problem===null),[true,false,false,false,false,false,false]);assert.match(f.records[1].problem,/99999 isn’t in MFL’s player list/);assert.match(f.records[2].problem,/twice/);
});
test('bringing a file in: a clash of notes is the owner’s choice, merging keeps their order, replacing starts again, and too much is refused whole',()=>{
 const f=w.readFile(JSON.stringify({format:w.FORMAT,version:1,players:[{id:'1',priority:2,tags:['ERA'],note:'theirs'},{id:'3',priority:1,tags:['New tag'],note:''},{id:'9'}]}),known),ids=['2','1'],d=details({1:row({tags:['fa'],note:'mine'}),2:row({note:'two'})}),plan=w.planImport(f,ids,d);
 assert.deepEqual([plan.matched.length,plan.conflicts.length,plan.invalid.length,plan.neutral.length],[1,1,1,0]);
 const go=(mode,c)=>w.applyImport(plan,ids,d,{mode,choice:()=>c,on:'2026-12-24',factsFor:()=>fact()});
 assert.deepEqual(go('merge','mine').ids,['2','1','3']);assert.deepEqual([go('merge','mine').details.players[1].note,go('merge','mine').details.players[1].tags,go('merge','mine').details.players[1].edited],['mine',['fa'],'2026-12-10']);
 assert.equal(go('merge','theirs').details.players[1].note,'theirs');assert.equal(go('merge','both').details.players[1].note,'mine\ntheirs');assert.deepEqual(go('merge','both').details.players[1].tags,['fa','era']);assert.deepEqual(go('merge','mine').details.own,['New tag']);
 const r=go('replace');assert.deepEqual(r.ids,['3','1']);assert.deepEqual(Object.keys(r.details.players).sort(),['1','3']);assert.equal(r.details.players[1].note,'theirs');assert.equal(d.players[1].note,'mine','nothing here was touched');assert.deepEqual(ids,['2','1']);
 assert.match(w.applyImport(plan,ids,details({...d.players,1:row({note:'x'.repeat(498)})}),{mode:'merge',choice:()=>'both',on:'2026-12-24',factsFor:()=>null}).why,/longer than 500/);
});
