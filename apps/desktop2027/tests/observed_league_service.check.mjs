import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonReplay} from '../src/data/sim_league.js';
import {reconcileSnapshot} from '../scripts/lib/standings_snapshot.mjs';
import {createObservedLeagueService,OBSERVATION_ROUTE} from '../scripts/lib/observed_league_service.mjs';
const START=Date.parse('2026-12-21T19:00:00Z'),MIN=60000;
const policy={minIntervalMs:15*MIN,maxAgeMs:30*MIN,leaseMs:MIN};
function data(){
 const {rows,games}=seasonReplay();
 const weeks=Array.from({length:14},(_,i)=>({week:String(i+1),matchup:games.filter(g=>g.week===i+1).map(g=>({regularSeason:'1',franchise:[{id:g.a,score:g.x.toFixed(1),result:g.x>g.y?'W':g.x<g.y?'L':'T'},{id:g.b,score:g.y.toFixed(1),result:g.y>g.x?'W':g.y<g.x?'L':'T'}]}))}));
 return {schedule:{schedule:{weeklySchedule:structuredClone(weeks)}},weeklyResults:{allWeeklyResults:{weeklyResults:weeks}},leagueStandings:{leagueStandings:{franchise:rows.map(r=>({id:r.id,h2hw:String(r.w),h2hl:String(r.l),h2ht:String(r.t),pf:r.pf.toFixed(1)}))}}};
}
function harness(override={}){
 let time=START,record=null,captures=0,reads=0,fail=false,gate=null,storageFailure=null,recordTime=null;
 const raw=data();
 const store={async read(){reads++;if(storageFailure==='read')throw Error('fixture read');return record;},async compareAndSwap(expected,next){if(storageFailure===next.phase)throw Error('fixture write');if((record?.revision??0)!==expected)return false;record=next;return true;}};
 const capture=async()=>{captures++;const started=time;if(gate)await gate;if(fail)throw Error('synthetic source failure');return Object.entries(raw).map(([name,v])=>({name,status:200,bytes:Buffer.from(JSON.stringify(v)),started:recordTime??started,ended:recordTime??time}));};
 const opts={store,capture,baseline:reconcileSnapshot(raw),authorize:async req=>req.headers.get('x-fixture-auth')==='allowed',clock:()=>time,policy,...override};
 return {service:createObservedLeagueService(opts),second:()=>createObservedLeagueService(opts),time:n=>{time=n;},fail:()=>{fail=true;},recover:()=>{fail=false;},gate:p=>{gate=p;},counts:()=>({captures,reads}),record:()=>record,storageFailure:v=>{storageFailure=v;},recordTime:v=>{recordTime=v;}};
}
const req=(allowed=true,method='GET',route=OBSERVATION_ROUTE)=>new Request('https://preview.invalid'+route,{method,headers:allowed?{'x-fixture-auth':'allowed'}:{}});
test('authorization precedes store read; ordinary GETs, failed auth and rejected paths never capture',async()=>{
 const x=harness();
 assert.equal((await x.service.handle(req(false))).status,403);
 assert.equal((await x.service.handle(req(true,'POST'))).status,405);
 assert.equal((await x.service.handle(req(true,'GET','/wrong'))).status,404);
 assert.equal((await x.service.handle(req(true,'GET',OBSERVATION_ROUTE+'?force=1'))).status,404);
 assert.deepEqual(x.counts(),{captures:0,reads:0});
 const res=await x.service.handle(req());assert.equal(res.status,503);assert.equal(res.headers.get('cache-control'),'no-store');assert.equal((await res.json()).observation,null);
 assert.equal(x.counts().captures,0);
});
test('scheduler publishes a complete observation once; reads never poll and repeated raw bytes can be observed again honestly',async()=>{
 const x=harness();assert.equal((await x.service.refresh()).result,'accepted');
 for(let i=0;i<10;i++){const res=await x.service.handle(req()),body=await res.json();assert.equal(res.status,200);assert.equal(body.status,'observed');assert.equal(body.sourceUpdatedUtc,null);assert.equal(body.observation.rows.length,12);assert.equal(body.observation.matchups.length,222);}
 assert.equal((await x.service.refresh()).result,'rate-limited');assert.equal(x.counts().captures,1);
 x.time(START+15*MIN);assert.equal((await x.service.refresh()).result,'accepted');
 assert.equal(x.counts().captures,2);assert.equal((await (await x.service.handle(req())).json()).sourceFreshness,'unknown');
});
test('outage and age label stale; last complete version survives; recovery is atomic',async()=>{
 const x=harness();await x.service.refresh();const original=x.record().lastGood;
 x.time(START+15*MIN);x.fail();assert.equal((await x.service.refresh()).result,'failed');
 let r=await (await x.service.handle(req())).json();assert.equal(r.status,'stale');assert.deepEqual(r.observation,original);
 x.time(START+30*MIN);x.recover();assert.equal((await x.service.refresh()).result,'accepted');
 r=await (await x.service.handle(req())).json();assert.equal(r.status,'observed');
 x.time(START+60*MIN);assert.equal((await (await x.service.handle(req())).json()).status,'stale');
});
test('atomic reservation prevents overlap across two service instances sharing storage',async()=>{
 const x=harness();let release;const gate=new Promise(r=>{release=r;});x.gate(gate);
 const one=x.service.refresh(),two=x.second().refresh();
 await new Promise(r=>setImmediate(r));assert.equal(x.counts().captures,1);
 release();const results=await Promise.all([one,two]);assert.equal(results.filter(r=>r.result==='accepted').length,1);
 assert.equal(x.counts().captures,1);
});

test('an expired refresh lease makes retained data stale and a late capture cannot publish',async()=>{
 const x=harness();await x.service.refresh();const original=x.record().lastGood;
 x.time(START+15*MIN);let release;x.gate(new Promise(r=>{release=r;}));
 const pending=x.service.refresh();await new Promise(r=>setImmediate(r));
 x.time(START+16*MIN+1);
 let body=await (await x.service.handle(req())).json();assert.equal(body.status,'stale');assert.equal(body.refreshing,false);
 release();assert.equal((await pending).result,'failed');
 assert.deepEqual(x.record().lastGood,original);
});

test('storage failure before reservation causes no capture; failed publication retains previous data and recovers next interval',async()=>{
 const x=harness();x.storageFailure('refreshing');assert.deepEqual(await x.service.refresh(),{result:'failed',failure:'storage'});assert.equal(x.counts().captures,0);
 x.storageFailure(null);assert.equal((await x.service.refresh()).result,'accepted');const old=x.record().lastGood;
 x.time(START+15*MIN);x.storageFailure('accepted');assert.deepEqual(await x.service.refresh(),{result:'failed',failure:'storage'});assert.deepEqual(x.record().lastGood,old);
 x.time(START+16*MIN+1);let r=await (await x.service.handle(req())).json();assert.equal(r.status,'stale');assert.equal(r.failure,'lease-expired');
 x.time(START+30*MIN);x.storageFailure(null);assert.equal((await x.service.refresh()).result,'accepted');
 x.storageFailure('read');assert.deepEqual(await x.service.refresh(),{result:'failed',failure:'storage'});const res=await x.service.handle(req());assert.equal(res.status,503);assert.equal((await res.json()).failure,'storage');
});
test('non-advancing observation fails with fixed category and never replaces accepted data',async()=>{
 const x=harness();await x.service.refresh();const old=x.record().lastGood;
 x.time(START+15*MIN);x.recordTime(START);const r=await x.service.refresh();assert.equal(r.failure,'non-advancing');assert.deepEqual(x.record().lastGood,old);
 assert.equal((await (await x.service.handle(req())).json()).failure,'non-advancing');
});
test('throwing authorizer denies before reading; source errors emit only a fixed category',async()=>{
 const x=harness({authorize:async()=>{throw Error('fixture confidential detail');}});assert.equal((await x.service.handle(req())).status,403);assert.equal(x.counts().reads,0);
 const y=harness();y.fail();const result=await y.service.refresh();assert.equal(result.failure,'source-capture');assert.equal(JSON.stringify(y.record()).includes('synthetic source failure'),false);
});
test('reconciliation exceptions emit fixed category without storing error payload',async()=>{
 const x=harness({project:()=>{throw Error('fixture sensitive detail');}});const result=await x.service.refresh();assert.equal(result.failure,'reconcile-mismatch');assert.equal(x.record().failure,'reconcile-mismatch');assert.equal(JSON.stringify(x.record()).includes('fixture sensitive detail'),false);
});
