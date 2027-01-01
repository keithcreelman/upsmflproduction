// T2-05: scheduler/read separation. Offline and dependency-injected only.
// No HTTP transport, Cloudflare binding, timer, real auth or deploy entrypoint.
// The store MUST atomically compare-and-swap a single record across instances.
import {reconcileObservation} from './standings_observation.mjs';

export const OBSERVATION_ROUTE='/api/t2/league-observation';
export const REFRESH_FAILURES=Object.freeze(['source-capture','reconcile-mismatch','deadline','non-advancing','observation-window']);
export class ObservationDeadlineError extends Error{constructor(){super('observation deadline');}}
const validMs=n=>Number.isSafeInteger(n)&&n>=0&&n<=8.64e15;
const iso=n=>new Date(n).toISOString();
const check=(v,message)=>{if(!v)throw Error(message);};
export function createObservedLeagueService({store,capture,baseline,authorize,clock=Date.now,policy,project=records=>reconcileObservation(records,baseline).projection}){
 const {minIntervalMs,maxAgeMs,leaseMs}=policy||{};
 check([minIntervalMs,maxAgeMs,leaseMs].every(n=>validMs(n)&&n>0)&&maxAgeMs>=minIntervalMs&&leaseMs>=30_000&&leaseMs<minIntervalMs,'invalid observation service policy');
 check(typeof store?.read==='function'&&typeof store?.compareAndSwap==='function'&&typeof capture==='function'&&typeof authorize==='function'&&typeof project==='function','explicit service dependencies required');
 const now=()=>{const n=clock();check(validMs(n),'invalid clock');return n;};
 function view(record,t){
  const last=record?.lastGood??null,age=last?t-Date.parse(last.observedAtUtc):null;
  const status=!last?'unavailable':record.phase==='failed'||(record.phase==='refreshing'&&t>=record.leaseUntil)||age<0||age>=maxAgeMs?'stale':'observed';
  return {status,sourceUpdatedUtc:null,sourceFreshness:'unknown',observedAgeMs:age===null||age<0?null:age,
   lastAttemptUtc:record?iso(record.attemptAt):null,refreshing:record?.phase==='refreshing'&&t<record.leaseUntil,
   observation:last,failure:record?.phase==='failed'?record.failure:record?.phase==='refreshing'&&t>=record.leaseUntil?'lease-expired':null};
 }
 // Only the future scheduled handler will call this method. Ordinary reads
 // must never initiate MFL requests, even for missing/stale data.
 async function refresh(){
  let t,prior,rev,reserved;
  try{
   t=now();prior=await store.read();rev=prior?.revision??0;
   if(prior&&(t<prior.attemptAt||t-prior.attemptAt<minIntervalMs))return {result:'rate-limited'};
   if(prior?.phase==='refreshing'&&t<prior.leaseUntil)return {result:'busy'};
   reserved={revision:rev+1,phase:'refreshing',attemptAt:t,leaseUntil:t+leaseMs,lastGood:prior?.lastGood??null,failure:null};
   if(!await store.compareAndSwap(rev,reserved))return {result:'busy'};
  }catch{return {result:'failed',failure:'storage'};}
  let failure='source-capture',next;
  try{
   const records=await capture();
   failure='reconcile-mismatch';
   const projection=project(records);
   const done=now(),start=Date.parse(projection.observedFromUtc),end=Date.parse(projection.observedAtUtc);
   failure='deadline';check(done<=reserved.leaseUntil,'expired observation lease');
   failure='non-advancing';if(reserved.lastGood)check(end>Date.parse(reserved.lastGood.observedAtUtc),'non-advancing observation');
   failure='observation-window';check(validMs(start)&&validMs(end)&&end>=start&&start>=t&&end<=done,'observation outside reserved attempt');
   next={...reserved,revision:reserved.revision+1,phase:'accepted',lastGood:projection,failure:null};
  }catch(err){
   // Fixed categories only; never store the error message or raw payload.
   if(err instanceof ObservationDeadlineError)failure='deadline';
   next={...reserved,revision:reserved.revision+1,phase:'failed',failure};
  }
  try{if(!await store.compareAndSwap(reserved.revision,next))return {result:'superseded'};}
  catch{return {result:'failed',failure:'storage'};}
  return {result:next.phase==='accepted'?'accepted':'failed',status:view(next,now()).status,...(next.failure?{failure:next.failure}:{})};
 }
 const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow'};
 const response=(status,body)=>new Response(JSON.stringify(body),{status,headers});
 async function handle(request){
  const u=new URL(request.url);
  if(u.pathname!==OBSERVATION_ROUTE||u.search)return response(404,{status:'not-found'});
  if(request.method!=='GET')return response(405,{status:'read-only'});
  let allowed=false;
  try{allowed=(await authorize(request))===true;}catch{}
  if(!allowed)return response(403,{status:'denied'});
  try{
   const state=view(await store.read(),now());
   return response(state.status==='unavailable'?503:200,state);
  }catch{return response(503,{status:'unavailable',observation:null,sourceUpdatedUtc:null,sourceFreshness:'unknown',failure:'storage'});}
 }
 return Object.freeze({refresh,handle});
}
