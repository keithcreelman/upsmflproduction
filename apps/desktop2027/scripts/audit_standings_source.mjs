#!/usr/bin/env node
// Local Git objects only. No fetch, network, API access, credential, write,
// raw data output, or deployment. Audit a complete existing UTC-date bundle.
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {bundlePaths,BUNDLE_FILES,inspectStandingsBundle} from './lib/standings_bundle.mjs';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
try{
 const args=process.argv.slice(2);
 if(args.length!==1)throw Error('provide one UTC date: YYYY-MM-DD');
 const date=args[0],paths=bundlePaths(date);
 const git=(...a)=>execFileSync('git',a,{cwd:ROOT,stdio:['ignore','pipe','pipe'],maxBuffer:8*1024*1024});
 // Resolve a single immutable local remote-tracking head; never run git fetch.
 const tip=git('rev-parse','origin/main').toString().trim();
 // Git history pathspecs are relative to ROOT (the app folder) unless
 // explicitly anchored at the repository root. Git show uses tree paths instead.
 const commits=paths.map(p=>git('log','-1','--format=%H',tip,'--',':(top,literal)'+p).toString().trim());
 if(!commits[0]||new Set(commits).size!==1)throw Error('bundle missing or files last changed in different commits; capture atomicity unproven');
 const commit=commits[0],files=Object.fromEntries(paths.map((p,i)=>[BUNDLE_FILES[i],git('show',commit+':'+p)]));
 const receipt=inspectStandingsBundle({date,commit,files});
 console.log(JSON.stringify(receipt,null,2));
 console.log('LOCAL AUDIT ONLY. Source capture time unknown. No upload or live request.');
}catch(e){
 // Git subprocess diagnostics may contain private paths; never output them.
 const message=String(e.message);
 console.error('LOCAL SOURCE AUDIT REFUSED: '+(/^Command failed/.test(message)?'required local Git object unavailable':message.split('\n')[0]));
 process.exitCode=1;
}
