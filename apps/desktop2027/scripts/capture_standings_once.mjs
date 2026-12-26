#!/usr/bin/env node
// Second explicitly authorized attempt, three public exports and at most one strict shard redirect each.
// No API credentials, retries, schedules, raw-response persistence,
// app changes, production Worker/D1 calls or uploads.
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {EXPORTS,MAX_RESPONSE_BYTES,inspectObservation} from './lib/standings_observation.mjs';
import {observeExport} from './lib/standings_redirect.mjs';
import {readTrackedSnapshot} from './lib/standings_snapshot.mjs';
import {privateDir} from './lib/paths.mjs';

const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
export function requestStep(url,referer){
 return new Promise((resolve,reject)=>{
  let timer;
  const req=https.get(url,{headers:{'User-Agent':'UPS-Desktop2-read-only-review','Accept':'application/json','Accept-Encoding':'identity',...(referer?{'Referer':referer}:{})},agent:false},res=>{
   if(res.statusCode!==200){const result={status:res.statusCode,location:res.headers.location};res.destroy();resolve(result);return;}
   const chunks=[];let size=0;
   res.on('data',chunk=>{
    size+=chunk.length;
    if(size>MAX_RESPONSE_BYTES){res.destroy(Error('size limit'));return;}
    chunks.push(chunk);
   });
   res.once('error',()=>reject(Error('response interrupted or size limit')));
   res.once('aborted',()=>reject(Error('response aborted')));
   res.once('end',()=>{if(!res.complete){reject(Error('incomplete response'));return;}resolve({status:res.statusCode,bytes:Buffer.concat(chunks)});});
  });
  timer=setTimeout(()=>req.destroy(Error('deadline exceeded')),12_000);
  req.once('error',()=>reject(Error('request failed or timed out')));
  req.once('close',()=>clearTimeout(timer));
 });
}
async function main(){
 const args=process.argv.slice(2);
 if(args.length===0){console.log('DRY RUN — no requests. Approval required for second attempt; three fixed read-only exports, at most one shard redirect each: '+EXPORTS.map(x=>x.name).join(', '));return;}
 if(args.length!==1||args[0]!=='--execute-redirect'||process.env.UPS_DESKTOP2_REDIRECT_READ_APPROVED!=='1')throw Error('explicit one-capture execution approval required');
 const git=(...a)=>execFileSync('git',a,{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 if(git('branch','--show-current')!=='claude/desktop2-chatgpt-m2'||git('status','--porcelain')!=='')throw Error('clean isolated desktop draft branch required');
 const repo=fs.realpathSync(git('rev-parse','--show-toplevel'));
 const baseline=readTrackedSnapshot(ROOT);
 const dir=fs.realpathSync(privateDir());
 if(dir===repo||dir.startsWith(repo+path.sep))throw Error('attempt marker must be outside the repository');
 // Reserve the one authorized attempt before any network request, even if
 // the source fails. No automatic retry or deletion of the marker.
 if(!fs.existsSync(path.join(dir,'t2-standings-observation-2026-12-21.attempt')))throw Error('first attempt marker must be retained');
 const marker=path.join(dir,'t2-standings-observation-2026-12-21-redirect.attempt');
 fs.writeFileSync(marker,new Date().toISOString()+'\n',{flag:'wx',mode:0o600});
 const results=await Promise.allSettled(EXPORTS.map(e=>observeExport(e,requestStep).catch(err=>{throw Error(e.name+': '+err.message);})));
 const failed=results.filter(r=>r.status==='rejected');
 if(failed.length)throw Error(failed.map(r=>r.reason.message).join('; '));
 const receipt=inspectObservation(results.map(r=>r.value),baseline);
 console.log(JSON.stringify(receipt,null,2));
 console.log('READ-ONLY OBSERVATION COMPLETE. No raw data retained, no deployment, no source-update timestamp inferred.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{
 const m=String(e.message);
 console.error('CAPTURE STOPPED: '+(e.code==='EEXIST'?'one authorized attempt already reserved; do not retry':/^Command failed/.test(m)?'required local Git object unavailable':m.split('\n')[0]));
 process.exitCode=1;
});
