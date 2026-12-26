import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE_PINS as P} from './lib/pins_fixture.mjs';
import {seasonReplay} from '../src/data/sim_league.js';
import {reconcilePlayerScores,checkedPlayerScores} from '../scripts/lib/player_scores_snapshot.mjs';

function fixture(){
  const replay=seasonReplay(),ids=replay.rows.map(r=>r.id).sort();
  const matchups=replay.games.map(g=>({week:g.week,franchiseA:g.a,franchiseB:g.b,pointsA:g.x,pointsB:g.y,
    resultA:g.x>g.y?'W':g.x<g.y?'L':'T',resultB:g.y>g.x?'W':g.y<g.x?'L':'T'}));
  const players=Array.from({length:482},(_,i)=>({playerId:String(i+1)}));
  const weeklyResults=Array.from({length:14},(_,i)=>{
    const week=i+1,byTeam=new Map(ids.map(id=>[id,[]]));
    const scored=players.slice(0,385).filter((_,j)=>(i-j%14+14)%14<(j<125?10:9));
    scored.forEach((p,j)=>byTeam.get(ids[j%12]).push({id:p.playerId,score:j===13?'-1.0':'0.0',status:'nonstarter'}));
    for(let j=0;j<12;j++){
      const id=ids[j],own=byTeam.get(id),teamGame=matchups.find(g=>g.week===week&&(g.franchiseA===id||g.franchiseB===id));
      own[0].score=(teamGame.franchiseA===id?teamGame.pointsA:teamGame.pointsB).toFixed(1);own[0].status='starter';
      const n=i*12+j<30?29:30;
      while(own.length<n){
        const k=own.length;
        own.push({id:i===0&&j===0&&k===n-1?'386':String(10000+i*1000+j*50+k),status:'nonstarter'});
      }
    }
    return {week:String(week),matchup:matchups.filter(g=>g.week===week).map(g=>({regularSeason:'1',franchise:[
      {id:g.franchiseA,score:g.pointsA.toFixed(1),result:g.resultA,starters:byTeam.get(g.franchiseA).filter(p=>p.status==='starter').map(p=>p.id).join(','),nonstarters:byTeam.get(g.franchiseA).filter(p=>p.status==='nonstarter').map(p=>p.id).join(','),player:structuredClone(byTeam.get(g.franchiseA))},
      {id:g.franchiseB,score:g.pointsB.toFixed(1),result:g.resultB,starters:byTeam.get(g.franchiseB).filter(p=>p.status==='starter').map(p=>p.id).join(','),nonstarters:byTeam.get(g.franchiseB).filter(p=>p.status==='nonstarter').map(p=>p.id).join(','),player:structuredClone(byTeam.get(g.franchiseB))}
    ]}))};
  });
  return [{allWeeklyResults:{weeklyResults}},{throughWeek:14,matchups,rosters:{rows:players}}];
}
test('score projection: exact coverage, deduplicates multiple opponents, separates missing, zero and negative',()=>{
  const result=reconcilePlayerScores(...fixture(),P);
  assert.equal(result.rows.length,482);
  assert.equal(result.uniquePlayerWeeks,5010);
  assert.equal(result.teamWeeks,168);
  assert.equal(result.lineups.length,168);
  for(const lineup of result.lineups){
    assert.equal(Math.round(lineup.players.filter(p=>p.status==='starter').reduce((sum,p)=>sum+(p.points??0),0)*10),Math.round(lineup.points*10));
    assert.ok(lineup.players.every(p=>Object.keys(p).sort().join() === 'playerId,points,status'));
  }
  assert.equal(result.rows.filter(p=>p.scoredWeeks>0).length,385);
  assert.equal(result.rows.reduce((n,p)=>n+p.scoredWeeks,0),3590);
  const missing=result.rows.find(p=>p.playerId==='386');
  assert.equal(missing.points,null);assert.equal(missing.ppg,null);assert.equal(missing.scoredWeeks,0);
  const scored=result.rows.filter(p=>p.scoredWeeks);
  assert.ok(scored.some(p=>p.weeks.includes(0)));
  assert.ok(scored.some(p=>p.weeks.some(n=>n!==null&&n<0)));
  for(const p of scored){
    assert.equal(p.scoredWeeks,p.weeks.filter(n=>n!==null).length);
    assert.equal(p.points,Math.round(p.weeks.filter(n=>n!==null).reduce((a,b)=>a+b,0)*10)/10);
    assert.equal(p.ppg,p.points/p.scoredWeeks);
  }
  assert.deepEqual(Object.keys(result.rows[0]),['playerId','weeks','scoredWeeks','points','ppg']);
  assert.ok(Object.isFrozen(result.rows)&&Object.isFrozen(result.rows[0].weeks));
});
test('score snapshot refuses changed team totals, missing rows, repeated player conflict, score mutation and digest',()=>{
  const mutations=[
    r=>r.allWeeklyResults.weeklyResults[0].matchup[0].franchise[0].starters='99999',
    r=>r.allWeeklyResults.weeklyResults[0].matchup[0].franchise[0].score='9999.0',
    r=>r.allWeeklyResults.weeklyResults[0].matchup[0].franchise[0].player.pop(),
    r=>r.allWeeklyResults.weeklyResults[0].matchup[0].franchise[0].player[0].score='9999.0',
    r=>r.allWeeklyResults.weeklyResults[0].matchup[0].franchise[0].player[1].score='1.1',
    r=>r.allWeeklyResults.weeklyResults[0].matchup[0].franchise[0].player[1].score='not a number'
  ];
  for(const mutate of mutations){const [r,s]=fixture();mutate(r);assert.throws(()=>reconcilePlayerScores(r,s,P),/refused/);}
  assert.throws(()=>checkedPlayerScores(()=>Buffer.from('{}'),{}),/source digest mismatch/);
});
