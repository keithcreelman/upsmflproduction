import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {inspect,parseArgs,command,PIN,anonymous} from '../scripts/deploy_hosted_snapshot.mjs';
test('one-time snapshot command targets only the private project and pinned commit',()=>{
 assert.throws(()=>parseArgs(['/tmp/candidate','--execute']),/attest/);
 assert.throws(()=>parseArgs(['/tmp/candidate','--project-name','other']),/unexpected/);
 assert.deepEqual(parseArgs(['/tmp/candidate']),{dir:'/tmp/candidate',execute:false,access:false});
 assert.deepEqual(command('/tmp/candidate'),['--no-install','wrangler','pages','deploy','/tmp/candidate','--project-name','ups-desktop2-test','--branch','main','--commit-hash',PIN.commit,'--commit-message',PIN.buildId]);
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
test('preflight fails if any direct path is exposed',async()=>{
 const seen=[];
 assert.equal(await anonymous(['first','second'],async(a,p)=>{seen.push([a,p]);return {ok:p!=='/js/data/standings_local.js',detail:p};}),false);
 assert.equal(seen.length,10);
});
