// What the auction room says beside the board: one maximum and its parts, the same reasons the room server gives, and what is due today.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {pinned} from './lib/pinned.mjs';
import {standing,mostFor} from '../src/live_rooms/money.js';
import {AUCTION_RULES} from '../src/live_rooms/rules.js';
import {names,auctionEvent} from '../src/live_rooms/replay.js';
import {auctionAt,mostOn,whyNotBid} from '../src/live_rooms/auction_model.js';
import {maximumParts,tracker,dueNow,shortSpan,opensFor,eligibility,ownActivity,leadsHeld,heldBasis,roomAtOpening} from '../src/live_rooms/auction_facts.js';
import {readAuction} from '../src/live_rooms/auction_engine.js';
import * as server from '../../../worker/src/live_rooms/money.js';
const ROOMS=(await pinned(APP)).rooms,WHO=names(ROOMS),TEAM='0008',at=(id,t,more={})=>auctionAt({replay:ROOMS,id,team:TEAM,now:Date.parse(t),who:WHO,...more}),JUL29='2026-07-30T00:00:00Z';
const idOf=name=>ROOMS.players.find(p=>p[1]===name)[0];

test('the page never offers more than the server allows, gives the same maximum when leads count, and refuses the same bids and raises, on 6,000 made-up teams',()=>{
 let seed=11;const rnd=n=>Math.floor((seed=(seed*48271)%2147483647)/2147483647*n),POS=['QB','RB','WR','TE','PK','PN','DL','LB','DB'],some=(n,make)=>Array.from({length:n},make),seen={};
 for(let i=0;i<6000;i++){
  const start=rnd(2)?['QB','QB','RB','RB','WR','WR','TE','RB','WR','PK','PN','DL','DL','LB','LB','DB','DB','DB']:[],roster=some(20+rnd(16),(_,n)=>({pos:start[n]??POS[rnd(9)],status:'ROSTER',salary:1000*(1+rnd(9))})),leading=some(rnd(8),(_,n)=>({playerId:'L'+n,holds:1000*(1+rnd(9)),pos:POS[rnd(9)]})),leads=leading.length>0&&rnd(2)===0,pos=leads?leading[0].pos:POS[rnd(9)],held=leads?leading[0].holds:0;
  const adjustments=1000*rnd(9),stand=standing({roster,adjustments,leading:leading.map(l=>({...l,price:l.holds}))}),room={event:{id:'faa'},rules:AUCTION_RULES.faa,me:{team:TEAM,stand},mine:new Map(leads?[['X',{max:held,leading:true}]]:[]),board:{byPlayer:new Map([['X',{playerId:'X',wonAt:null,state:'open',price:1000}]])},status:()=>leads?'Leading':null};
  const page=mostOn(room,'X',new Map([['X',{pos}]])),theirs=server.mostFor(server.standing({roster,adjustments,leading}),{pos,leads,current:held,rosterLimit:AUCTION_RULES.faa.rosterMost}),say=JSON.stringify({leads,pos,page,theirs});
  assert.equal(page.known,true);assert.equal(theirs.known,true);
  // The server fills a spot with every player a team leads. Until the commissioner rules, the page keeps back more, so it never offers a maximum the server refuses.
  assert.ok(page.most<=theirs.most,say);const counted=mostFor(stand,{pos,leads,current:held,ruling:true});if(!page.code)assert.equal(counted.most,theirs.most,say);if(!stand.leading.length&&!page.code)assert.equal(page.most,theirs.most,say);
  const same={roster_full:'roster_full',over_if_all_won:'roster_full',spots_needed:'spots_needed'}[page.code]??null;
  // Where several reasons apply at once each side may name a different one first; both always refuse.
  if(page.code!=='over_cap'){assert.equal(same===null,theirs.code===null,say);if(leads&&page.code==='roster_full')assert.equal(theirs.code,'roster_full',say);}if(page.code)assert.ok(page.why.length>20);const k=(leads?'raise ':'bid ')+(page.code??'allowed');seen[k]=(seen[k]??0)+1;
 }
 for(const k of ['bid allowed','raise allowed','raise roster_full','raise spots_needed','bid spots_needed','bid over_if_all_won'])assert.ok(seen[k]>20,k+" came up "+seen[k]+" "+JSON.stringify(seen));
});
test('whether a player you lead counts is one switch: off (the approved arithmetic) keeps $3,000 back for Devin Bush, on keeps less, and only the reserve and the 35 move',()=>{
 const room=at('faa',JUL29),id=idOf('Devin Bush'),stand=room.me.stand,ask=ruling=>mostFor(stand,{pos:'LB',ruling}),x=maximumParts(room,id,WHO);
 assert.deepEqual([x.limit,x.spent,x.held,x.reserve,x.most],[300000,256000,18000,3000,23000]);assert.equal(x.needs,'LB 2 · DB 2');assert.equal(x.effect,'Fills 1 LB spot. Money kept back goes from $4,000 to $3,000.');
 assert.deepEqual([ask(undefined).reserve,ask(false).reserve,ask(true).reserve],[3000,3000,1000]);assert.deepEqual([ask(false).most,ask(true).most],[23000,25000]);
 const s={...stand,size:30,withLeads:35};assert.equal(mostFor(s,{pos:'LB',ruling:true}).code,'over_if_all_won');assert.equal(mostFor(s,{pos:'LB'}).code,'over_if_all_won','until the ruling the 35 still counts them');assert.equal(mostFor({...s,counts:{...s.counts,LB:3,DB:3}},{pos:'LB',ruling:false}).code,null);
});
test('34 on the roster and leading one: a second bid is refused today by the page and by the server alike, and the words say “if you won”. Both answers to the open ruling are here',()=>{
 const start=['QB','QB','RB','RB','WR','WR','TE','RB','WR','PK','PN','DL','DL','LB','LB','DB','DB','DB'],team=(n,leads)=>({roster:Array.from({length:n},(_,i)=>({pos:start[i]??'WR',status:'ROSTER',salary:1000})),adjustments:0,leading:Array.from({length:leads},(_,i)=>({playerId:'L'+i,pos:'WR',holds:2000,price:2000}))});
 const page=(n,leads,ruling)=>mostFor(standing(team(n,leads)),{pos:'WR',ruling}),theirs=(n,leads)=>server.mostFor(server.standing(team(n,leads)),{pos:'WR',leads:false,current:0,rosterLimit:AUCTION_RULES.faa.rosterMost}).code;
 // Not ruled yet: both sides count him, so the page never refuses what the server would take, and never offers what it would refuse.
 for(const [n,leads,no] of [[34,0,false],[34,1,true],[33,1,false],[33,2,true]]){assert.equal(page(n,leads).code!==null,no,n+' and '+leads);assert.equal(theirs(n,leads)!==null,no,'server '+n+' and '+leads);}
 assert.equal(page(34,1).why,'If you won him and everyone you lead or have a bid waiting on, you’d have 36 players. The most is 35.');
 // Ruled that a lead counts: the same. Ruled that it doesn't: the page takes the second bid, and the server's own switch (rules.js there) has to change with it.
 assert.equal(page(34,1,true).code,'over_if_all_won');assert.equal(page(34,1,false).code,null);
});
test('the Expired Rookie Auction says what room the team took into the Free Agent Auction, from that auction’s own record',()=>{
 assert.deepEqual(roomAtOpening(ROOMS,TEAM,WHO),{at:Date.parse('2026-07-25T16:00:00Z'),room:196000});
});
test('a raise the server would refuse is refused on the page with the reason, before anything is pressed',()=>{
 const room=at('faa',JUL29),lead=room.board.open.find(p=>p.leader===TEAM);assert.equal(whyNotBid(room,{replay:ROOMS,player:lead.playerId,amount:lead.price+1000,who:WHO}),null);
 const s=room.me.stand,plus=c=>({...c,LB:c.LB+3,DB:c.DB+3}),past={...room,me:{...room.me,stand:{...s,size:33,withLeads:33+s.leading.length,counts:plus(s.counts),countsIfWon:plus(s.countsIfWon)}}},why=whyNotBid(past,{replay:ROOMS,player:lead.playerId,amount:lead.price+1000,who:WHO});
 assert.match(why,/can’t raise now.*you’d have 38 players, and the most is 35/);assert.equal(maximumParts(past,lead.playerId,WHO),null);
});
test('the parts of the maximum add up to it, for every open player and every team',()=>{
 for(const team of ['0001','0004','0008','0012']){const room=auctionAt({replay:ROOMS,id:'faa',team,now:Date.parse(JUL29),who:WHO});let n=0;
  for(const p of room.board.open){const most=mostOn(room,p.playerId,WHO),x=maximumParts(room,p.playerId,WHO);if(!x){assert.ok(!most.known||most.code);continue;}assert.equal(Math.max(0,x.limit-x.spent-x.held-x.reserve),most.most);assert.match(x.effect,/Money kept back/);n++;}assert.ok(n||room.me.stand.available===null,team);}
});
test('a team’s own hidden maximum counts in full in its own money, a raise replaces it, and nobody else sees it',()=>{
 const id=idOf('Devin Bush'),other=idOf('Jake Tonges'),t=Date.parse(JUL29)/1000-60,plain=at('faa',JUL29),bid=max=>at('faa',JUL29,{bids:[{at:t,playerId:id,max}]});
 const before=mostOn(plain,other,WHO).most,room=bid(9000),p=room.board.byPlayer.get(id);assert.equal(p.leader,TEAM);assert.ok(p.price<9000,'the public price is less than the maximum');
 const x=maximumParts(room,other,WHO),was=maximumParts(plain,other,WHO);assert.equal(x.held-was.held,9000);assert.ok(mostOn(room,other,WHO).most<=before-9000+1000);
 const more=at('faa',JUL29,{bids:[{at:t,playerId:id,max:9000},{at:t+10,playerId:id,max:12000}]});assert.equal(maximumParts(more,other,WHO).held-was.held,12000,'the raise replaces the 9,000');
 assert.equal(mostOn(room,id,WHO).most,mostOn(bid(12000),id,WHO).most,'on himself what he already holds comes back');
 const theirs=room.teams.filter(f=>f.team!==TEAM).map(f=>f.stand.committed);assert.deepEqual(theirs,plain.teams.filter(f=>f.team!==TEAM).map((f,i)=>f.team===plain.board.byPlayer.get(id).leader?theirs[i]:f.stand.committed));
});
test('the tracker matches the 2026 log at 8 PM on July 29, and a day still open is never called a miss',()=>{
 const room=at('faa',JUL29),rows=tracker(room),of=f=>rows.find(r=>r.team===f);assert.deepEqual([of('0008').used,of('0008').won,of('0008').wonFor,of('0001').won,of('0001').wonFor],[2,8,165000,10,117000]);
 for(const r of rows){assert.ok(['made','optional','open'].includes(r.need.state));if(r.need.state==='open')assert.ok(r.left>0);}
 assert.equal(of('0001').need.state,'optional','it can field a lineup, so a second one isn’t required');assert.equal(of('0003').need.left,1);
 const over=tracker(at('faa','2026-08-04T16:00:00Z'));assert.ok(over.every(r=>r.need===null&&r.left===0));
});
test('the Expired Rookie Auction asks for nothing: no required nominations and no maximum',()=>{
 const room=at('era','2026-05-27T00:00:00Z');assert.equal(room.window.number,4);assert.equal(dueNow(room).due,0);assert.match(dueNow(room).text,/no nomination obligation/);assert.equal(mostOn(room,room.board.open[0].playerId,WHO),null);
 for(const r of tracker(room)){assert.equal(r.byWindow.length,6);assert.equal(r.byWindow.reduce((a,b)=>a+b),r.made);assert.equal(r.need,null);}
});
test('only a nomination that is due counts as an action; open lineup spots and being outbid are information',()=>{
 const due=dueNow(at('faa','2026-07-29T05:00:00Z'));assert.equal(due.tone,'due');assert.match(due.text,/by midnight ET/);const done=dueNow(at('faa',JUL29));assert.deepEqual([done.due,done.tone,done.spots],[0,'done','LB 2 · DB 2']);
});
test('a contract that isn’t on record is its own answer: ask the commissioner, not yes and not no',()=>{
 const room=at('faa',JUL29),free=ROOMS.faa.free[0],cut=x=>({...ROOMS,faa:{...ROOMS.faa,cuts:[[Date.parse('2026-06-01T16:00:00Z')/1000,TEAM,free,x]]}});
 assert.equal(eligibility(room,cut(null),free).state,'ask');assert.match(eligibility(room,cut(null),free).why,/Ask the commissioner/);assert.equal(eligibility(room,cut(true),free).state,'no');
});
test('this team’s own activity uses the approved words, and every win in it is a win MFL recorded',()=>{
 for(const [id,end] of [['faa','2026-08-06T00:00:00Z'],['era','2026-05-31T00:00:00Z']]){const room=at(id,end),rows=ownActivity(room,TEAM);assert.ok(rows.every(r=>['nominated','placed','outbid','won','notWon'].includes(r.word)));assert.equal(rows.filter(r=>r.word==='won').length,room.me.won.length);assert.ok(rows.every((r,i)=>!i||r.at<=rows[i-1].at));}
 assert.deepEqual(['faa','era'].map(id=>at(id,id==='faa'?'2026-08-06T00:00:00Z':'2026-05-31T00:00:00Z').board.settled.length),[182,14]);
});
test('spans and open spots read the way the board shows them',()=>{
 assert.deepEqual([shortSpan(66*60000),shortSpan(30000),shortSpan(12*60000),shortSpan(51*3600000),shortSpan(NaN)],['1h 06m','under 1m','12m','2d 03h','Not available']);
 const s=at('faa',JUL29).me.stand;assert.deepEqual([opensFor(s,'LB'),opensFor(s,'QB'),opensFor(null,'LB')],['LB 2 open','',null]);assert.ok(auctionEvent(ROOMS,'faa').lastNominationDay);
});

test('the closing time is the rule: 24 or 36 hours after the leader last changed. MFL closed all 196 of the 2026 auctions within 20 minutes after it, never before',()=>{
 let n=0;for(const id of ['faa','era']){const event=auctionEvent(ROOMS,id),rows=ROOMS.events[id].rows;
  for(const w of rows.filter(r=>r[1]==='W')){const own=rows.filter(r=>r[3]===w[3]&&r[1]!=='W'&&r[0]<=w[0]);let lead=null,since=0;for(const r of own)if(r[2]!==lead){lead=r[2];since=r[0];}
   const shown=readAuction(own,{event,now:since*1000}).byPlayer.get(w[3]).closesAt,late=w[0]*1000-shown;assert.equal(shown,since*1000+AUCTION_RULES[id].clock,w[3]);assert.ok(late>=0&&late<20*60000,w[3]+' '+late/60000);n++;}}
 assert.equal(n,196);
 // Zach Charbonnet: nominated 11:56 AM on Monday, raised four times that day without a change of leader, won at 12:01 AM on Wednesday.
 const room=at('era','2026-05-27T00:00:00Z');assert.equal(shortSpan(room.board.byPlayer.get(idOf('Zach Charbonnet')).closesAt-room.now),'3h 56m');
});
test('a salary that isn’t on record is never counted as nothing: no maximum, and the page names the player',()=>{
 const last=ROOMS.faa.opening.findIndex(o=>o[0]===TEAM&&o[1]===idOf('Puka Nacua')),opening=ROOMS.faa.opening.map((o,i)=>i===last?[...o.slice(0,3),null,o[4]]:o),replay={...ROOMS,faa:{...ROOMS.faa,opening,salaries:ROOMS.faa.salaries.filter(s=>s[1]!==idOf('Puka Nacua'))}};
 const room=auctionAt({replay,id:'faa',team:TEAM,now:Date.parse(JUL29),who:WHO}),most=mostOn(room,idOf('Devin Bush'),WHO);assert.equal(most.known,false);assert.match(most.why,/No salary on record for Puka Nacua/);assert.equal(maximumParts(room,idOf('Devin Bush'),WHO),null);
 assert.deepEqual(at('faa',JUL29).unpriced,[]);
});
test('the words beside this team’s leading bids follow where the amounts came from: the public price in the replay, its own maximums in a live room',()=>{
 const id=idOf('Devin Bush'),t=Date.parse(JUL29)/1000-60,plain=maximumParts(at('faa',JUL29),idOf('Jake Tonges'),WHO),mixed=maximumParts(at('faa',JUL29,{bids:[{at:t,playerId:id,max:9000}]}),idOf('Jake Tonges'),WHO);
 assert.deepEqual([plain.heldOn,plain.heldAtPrice,mixed.heldOn,mixed.heldAtPrice],[5,5,6,5]);
 assert.match(heldBasis(5,5,false,'2026'),/at the price everyone can see: the 2026 record has no private maximums$/);assert.match(heldBasis(5,0,true,'2027'),/at your own maximums$/);assert.match(heldBasis(6,5,false,'2026'),/where they’re known; 5 at the price/);assert.match(heldBasis(2,2,true,'2027'),/couldn’t be read/);
 assert.deepEqual(leadsHeld(at('era','2026-05-27T00:00:00Z')),{on:2,atPrice:2,total:5000});
});
