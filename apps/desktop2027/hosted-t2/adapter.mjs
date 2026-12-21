// Isolated hosted candidate. No provider calls until invoked by the explicitly enabled scheduled handler.
import {Buffer} from 'node:buffer';
import {EXPORTS,MAX_RESPONSE_BYTES,reconcileObservedProjection} from '../scripts/lib/standings_observation.mjs';
import {observeExport} from '../scripts/lib/standings_redirect.mjs';
import {reconcileSnapshot,SOURCE} from '../scripts/lib/standings_reconcile.mjs';
import {createObservedLeagueService,OBSERVATION_ROUTE,REFRESH_FAILURES,ObservationDeadlineError} from '../scripts/lib/observed_league_service.mjs';
export const POLICY=Object.freeze({minIntervalMs:3_600_000,maxAgeMs:7_200_000,leaseMs:60_000});
export const CRON='0 * * * *';
const requireThat=(v)=>{if(!v)throw Error('invalid observation state or configuration');};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.split(' ').length&&keys.split(' ').every(k=>Object.hasOwn(o,k));
const ms=v=>Number.isSafeInteger(v)&&v>=0&&v<=8.64e15;
const timestamp=v=>typeof v==='string'&&ms(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
const rowKeys='franchiseId wins losses ties pointsFor pointsAgainst';
const gameKeys='week franchiseA franchiseB pointsA pointsB resultA resultB';
// Reconstruct using only the exact public projection fields. Reconcile again so damaged
// storage cannot become a trusted observation, or leak unexpected fields to a reader.
export function validateProjection(p){
 requireThat(exact(p,'season throughWeek rows matchups observedFromUtc observedAtUtc sourceUpdatedUtc')&&p.season===SOURCE.season&&p.throughWeek===SOURCE.throughWeek&&p.sourceUpdatedUtc===null&&timestamp(p.observedFromUtc)&&timestamp(p.observedAtUtc)&&Date.parse(p.observedAtUtc)>=Date.parse(p.observedFromUtc)&&Date.parse(p.observedAtUtc)-Date.parse(p.observedFromUtc)<=30_000);
 requireThat(Array.isArray(p.rows)&&p.rows.length===12&&p.rows.every(r=>exact(r,rowKeys))&&Array.isArray(p.matchups)&&p.matchups.length===222&&p.matchups.every(m=>exact(m,gameKeys)));
 const score=v=>{requireThat(typeof v==='number'&&Number.isFinite(v)&&v>=0&&Math.abs(Math.round(v*10)-v*10)<1e-6);return v.toFixed(1);};
 const weeks=Array.from({length:14},(_,i)=>({week:String(i+1),matchup:[]}));
 for(const m of p.matchups){requireThat(Number.isInteger(m.week)&&m.week>=1&&m.week<=14);weeks[m.week-1].matchup.push({regularSeason:'1',franchise:[{id:m.franchiseA,score:score(m.pointsA),result:m.resultA},{id:m.franchiseB,score:score(m.pointsB),result:m.resultB}]});}
 const normalized=reconcileSnapshot({schedule:{schedule:{weeklySchedule:weeks}},weeklyResults:{allWeeklyResults:{weeklyResults:weeks}},leagueStandings:{leagueStandings:{franchise:p.rows.map(r=>({id:r.franchiseId,h2hw:String(r.wins),h2hl:String(r.losses),h2ht:String(r.ties),pf:score(r.pointsFor)}))}}});
 // Property ordering is deterministic for the canonical projection.
 for(const [a,b,keys] of [[p.rows,normalized.rows,rowKeys],[p.matchups,normalized.matchups,gameKeys]])requireThat(a.every((v,i)=>keys.split(' ').every(k=>v[k]===b[i][k])));
 return p;
}
export function validateRecord(r){
 if(r===undefined||r===null)return null;
 requireThat(exact(r,'revision phase attemptAt leaseUntil lastGood failure')&&Number.isSafeInteger(r.revision)&&r.revision>0&&['refreshing','accepted','failed'].includes(r.phase)&&ms(r.attemptAt)&&ms(r.leaseUntil)&&r.leaseUntil-r.attemptAt===POLICY.leaseMs);
 requireThat(r.phase==='failed'?REFRESH_FAILURES.includes(r.failure):r.failure===null);
 if(r.lastGood!==null){validateProjection(r.lastGood);requireThat(Date.parse(r.lastGood.observedAtUtc)<=r.leaseUntil);}
 requireThat(r.phase!=='accepted'||(r.lastGood!==null&&Date.parse(r.lastGood.observedFromUtc)>=r.attemptAt));
 return r;
}
export function atomicStore(storage){
 const key='observation-v1';
 return {async read(){return validateRecord(await storage.get(key));},
 async compareAndSwap(expected,next){validateRecord(next);return storage.transaction(async tx=>{
  const prior=validateRecord(await tx.get(key));if((prior?.revision??0)!==expected||next.revision!==expected+1)return false;
  await tx.put(key,next);return true;
 });}};
}
// A single shared deadline for all hops and bodies. No retries, cookies, credentials or automatic redirects.
export async function boundedCapture(fetcher,{clock=Date.now,timeoutMs=25_000}={}){
 requireThat(typeof fetcher==='function'&&Number.isInteger(timeoutMs)&&timeoutMs>0&&timeoutMs<=25_000);
 const controller=new AbortController(),deadline=clock()+timeoutMs;
 let timedOut=false;
 const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
 const alive=()=>{if(controller.signal.aborted||clock()>=deadline)throw new ObservationDeadlineError();};
 async function get(url,referer){
  alive();
  const headers={Accept:'application/json'};if(referer)headers.Referer=referer;
  const res=await fetcher(url,{method:'GET',redirect:'manual',credentials:'omit',headers,signal:controller.signal});
  alive();
  if(res.status!==200){if(res.body)await res.body.cancel();alive();return {status:res.status,location:res.headers.get('location')};}
  const reader=res.body?.getReader();requireThat(reader);
  const chunks=[];let size=0;
  try{for(;;){alive();const {done,value}=await reader.read();alive();if(done)break;size+=value.byteLength;requireThat(size<=MAX_RESPONSE_BYTES);chunks.push(value);}}
  catch(e){controller.abort();try{await reader.cancel();}catch{}throw e;}
  finally{reader.releaseLock();}
  return {status:200,bytes:Buffer.concat(chunks,size)};
 }
 try{
  const jobs=EXPORTS.map(e=>observeExport(e,get,clock).catch(err=>{controller.abort();throw err;}));
  const all=await Promise.allSettled(jobs);
  if(timedOut||clock()>=deadline)throw new ObservationDeadlineError();
  requireThat(all.every(r=>r.status==='fulfilled'));alive();return all.map(r=>r.value);
 }finally{clearTimeout(timer);controller.abort();}
}
const response=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'}});
// verifySigned is the JOSE verification boundary, not a caller-supplied identity header.
export function accessAuthorizer({issuer,audience,verifySigned,clock=Date.now}){
 requireThat(typeof issuer==='string'&&/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer)&&typeof audience==='string'&&/^[a-f0-9]{64}$/.test(audience)&&typeof verifySigned==='function');
 return async request=>{
  const jwt=request.headers.get('cf-access-jwt-assertion');
  if(!jwt||jwt.length>16_384)return false;
  try{
   const p=await verifySigned(jwt,{issuer,audience,algorithms:['RS256'],requiredClaims:['iss','aud','exp','sub']});
   const t=clock()/1000;
   return p?.iss===issuer&&Array.isArray(p.aud)&&p.aud.includes(audience)&&typeof p.sub==='string'&&p.sub.length>0&&Number.isFinite(p.exp)&&p.exp>t&&(p.nbf===undefined||(Number.isFinite(p.nbf)&&p.nbf<=t));
  }catch{return false;}
 };
}
export function createGateway({authorize,lookup,enabled,clock=Date.now}){
 return {async fetch(request){
  const u=new URL(request.url);
  if(u.pathname!==OBSERVATION_ROUTE||u.search)return response(404,{status:'not-found'});
  if(request.method!=='GET')return response(405,{status:'read-only'});
  try{if(await authorize(request)!==true)return response(403,{status:'denied'});}catch{return response(403,{status:'denied'});}
  try{const result=await lookup().readObservation();return response(result.status,result.body);}catch{return response(503,{status:'unavailable',failure:'storage'});}
 },async scheduled(event){
  const t=clock();if(enabled!==true||event.cron!==CRON||!ms(event.scheduledTime)||event.scheduledTime%POLICY.minIntervalMs!==0||t<event.scheduledTime||t-event.scheduledTime>300_000)return {result:'disabled-or-invalid-event'};
  try{return await lookup().scheduledRefresh();}catch{return {result:'failed',failure:'storage'};}
 }};
}
export function durableService({storage,capture,clock=Date.now}){
 const service=createObservedLeagueService({store:atomicStore(storage),capture,project:reconcileObservedProjection,clock,policy:POLICY,authorize:()=>true});
 // These methods are internal DO RPC only. The gateway verifies Access before read; only the scheduler invokes refresh.
 return {async readObservation(){const r=await service.handle(new Request('https://internal.invalid'+OBSERVATION_ROUTE));return {status:r.status,body:await r.json()};},scheduledRefresh:()=>service.refresh()};
}
