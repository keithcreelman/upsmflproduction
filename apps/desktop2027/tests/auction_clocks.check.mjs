// Whose closing time the live room shows, and that no time of this page's ever refuses a bid: MFL and the room server decide that.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed} from '../src/live_rooms/server_feed.js';
import {auctionFrom,auctionAt,takesBids,whyNotBid} from '../src/live_rooms/auction_model.js';
import {bandFacts,closesHead,closesNote,isMflTime} from '../src/live_rooms/auction_parts.js';
import {AUCTION_RULES} from '../src/live_rooms/rules.js';
const HOUR=3600000,NOON=Date.parse('2027-08-02T16:00:00Z'),TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
const EVENT={id:'faa',opensAt:Date.parse('2027-07-31T16:00:00Z'),lastNominationDay:'2027-08-09',contractDeadline:null,until:null},WHO=new Map([['1',{name:'One',pos:'WR'}],['2',{name:'Two',pos:'RB'}],['3',{name:'Three',pos:'QB'}]]);
const teams=TEAMS.map(team=>({team,roomAtMost:200000,size:14,taxi:0,ir:0,unknownPositions:0,counts:{QB:1,RB:3,WR:3,TE:1,PK:1,PN:1,DL:1,LB:2,DB:1},salary:90000,adjustments:0}));
const N=(player,team,hoursAgo)=>[(NOON-hoursAgo*HOUR)/1000,'N',team,player,1000,null],records=[N('1','0002',23),N('2','0003',10),N('3','0002',25)].sort((a,b)=>a[0]-b[0]);   // left by the estimate: 1h, 14h, one hour past it
const own=(closesAt,more={})=>({team:'0001',maximumsRead:true,maximums:{},yourPushes:[],closesAt,...more}),room=(o,now=NOON)=>auctionFrom({board:{event:EVENT,records,teams},own:o,team:'0001',now,who:WHO});
const line=r=>r.board.open.map(p=>[p.playerId,(p.closesAt-NOON)/HOUR,p.clock??'estimate',p.state]);
test('MFL’s own time is shown, ordered and closed by wherever there is one, even far from the estimate; the rest stay estimates',()=>{
 assert.deepEqual(line(room(null)),[['3',-1,'estimate','closing'],['1',1,'estimate','open'],['2',14,'estimate','open']]);
 const r=room(own({1:NOON+20*HOUR,2:NOON+2*HOUR,3:null}));assert.deepEqual(line(r),[['3',-1,'estimate','closing'],['2',2,'mfl','open'],['1',20,'mfl','open']]);
 assert.equal(r.board.byPlayer.get('1').closesAt,NOON+20*HOUR,'every way of looking him up gives the same time');
 assert.deepEqual([[],[1],[1,2],[2,3]].map(ids=>closesHead(ids.map(i=>r.board.byPlayer.get(String(i)))).sub),['estimate','MFL’s time','MFL’s time','MFL’s time or estimate']);
 const c={model:r,rules:AUCTION_RULES.faa,faa:true,selected:()=>null,known:()=>true,unlisted:()=>[]};assert.equal(bandFacts(c).next.playerId,'2','the band names the player MFL closes next');assert.match(closesNote(c),/^Closing times are MFL’s own\./);assert.match(closesNote({...c,model:room(null)}),/^Closing times are estimates/);
 // MFL still has time on a player whose estimate ran out long ago, so he is open, and one it says has run out is closing before the estimate.
 assert.deepEqual(line(room(own({3:NOON+3*HOUR,1:NOON-60000}))).map(x=>[x[0],x[3]]),[['1','closing'],['3','open'],['2','open']]);
 assert.ok(!isMflTime(room(own({1:NOON+20*HOUR},{maximumsRead:false,maximums:null})).board.byPlayer.get('1')),'a reading that failed leaves no old time behind');
});
test('past the time, estimated or MFL’s, a live room still takes the bid until MFL records the win. The replay doesn’t: there is nobody to ask',()=>{
 for(const o of [own({3:null}),own({}),own({3:NOON-60000}),own(undefined)]){const r=room(o),p=r.board.byPlayer.get('3');assert.equal(p.state,'closing');assert.equal(takesBids(r,p),true);assert.equal(whyNotBid(r,{replay:{faa:{cuts:[]}},player:'3',amount:2000,who:WHO}),null);}
 const won=auctionFrom({board:{event:EVENT,records:[...records,[NOON/1000,'W','0002','3',1000,null]],teams},own:own({3:NOON+HOUR}),team:'0001',now:NOON,who:WHO}),p=won.board.byPlayer.get('3');
 assert.deepEqual([p.state,takesBids(won,p)],['won',false],'a recorded win ends it whatever a clock says');assert.match(whyNotBid(won,{replay:{faa:{cuts:[]}},player:'3',amount:2000,who:WHO}),/isn’t open/);
 const replay={events:{era:{...EVENT,windows:6,rows:[N('1','0002',37)]}},faa:{cuts:[]},era:{pool:[['1','0002']]}},past=auctionAt({replay,id:'era',team:'0001',now:NOON,who:WHO}),q=past.board.byPlayer.get('1');assert.equal(q.state,'closing');assert.equal(takesBids(past,q),false);assert.match(whyNotBid(past,{replay,player:'1',amount:2000,who:WHO}),/time has run out/);
});
test('through the room server: its times reach the board, and its refusal of a player on a roster is said in its own words, sent once',async()=>{
 const WHY='He’s on a roster now, so there’s nothing to bid on.',posts=[],server={ask:async(method,where,body)=>{
  if(where.startsWith('faa/board'))return {status:200,body:{ok:true,status:'ok',version:1,asOf:NOON,mflReadAt:NOON,behind:false,readAgain:{in:42000},board:{event:EVENT,records,teams}}};
  if(where==='faa/mine')return {status:200,body:{ok:true,status:'ok',event:'faa',asOf:NOON,waiting:[],actions:{on:true,why:null},...own({3:null,1:NOON+5*HOUR})}};
  posts.push(body);return {status:409,body:{ok:false,status:'refused',reason:'on_roster',message:WHY}};}};
 const feed=createFeed({server,id:'faa',real:()=>NOON});await feed.look();const r=auctionFrom({board:feed.board,own:feed.own('0001'),team:'0001',now:feed.clock.at,who:WHO});
 assert.deepEqual(line(r).map(x=>[x[0],x[2]]),[['3','estimate'],['1','mfl'],['2','estimate']]);assert.equal(auctionFrom({board:feed.board,own:feed.own('0002'),team:'0002',now:NOON,who:WHO}).board.byPlayer.get('1').clock,undefined,'only on the page of the team that is signed in');
 const end=await feed.desk.submit({id:'request-0001',kind:'bid',team:'0001',target:'3',amount:2000});assert.deepEqual([end.step,end.why,posts.length],['refused',WHY,1]);
});
