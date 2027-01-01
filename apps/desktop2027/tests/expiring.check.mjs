// A contract in its last year is expiring. No page says its player goes back to the auction while something can still keep him.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {APP,read as readFile} from './lib/files.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {expiring,leftFor,waysToKeep} from '../src/data/expiring.js';
import {needsHurt} from '../src/components/front_office/next_season_view.js';
import {officeTeam} from '../src/data/cap_team.js';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';

const row=(more={})=>({contract:{remainingYears:1},finalYear:true,end:2026,tagLimit:null,actions:[],...more}),act=(key,state='later')=>({key,state});
test('what is still open is named, and only that',()=>{
 assert.equal(expiring(row({finalYear:false})),null);assert.equal(expiring({contract:null}),null);assert.equal(expiring(null),null);
 const tag=expiring(row({actions:[act('cut','now'),act('tag'),act('extend','closed')]}));assert.deepEqual([tag.state,tag.open,tag.short,tag.why],['open',['a franchise tag'],'Expiring','Expiring after 2026. A franchise tag could still keep him.']);
 const all=expiring(row({actions:[act('mym','now'),act('extend'),act('tag')]}));assert.equal(waysToKeep(all),'an MYM, an extension or a franchise tag');
 const none=expiring(row({actions:[act('cut','now'),act('mym','closed')]}));assert.equal(none.state,'none');assert.match(none.why,/open to this team/);
});
test('a tag limit decides it: required when the rule holds him, the commissioner’s to settle when it isn’t known',()=>{
 assert.deepEqual([expiring(row({tagLimit:{state:'locked',why:'He was tagged.'}})).state,expiring(row({tagLimit:{state:'check',why:'Not settled.'}})).state],['required','check']);
 assert.equal(expiring(row({tagLimit:{state:'locked',why:'He was tagged.'},actions:[act('extend','now')]})).state,'required');
});
test('the whole league: every expiring contract gets one answer, and nobody who can only be tagged is said to be extendable',()=>{
 const s=readPinnedProjection(fileURLToPath(new URL('..',import.meta.url))),count={};
 for(const f of SIM_FRANCHISES)for(const r of officeTeam(s,f.id).rows){const e=expiring(r);assert.equal(e===null,!r.finalYear);if(!e)continue;count[e.state]=1+(count[e.state]??0);
  const can=r.actions.filter(a=>a.state!=='closed').map(a=>a.key);if(e.state==='open')assert.equal(/extension/.test(e.why),can.includes('extend'),r.name);if(can.includes('tag'))assert.equal(e.state,'open',r.name);
  assert.deepEqual(leftFor(s,{id:r.id,franchiseId:f.id}),e);}
 assert.ok(count.open>100&&count.required>=1,JSON.stringify(count));
});
test('no page says an expiring player goes to the auction on its own',()=>{
 const files=execFileSync('git',['ls-files','src'],{cwd:APP,encoding:'utf8'}).trim().split('\n').filter(f=>f.endsWith('.js'));
 for(const f of files)assert.doesNotMatch(readFile(`${APP}/${f}`),/'Goes to auction'|small\('goes to auction'\)|'Contract ends'\)|(?<![Ss]ome )can still be extended or tagged/,f);
});
test('coverage says when a spot is filled only by a player on injured reserve, and never calls him healthy',()=>{
 const p=status=>({status}),r=(need,...st)=>({need,signed:st.map(p),short:need>st.length?need-st.length:null});
 assert.deepEqual([needsHurt(r(2,'active','active','ir')),needsHurt(r(2,'active','ir')),needsHurt(r(2,'ir')),needsHurt(r(1))],[0,1,1,0]);
});
