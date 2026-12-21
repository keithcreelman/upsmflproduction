import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonReplay} from '../src/data/sim_league.js';
import {reconcileSnapshot} from '../scripts/lib/standings_reconcile.mjs';
import {POLICY,CRON,validateProjection,atomicStore,boundedCapture,accessAuthorizer,createGateway,durableService} from '../hosted-t2/adapter.mjs';
import {EXPORTS} from '../scripts/lib/standings_observation.mjs';
import {OBSERVATION_ROUTE} from '../scripts/lib/observed_league_service.mjs';
const T=Date.parse('2026-12-21T19:00:00Z'),issuer='https://test-fixture.cloudflareaccess.com',audience='a'.repeat(64);
function fixtures(){
 const {rows,games}=seasonReplay();
 const weeks=Array.from({length:14},(_,i)=>({week:String(i+1),matchup:games.filter(g=>g.week===i+1).map(g=>({regularSeason:'1',franchise:[{id:g.a,score:g.x.toFixed(1),result:g.x>g.y?'W':g.x<g.y?'L':'T'},{id:g.b,score:g.y.toFixed(1),result:g.y>g.x?'W':g.y<g.x?'L':'T'}]}))}));
 const raw={schedule:{schedule:{weeklySchedule:structuredClone(weeks)}},weeklyResults:{allWeeklyResults:{weeklyResults:weeks}},leagueStandings:{leagueStandings:{franchise:rows.map(r=>({id:r.id,h2hw:String(r.w),h2hl:String(r.l),h2ht:String(r.t),pf:r.pf.toFixed(1)}))}}};
 const b=reconcileSnapshot(raw);
 const baseline={season:b.season,throughWeek:b.throughWeek,rows:b.rows,matchups:b.matchups};
 const projection={...baseline,observedFromUtc:new Date(T).toISOString(),observedAtUtc:new Date(T).toISOString(),sourceUpdatedUtc:null};
 return {raw,baseline,projection};
}
function storage(){
 let value,tail=Promise.resolve();
 return {async get(){return structuredClone(value);},async transaction(fn){const p=tail.then(()=>fn({get:async()=>structuredClone(value),put:async(_,v)=>{value=structuredClone(v);}}));tail=p.catch(()=>{});return p;},corrupt(v){value=v;}};
}
test('persisted observation must reconcile and reject altered timestamps, counts and unexpected fields',()=>{
 const {projection}=fixtures();assert.equal(validateProjection(projection),projection);
 for(const change of [p=>p.observedAtUtc='invalid',p=>p.rows[0].wins++,p=>p.matchups[0].pointsA++,p=>p.rows[0].extra='fixture',p=>p.sourceUpdatedUtc=p.observedAtUtc]){
  const p=structuredClone(projection);change(p);assert.throws(()=>validateProjection(p));
 }
});
test('transactional CAS serializes competing reservations and rejects corrupt records',async()=>{
 const s=storage(),a=atomicStore(s),b=atomicStore(s);
 const record={revision:1,phase:'refreshing',attemptAt:T,leaseUntil:T+POLICY.leaseMs,lastGood:null,failure:null};
 assert.deepEqual(await Promise.all([a.compareAndSwap(0,record),b.compareAndSwap(0,record)]),[true,false]);
 s.corrupt({...record,leaseUntil:null});await assert.rejects(()=>a.read());
 s.corrupt({...record,failure:'unexpected payload'});await assert.rejects(()=>a.read());
});
test('bounded transport follows only pinned shard redirects; six GETs and aborts after failure',async()=>{
 const {raw}=fixtures(),calls=[];
 const fetcher=async(url,init)=>{calls.push({url,init});const u=new URL(url);if(u.hostname.startsWith('api.'))return new Response(null,{status:302,headers:{location:url.replace('api.myfantasyleague.com','www48.myfantasyleague.com')}});return new Response(JSON.stringify(raw[u.searchParams.get('TYPE')]));};
 const records=await boundedCapture(fetcher,{clock:()=>T});assert.equal(records.length,3);assert.equal(calls.length,6);
 assert.ok(calls.every(c=>c.init.method==='GET'&&c.init.redirect==='manual'&&c.init.credentials==='omit'));
 assert.ok(calls.slice(3).every(c=>c.init.headers.Referer==='https://www48.myfantasyleague.com/'));
 let n=0;await assert.rejects(()=>boundedCapture(async()=>{n++;return new Response(null,{status:503});},{clock:()=>T}));assert.equal(n,3);
});
test('bounded transport aborts pending fetches on deadline and cannot initiate redirects afterward',async()=>{
 let calls=0,aborted=0;
 await assert.rejects(()=>boundedCapture((url,init)=>{calls++;return new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>{aborted++;reject(Error('aborted'));},{once:true}));},{timeoutMs:10}));
 assert.equal(calls,EXPORTS.length);assert.equal(aborted,calls);
});
const request=(jwt,method='GET',route=OBSERVATION_ROUTE)=>new Request('https://fixture.invalid'+route,{method,headers:jwt?{'cf-access-jwt-assertion':jwt}:{}});
test('Access verifier pins issuer, audience, algorithm and required claims; rejects invalid or absent claims',async()=>{
 const valid={iss:issuer,aud:[audience],sub:'fixture',exp:T/1000+60};
 let payload=valid,options,calls=0;
 const auth=accessAuthorizer({issuer,audience,clock:()=>T,verifySigned:async(_,o)=>{calls++;options=o;return payload;}});
 assert.equal(await auth(request()),false);assert.equal(calls,0);
 assert.equal(await auth(request('synthetic')),true);assert.deepEqual(options.algorithms,['RS256']);assert.equal(options.issuer,issuer);assert.equal(options.audience,audience);
 for(const bad of [{...valid,iss:'wrong'},{...valid,aud:['wrong']},{...valid,exp:T/1000},{...valid,nbf:T/1000+1},{...valid,sub:''}]){payload=bad;assert.equal(await auth(request('synthetic')),false);}
 assert.throws(()=>accessAuthorizer({issuer:issuer+'/other',audience,verifySigned:async()=>valid}));
});
test('gateway denies before storage lookup; only enabled hourly scheduler reaches refresh',async()=>{
 let reads=0,refreshes=0,lookups=0;
 const opts={authorize:async r=>r.headers.get('cf-access-jwt-assertion')==='fixture',lookup:()=>{lookups++;return {readObservation:async()=>{reads++;return {status:200,body:{status:'observed'}};},scheduledRefresh:async()=>{refreshes++;return {result:'accepted'};}};},clock:()=>T};
 const g=createGateway({...opts,enabled:false});
 assert.equal((await g.fetch(request())).status,403);
 for(const r of [request('fixture','POST'),request('fixture','GET','/refresh'),request('fixture','GET',OBSERVATION_ROUTE+'?refresh=1')])assert.notEqual((await g.fetch(r)).status,200);
 assert.equal(lookups,0);assert.equal((await g.fetch(request('fixture'))).status,200);assert.equal(reads,1);
 await g.scheduled({cron:CRON,scheduledTime:T});assert.equal(refreshes,0);
 const active=createGateway({...opts,enabled:true});
 for(const event of [{cron:'* * * * *',scheduledTime:T},{cron:CRON,scheduledTime:T-1},{cron:CRON,scheduledTime:T-3600000}])await active.scheduled(event);
 assert.equal(refreshes,0);await active.scheduled({cron:CRON,scheduledTime:T});assert.equal(refreshes,1);
});
test('durable service commits only normalized data, and skips repeat schedule within one hour',async()=>{
 const {raw}=fixtures(),s=storage();let calls=0;
 const service=durableService({storage:s,clock:()=>T,capture:async()=>{calls++;return Object.entries(raw).map(([name,o])=>({name,status:200,bytes:Buffer.from(JSON.stringify(o)),started:T,ended:T}));}});
 assert.equal((await service.readObservation()).status,503);
 assert.equal((await service.scheduledRefresh()).result,'accepted');assert.equal((await service.scheduledRefresh()).result,'rate-limited');assert.equal(calls,1);
 const r=await service.readObservation();assert.equal(r.status,200);assert.equal(r.body.observation.matchups.length,222);assert.equal(r.body.sourceFreshness,'unknown');
});
