import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonReplay} from '../src/data/sim_league.js';
import {inspectStandingsBundle,bundlePaths} from '../scripts/lib/standings_bundle.mjs';
const date='2026-12-21',commit='a'.repeat(40);
function inputs(){
 const {rows,games}=seasonReplay();
 const weeks=Array.from({length:14},(_,i)=>({week:String(i+1),matchup:games.filter(g=>g.week===i+1).map(g=>({regularSeason:'1',franchise:[{id:g.a,score:g.x.toFixed(1),result:g.x>g.y?'W':g.x<g.y?'L':'T'},{id:g.b,score:g.y.toFixed(1),result:g.y>g.x?'W':g.y<g.x?'L':'T'}]}))}));
 return {_snapshot_meta:{snapshot_date_utc:date,league_id:'74598',season_year:'2026',ingest_run_id:'123',ingest_sha:'b'.repeat(40)},schedule:{schedule:{weeklySchedule:structuredClone(weeks)}},weeklyResults:{allWeeklyResults:{weeklyResults:weeks}},leagueStandings:{leagueStandings:{franchise:rows.map(r=>({id:r.id,h2hw:String(r.w),h2hl:String(r.l),h2ht:String(r.t),pf:r.pf.toFixed(1)}))}}};
}
const inspect=raw=>inspectStandingsBundle({date,commit,files:Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,Buffer.from(JSON.stringify(v))]))});
test('daily publisher receipt reconciles all standings, retains hashes and run provenance but cannot claim freshness',()=>{
 const r=inspect(inputs());
 assert.equal(r.parityFields,60);assert.equal(r.summaryChecks,48);assert.equal(r.matchupCount,222);
 assert.equal(r.date,date);assert.equal(r.commit,commit);assert.equal(r.sourceCaptureUtc,null);assert.equal(r.freshness,'unknown');
 assert.equal(Object.keys(r.hashes).length,4);assert.equal(r.rows,undefined);assert.ok(Object.isFrozen(r));
});
test('scope, provenance, malformed date, missing or mixed result inputs fail closed',()=>{
 for(const mutate of [
  x=>x._snapshot_meta.league_id='wrong',
  x=>x._snapshot_meta.season_year='2025',
  x=>x._snapshot_meta.snapshot_date_utc='2026-12-20',
  x=>delete x._snapshot_meta.ingest_sha,
  x=>x._snapshot_meta.extra='unexpected',
  x=>delete x.schedule,
  x=>x.leagueStandings.leagueStandings.franchise[0].pf='0',
  x=>x.weeklyResults.allWeeklyResults.weeklyResults.pop()
 ]){const x=inputs();mutate(x);assert.throws(()=>inspect(x));}
 for(const d of ['../main','2026-02-30','2027-01-01','2026-12-21/'])assert.throws(()=>bundlePaths(d));
});
