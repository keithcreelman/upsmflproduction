import test from 'node:test';
import assert from 'node:assert/strict';
import {SNAPSHOT_PATHS} from '../scripts/verify_private_deploy.mjs';
import fs from 'node:fs';
import os from 'node:os';
import {sha256} from '../scripts/lib/dist_manifest.mjs';
import path from 'node:path';
import {inspect,parseArgs,command,PIN,EARLIER,pinFor,anonymous,tokenWorks} from '../scripts/deploy_hosted_snapshot.mjs';
test('one-time snapshot command targets only the private project and pinned commit',()=>{
 assert.throws(()=>parseArgs(['/tmp/candidate','--execute']),/attest/);
 assert.throws(()=>parseArgs(['/tmp/candidate','--project-name','other']),/unexpected/);
 assert.deepEqual(parseArgs(['/tmp/candidate']),{dir:'/tmp/candidate',execute:false,access:false});
 assert.deepEqual(command('/tmp/candidate'),['--no-install','wrangler','pages','deploy','/tmp/candidate','--project-name','ups-desktop2-test','--branch','main','--commit-hash',PIN.commit,'--commit-message',PIN.buildId,'--no-bundle']);
});
test('rejects substituted manifest and symlink before upload',()=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'t1-release-test-'));
 try{
  fs.writeFileSync(path.join(d,'MANIFEST.sha256'),'not approved',{mode:0o600});
  assert.throws(()=>inspect(d),/exact approved manifest/);
  fs.symlinkSync(path.join(d,'MANIFEST.sha256'),path.join(d,'link'));
  assert.throws(()=>inspect(d),/private|links/);
 }finally{fs.rmSync(d,{recursive:true,force:true});}
});
test('a refused token stops before the attempt is recorded, with one read-only request and no secret in the message',async()=>{
 const env={CLOUDFLARE_ACCOUNT_ID:'0'.repeat(32),CLOUDFLARE_API_TOKEN:'synthetic-value'},calls=[];
 const reply=status=>async(url,o)=>{calls.push([url,o.method]);return {status};};
 await tokenWorks(env,reply(200));
 for(const status of [400,401,403,404,500])await assert.rejects(()=>tokenWorks(env,reply(status)),e=>/no attempt was used/.test(e.message)&&!e.message.includes('synthetic-value'));
 assert.ok(calls.every(([url,method])=>method==='GET'&&url.endsWith('/pages/projects/ups-desktop2-test')));
 const source=fs.readFileSync(new URL('../scripts/deploy_hosted_snapshot.mjs',import.meta.url),'utf8');
 assert.ok(source.indexOf('await tokenWorks(env)')>0&&source.indexOf('await tokenWorks(env)')<source.indexOf('fs.writeFileSync(marker'));
});
test('preflight fails if any direct path is exposed',async()=>{
 const seen=[];
 assert.equal(await anonymous(['first','second'],async(a,p)=>{seen.push([a,p]);return {ok:p!=='/js/data/standings_local.js',detail:p};}),false);
 assert.deepEqual(seen.map(([,p])=>p),[...SNAPSHOT_PATHS,...SNAPSHOT_PATHS]);
 assert.ok(SNAPSHOT_PATHS.includes('/live/api/me'),'the live door is checked signed out too');
});
test('an earlier approved build keeps its own name, and any other folder is held to the newest one',()=>{
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'t1-release-test-'));
 try{
  assert.equal(pinFor(d),PIN,'no manifest');
  fs.writeFileSync(path.join(d,'MANIFEST.sha256'),'an earlier build',{mode:0o600});
  const own={...PIN,buildId:'t1c-earlier',commit:'e'.repeat(40),manifest:sha256(Buffer.from('an earlier build'))};
  assert.equal(pinFor(d,[own]),own);assert.equal(pinFor(d),PIN);
  assert.equal(command(d,pinFor(d,[own])).at(-2),'t1c-earlier');assert.ok(command(d,own).includes(own.commit));
  assert.throws(()=>inspect(d),/exact approved manifest/);
 }finally{fs.rmSync(d,{recursive:true,force:true});}
 const all=[PIN,...EARLIER];assert.equal(new Set(all.map(p=>p.manifest)).size,all.length);assert.equal(new Set(all.map(p=>p.buildId)).size,all.length);
});
