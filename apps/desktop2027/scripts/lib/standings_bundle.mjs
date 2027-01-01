// T2-02: inspect an already-produced daily Git snapshot, not MFL or the
// production Worker. The existing publisher records a UTC date/run ID, not
// per-export capture times. Never turn a commit timestamp into source freshness.
import {sha256} from './dist_manifest.mjs';
import {reconcileSnapshot,SOURCE} from './standings_snapshot.mjs';

export const BUNDLE_FILES=Object.freeze(['_snapshot_meta','schedule','weeklyResults','leagueStandings']);
const validDate=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function bundlePaths(date){
 if(!validDate(date)||date.slice(0,4)!==String(SOURCE.season))throw Error('invalid 2026 snapshot date');
 return BUNDLE_FILES.map(name=>'data/mfl-snapshots/'+date+'/'+name+'.json');
}
export function inspectStandingsBundle({date,commit,files}){
 bundlePaths(date);
 if(!/^[0-9a-f]{40}$/.test(commit))throw Error('invalid Git commit');
 if(!files||Object.keys(files).length!==BUNDLE_FILES.length||BUNDLE_FILES.some(k=>!Buffer.isBuffer(files[k])))throw Error('missing or unexpected bundle file');
 const raw={},hashes={};
 for(const name of BUNDLE_FILES){
  if(files[name].length===0||files[name].length>8*1024*1024)throw Error('invalid export size');
  hashes[name]=sha256(files[name]);
  try{raw[name]=JSON.parse(files[name].toString('utf8'));}catch{throw Error('invalid export JSON');}
 }
 const m=raw._snapshot_meta,required=['snapshot_date_utc','league_id','season_year','ingest_run_id','ingest_sha'];
 if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).length!==required.length||required.some(k=>!Object.hasOwn(m,k))||
    m.snapshot_date_utc!==date||m.league_id!=='74598'||m.season_year!==String(SOURCE.season)||
    typeof m.ingest_run_id!=='string'||!/^\d+$/.test(m.ingest_run_id)||typeof m.ingest_sha!=='string'||!/^[0-9a-f]{40}$/.test(m.ingest_sha))throw Error('snapshot provenance or league/season mismatch');
 // Reuse T1's strictly bounded 2026 Week 14 reconciliation only. Its frozen
 // output provenance is intentionally discarded; this is not a T1 candidate.
 const p=reconcileSnapshot(raw);
 return Object.freeze({date,commit,season:SOURCE.season,throughWeek:SOURCE.throughWeek,runId:m.ingest_run_id,ingestSha:m.ingest_sha,
  franchiseCount:p.rows.length,matchupCount:p.matchups.length,parityFields:p.rows.length*5,summaryChecks:p.rows.length*4,
  hashes:Object.freeze(hashes),sourceCaptureUtc:null,freshness:'unknown',status:'reconciled-local-export'});
}
