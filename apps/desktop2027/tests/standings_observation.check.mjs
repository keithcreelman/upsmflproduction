import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonReplay} from '../src/data/sim_league.js';
import {reconcileSnapshot} from '../scripts/lib/standings_snapshot.mjs';
import {EXPORTS,inspectObservation,reconcileObservation} from '../scripts/lib/standings_observation.mjs';
const T=Date.parse('2026-12-21T16:00:00Z');
function fixture(){
 const {rows,games}=seasonReplay();
 const weeks=Array.from({length:14},(_,i)=>({week:String(i+1),matchup:games.filter(g=>g.week===i+1).map(g=>({regularSeason:'1',franchise:[{id:g.a,score:g.x.toFixed(1),result:g.x>g.y?'W':g.x<g.y?'L':'T'},{id:g.b,score:g.y.toFixed(1),result:g.y>g.x?'W':g.y<g.x?'L':'T'}]}))}));
 const raw={schedule:{schedule:{weeklySchedule:structuredClone(weeks)}},weeklyResults:{allWeeklyResults:{weeklyResults:weeks}},leagueStandings:{leagueStandings:{franchise:rows.map(r=>({id:r.id,h2hw:String(r.w),h2hl:String(r.l),h2ht:String(r.t),pf:r.pf.toFixed(1)}))}}};
 return {raw,baseline:reconcileSnapshot(raw),records:Object.entries(raw).map(([name,v],i)=>({name,status:200,bytes:Buffer.from(JSON.stringify(v)),started:T+i,ended:T+100+i}))};
}
test('exact three public read endpoints; no configurable types, season, league or authentication parameters',()=>{
 assert.equal(EXPORTS.length,3);
 for(const {name,url} of EXPORTS){
  const u=new URL(url);assert.equal(u.origin,'https://api.myfantasyleague.com');assert.equal(u.pathname,'/2026/export');
  assert.equal(u.searchParams.get('L'),'74598');assert.equal(u.searchParams.get('TYPE'),name);
  assert.deepEqual([...u.searchParams.keys()],name==='weeklyResults'?['TYPE','L','JSON','W']:['TYPE','L','JSON']);
  if(name==='weeklyResults')assert.equal(u.searchParams.get('W'),'YTD');
 }
});
test('observation records timing and hashes, zero differences against synthetic baseline, but no source update time or rows',()=>{
 const f=fixture(),r=inspectObservation(f.records,f.baseline);
 assert.equal(r.matchups,222);assert.equal(r.standingsFieldComparisons,60);assert.equal(r.summaryChecks,48);
 assert.equal(r.observationWindowMs,102);assert.equal(r.sourceUpdatedUtc,null);assert.equal(r.sourceFreshness,'unknown');
 assert.deepEqual(r.differences,{changedFields:0,changedFranchises:0,changedMatchups:0,comparedFields:60});
 assert.equal(r.rows,undefined);assert.equal(r.exports[0].bytes,f.records[0].bytes.length);
});
test('incomplete, redirect, malformed, conflicting, oversized, or excessively skewed captures fail closed',()=>{
 for(const mutate of [
  f=>f.records.pop(),f=>f.records[0].status=302,f=>f.records[0].bytes=Buffer.from('invalid'),f=>f.records[0].bytes=Buffer.from('{"error":"fixture"}'),
  f=>f.records[0].bytes=Buffer.alloc(8*1024*1024+1),f=>f.records[0].ended=T-1,
  f=>{f.records[2].started=T+31_000;f.records[2].ended=T+31_001;},
  f=>f.records[2].bytes=Buffer.from('{"leagueStandings":{"franchise":[]}}')
 ]){const f=fixture();mutate(f);assert.throws(()=>inspectObservation(f.records,f.baseline));}
});
test('baseline comparison reports differences without publishing values or identities',()=>{
 const f=fixture(),baseline=structuredClone(f.baseline);
 baseline.rows[0].pointsFor+=1;baseline.matchups[0].pointsA+=1;
 const r=inspectObservation(f.records,baseline);
 assert.deepEqual(r.differences,{changedFields:1,changedFranchises:1,changedMatchups:1,comparedFields:60});
 assert.equal(r.differences.rows,undefined);
});

test('observed projection contains only reconciled league rows; baseline remains unchanged and receipt stays aggregate-only',()=>{
 const f=fixture(),before=JSON.stringify(f.baseline),r=reconcileObservation(f.records,f.baseline);
 assert.equal(JSON.stringify(f.baseline),before);
 assert.equal(r.projection.rows.length,12);assert.equal(r.projection.matchups.length,222);
 assert.equal(r.projection.sourceUpdatedUtc,null);assert.equal(r.projection.snapshotDate,undefined);
 assert.equal(r.projection.observedAtUtc,r.receipt.observationEndedUtc);
 assert.equal(r.projection.rosters,undefined);assert.equal(r.receipt.rows,undefined);
 assert.ok(Object.isFrozen(r.projection));
});
