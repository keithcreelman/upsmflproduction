import test from 'node:test';
import assert from 'node:assert/strict';
import {COMMISSIONER_SECTIONS,ACCESS_REASONS,PROTECTED,publicHelpIndex,commissionerActive,startCommissioner,stopCommissioner,commissionerItems,openFranchiseSample,excuseSample,ownerAccessHistory,commissionerHistory} from '../src/data/sim_utilities.js';
test('commissioner rehearsal has no default authority and access requires reason before data',()=>{
 assert.equal(COMMISSIONER_SECTIONS.length,8);
 assert.equal(openFranchiseSample('0001','0002',ACCESS_REASONS[0]),null);
 assert.equal(startCommissioner('bad'),false);
 assert.equal(startCommissioner('0001'),true);
 assert.equal(openFranchiseSample('0001','0002',''),null);
 assert.equal(openFranchiseSample('0001','0001',ACCESS_REASONS[0]),null);
 const r=openFranchiseSample('0001','0002',ACCESS_REASONS[0]);
 assert.equal(r.entry.target,'0002');assert.equal(r.protected.length,PROTECTED.length);
 assert.ok(r.protected.every(x=>x.status==='Withheld'));
 assert.deepEqual(Object.keys(r),['franchise','entry','protected']);
 assert.equal(ownerAccessHistory('0002').length,1);
 assert.equal(ownerAccessHistory('0003').length,0);
 assert.equal(commissionerHistory('0002').length,0);
 stopCommissioner();assert.equal(commissionerActive('0001'),false);
 assert.equal(commissionerHistory('0001').length,0);
});
test('commissioner queue is deduplicated; sample excuse records reason and never changes live money',()=>{
 startCommissioner('0001');const items=commissionerItems('0001');
 assert.equal(items.length,new Set(items.map(p=>p.id)).size);
 assert.equal(excuseSample('0001',''),null);
 assert.ok(excuseSample('0001','Sample commissioner review'));
 assert.equal(excuseSample('0001','Sample commissioner review'),null);
 assert.equal(commissionerItems('0001').length,items.length-1);
 assert.match(ownerAccessHistory('0006').at(-1).action,/no actual fine changed/);
 stopCommissioner();
});
test('search allowlist contains only public help guidance',()=>{
 assert.ok(publicHelpIndex().every(r=>r.href.startsWith('#/rules-help?topic=')));
 assert.ok(publicHelpIndex().every(r=>!Object.hasOwn(r,'owner')&&!Object.hasOwn(r,'bid')));
});
