// Whose team is on the screen is never mixed up with who is reading (approved Home board f08 and Shell board f08).
import test from 'node:test';
import assert from 'node:assert/strict';
import {viewerOf,bandFor,TEAM_PAGES,PRIVATE_TO_OWNER} from '../src/core/viewer.js';
const who=(fid,state='signed_in')=>({signedIn:state==='signed_in',fid,state}),at=(o)=>viewerOf({league:true,franchiseId:'0001',...o});
test('nobody is taken for the owner of the team a page happens to draw',()=>{
 assert.deepEqual({...at({session:who('','signed_out')})},{mode:'out',me:'',team:'0001',checking:false});
 assert.equal(at({session:null}).mode,'out');assert.equal(at({session:who('','signed_out'),looking:true}).mode,'guest');
 assert.deepEqual({...at({session:who('','checking')})},{mode:'out',me:'',team:'0001',checking:true});
 assert.equal(at({session:who('','not_connected')}).mode,'out');assert.equal(viewerOf({league:false,franchiseId:'0001'}).mode,'sample');
});
test('an owner reading another team stays who they are; their own team is theirs however they came to it',()=>{
 assert.deepEqual({...at({session:who('0008')})},{mode:'viewing',me:'0008',team:'0001',checking:false});
 for(const looking of [true,false])assert.equal(at({session:who('0001'),looking}).mode,'own');
 // a sign-in that names no team is nobody's
 assert.equal(at({session:who('')}).mode,'out');
});
test('the band is on every page of a viewed team, and signed out on pages that draw one',()=>{
 const v=at({session:who('0008')}),out=at({session:null});
 for(const p of ['home','league','commissioner',...TEAM_PAGES])assert.equal(bandFor(v,p),'viewing');
 for(const p of TEAM_PAGES)assert.equal(bandFor(out,p),'out');assert.equal(bandFor(out,'home'),null);assert.equal(bandFor(at({session:who('0001')}),'home'),null);
 assert.equal(bandFor(at({session:who('','checking')}),'front-office'),null,'nothing is said before the sign-in is known');
 assert.ok(PRIVATE_TO_OWNER.some(x=>/blind bids, and how many/i.test(x)));
});
