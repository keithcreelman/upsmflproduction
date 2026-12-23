import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAuction,spending,validateBid,rehearseBid,checkBid,myStatus,availableNominations,nominate,franchiseTracker} from '../src/data/sim_auctions.js';
test('sample proxy replace, release and private scope',()=>{
 const m=makeAuction('0001'),r=m.rows[0],before=spending(m).available;
 assert.equal(rehearseBid(m,r.key,6000).receipt,'Bid placed');
 assert.equal(spending(m).available,before-1000);
 assert.equal(r.bid,2000);
 assert.equal(rehearseBid(m,r.key,7000,'outbid').receipt,'Bid placed');
 assert.equal(myStatus(m,r),'Outbid');assert.equal(m.maxima.has(r.key),false);
 assert.equal(spending(m).available,before+5000);
 assert.equal(makeAuction('0002').maxima.get(r.key),5000);
});
test('sample bid validation and unconfirmed recovery',()=>{
 const m=makeAuction('0001'),r=m.rows[1];
 for(const a of [NaN,3500,100000])assert.ok(validateBid(m,r.key,a));
 assert.equal(rehearseBid(m,r.key,5000,'unconfirmed').receipt,'Not confirmed');
 assert.equal(spending(m).available,null);assert.ok(validateBid(m,r.key,6000));
 assert.equal(checkBid(m,false),true);assert.equal(m.maxima.has(r.key),false);
 rehearseBid(m,r.key,5000,'unconfirmed');assert.equal(checkBid(m,true),true);
 assert.equal(m.maxima.get(r.key),5000);assert.equal(checkBid(m,true),false);
});
test('sample nomination allowance, duplicate protection and complete tracker',()=>{
 const m=makeAuction('0001');let p=availableNominations(m)[0];
 assert.equal(nominate(m,p.key),true);assert.equal(nominate(m,p.key),false);
 p=availableNominations(m)[0];assert.equal(nominate(m,p.key),true);
 assert.equal(nominate(m,availableNominations(m)[0].key),false);
 assert.equal(franchiseTracker(m).length,12);
});
// ---------- with league data ----------
import {auctionWins,totals,byTeam,byPosition,byDay,teamStanding} from '../src/components/auction/auction_model.js';
const at=Date.parse('2026-07-27T03:30:00Z')/1000; // still July 26 in the league's time zone
const log={players:[{playerId:'1',name:'One'},{playerId:'2',name:'Two'},{playerId:'3',name:'Three'}],rows:[
 {at,kind:'freeAgentAuction',franchiseId:'0001',added:['p1'],removed:[],amount:5000},{at:at+86400,kind:'freeAgentAuction',franchiseId:'0001',added:['p2'],removed:[],amount:1000},
 {at,kind:'expiredRookieAuction',franchiseId:'0002',added:['p3'],removed:[],amount:null},{at,kind:'trade',franchiseId:'0002',added:['p1'],removed:[],amount:null}]};
const index={byId:new Map([['1',{id:'1',name:'One',pos:'QB',franchiseId:'0001'}],['2',{id:'2',name:'Two',pos:'RB',franchiseId:null}]])};
test('auction results: only the chosen auction, totals by team, position and Eastern day',()=>{
 const wins=auctionWins(log,index,'freeAgentAuction');
 assert.deepEqual(wins.map(w=>[w.name,w.pos,w.amount]),[['One','QB',5000],['Two','RB',1000]]);
 const t=totals(wins);assert.deepEqual([t.won,t.spent,t.average,t.top.name,t.low,t.atLow],[2,6000,3000,'One',1000,1]);
 const teams=byTeam(wins,['0001','0002']);assert.deepEqual([teams[0].franchiseId,teams[0].won,teams[0].spent,teams[1].won],['0001',2,6000,0]);
 assert.deepEqual(byPosition(wins,['QB','RB','WR']).map(r=>r.pos),['QB','RB']);
 assert.deepEqual(byDay(wins).map(d=>[d.date,d.won]),[['2026-07-26',1],['2026-07-27',1]]);
});
test('auction results: one unknown bid makes the total unknown, never smaller',()=>{
 const wins=auctionWins(log,index,'expiredRookieAuction');
 assert.equal(wins[0].player,null);assert.equal(wins[0].name,'Three');
 const t=totals([...wins,...auctionWins(log,index,'freeAgentAuction')]);
 assert.equal(t.spent,null);assert.equal(t.average,null);assert.equal(t.top.amount,5000);
});
test('where a team stands: no contracts recorded means unknown, not zero players',()=>{
 const s=teamStanding({season:2026,contracts:{rows:[],summaries:[]}},'0001');
 assert.equal(s.signed,null);assert.equal(s.ending,null);assert.equal(s.next.room,null);
});
