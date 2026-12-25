// Adjustments & Penalties: the entries behind MFL's total, earlier seasons and how well each is backed up, the five levels and where a team stands.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {officeTeam} from '../src/data/cap_team.js';
import {SAVED_ADJUSTMENTS} from '../src/data/adjustments_saved.js';
import {confirm,pastEntry,pastList,pastSeasons,savedList} from '../src/data/adjustments_past.js';
import {LADDER,consequences,openPicks,standing} from '../src/data/penalty_ladder.js';
import {reviewProblem} from '../src/components/front_office/review_request.js';
const APP=fileURLToPath(new URL('..',import.meta.url)),TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));

test('every team’s saved entries add up to MFL’s own total; a total that has moved on hides them',()=>{
 const s=readPinnedProjection(APP);
 for(const id of TEAMS){const total=officeTeam(s,id).cap.adjustments,l=savedList(SAVED_ADJUSTMENTS,s.season,id,total);assert.equal(l.agrees,true,id);assert.equal(l.items.reduce((a,r)=>a+r.amount,0),total,id);}
 assert.equal(savedList(SAVED_ADJUSTMENTS,2026,'0008',45000).agrees,false);assert.equal(savedList(SAVED_ADJUSTMENTS,2027,'0008',44000),null);assert.equal(savedList(null,2026,'0008',44000),null);
 const mine=savedList(SAVED_ADJUSTMENTS,2026,'0008',44000).items;assert.deepEqual(mine.map(r=>r.amount).sort((a,b)=>a-b),[-200,1000,1000,1000,1000,1250,1500,2450,35000]);
 assert.deepEqual(mine.find(r=>r.playerName==='Luke Musgrave').was,{type:'WW',salary:7000,length:1,left:1,total:7000});assert.equal(mine.find(r=>r.amount===35000).detail.with,'0004');
});
test('the file keeps no words of MFL’s: only kinds, players, days and amounts',()=>{
 const text=readFileSync(join(APP,'src/data/adjustments_saved.js'),'utf8');assert.doesNotMatch(text,/Trade |trade with|Offset|Dropped|\| /i);
 const kinds=new Set(SAVED_ADJUSTMENTS.past.flatMap(([,rows])=>rows.map(r=>r[2])));assert.deepEqual([...kinds].sort(),['credit','cut','cuts','fine','round','trade']);
 assert.deepEqual(pastSeasons(SAVED_ADJUSTMENTS),[2025,2024,2023,2022,2021,2020,2019,2018,2017]);
});
test('MFL’s older lines, by what they say',()=>{
 for(const [text,kind,player] of [['Dropped Coleman, Corey BUF WR (Salary: $14,000, Years: 1, Type: Rookie)','cut','Corey Coleman'],['Rounding','round'],['2nd Missed Nomination Penalty','fine'],['Auction_Penalty_1','fine'],['2020 Off-Season Penalties','cuts'],['off_season_penalties','cuts'],['TradedSalary','trade'],['BL Offset - Dropped Hurns, Allen DAL WR (Salary: $4,000)','credit'],['Something else','other']])assert.deepEqual(pastEntry(text),{kind,player:player??null},text);
});
test('Verified takes the same team and the same amount, each record used once; a repeat or a line with no reason is Unresolved',()=>{
 const report=[{adjustment_type:'TRADED_SALARY',franchise_id:'0001',amount:5000},{adjustment_type:'DROP_PENALTY_CANDIDATE',franchise_id:'0001',amount:1000,player_name:'Coleman, Corey'}],row=(more)=>({team:'0001',amount:5000,kind:'trade',player:null,text:'Trade',...more});
 const of=(...rows)=>confirm(rows,report).map(r=>r.status).join('');
 assert.equal(of(row(),row({text:'Trade again'})),'VP');assert.equal(of(row({team:'0002'})),'P');assert.equal(of(row(),row()),'VU');assert.equal(of(row({kind:'other',text:'?'})),'U');
 const cut={kind:'cut',player:'Corey Coleman',text:'Dropped Coleman, Corey BUF WR'};assert.equal(of(row({...cut,amount:1000})),'V');assert.equal(of(row({...cut,amount:2800})),'P','the league worked out another amount');assert.equal(of(row({kind:'cuts',text:'2020 Penalties'})),'P');
});
test('a season with nothing on record is not a clean one',()=>{
 assert.equal(pastList(SAVED_ADJUSTMENTS,2016,'0008'),null);const y=pastList(SAVED_ADJUSTMENTS,2019,'0008');assert.equal(y.items.length,9);assert.equal(y.total,26000);assert.equal(y.count.U,1,'one cut was posted twice');
 for(const s of pastSeasons(SAVED_ADJUSTMENTS))for(const id of TEAMS){const p=pastList(SAVED_ADJUSTMENTS,s,id);assert.equal(p.count.V+p.count.P+p.count.U,p.items.length);}
});
const said=(rulings,picks=[])=>({franchiseId:'0001',season:2026,rulings,picks}),up=(week,offense,applied=false)=>({week,upheld:true,offense,applied});
test('the standing: nothing until the league’s record is read, then a count and only what the next one would bring',()=>{
 assert.equal(standing(null,'0001',2026),null);assert.equal(standing(said([]),'0002',2026),null);assert.equal(standing(said([]),'0001',2027),null);
 assert.deepEqual([standing(said([]),'0001',2026).count,standing(said([]),'0001',2026).next.level],[0,1]);
 const s=standing(said([up(3,1),{week:5,upheld:false,offense:null},up(9,2)]),'0001',2026);assert.deepEqual([s.count,s.next.level],[2,3],'an excused week isn’t counted');
 assert.deepEqual(standing(said([up(3,1),up(9,3)]),'0001',2026),{count:null,next:null},'numbers that don’t add up show no count');assert.equal(standing(said([up(3,null)]),'0001',2026).count,null);
 assert.equal(standing(said([1,2,3,4,5].map(n=>up(n,n))),'0001',2026).next.level,5);
});
test('the five levels, and one stage for each thing a ruling led to',()=>{
 assert.deepEqual(LADDER.map(l=>[l.level,l.charge,l.round]),[[1,0,null],[2,5000,4],[3,5000,2],[4,null,null],[5,null,null]]);
 const two=consequences(up(9,2),[{week:9,year:2028,round:4,state:'reserved'},{week:3,year:2027,round:2,state:'reserved'}],2026);assert.deepEqual(two.map(c=>[c.what,c.value,c.stage]),[['Cap charge','$5,000 on the 2027 cap','Assessed'],['Pick','2028 Round 4 pick','Reserved']]);
 assert.equal(consequences(up(9,2,true),[],2026)[0].stage,'Applied');assert.equal(consequences(up(9,2),[],2026)[1].stage,'Not verified');assert.deepEqual(consequences({week:2,upheld:false},[],2026),[]);
 assert.equal(consequences(up(3,1),[],2026)[0].stage,null,'a warning has nothing to assess');
 assert.deepEqual(openPicks(['reserved','obligation','needs_selection','traded_away','secured','released'].map(state=>({state}))).length,4);
});
test('a review request needs a ruling, a reason and the tick',()=>{
 assert.match(reviewProblem({}),/ruling/);assert.match(reviewProblem({ruling:'3',why:'  '}),/looked at/);assert.match(reviewProblem({ruling:'3',why:'x'}),/box/);assert.equal(reviewProblem({ruling:'3',why:'x',sure:true}),null);
});
