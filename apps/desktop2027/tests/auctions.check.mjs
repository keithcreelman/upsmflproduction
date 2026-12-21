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
