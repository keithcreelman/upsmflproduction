// T2-03: bounded, in-memory observation and comparison. No transport here.
// The existing MFL public export endpoint is authoritative for raw results;
// timestamps record our observation window, NOT MFL's data update time.
import {Buffer} from 'node:buffer';
import {sha256} from './dist_manifest.mjs';
import {reconcileSnapshot,SOURCE} from './standings_reconcile.mjs';

const NAMES=Object.freeze(['schedule','weeklyResults','leagueStandings']);
const MAX_BYTES=8*1024*1024;
const MAX_WINDOW_MS=30_000;
export const EXPORTS=Object.freeze(NAMES.map(name=>Object.freeze({name,
 url:'https://api.myfantasyleague.com/2026/export?TYPE='+name+'&L=74598&JSON=1'+(name==='weeklyResults'?'&W=YTD':'')})));
export const MAX_RESPONSE_BYTES=MAX_BYTES;
const iso=n=>new Date(n).toISOString();
const time=n=>Number.isSafeInteger(n)&&n>=0&&n<=8.64e15;
const refuse=m=>{throw Error('standings observation refused: '+m);};
const FIELDS=['wins','losses','ties','pointsFor','pointsAgainst'];
export function compareBaseline(actual,baseline){
 if(baseline?.season!==SOURCE.season||baseline.throughWeek!==SOURCE.throughWeek||baseline.rows?.length!==12||baseline.matchups?.length!==222)refuse('baseline scope');
 const prior=new Map(baseline.rows.map(r=>[r.franchiseId,r]));
 let changedFields=0,changedFranchises=0;
 for(const row of actual.rows){
  const p=prior.get(row.franchiseId);if(!p)refuse('baseline franchise mismatch');
  const changed=FIELDS.filter(k=>p[k]!==row[k]).length;
  changedFields+=changed;if(changed)changedFranchises++;
 }
 const key=r=>JSON.stringify([r.week,r.franchiseA,r.franchiseB]);
 const value=r=>JSON.stringify([r.pointsA,r.pointsB,r.resultA,r.resultB]);
 const old=new Map(baseline.matchups.map(r=>[key(r),value(r)]));
 const current=new Map(actual.matchups.map(r=>[key(r),value(r)]));
 let changedMatchups=0;
 for(const k of new Set([...old.keys(),...current.keys()]))if(old.get(k)!==current.get(k))changedMatchups++;
 return Object.freeze({changedFields,changedFranchises,changedMatchups,comparedFields:60});
}
function observe(records){
 if(!Array.isArray(records)||records.length!==NAMES.length||new Set(records.map(r=>r.name)).size!==NAMES.length||records.some(r=>!NAMES.includes(r.name)))refuse('incomplete or unexpected export set');
 const raw={},receipts=[];
 for(const n of NAMES){
  const r=records.find(x=>x.name===n);
  if(r.status!==200||!Buffer.isBuffer(r.bytes)||r.bytes.length===0||r.bytes.length>MAX_BYTES)refuse('invalid response: '+n);
  if(!time(r.started)||!time(r.ended)||r.ended<r.started||r.ended-r.started>MAX_WINDOW_MS)refuse('invalid observation timing: '+n);
  try{raw[n]=JSON.parse(r.bytes.toString('utf8'));}catch{refuse('invalid JSON: '+n);}
  if(!raw[n]||typeof raw[n]!=='object'||Array.isArray(raw[n])||Object.hasOwn(raw[n],'error'))refuse('error envelope: '+n);
  receipts.push(Object.freeze({name:n,...(r.finalHost?{finalHost:r.finalHost,redirected:r.redirected===true}:{}),startedUtc:iso(r.started),endedUtc:iso(r.ended),bytes:r.bytes.length,sha256:sha256(r.bytes)}));
 }
 const start=Math.min(...records.map(r=>r.started)),end=Math.max(...records.map(r=>r.ended));
 if(end-start>MAX_WINDOW_MS)refuse('capture window exceeds 30 seconds');
 // Strict existing reconciliation uses the current regular-season scope only.
 // Discard its frozen T1 source metadata; keep only projected league rows.
 const p=reconcileSnapshot(raw);
 const receipt=Object.freeze({status:'reconciled-live-observation',season:SOURCE.season,throughWeek:SOURCE.throughWeek,franchises:p.rows.length,matchups:p.matchups.length,
  standingsFieldComparisons:60,summaryChecks:48,observationStartedUtc:iso(start),observationEndedUtc:iso(end),observationWindowMs:end-start,
  sourceUpdatedUtc:null,sourceFreshness:'unknown',exports:Object.freeze(receipts),baseline:SOURCE.commit});
 const projection=Object.freeze({season:p.season,throughWeek:p.throughWeek,rows:p.rows,matchups:p.matchups,observedFromUtc:receipt.observationStartedUtc,observedAtUtc:receipt.observationEndedUtc,sourceUpdatedUtc:null});
 return Object.freeze({receipt,projection});
}
export function reconcileObservation(records,baseline){const {receipt,projection}=observe(records);return Object.freeze({receipt:Object.freeze({...receipt,differences:compareBaseline(projection,baseline)}),projection});}
// Scheduled publishing needs reconciliation, not a second private baseline copy.
export function reconcileObservedProjection(records){return observe(records).projection;}
export function inspectObservation(records,baseline){return reconcileObservation(records,baseline).receipt;}

