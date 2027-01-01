// League moves: the log must replay exactly to the rosters, or nothing is shown. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE_PINS as P} from './lib/pins_fixture.mjs';
import {reconcileTransactions,tradeAsset,REF} from '../scripts/lib/transactions_snapshot.mjs';
import {moveTitle,moveLines,seenBy,tradedPicks,pickLabel} from '../src/components/standings/transactions_verified.js';
import {validateProjection} from '../scripts/lib/hosted_snapshot.mjs';
const ids=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
const at=s=>String(Date.parse(s)/1000);
function world(){
 const t=(type,when,franchise,rest)=>({type,timestamp:at(when),franchise,...rest});
 const log=[ // newest first, as MFL sends it
  t('BBID_AUTO_PROCESS_WAIVERS','2026-12-01T14:00:00Z','',{transaction:''}),
  t('BBID_WAIVER','2026-12-01T14:00:00Z','0001',{transaction:'11,|4000|12,'}),
  t('TRADE','2026-11-20T14:00:00Z','0002',{franchise1_gave_up:'13,FP_0002_2027_4,',franchise2:'0001',franchise2_gave_up:'14,BB_6000,',expires:'1',comments:'a private message'}),
  t('TRADE','2026-11-19T14:00:00Z','0004',{franchise1_gave_up:'15,',franchise2:'0002',franchise2_gave_up:',',expires:'1',by_commish:'1'}),
  t('IR','2026-10-02T14:00:00Z','0003',{activated:'',deactivated:'16,'}),
  t('TAXI','2026-10-01T14:00:00Z','0003',{promoted:'16,',demoted:'17,'}),
  t('AUCTION_WON','2026-07-26T16:00:00Z','0002',{transaction:'13|9000|'}),
  t('AUCTION_BID','2026-07-25T16:00:00Z','0002',{transaction:'13|9000|Sample Team forced bid increase'}),
  t('AUCTION_WON','2026-07-15T16:00:00Z','0005',{transaction:'18|2000|'}),
  t('TAXI','2026-06-20T14:00:00Z','0003',{promoted:'',demoted:'16,'}),
  t('FREE_AGENT','2026-06-10T16:00:00Z','0001',{transaction:'12,|19,'}),
  t('AUCTION_WON','2026-05-27T16:00:00Z','0004',{transaction:'15|1000|'}),
  t('TRADE','2026-05-24T23:00:00Z','0008',{franchise1_gave_up:'DP_0_3,',franchise2:'0003',franchise2_gave_up:'20,',expires:'1'}),
  t('LOAD_ROSTERS','2026-04-01T16:00:00Z','0001',{transaction:'14,|',by_commish:'1'})];
 const on=(playerId,franchiseId,rosterStatus='ROSTER')=>({playerId,franchiseId,rosterStatus,name:'Rostered '+playerId,position:'QB'});
 return {raw:{transactions:{transactions:{transaction:log}},results:{draftResults:{draftUnit:{draftPick:[{round:'01',pick:'04',franchise:'0003',player:'16',timestamp:at('2026-05-24T23:05:00Z')}]}}},
   directory:{players:{player:['12','19'].map(id=>({id,name:'Last'+id+', First',position:'WR'}))}}},
  snapshot:{rows:ids.map(franchiseId=>({franchiseId})),rosters:{rows:[on('11','0001'),on('13','0001'),on('14','0002'),on('15','0002'),on('16','0003','INJURED_RESERVE'),on('17','0003','TAXI_SQUAD'),on('20','0008')]},
   draft:{inventory:ids.flatMap(id=>[1,2,3,4,5].map(round=>({year:2027,round,originalFranchiseId:id,holderFranchiseId:id==='0002'&&round===4?'0001':id})))},
   calendar:{rows:[{season:2026,key:'expiredRookieAuction',basis:'recorded',start:'2026-05-25',end:'2026-05-29'},{season:2026,key:'freeAgentAuction',basis:'recorded',start:'2026-07-25',end:'2026-08-04'}]}}};
}
const tx=w=>w.raw.transactions.transactions.transaction,run=w=>reconcileTransactions(w.raw,w.snapshot,P);
test('moves keep MFL’s order, read as plain records, and leave out bids, messages and lock records',()=>{
 const t=run(world());
 assert.deepEqual(t.rows.map(r=>r.kind),['blindBid','trade','trade','ir','taxi','freeAgentAuction','taxi','freeAgent','expiredRookieAuction','draft','trade','commissioner']);
 assert.deepEqual(t.rows[1],{at:Number(at('2026-11-20T14:00:00Z')),kind:'trade',franchiseId:'0002',partnerId:'0001',added:['p14','m6000'],removed:['p13','f2027-4-0002'],amount:null,byCommissioner:false});
 assert.deepEqual([t.rows[2].added,t.rows[2].byCommissioner],[[],true]);
 assert.equal(t.bidsNotListed,1);assert.deepEqual([t.otherAuctionWins,t.otherAuctionFrom,t.otherAuctionTo],[1,'2026-07-15','2026-07-15']);
 assert.doesNotMatch(JSON.stringify(t),/private message|forced bid|expires/);
 assert.deepEqual(t.players.find(p=>p.playerId==='12'),{playerId:'12',name:'First Last12',position:'WR'});
});
test('one move that does not fit the rosters, statuses, picks or auctions refuses the whole log',()=>{
 const bad={
  'a rostered player with no such add':w=>w.snapshot.rosters.rows[0].franchiseId='0005',
  'wrong roster status':w=>w.snapshot.rosters.rows.find(p=>p.playerId==='16').rosterStatus='ROSTER',
  'a released player still rostered':w=>w.snapshot.rosters.rows.push({playerId:'12',franchiseId:'0004',rosterStatus:'ROSTER',name:'X',position:'QB'}),
  'pick held by someone else':w=>w.snapshot.draft.inventory.find(p=>p.originalFranchiseId==='0002'&&p.round===4).holderFranchiseId='0003',
  'a missing pick trade':w=>w.snapshot.draft.inventory.find(p=>p.originalFranchiseId==='0009').holderFranchiseId='0001',
  'traded slot used by another franchise':w=>w.raw.results.draftResults.draftUnit.draftPick[0].franchise='0006',
  'outside auction reached a roster':w=>w.snapshot.rosters.rows.push({playerId:'18',franchiseId:'0005',rosterStatus:'ROSTER',name:'X',position:'QB'}),
  'missing trade':w=>tx(w).splice(2,1),'unknown record type':w=>tx(w)[1].type='WAIVER','unknown franchise':w=>tx(w)[1].franchise='0013',
  'amount with cents':w=>tx(w)[1].transaction='11,|4000.5|12,','unknown asset':w=>tx(w)[2].franchise1_gave_up='13,XX_1,','roster load without the commissioner':w=>delete tx(w).at(-1).by_commish,
  'auction dates not recorded':w=>w.snapshot.calendar.rows.pop(),'no log':w=>w.raw.transactions.transactions.transaction=[]};
 assert.ok(run(world()),'the unmodified log is accepted, so each refusal below is caused by its one change');
 for(const [why,mutate] of Object.entries(bad)){const w=world();mutate(w);assert.throws(()=>run(w),/refused/,why);}
});
test('MFL counts a current pick from zero; a future pick keeps its original franchise',()=>{
 assert.deepEqual(['DP_0_3','DP_5_11','FP_0006_2027_1','BB_15000','17030'].map(x=>tradeAsset(x,2026)),['d2026-1-04','d2026-6-12','f2027-1-0006','m15000','p17030']);
 for(const x of ['DP_6_0','DP_0_12','FP_0013_2027_1','FP_0001_2027_7','BB_0','BB_1.5','',' 1'])assert.throws(()=>tradeAsset(x,2026),/refused/,x);
 assert.equal(REF.test('p1<b>'),false);assert.equal(pickLabel('d2026-1-04'),'2026 pick 1.04');
});
test('wording: each side of a trade, an empty side, prices only where recorded, and pick paths',()=>{
 const w=world(),t=run(w),[bid,trade,oneSided]=t.rows;
 assert.equal(moveTitle(bid),'Blind bid won · $4,000');assert.equal(moveTitle(t.rows[7]),'Free agent added, player released');
 assert.deepEqual(moveLines(trade),[['Received',['p14','m6000']],['Sent',['p13','f2027-4-0002']]]);
 const other=seenBy(trade,'0001');assert.deepEqual([other.franchiseId,other.partnerId,other.added],['0001','0002',['p13','f2027-4-0002']]);assert.equal(seenBy(trade,'0002'),trade);
 assert.deepEqual(moveLines(oneSided),[['Received',[]],['Sent',['p15']]]);
 assert.deepEqual(moveLines(t.rows[3]),[['Placed on IR',['p16']]]);assert.deepEqual(moveLines(t.rows[4]),[['Moved to taxi',['p17']],['Promoted',['p16']]]);
 const picks=tradedPicks(t,w.snapshot.draft);assert.deepEqual(picks.map(p=>[p.ref,p.start,p.holder,p.agrees,p.selected?.playerId??null]),[['f2027-4-0002','0002','0001',true,null],['d2026-1-04','0008','0003',true,'16']]);
 assert.throws(()=>validateProjection({transactions:t}),/refused/);
});
