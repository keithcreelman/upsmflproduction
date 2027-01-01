// T2 offline preparation only. No network, credentials, timers, disk writes,
// browser integration, tier promotion or deployment. Both input candidates must
// already have been normalized; provenance and source independence are not
// established by this lifecycle check alone.
import {validateStandingsCandidate,compareStandingsCandidates} from './standings_candidate.mjs';

const millis=v=>Date.parse(v);
const validTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=8.64e15;
const validDuration=n=>Number.isSafeInteger(n)&&n>=0;
const snapshotKey=s=>JSON.stringify([...s.rows].sort((a,b)=>a.franchiseId.localeCompare(b.franchiseId)));
const complete=s=>s.rows.every(r=>['wins','losses','ties','pointsFor','pointsAgainst'].every(k=>r[k]!==null));
const receipt=(at,reason)=>Object.freeze({at:new Date(at).toISOString(),reason});

/** Explicit policy, intentionally no operational defaults for cadence or staleness.
 * All values must be supplied by the caller and approved before live use. */
export function createStandingsRefresh({season,maxWeek,maxAgeMs,maxSkewMs}){
 if(!Number.isSafeInteger(season)||season<2010||!Number.isSafeInteger(maxWeek)||maxWeek<1||maxWeek>18||
    !validDuration(maxAgeMs)||maxAgeMs===0||!validDuration(maxSkewMs)||maxSkewMs>maxAgeMs)throw Error('invalid refresh policy');
 let last=null,attempt=null,lastNow=-1;
 function clock(now){
  if(!validTime(now)||now<lastNow)throw Error('invalid or regressing clock');
  lastNow=now;
 }
 function describe(now){
  const ageMs=last?now-last.asOfMs:null;
  const status=!last?'unavailable':attempt.reason!=='accepted'||ageMs>=maxAgeMs?'stale':'fresh-candidate';
  return Object.freeze({status,ageMs,asOfUtc:last?new Date(last.asOfMs).toISOString():null,
   lastAttempt:attempt,candidate:last?.candidate??null,parityFields:last?60:null});
 }
 function reject(now,reason){attempt=receipt(now,reason);return describe(now);}
 function ingest(a,b,now){
  clock(now);
  try{a=validateStandingsCandidate(a);b=validateStandingsCandidate(b);}
  catch{return reject(now,'invalid-candidate');}
  if(a.season!==season||b.season!==season||a.throughWeek!==b.throughWeek||a.throughWeek<1||a.throughWeek>maxWeek)return reject(now,'scope-mismatch');
  if(!complete(a)||!complete(b))return reject(now,'incomplete-candidate');
  if(a.sourceSha256===b.sourceSha256)return reject(now,'duplicate-source-digest');
  const aTime=millis(a.asOfUtc),bTime=millis(b.asOfUtc),asOfMs=Math.min(aTime,bTime);
  if(Math.max(aTime,bTime)>now)return reject(now,'future-source');
  if(now-asOfMs>=maxAgeMs)return reject(now,'expired-source');
  if(Math.abs(aTime-bTime)>maxSkewMs)return reject(now,'capture-skew');
  if(!compareStandingsCandidates(a,b).matched)return reject(now,'parity-mismatch');
  if(last&&(a.throughWeek<last.candidate.throughWeek||aTime<last.aTime||bTime<last.bTime))return reject(now,'regressing-source');
  if(last){
   const changed=snapshotKey(a)!==snapshotKey(last.candidate)||a.throughWeek!==last.candidate.throughWeek;
   if(changed&&(aTime===last.aTime||bTime===last.bTime))return reject(now,'same-capture-conflict');
   // Reusing an identical source blob is allowed, but must not advance its source
   // timestamp; repeated polling/processing must never make old data appear fresh.
   if((a.sourceSha256===last.candidate.sourceSha256&&aTime!==last.aTime)||
      (b.sourceSha256===last.referenceDigest&&bTime!==last.bTime))return reject(now,'relabelled-source');
  }
  // The older of the two captures sets freshness, never the local polling time.
  last=Object.freeze({candidate:a,referenceDigest:b.sourceSha256,aTime,bTime,asOfMs});
  attempt=receipt(now,'accepted');
  return describe(now);
 }
 return Object.freeze({
  ingest,
  unavailable(now){clock(now);return reject(now,'source-unavailable');},
  view(now){clock(now);return describe(now);}
 });
}
