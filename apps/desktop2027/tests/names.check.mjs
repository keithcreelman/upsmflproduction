// A name used but never declared or imported only fails when its page is opened. Every file is read here instead, page or no page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const app=fileURLToPath(new URL('..',import.meta.url)),tool=join(app,'scripts/lib/undefined_names.cjs');
const run=(...where)=>{const r=spawnSync(process.execPath,['--expose-internals',tool,...where],{cwd:app,encoding:'utf8',maxBuffer:1e8});assert.equal(r.status,0,r.stderr.slice(0,400));return JSON.parse(r.stdout);};
test('names: every name a page or the site’s door uses is declared or imported',()=>{const {files,missing}=run('src','hosted-live');assert.ok(files>250,'read '+files);assert.deepEqual(missing,[]);});
test('names: the check itself finds a lost import, and isn’t fooled by an ordinary file',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ups-names-')),bad=join(dir,'bad.js'),good=join(dir,'good.js');
 try{writeFileSync(bad,'import {a} from "./x.js";\nexport const f=(q)=>a(q)+lost(q);\n');writeFileSync(good,'import {a as b} from "./x.js";\nexport function f({x,...rest},[y=1]=[]){for(const z of rest.list)b(z,x,y);try{f();}catch(e){return {x,k:e.k,[y]:1};}}\n');
  assert.deepEqual(run(bad).missing,[bad+':2 lost']);assert.deepEqual(run(good).missing,[]);}finally{rmSync(bad);rmSync(good,{force:true});rmSync(dir,{recursive:true});}
});
