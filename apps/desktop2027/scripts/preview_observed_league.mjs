#!/usr/bin/env node
// Isolated one-time T2 preview. Reconciled MFL observation held in memory only.
// No upload, recurring sync, authentication credentials, or production writes.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {readPinnedProjection} from './lib/hosted_snapshot.mjs';
import {EXPORTS,reconcileObservation} from './lib/standings_observation.mjs';
import {observeExport} from './lib/standings_redirect.mjs';
import {requestStep} from './capture_standings_once.mjs';
import {createLocalPreview} from './preview_standings.mjs';
import {privateDir} from './lib/paths.mjs';

const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
async function main(){
 const a=process.argv.slice(2);
 if(a.length===0){console.log('DRY RUN: one local T2 preview, no requests without explicit execution approval.');return;}
 if(a.length!==1||a[0]!=='--execute-preview'||process.env.UPS_DESKTOP2_OBSERVED_PREVIEW_APPROVED!=='1')throw Error('explicit local preview capture approval required');
 const git=(...x)=>execFileSync('git',x,{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 if(git('branch','--show-current')!=='claude/desktop2-chatgpt-m2'||git('status','--porcelain')!=='')throw Error('clean isolated desktop draft required');
 const dir=fs.realpathSync(privateDir()),repo=fs.realpathSync(git('rev-parse','--show-toplevel'));
 if(dir===repo||dir.startsWith(repo+path.sep))throw Error('private marker outside repository required');
 if(!fs.existsSync(path.join(dir,'t2-standings-observation-2026-12-21-redirect.attempt')))throw Error('prior observation marker required');
 const baseline=readPinnedProjection(ROOT);
 const commit=git('rev-parse','HEAD');
 fs.writeFileSync(path.join(dir,'t2-observed-league-preview-2026-12-21.attempt'),new Date().toISOString()+'\n',{flag:'wx',mode:0o600});
 const results=await Promise.allSettled(EXPORTS.map(e=>observeExport(e,requestStep)));
 if(results.some(r=>r.status!=='fulfilled'))throw Error('approved export failed; no observed preview started');
 const {receipt,projection}=reconcileObservation(results.map(r=>r.value),baseline);
 console.log(JSON.stringify(receipt,null,2));
 const server=createLocalPreview(baseline,{commit,reviewZip:process.env.UPS_IDENTITY_REVIEW_ZIP||null,observedLeague:projection});
 server.on('error',()=>{console.error('Local preview port unavailable; observation not retained.');process.exitCode=1;});
 server.listen(8833,'127.0.0.1',()=>console.log('LOCAL T2: http://127.0.0.1:8833/#/league — observed regular-season standings and scores only; all other views remain T1. Ctrl-C to stop.'));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{
 console.error('Observed preview refused: '+(e.code==='EEXIST'?'one preview attempt already reserved; do not retry':/^Command failed/.test(e.message)?'required local Git object unavailable':String(e.message).split('\n')[0]));
 process.exitCode=1;
});
