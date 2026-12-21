import test from 'node:test';
import assert from 'node:assert/strict';
import {createStandingsRefresh} from '../scripts/lib/standings_refresh.mjs';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
const NOW=Date.parse('2026-12-21T15:00:00Z'),MIN=60000;
const policy={season:2026,maxWeek:14,maxAgeMs:60*MIN,maxSkewMs:5*MIN};
const machine=()=>createStandingsRefresh(policy);
const pair=(t=NOW,week=14,n=0)=>['a','b'].map((k,i)=>({
 schema:'ups-standings-candidate-v1',season:2026,throughWeek:week,
 asOfUtc:new Date(t-i*MIN).toISOString(),sourceSha256:(n?String(n+i):k).repeat(64),
 rows:SIM_FRANCHISES.map((f,j)=>({franchiseId:f.id,wins:10,losses:27,ties:0,pointsFor:j*10,pointsAgainst:50}))
}));
test('freshness uses older source capture; never local attempt time, and expires at threshold',()=>{
 const m=machine();assert.equal(m.view(NOW).status,'unavailable');
 const p=pair();const a=m.ingest(...p,NOW);
 assert.equal(a.status,'fresh-candidate');assert.equal(a.ageMs,MIN);assert.equal(a.parityFields,60);
 assert.ok(Object.isFrozen(a.candidate.rows[0]));
 assert.equal(m.ingest(...p,NOW+10*MIN).ageMs,11*MIN);
 assert.equal(m.view(NOW+59*MIN).status,'stale');
});
test('an outage or parity discrepancy retains last accepted rows only as stale; later clean captures recover',()=>{
 const m=machine();const a=m.ingest(...pair(),NOW);
 assert.equal(m.unavailable(NOW+MIN).status,'stale');
 const p=pair(NOW+2*MIN,14,1);p[1].rows[0].pointsFor=999;
 const rejected=m.ingest(...p,NOW+2*MIN);
 assert.equal(rejected.lastAttempt.reason,'parity-mismatch');assert.equal(rejected.candidate,a.candidate);
 p[1].rows[0].pointsFor=0;assert.equal(m.ingest(...p,NOW+2*MIN).status,'fresh-candidate');
});
test('invalid or partial candidates, foreign fields, duplicate source digest and wrong scope never become available',()=>{
 for(const [mutate,reason] of [
  [p=>p[0].rows[0].pointsFor=null,'incomplete-candidate'],
  [p=>p[0].rows[0].ownerEmail='hidden','invalid-candidate'],
  [p=>p[1].sourceSha256=p[0].sourceSha256,'duplicate-source-digest'],
  [p=>p[1].season=2027,'scope-mismatch'],
  [p=>p.forEach(x=>x.throughWeek=15),'scope-mismatch'],
  [p=>p[1].asOfUtc=new Date(NOW+MIN).toISOString(),'future-source'],
  [p=>p[1].asOfUtc=new Date(NOW-6*MIN).toISOString(),'capture-skew'],
  [p=>p[1].asOfUtc=new Date(NOW-60*MIN).toISOString(),'expired-source']
 ]){
  const p=pair();mutate(p);const r=machine().ingest(...p,NOW);
  assert.equal(r.status,'unavailable');assert.equal(r.lastAttempt.reason,reason);assert.equal(r.candidate,null);
 }
});
test('late corrections require both captures to advance; timestamps cannot be relabelled or roll backward',()=>{
 const m=machine();m.ingest(...pair(),NOW);
 let p=pair(NOW-2*MIN,14,1);
 assert.equal(m.ingest(...p,NOW).lastAttempt.reason,'regressing-source');
 p=pair(NOW,14,1);p.forEach(x=>x.rows[0].pointsFor=1);
 assert.equal(m.ingest(...p,NOW).lastAttempt.reason,'same-capture-conflict');
 p=pair(NOW+MIN);assert.equal(m.ingest(...p,NOW+MIN).lastAttempt.reason,'relabelled-source');
 p=pair(NOW+2*MIN,14,3);p.forEach(x=>x.rows[0].pointsFor=1);
 assert.equal(m.ingest(...p,NOW+2*MIN).candidate.rows[0].pointsFor,1);
 assert.equal(m.ingest(...pair(NOW+3*MIN,13,5),NOW+3*MIN).lastAttempt.reason,'regressing-source');
 assert.throws(()=>m.view(NOW),/regressing clock/);
});
test('policy requires explicit cadence limits and allows no unsupported season/week range',()=>{
 for(const p of [{...policy,maxWeek:99},{...policy,maxAgeMs:0},{...policy,maxSkewMs:policy.maxAgeMs+1},{...policy,maxWeek:null}])assert.throws(()=>createStandingsRefresh(p));
});
