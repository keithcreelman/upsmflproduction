#!/usr/bin/env node
// One explicitly authorized attempt, exactly three public read-only GETs.
// No API credentials, redirects, retries, schedules, raw-response persistence,
// app changes, production Worker/D1 calls or uploads.
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {EXPORTS,MAX_RESPONSE_BYTES,inspectObservation} from './lib/standings_observation.mjs';
import {readTrackedSnapshot} from './lib/standings_snapshot.mjs';
import {privateDir} from './lib/paths.mjs';

const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
function requestExport({name,url}){
 return new Promise((resolve,reject)=>{
  const started=Date.now();
  let timer;
  const req=https.get(url,{headers:{'User-Agent':'UPS-Desktop2-read-only-review','Accept':'application/json','Accept-Encoding':'identity'},agent:false},res=>{
   if(res.statusCode!==200){res.destroy();reject(Error(name+': expected HTTP 200, received '+res.statusCode));return;}
   const chunks=[];let size=0;
   res.on('data',chunk=>{
    size+=chunk.length;
    if(size>MAX_RESPONSE_BYTES){res.destroy(Error('size limit'));return;}
    chunks.push(chunk);
   });
   res.once('error',()=>reject(Error(name+': response interrupted or size limit')));
   res.once('aborted',()=>reject(Error(name+': response aborted')));
   res.once('end',()=>{if(!res.complete){reject(Error(name+': incomplete response'));return;}resolve({name,status:res.statusCode,started,ended:Date.now(),bytes:Buffer.concat(chunks)});});
  });
  timer=setTimeout(()=>req.destroy(Error('deadline exceeded')),15_000);
  req.once('error',()=>reject(Error(name+': request failed or timed out')));
  req.once('close',()=>clearTimeout(timer));
 });
}
async function main(){
 const args=process.argv.slice(2);
 if(args.length===0){console.log('DRY RUN — no requests. One authorized attempt, three fixed read-only exports: '+EXPORTS.map(x=>x.name).join(', '));return;}
 if(args.length!==1||args[0]!=='--execute'||process.env.UPS_DESKTOP2_LIVE_READ_APPROVED!=='1')throw Error('explicit one-capture execution approval required');
 const git=(...a)=>execFileSync('git',a,{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 if(git('branch','--show-current')!=='claude/desktop2-chatgpt-m2'||git('status','--porcelain')!=='')throw Error('clean isolated desktop draft branch required');
 const repo=fs.realpathSync(git('rev-parse','--show-toplevel'));
 const baseline=readTrackedSnapshot(ROOT);
 const dir=fs.realpathSync(privateDir());
 if(dir===repo||dir.startsWith(repo+path.sep))throw Error('attempt marker must be outside the repository');
 // Reserve the one authorized attempt before any network request, even if
 // the source fails. No automatic retry or deletion of the marker.
 const marker=path.join(dir,'t2-standings-observation-2026-12-21.attempt');
 fs.writeFileSync(marker,new Date().toISOString()+'\n',{flag:'wx',mode:0o600});
 const results=await Promise.allSettled(EXPORTS.map(requestExport));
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
