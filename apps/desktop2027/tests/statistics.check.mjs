import test from 'node:test';
import assert from 'node:assert/strict';
import {samplePlayers,rankSamplePlayers} from '../src/data/sim_players.js';
import {statisticsPopulation,weeklyFinish,scoreWindow,researchRow,displayStatistics} from '../src/data/sim_statistics.js';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
test('Statistics and Players share exact scores, ranks and denominators for every sample franchise',()=>{
  for(const f of SIM_FRANCHISES){
    const source=statisticsPopulation(f.id);
    assert.deepEqual(source,rankSamplePlayers(samplePlayers(f.id)));
    const filtered=displayStatistics(source,{position:'QB',minimum:true});
    assert.ok(filtered.every(p=>p.pos==='QB'&&p.games>=7));
    assert.deepEqual(filtered,source.filter(p=>p.pos==='QB'&&p.games>=7));
  }
});
test('weekly finishes use competition rank and preserve true zero and missing scores',()=>{
  const pop=[{pos:'QB',weeks:[10]},{pos:'QB',weeks:[10]},{pos:'QB',weeks:[0]},{pos:'QB',weeks:[null]},{pos:'RB',weeks:[20]}];
  assert.deepEqual(pop.map(p=>weeklyFinish(pop,p,0)),[{rank:1,denom:3},{rank:1,denom:3},{rank:3,denom:3},{rank:null,denom:3},{rank:1,denom:1}]);
});
test('research windows and value never fabricate missing scores or salaries',()=>{
  assert.deepEqual(scoreWindow({weeks:[0,null,10]},0,3),{games:2,total:10,ppg:5});
  assert.deepEqual(scoreWindow({weeks:[null]},0,1),{games:0,total:null,ppg:null});
  const row=researchRow({weeks:Array(14).fill(null),points:null,salaries:[null,null],end:null});
  for(const k of ['prior','recent','move','low','high','value','escalation'])assert.equal(row[k],null);
  for(const p of statisticsPopulation('0008').map(researchRow)){
    if(p.ownership==='Free agent'){assert.equal(p.value,null);assert.equal(p.escalation,null);}
  }
});
// ---------- with league data ----------
import {statLine,bestWeeks,teamBests,sortLines,STATS_SECTIONS,MORE_SECTIONS} from '../src/screens/statistics.js';
const player=(id,weeks,over={})=>({id,name:'P'+id,pos:'RB',franchiseId:'0001',weeks,games:weeks.filter(v=>v!==null).length,points:weeks.reduce((a,v)=>v===null?a:a+v,0),ppg:null,pointsRank:null,ppgRank:null,
 lineups:weeks.map((v,i)=>v===null?null:{franchiseId:'0001',started:i%2===0}),finishes:weeks.map((points,i)=>({week:i+1,points,place:points===null?null:points>10?1:30,of:30,bye:false})),...over});
test('league statistics: a missing week is never a game, a real zero is, and a trend needs enough games both times',()=>{
 const zero=statLine(player('0',[0,20]));assert.deepEqual([zero.games,zero.low],[2,0]);
 const b=statLine(player('2',[5,5,null,null,null,null,9,9]));
 assert.equal(b.change,null);
 const none=statLine(player('3',[null,null]));
 assert.deepEqual([none.low,none.high,none.median,none.spread,none.top24],[null,null,null,null,0]);
});
test('league statistics: unknown values sort last both ways, and best weeks keep the team that had him',()=>{
 const lines=[statLine(player('1',[1,2])),statLine(player('2',[null,null],{points:null})),statLine(player('3',[9,30]))];
 assert.deepEqual(sortLines(lines,{key:'high',dir:'desc'}).map(r=>r.p.id),['3','1','2']);
 assert.deepEqual(sortLines(lines,{key:'high',dir:'asc'}).map(r=>r.p.id),['1','3','2']);
 const top=bestWeeks(lines.map(l=>l.p),2);assert.deepEqual(top.map(r=>[r.p.id,r.week,r.points]),[['3',2,30],['3',1,9]]);
 const [mine,other]=teamBests(lines.map(l=>l.p),['0001','0002']);
 assert.equal(mine.started.points,9);assert.equal(mine.benched.points,30);assert.equal(other.started,null);
 assert.deepEqual([...STATS_SECTIONS],['Player stats','Week by week','Consistency','Trends','Value','Records','How it works']);
 assert.deepEqual([...MORE_SECTIONS],['Points against','Schedule','Pace','Draft prices','Betting lines']);
});
