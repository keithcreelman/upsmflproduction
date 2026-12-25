// Every source file can be read where there is no page: tests, build scripts and a private build with a record missing all do it. A file that touches the page,
// or a record that may be null, while it loads takes the whole site down with it. Only the two files the page itself starts are left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {APP} from './lib/files.mjs';
const STARTS=['src/app.js','src/boot.js'],walk=dir=>fs.readdirSync(path.join(APP,dir),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):/\.m?js$/.test(e.name)?[dir+'/'+e.name]:[]);
const load=files=>JSON.parse(spawnSync(process.execPath,['--input-type=module','-e',`const bad=[];for(const k of ['uncaughtException','unhandledRejection'])process.on(k,e=>bad.push('later: '+(e?.stack??e)));
 for(const f of ${JSON.stringify(files)})try{await import(f);}catch(e){bad.push(f+': '+String(e?.stack??e).split('\\n').slice(0,2).join(' '));}
 await new Promise(r=>setTimeout(r,200));console.log(JSON.stringify(bad));process.exit(0);`],{encoding:'utf8',maxBuffer:1e8}).stdout.trim().split('\n').at(-1));
test('every source file loads with no page there, and none fails or leaves something behind that does',()=>{
 const files=walk('src').filter(f=>!STARTS.includes(f));assert.ok(files.length>300,files.length+' files');assert.ok(files.includes('src/live_rooms/draft_room.js'));
 assert.deepEqual(load(files.map(f=>path.join(APP,f))),[]);
});
test('the check itself catches a file that touches the page, or a missing record, while it loads',()=>{
 const dir=fs.mkdtempSync(path.join(fs.realpathSync(process.env.TMPDIR??'/tmp'),'ups-load-'));
 try{const put=(name,text)=>{fs.writeFileSync(path.join(dir,name),text);return path.join(dir,name);},bad=load([put('page.mjs','export const a=document.title;'),put('record.mjs','const book={rookies:null};export const b=book.rookies.year;'),put('fine.mjs','export const c=()=>document.title;')]);
  assert.equal(bad.length,2);assert.match(bad[0],/page\.mjs.*document is not defined/);assert.match(bad[1],/record\.mjs.*null/);}finally{fs.rmSync(dir,{recursive:true,force:true});}
});
