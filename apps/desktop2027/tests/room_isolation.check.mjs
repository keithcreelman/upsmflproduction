// Whose auction and draft rooms these are (tests/room_isolation.alone.mjs). It puts the private build's 2026 replay in place before any page code is read, so it runs in a process of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('cross-owner isolation in the auction and draft rooms, for every reader and team: every one of its own tests passes',{timeout:180000},()=>{
 const {NODE_TEST_CONTEXT,...env}=process.env,r=spawnSync(process.execPath,['--test','--test-reporter=tap',fileURLToPath(new URL('./room_isolation.alone.mjs',import.meta.url))],{encoding:'utf8',env,maxBuffer:1<<26}),count=k=>Number(new RegExp(`^# ${k} (\\d+)`,'m').exec(r.stdout)?.[1]??-1);
 assert.equal(r.status,0,r.stdout.split('\n').filter(l=>/not ok|error:/.test(l)).join('\n')||r.stderr);assert.deepEqual([count('pass'),count('fail'),count('skipped'),count('todo')],[5,0,0,0]);
});
