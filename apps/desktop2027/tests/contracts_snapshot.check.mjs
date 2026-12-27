import test from 'node:test';
import assert from 'node:assert/strict';
import {recordedAav} from '../src/data/contract_text.js';
import {parseContract,checkedContracts} from '../scripts/lib/contracts_snapshot.mjs';
const p={salary:'5000',contractYear:'2',contractStatus:'Vet-Ext2-FL',contractInfo:'CL 3| TCV 24K| AAV 8K| Y1-5, Y2-5, Y3-14| GTD: 18K| Ext: private text'};
test('recorded contract uses remaining schedule and does not emit raw text',()=>{
 const r=parseContract(p);
 assert.deepEqual(r.salarySchedule,[5000,14000,null]);
 assert.equal(r.tcv,24000);assert.equal(r.endSeason,2027);assert.equal(r.recordedGuarantee,18000);
 assert.ok(!JSON.stringify(r).includes('private text'));
});
test('single-year schedule can be inferred from matching total; no future obligation',()=>{
 const r=parseContract({...p,contractYear:'1',contractInfo:'CL 1| TCV 5K| AAV 5K'});
 assert.deepEqual(r.salarySchedule,[5000,null,null]);assert.equal(r.explicitSchedule,false);
});
test('the average annual value is the one on record, with the season each amount is for; it is never worked out from the salaries',()=>{
 const early={aavSegments:[5000,15000],salarySchedule:[5000,15000,null],remainingYears:2,tcv:20000,term:2};
 assert.deepEqual(recordedAav(early,2026),[{amount:5000,when:'for 2026'},{amount:15000,when:'from 2027'}]);
 assert.deepEqual(recordedAav({aavSegments:[35000],salarySchedule:[14000,56000,null],remainingYears:2},2026),[{amount:35000,when:null}]);
 assert.equal(recordedAav({aavSegments:[]},2026),null);assert.equal(recordedAav(null,2026),null);
});
test('ambiguous guarantee is withheld, rather than silently choosing a value',()=>{
 const r=parseContract({...p,contractInfo:p.contractInfo+'| GTD: 17950'});
 assert.equal(r.recordedGuarantee,null);assert.equal(r.guaranteeAmbiguous,true);
});
test('contract mismatches and unpinned bytes refuse',()=>{
 for(const changes of [{salary:'6000'},{contractYear:'4'},{contractStatus:'unknown'},{contractInfo:'CL 3| TCV 15K| AAV 5K'},{contractInfo:p.contractInfo.replace('24K','25K')}])assert.throws(()=>parseContract({...p,...changes}),/refused/);
 assert.throws(()=>checkedContracts(()=>Buffer.from('{}'),{}),/source digest mismatch/);
});
