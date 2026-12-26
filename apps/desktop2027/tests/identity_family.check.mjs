import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {REVIEW_ASSETS,REVIEW_FRANCHISES} from '../src/data/identity_review.js';
import {SLOTS,SLOT_FAMILY} from '../src/components/identity/identity.js';
import {stageReview,reviewMatches,reviewFiles} from '../scripts/lib/identity_review.mjs';

test('all 12 franchise families use exact pinned compact, mascot, lockup and banner exports with theme alternatives',()=>{
 assert.equal(Object.keys(REVIEW_FRANCHISES).length,12);
 assert.equal(reviewFiles.length,91);
 assert.deepEqual(Object.keys(SLOT_FAMILY).sort(),Object.keys(SLOTS).sort());
 for(const [id,f] of Object.entries(REVIEW_FRANCHISES)){
  for(const name of ['small','large','primary','lockup','banner'])for(const theme of ['dark','light','hc']){
   const p=f[name][theme].slice(2),a=REVIEW_ASSETS[p];
   assert.ok(a&&p.startsWith('identity/'+id+'-'));
   assert.equal(p.split('-')[1].split('.')[0],a.sha256.slice(0,16));
  }
  assert.match(REVIEW_ASSETS[f.primary.dark.slice(2)].entry,/_mascot_primary\.png$/);
  assert.match(REVIEW_ASSETS[f.lockup.dark.slice(2)].entry,/_lockup\.png$/);
  assert.match(REVIEW_ASSETS[f.banner.dark.slice(2)].entry,/_banner\.png$/);
  assert.match(REVIEW_ASSETS[f.lockup.hc.slice(2)].entry,/_lockup_onecolor\.png$/);
  assert.equal(f.primary.hc,f.large.hc);assert.equal(f.banner.hc,f.lockup.hc);
 }
 assert.equal(SLOT_FAMILY.tableCell,'small');assert.equal(SLOT_FAMILY.homeSpotlight,'primary');
 assert.equal(SLOT_FAMILY.matchupBand,'primary');assert.equal(SLOT_FAMILY.franchiseBanner,'banner');
});
test('private artwork package stages only exact approved entries, including full-size family; no artwork staged without ZIP',()=>{
 const zip=process.env.UPS_IDENTITY_REVIEW_ZIP;
 if(!zip){assert.ok(!reviewMatches([],()=>Buffer.alloc(0)));return;}
 const d=fs.mkdtempSync(path.join(os.tmpdir(),'ups-family-test-'));
 try{
  stageReview(d,zip);
  const names=fs.readdirSync(path.join(d,'identity')).map(n=>'identity/'+n);
  assert.equal(names.length,91);
  assert.ok(reviewMatches(names,p=>fs.readFileSync(path.join(d,p))));
  assert.ok(!reviewMatches(names.slice(1),p=>fs.readFileSync(path.join(d,p))));
 }finally{fs.rmSync(d,{recursive:true,force:true});}
});
