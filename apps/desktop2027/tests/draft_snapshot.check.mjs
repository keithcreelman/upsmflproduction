import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE_PINS as P} from './lib/pins_fixture.mjs';
import {reconcileDraft,checkedDraft} from '../scripts/lib/draft_snapshot.mjs';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
// 0001 had another owner before 2020.
const HELD={teamName:(year,id)=>'Team '+id+' of '+year,todaysTeam:(year,id)=>id==='0001'&&year<2020?null:id};
function fixture(){
 const ids=SIM_FRANCHISES.map(f=>f.id).sort(),by_fid=Object.fromEntries(ids.map(id=>[id,{future_picks:[],current_picks:[]}]));
 const old=[];
 for(let round=1;round<=6;round++)for(let i=0;i<ids.length;i++){
  const original=ids[i],holder=round<=5&&(round-1)*12+i<34?ids[(i+1)%12]:original;
  old.push({year:'2027',round,original_owner_fid:original,current_owner_fid:original});
  if(round<=5)by_fid[holder].future_picks.push({year:'2027',round:String(round),original_fid:original,asset_id:'FP_2027_'+round+'_'+original,original_owner_name:'excluded'});
 }
 const history=[],results=[];
 for(let season=2012;season<=2026;season++){
  const n=season<2018?60:season===2018?71:72;
  for(let j=0;j<n;j++){
   const round=Math.floor(j/12)+1,slot=j%12+1,franchise_id=season===2012&&j<20?null:ids[j%12],player_id=String(season*100+j);
   history.push({season,round,slot,franchise_id,player_id,player_name:'Sample Player '+j,position:'QB',owner_name:'excluded'});
   if(season===2026)results.push({round:String(round).padStart(2,'0'),pick:String(slot).padStart(2,'0'),franchise:franchise_id,player:player_id,comments:'excluded'});
  }
 }
 return {assets:{by_fid,meta:{year:'2026',league_id:'74598',generated_at_utc:'2026-12-20T15:26:28.959982+00:00'}},older:{meta:{generated_at_utc:'2026-04-20T21:10:07.161456+00:00'},picks:old},history:{meta:{generated_at_utc:'2026-06-02T13:19:44.823507+00:00'},picks:history},results:{draftResults:{draftUnit:{unit:'LEAGUE',draftPick:results}}}};
}
test('draft inventory: exact pick coverage, stale discrepancies, and matched selections',()=>{
 const d=reconcileDraft(fixture(),P,HELD);
 assert.equal(d.inventory.length,60);assert.equal(d.inventory.filter(p=>p.olderRecordDiffers).length,34);
 assert.equal(d.verifiedSelections,72);assert.equal(d.history.length,1007);
 assert.equal(d.history.filter(p=>p.franchiseId===null).length,20);
 assert.ok(d.inventory.every(p=>p.round<=5&&!Object.hasOwn(p,'slot')&&!Object.hasOwn(p,'tradeable')));
 assert.ok(!JSON.stringify(d).includes('excluded'));
 const pick=(year,id)=>d.history.find(p=>p.year===year&&p.franchiseId===id);
 assert.deepEqual([pick(2019,'0001').teamName,pick(2019,'0001').todaysTeamId,pick(2021,'0001').todaysTeamId],['Team 0001 of 2019',null,'0001']);
 assert.ok(d.history.filter(p=>p.franchiseId===null).every(p=>p.teamName===null&&p.todaysTeamId===null));
 assert.throws(()=>reconcileDraft(fixture(),P),/no ownership register/);
});
test('draft refuses duplicate/missing asset, unknown original ID, mismatched historical result and changed digest',()=>{
 for(const mutate of [r=>r.assets.by_fid['0001'].future_picks.pop(),r=>r.assets.by_fid['0001'].future_picks[0].original_fid='9999',r=>r.results.draftResults.draftUnit.draftPick[0].player='99999',r=>r.history.picks[1].slot=r.history.picks[0].slot]){
  const r=fixture();mutate(r);assert.throws(()=>reconcileDraft(r,P,HELD),/refused/);
 }
 assert.throws(()=>checkedDraft(()=>Buffer.from('{}')),/source digest mismatch/);
});
