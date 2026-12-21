import test from 'node:test';
import assert from 'node:assert/strict';
import {validateStandingsCandidate,compareStandingsCandidates} from '../scripts/lib/standings_candidate.mjs';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
import {currentBuildTiers} from '../src/core/tier.js';
const fixture=()=>({schema:'ups-standings-candidate-v1',season:2026,throughWeek:3,asOfUtc:'2026-09-28T12:00:00Z',sourceSha256:'a'.repeat(64),rows:SIM_FRANCHISES.map((f,i)=>({franchiseId:f.id,wins:i%3,losses:3-i%3,ties:0,pointsFor:i*10.25,pointsAgainst:i===0?null:50}))});
test('offline standings candidate: twelve IDs only; null and zero remain different; result is immutable and has no verified tier',()=>{
 const r=validateStandingsCandidate(fixture());
 assert.equal(r.rows.length,12);assert.equal(r.rows[0].pointsFor,0);assert.equal(r.rows[0].pointsAgainst,null);
 assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.rows)&&Object.isFrozen(r.rows[0]));
 assert.deepEqual(currentBuildTiers(),['simulated']);assert.equal(r.tier,undefined);
});
test('offline standings candidate: rejects unexpected or missing fields, duplicate or unknown IDs, private owner/finance fields',()=>{
 for(const mutate of [
  x=>x.ownerName='not allowed',x=>x.rows[0].ownerEmail='not allowed',x=>x.rows[0].salary=1,
  x=>delete x.rows[0].pointsFor,x=>x.rows.pop(),x=>x.rows[0].franchiseId=x.rows[1].franchiseId,x=>x.rows[0].franchiseId='9999'
 ]){const x=fixture();mutate(x);assert.throws(()=>validateStandingsCandidate(x));}
});
test('offline standings candidate: refuses malformed scope, timestamps, digests and records; does not coerce strings',()=>{
 for(const mutate of [
  x=>x.throughWeek=-1,x=>x.season='2026',x=>x.asOfUtc='2026-02-30T12:00:00Z',x=>x.asOfUtc='2026-09-28',
  x=>x.sourceSha256='bad',x=>x.rows[0].wins=-1,x=>x.rows[0].wins=null,x=>x.rows[0].pointsFor='0',x=>x.rows[0].pointsFor=NaN
 ]){const x=fixture();mutate(x);assert.throws(()=>validateStandingsCandidate(x));}
});
test('offline standings candidate: parity aligns IDs, reports every mismatch including null vs zero, rejects different season/week',()=>{
 const a=fixture(),b=fixture();b.rows.reverse();
 assert.deepEqual(compareStandingsCandidates(a,b),{matched:true,comparedFields:60,differences:[]});
 b.rows.find(r=>r.franchiseId==='0001').pointsAgainst=0;
 b.rows.find(r=>r.franchiseId==='0002').wins=2;
 const r=compareStandingsCandidates(a,b);assert.equal(r.matched,false);assert.equal(r.differences.length,2);
 assert.equal(r.differences[0].candidate,null);assert.equal(r.differences[0].reference,0);
 b.throughWeek=4;assert.throws(()=>compareStandingsCandidates(a,b));
});
