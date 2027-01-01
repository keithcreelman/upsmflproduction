// What the auction room says beside the board: one maximum and its parts, the same reasons the room server gives, and what is due today.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {pinned} from './lib/pinned.mjs';
import {standing,mostFor,LEADS_RULING} from '../src/live_rooms/money.js';
import {AUCTION_RULES} from '../src/live_rooms/rules.js';
import {names,auctionEvent,cutBlock} from '../src/live_rooms/replay.js';
import {auctionAt,mostOn,whyNotBid,whyNotStart,startOn} from '../src/live_rooms/auction_model.js';
import {maximumParts,tracker,dueNow,shortSpan,opensFor,eligibility,ownActivity,pushedOver,pushedNote,leadsHeld,heldBasis,roomAtOpening} from '../src/live_rooms/auction_facts.js';
import {readAuction} from '../src/live_rooms/auction_engine.js';
import * as server from '../../../worker/src/live_rooms/money.js';
const ROOMS=(await pinned(APP)).rooms,WHO=names(ROOMS),TEAM='0008',at=(id,t,more={})=>auctionAt({replay:ROOMS,id,team:TEAM,now:Date.parse(t),who:WHO,...more}),JUL29='2026-07-30T00:00:00Z';
const idOf=name=>ROOMS.players.find(p=>p[1]===name)[0];

test('the page never offers more than the server allows, gives the same maximum when leads count, refuses the same bids, and allows a raise with a warning, on 6,000 made-up teams',()=>{
 let seed=11;const rnd=n=>Math.floor((seed=(seed*48271)%2147483647)/2147483647*n),POS=['QB','RB','WR','TE','PK','PN','DL','LB','DB'],some=(n,make)=>Array.from({length:n},make),seen={};
 for(let i=0;i<6000;i++){
  const start=rnd(2)?['QB','QB','RB','RB','WR','WR','TE','RB','WR','PK','PN','DL','DL','LB','LB','DB','DB','DB']:[],roster=some(20+rnd(16),(_,n)=>({pos:start[n]??POS[rnd(9)],status:'ROSTER',salary:1000*(1+rnd(9))})),leading=some(rnd(8),(_,n)=>({playerId:'L'+n,holds:1000*(1+rnd(9)),pos:POS[rnd(9)]})),leads=leading.length>0&&rnd(2)===0,pos=leads?leading[0].pos:POS[rnd(9)],held=leads?leading[0].holds:0;
  const adjustments=1000*rnd(9),stand=standing({roster,adjustments,leading:leading.map(l=>({...l,price:l.holds}))}),room={event:{id:'faa'},rules:AUCTION_RULES.faa,me:{team:TEAM,stand},mine:new Map(leads?[['X',{max:held,leading:true}]]:[]),board:{byPlayer:new Map([['X',{playerId:'X',wonAt:null,state:'open',price:1000}]])},status:()=>leads?'Leading':null};
  const page=mostOn(room,'X',new Map([['X',{pos}]])),theirs=server.mostFor(server.standing({roster,adjustments,leading}),{pos,leads,current:held,rosterLimit:AUCTION_RULES.faa.rosterMost}),say=JSON.stringify({leads,pos,page,theirs});
  assert.equal(page.known,true);assert.equal(theirs.known,true);
  // A raise adds nobody, so the others a team leads never refuse it: the page allows it and warns. The room server does the same in its newest version; the copy of it on this
  // branch still refuses, so that one case is checked by itself. Every other comparison below is as it was.
  if(leads&&!page.code&&theirs.code){assert.match(page.warn,/^If you win everyone you lead, you’d /,say);assert.ok(stand.size<AUCTION_RULES.faa.rosterMost,say);seen['raise warned']=(seen['raise warned']??0)+1;continue;}
  // The server fills a spot with every player a team leads. Until the commissioner rules, the page keeps back more, so it never offers a maximum the server refuses.
  assert.ok(page.most<=theirs.most,say);const counted=mostFor(stand,{pos,leads,current:held,ruling:true});if(!page.code)assert.equal(counted.most,theirs.most,say);if(!stand.leading.length&&!page.code)assert.equal(page.most,theirs.most,say);
  const same={roster_full:'roster_full',over_if_all_won:'roster_full',spots_needed:'spots_needed'}[page.code]??null;
  // Where several reasons apply at once each side may name a different one first; both always refuse.
  if(page.code!=='over_cap'){assert.equal(same===null,theirs.code===null,say);if(leads&&page.code==='roster_full')assert.equal(theirs.code,'roster_full',say);}if(page.code)assert.ok(page.why.length>20);const k=(leads?'raise ':'bid ')+(page.code??'allowed');seen[k]=(seen[k]??0)+1;
 }
 for(const k of ['bid allowed','raise allowed','raise warned','raise roster_full','raise spots_needed','bid spots_needed','bid over_if_all_won'])assert.ok(seen[k]>20,k+" came up "+seen[k]+" "+JSON.stringify(seen));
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
 // Ruled that a lead counts: the same. Ruled that it doesn't: the page takes the second bid, and the room server's own LEADS_RULING has to change with it.
 assert.equal(page(34,1,true).code,'over_if_all_won');assert.equal(page(34,1,false).code,null);
});
test('the Expired Rookie Auction says what room the team took into the Free Agent Auction, from that auction’s own record',()=>{
 assert.deepEqual(roomAtOpening(ROOMS,TEAM,WHO),{at:Date.parse('2026-07-25T16:00:00Z'),room:196000});
});
test('a raise on someone a team already leads adds nobody: it is allowed past 35 with a warning, and refused only when his own spot is gone',()=>{
 const room=at('faa',JUL29),lead=room.board.open.find(p=>p.leader===TEAM);assert.equal(whyNotBid(room,{replay:ROOMS,player:lead.playerId,amount:lead.price+1000,who:WHO}),null);
 const s=room.me.stand,plus=c=>({...c,LB:c.LB+3,DB:c.DB+3}),past={...room,me:{...room.me,stand:{...s,size:33,withLeads:33+s.leading.length,counts:plus(s.counts),countsIfWon:plus(s.countsIfWon)}}},why=whyNotBid(past,{replay:ROOMS,player:lead.playerId,amount:lead.price+1000,who:WHO});
 assert.equal(why,null);const most=mostOn(past,lead.playerId,WHO);assert.equal(most.code,null);assert.equal(most.warn,'If you win everyone you lead, you’d have 38 players. The most is 35.');assert.equal(maximumParts(past,lead.playerId,WHO).most,most.most);
 // A new bid at the same moment is still refused, and so is a raise once the roster itself is full.
 const other=room.board.open.find(p=>p.leader!==TEAM);assert.match(whyNotBid(past,{replay:ROOMS,player:other.playerId,amount:other.price+1000,who:WHO}),/you’d have 39 players\. The most is 35/);
 const full={...past,me:{...past.me,stand:{...past.me.stand,size:35,withLeads:35+s.leading.length}}};assert.match(whyNotBid(full,{replay:ROOMS,player:lead.playerId,amount:lead.price+1000,who:WHO}),/Your roster is full at 35/);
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

// ---------- the 2026 salaries, each change at its own time ----------
const mostThen=(team,name,t)=>{const id=idOf(name);return mostOn(auctionAt({replay:ROOMS,id:'faa',team,now:Date.parse(t),who:WHO}),id,WHO);};
test('Malik Willis, July 29: the room follows Nico Collins’s new contract from the second it was made, so the winning team’s bids were within its maximum',()=>{
 const id=idOf('Malik Willis'),bids=ROOMS.events.faa.rows.filter(r=>r[2]==='0002'&&r[3]===id&&r[1]==='B');assert.ok(bids.some(b=>b[4]===37000));
 const b=bids.find(x=>x[4]===37000),most=mostOn(auctionAt({replay:ROOMS,id:'faa',team:'0002',now:b[0]*1000-1000,who:WHO}),id,WHO);assert.deepEqual([most.known,most.code,most.most],[true,null,44000],'with that morning’s copy it was 33,000, less than the bid');
 const before=mostThen('0002','Malik Willis','2026-07-29T15:05:33Z'),after=mostThen('0002','Malik Willis','2026-07-29T15:05:35Z');assert.equal(after.most-before.most,11000);
});
test('every 2026 contract that changed a salary takes effect at its own recorded second, not the next morning',()=>{
 const room=(team,t)=>auctionAt({replay:ROOMS,id:'faa',team,now:t*1000,who:WHO}).me.stand.available,timed=[['Jordan Love','0002',21000,11000,'2026-07-26T21:04:45Z'],['Josh Jacobs','0005',30000,18000,'2026-07-26T20:48:04Z'],['Patrick Mahomes','0003',48000,28000,'2026-07-27T15:11:42Z'],
  ['Joe Burrow','0009',58000,28000,'2026-07-28T02:17:03Z'],['Jaxon Smith-Njigba','0009',14000,1000,'2026-07-28T02:51:06Z'],['Puka Nacua','0008',22000,9000,'2026-07-27T22:34:36Z'],['Lamar Jackson','0007',62000,38000,'2026-07-28T21:39:00Z'],['Nico Collins','0002',30000,19000,'2026-07-29T15:05:34Z'],['Tyreek Hill','0004',2000,4000,'2026-08-05T00:19:02Z']];
 for(const [name,team,was,now,iso] of timed){
  const t=Date.parse(iso)/1000,row=ROOMS.faa.salaries.find(s=>s[1]===idOf(name)&&Math.abs(s[0]-t)<=1);assert.ok(row,name);assert.equal(row[2],now,name);assert.equal(room(team,row[0])-room(team,row[0]-1),was-now,name);
 }
 // Every change is one of these, or is said to be uncertain. None is left at a morning read's time as if that were when it happened.
 const known=new Set(timed.map(t=>idOf(t[0]))),open=ROOMS.faa.unsure.salaries;for(const [at,id] of ROOMS.faa.salaries)assert.ok(open.some(u=>u[2]===id&&(u[0]===at||u[1]===at))||known.has(id)&&timed.some(t=>idOf(t[0])===id&&Math.abs(at-Date.parse(t[4])/1000)<=1),id+' '+at);
 assert.deepEqual([...new Set(open.map(u=>WHO.get(u[2]).name))].sort(),['Jerry Jeudy','Joe Burrow','Josh Jacobs','Lamar Jackson','Patrick Mahomes','Roquan Smith']);
});
test('where the record only knows a change to the day, the maximum is a range that says why, never one firm figure',()=>{
 const inside=[['0011','James Conner','2026-07-27T14:00:00Z',13000,/Jerry Jeudy’s salary and Roquan Smith’s salary/],['0012','Evan Engram','2026-07-29T23:57:00Z',3000,/Your adjustments/],['0009','Jonathon Cooper','2026-08-02T12:00:00Z',null,/Joe Burrow’s salary/]];
 for(const [team,name,t,gap,why] of inside){
  const room=auctionAt({replay:ROOMS,id:'faa',team,now:Date.parse(t),who:WHO}),most=mostOn(room,idOf(name),WHO);assert.equal(most.known,false,name);assert.equal(most.code,'unsure');assert.equal('most' in most,false);assert.match(most.why,why);assert.match(most.why,/^Not certain at this moment: between \$[\d,]+ and \$[\d,]+\./);
  if(gap)assert.equal(most.high-most.low,gap);assert.ok(most.high>most.low);assert.equal(maximumParts(room,idOf(name),WHO),null);assert.equal(room.me.stand.available,null);
 }
 // An amount that fits either way can be sent; one that might not fit is stopped with the reason.
 const now=Date.parse('2026-07-29T23:50:00Z'),room=auctionAt({replay:ROOMS,id:'faa',team:'0012',now,who:WHO}),open=room.board.open.find(p=>p.leader!=='0012'&&mostOn(room,p.playerId,WHO).code==='unsure'&&p.price+1000<=mostOn(room,p.playerId,WHO).low),most=mostOn(room,open.playerId,WHO),bid=amount=>whyNotBid(room,{replay:ROOMS,player:open.playerId,amount,who:WHO});
 assert.equal(bid(most.low),null);assert.match(bid(most.low+1000),/Not certain/);assert.match(bid(most.high+1000),/Not certain/);
 // Firm again once the change is known to be in: August 2, 1:57 PM Eastern. Another team is never affected.
 assert.equal(mostThen('0009','Jonathon Cooper','2026-08-02T17:58:00Z').code==='unsure',false);assert.equal(mostThen('0008','Jonathon Cooper','2026-08-02T12:00:00Z').code==='unsure',false);
});
test('every 2026 bid and nomination against the maximum a second before it: which are over it, which can’t be told, and none because of a salary',()=>{
 // A losing bid is in MFL's record only as the leader's new price. The losing team's own bid was that price or $1,000 less, so it is over only when the lower one is.
 const said={undefined:[],true:[],false:[]};let n=0,pushed=0;for(const r of ROOMS.events.faa.rows){if(r[1]==='W')continue;n++;const team=r[5]??r[2],least=r[4]-(r[5]?1000:0);if(r[5])pushed++;
  const room=auctionAt({replay:ROOMS,id:'faa',team,now:r[0]*1000-1000,who:WHO}),now=mostOn(room,r[3],WHO);assert.ok(now.known||now.code==='unsure',now.why);if(now.code==='unsure'){assert.ok(r[4]<=now.high);continue;}
  const p=room.board.byPlayer.get(r[3]),leads=!!p&&p.wonAt===null&&p.leader===team;for(const ruling of [undefined,true,false]){const m=mostFor(room.me.stand,{pos:WHO.get(r[3]).pos,leads,current:leads?p.price:0,ruling}),top=m.code?0:m.most;if(r[4]>top)said[ruling].push(WHO.get(r[3]).name+' '+r[4]+(least>top?' over':' can’t be told'));}}
 assert.deepEqual([n,pushed],[538,184]);
 const twice=['Lamar Jackson 42000 over','Dak Prescott 42000 over','Lamar Jackson 43000 over'];
 assert.deepEqual(said.undefined,[...twice,'Jonathan Taylor 40000 over','Jared Goff 5000 over','Nick Mullens 1000 over'],'nothing ruled yet');
 assert.deepEqual(said.true,[...twice,'Jonathan Taylor 40000 can’t be told','Nick Mullens 1000 over'],'players a team leads count');
 assert.deepEqual(said.false,[...twice,'Jonathan Taylor 40000 over','Jared Goff 5000 over'],'they don’t count');
});
test('a bid that lost is shown to the team that made it as the price it pushed the leader to, and never as that team’s own bid or money',()=>{
 const id=idOf('Jonathan Taylor'),row=ROOMS.events.faa.rows.find(r=>r[3]===id&&r[4]===40000);assert.equal(row[5],'0005');assert.notEqual(row[2],'0005');
 const then=(team,t)=>auctionAt({replay:ROOMS,id:'faa',team,now:t*1000,who:WHO}),mine=ownActivity(then('0005',row[0]+1),'0005').find(e=>e.playerId===id&&e.at===row[0]*1000);assert.deepEqual([mine.word,mine.now,mine.amount,mine.by],['placed','behind',40000,row[2]]);
 assert.equal(then('0005',row[0]+1).board.byPlayer.get(id).leader,row[2]);assert.equal(then('0005',row[0]+1).me.stand.leading.some(l=>l.playerId===id),false);assert.equal(then('0005',row[0]+1).me.stand.committed,then('0005',row[0]-1).me.stand.committed,'it holds none of the losing team’s money');
 const others=JSON.stringify([...then('0001',row[0]+1).board.byPlayer.get(id).steps]);assert.doesNotMatch(others,/"pushedBy":"0005"/);
});
test('a team’s own activity says when its pushed-up bid was over its maximum, or may have been, under either ruling, and every other bid keeps its words',()=>{
 const pushes=ROOMS.events.faa.rows.filter(r=>r[1]!=='W'&&r[5]),said=ruling=>pushes.flatMap(r=>{const over=pushedOver({replay:ROOMS,team:r[5],player:r[3],at:r[0]*1000,price:r[4],who:WHO,ruling}),note=pushedNote(r[4],1000,over);if(!over)assert.equal(note,'MFL records only the price your bid led to: your own bid was $'+(r[4]-1000).toLocaleString('en-US')+' or $'+r[4].toLocaleString('en-US')+'.');return over?[r[5]+' '+WHO.get(r[3]).name+' '+r[4]+': '+note]:[];});
 const was=(who,price,most)=>'0005 '+who+' '+price+': This was over your maximum of $'+most+'.',list=(taylor,most)=>[was('Lamar Jackson',42000,most),was('Dak Prescott',42000,most),was('Lamar Jackson',43000,most),taylor];
 const may='0005 Jonathan Taylor 40000: This may have been over your maximum of $39,000. MFL records only the new price, so your own bid was $39,000 or $40,000.';
 assert.deepEqual(said(true),list(may,'39,000'),'players a team leads count');assert.deepEqual(said(false),list(was('Jonathan Taylor',40000,'37,000'),'37,000'),'they don’t count');
 // The page gives no ruling of its own: it says what the one in force says.
 assert.deepEqual(said(undefined),LEADS_RULING===true?said(true):said(false));
});
test('one check decides where a bid, a raise or a nomination can start: a player cut under contract never, even when MFL let that team lead him',()=>{
 const now=Date.parse('2026-07-31T21:00:00Z'),room=auctionAt({replay:ROOMS,id:'faa',team:'0006',now,who:WHO}),start=(name,more={})=>whyNotStart(room,{replay:ROOMS,player:idOf(name),who:WHO,...more});
 assert.equal(room.board.byPlayer.get(idOf('Theo Johnson')).leader,'0006');assert.equal(start('Theo Johnson').code,'own_cut');assert.match(start('Theo Johnson').why,/^You released him this offseason while he was under contract, so you can’t bid on him\./);assert.match(start('Theo Johnson',{nominate:true}).why,/nominate him or bid on him/);
 assert.equal(room.board.byPlayer.get(idOf('Nick Mullens')).leader,'0006');assert.equal(start('Nick Mullens'),null);assert.equal(mostOn(room,idOf('Nick Mullens'),WHO).warn,'If you win everyone you lead, you’d have 36 players. The most is 35.');
 // Both ways, for every team and every open player, four times a day, under each answer to the open question: a start is refused exactly when nothing that could be entered would be taken.
 const seen={};let n=0;for(let t=Date.parse('2026-07-25T17:00:00Z');t<Date.parse('2026-08-05T12:00:00Z');t+=6*3600000)for(let i=1;i<=12;i++){const r=auctionAt({replay:ROOMS,id:'faa',team:String(i).padStart(4,'0'),now:t,who:WHO});
  for(const p of r.board.open){n++;const s=startOn(r,{replay:ROOMS,player:p.playerId,who:WHO}),most=mostOn(r,p.playerId,WHO),least=p.price+1000,tries=[least,least+1000,least+5000,least+20000,most.most,most.low].filter(a=>a>=least),taken=tries.some(amount=>whyNotBid(r,{replay:ROOMS,player:p.playerId,amount,who:WHO})===null);seen[s.code??s.state]=(seen[s.code??s.state]??0)+1;
   if(p.state!=='open')continue;if(s.state==='yes'&&cutBlock(ROOMS,r.me.team,p.playerId).ok)assert.ok(taken,r.me.team+' '+WHO.get(p.playerId).name);if(s.state!=='yes')assert.equal(taken,false,r.me.team+' '+WHO.get(p.playerId).name+' '+s.code);if(s.state==='unsure'){assert.equal(most.code,'unsure');assert.match(s.why,/^Can’t confirm now: .* certain at this moment\.$/);assert.doesNotMatch(s.why,/\$/);}}}
 assert.ok(n>8000);for(const code of ['own_cut','roster_full','over_if_all_won','under_least','unsure','yes'])assert.ok(seen[code]>5,code+' '+seen[code]);
});
test('why a bid can’t start: the roster, the players a team leads, and the lowest bid, each with its reason, and gone the moment it no longer holds',()=>{
 // A room as the server gives it, so the roster and the money can move while the board stays as it was.
 const now=Date.parse('2026-07-31T21:00:00Z'),plain=auctionAt({replay:ROOMS,id:'faa',team:'0006',now,who:WHO}),him=plain.board.open.find(p=>p.leader!=='0006'&&p.price===1000&&cutBlock(ROOMS,'0006',p.playerId).ok),start=(stand,ruling)=>startOn({...plain,range:null,me:{...plain.me,stand:{...plain.me.stand,...stand}}},{replay:ROOMS,player:him.playerId,who:WHO,ruling});
 const roomy={size:27,withLeads:27,available:50000},counts={counts:{QB:3,RB:4,WR:5,TE:2,DL:3,LB:4,DB:3,PK:1,PN:2},countsIfWon:{QB:3,RB:4,WR:5,TE:2,DL:3,LB:4,DB:3,PK:1,PN:2}};
 assert.equal(start({...roomy,...counts}).state,'yes');
 const full=start({...roomy,...counts,size:35,withLeads:35});assert.deepEqual([full.state,full.code,full.own],['no','roster_full',false]);assert.match(full.why,/full at 35/);assert.equal(start({...roomy,...counts,size:34,withLeads:34}).state,'yes','a spot freed');
 // 34 players and leading one: refused while a lead counts, and not when it is ruled that it doesn't.
 const past=[undefined,true,false].map(r=>start({...roomy,...counts,size:34,withLeads:35},r));assert.deepEqual(past.map(s=>s.code),['over_if_all_won','over_if_all_won',null]);assert.match(past[0].why,/you’d have 36 players/);assert.deepEqual([past[2].state,past[0].own],['yes',false]);
 const poor=start({...roomy,...counts,available:1000});assert.deepEqual([poor.state,poor.code,poor.own],['no','under_least',true]);assert.equal(poor.why,'The lowest bid is $2,000. The most you can bid on him is $1,000.');assert.equal(start({...roomy,...counts,available:2000}).state,'yes');
 const nominate=startOn({...plain,range:null,me:{...plain.me,stand:{...plain.me.stand,...roomy,...counts,available:0}}},{replay:ROOMS,player:ROOMS.faa.free.find(id=>cutBlock(ROOMS,'0006',id).ok&&WHO.get(id)?.pos),who:WHO,nominate:true});assert.equal(nominate.why,'He opens at $1,000. The most you can bid on him is $0.');
});
