// The board engine against everything MFL recorded in 2026. The expected answers come straight from MFL's own files (wins, final rosters, draft results,
// team salary totals), read here separately from the code under test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readRoomsSources,roomsFrom,rostersOf,roomsModule} from '../scripts/lib/live_rooms_snapshot.mjs';
import {ROOMS_REPLAY} from '../src/data/live_rooms_replay.js';
import {readAuction,boardFor,statusFor,withPage,inOrder,nominationsIn} from '../src/live_rooms/auction_engine.js';
import {readDraft,eligible,contractFor,untilNext} from '../src/live_rooms/draft_engine.js';
import {REPLAY_SAVED} from '../scripts/lib/live_rooms_pins.mjs';
import {auctionEvent,recordsUntil,rostersAt,names,cutBlock,replayClock,nextMoment} from '../src/live_rooms/replay.js';
import {nominationWindow,windowKey,easternTime} from '../src/live_rooms/rules.js';
const RAW=readRoomsSources(APP),ROOMS=roomsFrom(RAW),LOG=RAW.transactions.transactions.transaction,who=names(ROOMS);
const day=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date(Number(t)*1000)),of=(type,from,to)=>LOG.filter(t=>t.type===type&&day(t.timestamp)>=from&&day(t.timestamp)<=to);
const RANGE={era:['2026-05-25','2026-05-29'],faa:['2026-07-25','2026-08-05']};

test('the replay holds every 2026 record and nothing private: no comment text, no owner, null in every other build',()=>{
 assert.equal(ROOMS_REPLAY,null);
 assert.deepEqual(['N','B','W'].map(k=>ROOMS.events.faa.rows.filter(r=>r[1]===k).length),[184,354,182]);assert.deepEqual(['N','B','W'].map(k=>ROOMS.events.era.rows.filter(r=>r[1]===k).length),[14,18,14]);
 assert.equal(ROOMS.draft.picks.length,72);
 for(const id of ['era','faa'])for(const [type,k] of [['AUCTION_INIT','N'],['AUCTION_BID','B'],['AUCTION_WON','W']])
  assert.deepEqual(ROOMS.events[id].rows.filter(r=>r[1]===k).map(r=>r[0]+' '+r[2]+' '+r[3]+' '+r[4]).sort(),of(type,...RANGE[id]).map(t=>{const [p,a]=t.transaction.split('|');return t.timestamp+' '+t.franchise+' '+p+' '+Number(a);}).sort(),id+' '+type);
 const text=roomsModule(ROOMS);assert.doesNotMatch(text,/forced|budget|Commissioner|@|http/i);
});
test('every auction win of 2026 comes out exactly as MFL recorded it: team, amount and nobody extra',()=>{
 for(const id of ['era','faa']){
  const without=ROOMS.events[id].rows.filter(r=>r[1]!=='W'),event=auctionEvent(ROOMS,id),wins=of('AUCTION_WON',...RANGE[id]).map(t=>{const [p,a]=t.transaction.split('|');return {id:p,team:t.franchise,amount:Number(a),at:Number(t.timestamp)*1000};});
  assert.equal(wins.length,{era:14,faa:182}[id]);
  // The engine is given only nominations and bids. The leader when the clock runs out must be the team MFL says won, at MFL's price.
  const board=readAuction(without,{event});
  for(const w of wins){const p=board.byPlayer.get(w.id);assert.equal(p.leader,w.team,w.id);assert.equal(p.price,w.amount,w.id);
   const late=w.at-p.closesAt;assert.ok(late>=0&&late<=20*60000,w.id+' settled '+late/60000+' minutes after the clock');}
  // At every win, one second before the clock runs out, the board still had him open.
  for(const w of wins.slice(0,40)){const p=board.byPlayer.get(w.id),then=readAuction(without,{event,now:p.closesAt-1000});assert.ok(then.open.some(x=>x.playerId===w.id&&x.state==='open'));}
  const full=readAuction(ROOMS.events[id].rows,{event});assert.deepEqual(full.problems,[]);assert.equal(full.settled.length,wins.length);assert.equal(full.open.length,0);
 }
});
test('the two nominations MFL dropped are shown as dropped or without a result, never as wins, and both teams had released the player',()=>{
 const board=readAuction(ROOMS.events.faa.rows,{event:auctionEvent(ROOMS,'faa')});
 assert.deepEqual(board.noResult.map(p=>[p.playerId,p.nominatedBy]),[['16649','0006']]);
 const again=[...board.byPlayer.values()].filter(p=>p.earlier.length);assert.deepEqual(again.map(p=>[p.playerId,p.earlier.length,p.earlier[0].nominatedBy,p.nominatedBy,p.wonBy,p.amount]),[['14085',1,'0009','0004','0002',28000]]);
 // MFL's own log: 0009 released 14085 and 0006 released 16649 in the week before the auction.
 for(const [team,id] of [['0009','14085'],['0006','16649']]){assert.ok(LOG.some(t=>t.type==='FREE_AGENT'&&t.franchise===team&&t.transaction.split('|')[1].split(',').includes(id)));assert.equal(cutBlock(ROOMS,team,id).code,'own_cut');}
 assert.equal(ROOMS.events.faa.rows.filter(r=>r[1]==='W'&&!cutBlock(ROOMS,r[2],r[3]).ok).length,0,'no team won a player it had released');
});
test('rosters and money during the auction match MFL’s own read every morning, for all twelve teams',()=>{
 let checked=0;
 for(const d of RAW.days){
  const real=rostersOf(d.rosters),totals=new Map(d.standings.leagueStandings.franchise.map(f=>[f.id,Number(f.salary.replace(/[$,]/g,''))])),noon=Date.parse(d.day+'T10:30:00Z');
  // MFL's read was made at a moment that morning between 6:30 and 8:35 Eastern; one moment in it must match every roster and every total.
  const moments=[noon,Date.parse(REPLAY_SAVED[d.day]),...ROOMS.events.faa.rows.filter(r=>r[1]==='W'&&r[0]*1000>noon&&r[0]*1000<noon+125*60000).map(r=>r[0]*1000)];
  const match=moments.some(at=>{const s=rostersAt(ROOMS,at,who),mine=new Map(s.players.map(p=>[p.playerId,p])),sum={};
   if(mine.size!==real.size||[...real].some(([id,p])=>mine.get(id)?.team!==p.franchiseId||mine.get(id).status!==p.status))return false;
   for(const p of s.players)if(p.status!=='TAXI_SQUAD')sum[p.team]=(sum[p.team]??0)+p.salary*(p.status==='INJURED_RESERVE'?.5:1);
   return [...totals].every(([f,t])=>sum[f]+s.adjustments[f]===t);});
  assert.ok(match,d.day);checked++;}
 assert.equal(checked,12);
});
test('nominations: no team passed its limit in 2026 except one day that includes a nomination MFL dropped, and none was made outside the window',()=>{
 for(const id of ['era','faa']){
  const event=auctionEvent(ROOMS,id),rows=ROOMS.events[id].rows.filter(r=>r[1]==='N'),count={};
  for(const r of rows){const w=nominationWindow(event,r[0]*1000);assert.ok(['open','final'].includes(w.phase));assert.equal(windowKey(event,r[0]*1000),w.key);assert.ok(r[0]*1000>=w.from&&r[0]*1000<w.to);if(w.phase==='open'||id==='era')count[r[2]+' '+w.key]=(count[r[2]+' '+w.key]??0)+1;}
  assert.deepEqual(Object.entries(count).filter(([,n])=>n>(id==='era'?1:2)),id==='era'?[]:[['0009 2026-07-26',3]]);
 }
 const nine=nominationsIn(ROOMS.events.faa.rows,'0009',at=>windowKey(auctionEvent(ROOMS,'faa'),at)==='2026-07-26');assert.ok(nine.some(n=>n.playerId==='14085'));
});
test('nomination windows by the clock: midnight Eastern, a short first day, no limit on the last day, none after; six 12-hour windows for expired rookies',()=>{
 const faa={id:'faa',opensAt:Date.parse('2026-07-25T16:00:00Z'),lastNominationDay:'2026-08-03'},at=s=>nominationWindow(faa,Date.parse(s));
 assert.equal(at('2026-07-25T15:59:00Z').phase,'before');assert.deepEqual([at('2026-07-25T16:00:00Z').most,at('2026-07-25T16:00:00Z').number,at('2026-07-25T16:00:00Z').to],[2,1,Date.parse('2026-07-26T04:00:00Z')]);
 assert.equal(at('2026-07-26T03:59:59Z').key,'2026-07-25');assert.equal(at('2026-07-26T04:00:00Z').key,'2026-07-26');
 assert.deepEqual([at('2026-08-03T12:00:00Z').phase,at('2026-08-03T12:00:00Z').most,at('2026-08-03T12:00:00Z').least],['final',Infinity,2]);assert.deepEqual([at('2026-08-04T04:00:00Z').phase,at('2026-08-04T04:00:00Z').most],['over',0]);
 // Memorial Day Monday 6 AM to Thursday 6 AM Eastern, 2027's dates
 const era={id:'era',opensAt:easternTime('2027-05-31','06:00')},w=s=>nominationWindow(era,Date.parse(s));
 assert.equal(era.opensAt,Date.parse('2027-05-31T10:00:00Z'));assert.deepEqual([w('2027-05-31T10:00:00Z').number,w('2027-05-31T22:00:00Z').number,w('2027-06-03T09:59:00Z').number,w('2027-06-03T09:59:00Z').phase],[1,2,6,'final']);assert.equal(w('2027-06-03T10:00:00Z').phase,'over');assert.equal(w('2027-06-01T12:00:00Z').least,0);
 // the clock change in November: that Eastern day is 25 hours long
 assert.equal(easternTime('2026-11-02')-easternTime('2026-11-01'),25*3600000);
});
test('any order, repeats and overlapping reads give the same board, and records that don’t fit are listed, not repaired',()=>{
 const event=auctionEvent(ROOMS,'faa'),rows=ROOMS.events.faa.rows,shape=b=>JSON.stringify([b.settled.map(p=>[p.playerId,p.wonBy,p.amount]),b.open.length,b.feed.length]);
 assert.equal(shape(readAuction([...rows.slice(300),...rows.slice(0,400)],{event})),shape(readAuction(rows,{event})));assert.equal(inOrder([...rows,...rows]).length,rows.length);
 const t=ROOMS.events.faa.opensAt,why=list=>readAuction(list,{event}).problems.map(p=>p.why);
 assert.deepEqual(why([[t,'B','0001','1',5000,null]]),['a bid without a nomination']);
 assert.deepEqual(why([[t,'N','0001','1',1000,null],[t+5,'B','0002','1',1000,null]]),['a price that didn’t go up']);
 assert.deepEqual(why([[t,'N','0001','1',1000,null],[t+90000,'W','0002','1',1000,null]]),['the winner or amount differs from the last price']);
 assert.deepEqual(why([[t,'N','0001','1',1000,null],['x']]),['not a record this board understands']);
});
test('only a new leader restarts the clock; a pushed price doesn’t. Free agents 24 hours, expired rookies 36',()=>{
 for(const [id,hours] of [['faa',24],['era',36]]){const event=auctionEvent(ROOMS,id),t=ROOMS.events[id].opensAt,H=3600;
  const b=readAuction([[t,'N','0001','1',1000,null],[t+2*H,'B','0002','1',5000,null],[t+9*H,'B','0002','1',8000,'0003']],{event,now:(t+10*H)*1000}).byPlayer.get('1');
  assert.equal(b.closesAt,(t+(2+hours)*H)*1000);assert.deepEqual([b.leader,b.price],['0002',8000]);assert.deepEqual(['0001','0002','0003','0004'].map(f=>statusFor(b,f)),['Outbid','Leading','Outbid',null]);
  const late=now=>readAuction([[t,'N','0001','1',1000,null]],{event,now:(t+now*H)*1000}).byPlayer.get('1').state;assert.deepEqual([late(hours-1),late(hours+1),late(hours+4)],['open','closing','no_result']);}
});
test('who may see what: the team that pushed a price up is shown only to that team, everywhere on the board',()=>{
 const event=auctionEvent(ROOMS,'faa'),pushed=ROOMS.events.faa.rows.filter(r=>r[5]),now=pushed[40][0]*1000,board=readAuction(ROOMS.events.faa.rows,{event,now});
 for(const team of ['0001','0005','0010',null]){
  const seen=boardFor(board,team),steps=[...[...seen.byPlayer.values()].flatMap(p=>p.steps),...seen.feed];
  assert.ok(steps.every(s=>!s.pushedBy||s.pushedBy===team));
  for(const p of seen.byPlayer.values()){const real=board.byPlayer.get(p.playerId),onlyPushed=[...real.bidders].filter(b=>b!==team&&!real.steps.some(s=>s.team===b));assert.ok(onlyPushed.every(b=>!p.bidders.has(b)),'a losing bidder is named to another team');}
 }
 const mine=pushed.find(r=>r[0]*1000<=now),own=boardFor(board,mine[5]).byPlayer.get(mine[3]);assert.ok(own.steps.some(s=>s.yours));
});
test('MFL’s own auction page has the last word on price, leader and time left, and a difference is marked',()=>{
 const event=auctionEvent(ROOMS,'faa'),t=ROOMS.events.faa.opensAt,now=(t+100)*1000,board=readAuction([[t,'N','0001','1',1000,null],[t+1,'N','0002','2',1000,null],[t+2,'N','0003','3',1000,null]],{event,now});
 const live=withPage(board,new Map([['1',{price:1000,leader:'0001',closesAt:now+5000}],['2',{price:4000,leader:'0009',closesAt:now+9000}],['8',{price:2000,leader:'0004',closesAt:now+1000}]]),{now});
 assert.deepEqual(live.differs.sort(),['2','3','8']);const at=id=>live.open.find(p=>p.playerId===id);
 assert.deepEqual([at('1').behind,at('1').clock,at('2').price,at('2').leader,at('3').state,at('8').price],[false,'mfl',4000,'0009','closing',2000]);
});

// ---------- draft ----------
const D=ROOMS.draft,DONE=RAW.draftDone.draftResults.draftUnit.draftPick;
test('the 2026 draft: from the opening order, seven draft-night trades and 72 selections, the board ends exactly as MFL’s results',()=>{
 const d=readDraft(D);assert.deepEqual(d.problems,[]);assert.equal(d.done,true);assert.equal(d.current,null);assert.equal(D.trades.length,7);
 assert.deepEqual(d.slots.map(s=>[s.round,s.pick,s.holder,s.playerId,s.at]),DONE.map(p=>[Number(p.round),Number(p.pick),p.franchise,p.player,Number(p.timestamp)*1000]));
 // Without the selections, the trades alone must already put every pick with the team MFL says used it.
 const only=readDraft({order:D.order,trades:D.trades});assert.deepEqual(only.slots.map(s=>s.holder),DONE.map(p=>p.franchise));assert.equal(only.slots.filter(s=>s.holder!==s.original).length,16);
 assert.equal(d.slots.filter(s=>s.byCommissioner).length,DONE.filter(p=>/Commissioner/.test(p.comments)).length);
});
test('the draft room moves on only when a selection is recorded, and shows time passed since the last one',()=>{
 const times=D.picks.map(p=>p[4]);
 for(const i of [0,3,23,24,59,70]){const at=times[i]*1000,before=readDraft(D,at-1),after=readDraft(D,at);assert.equal(before.current.index,i);assert.equal(after.current?.index,i+1);assert.equal(after.clockFrom,at);if(i)assert.equal(before.clockFrom,times[i-1]*1000);}
 const start=readDraft({...D,opensAt:times[0]*1000-600000},times[0]*1000-700000);assert.equal(start.current,null);assert.equal(start.clockFrom,null);
 const mid=readDraft(D,times[10]*1000),team=mid.slots[11].holder;assert.deepEqual(untilNext(mid,team).picks,0);
 const last=readDraft(D,times[60]*1000);assert.equal(untilNext(last,'0012').slot.label,'6.12');
});
test('what may be taken: nobody twice, nobody on a roster, and only IDP, K and P in Round 6, with an unknown position refused',()=>{
 const six={round:6},five={round:5};
 for(const pos of ['DL','LB','DB','PK','PN'])assert.equal(eligible(six,{pos}).status,'Available');for(const pos of ['QB','RB','WR','TE'])assert.equal(eligible(six,{pos}).status,'Restricted');
 assert.equal(eligible(six,{pos:null}).status,'Not verified');assert.equal(eligible(five,{pos:'QB'}).ok,true);assert.equal(eligible(five,{pos:'QB',takenBy:{label:'1.03'}}).status,'Selected');assert.equal(eligible(five,{pos:'QB',held:'0003'}).status,'On a UPS roster');
 for(const p of D.picks)assert.ok(eligible({round:p[0]},{pos:who.get(p[3]).pos}).ok,'a real 2026 selection is refused: '+p[3]);
 assert.deepEqual([[1,1],[1,4],[1,10],[1,12],[2,5],[4,3],[6,9]].map(([round,pick])=>contractFor({round,pick}).salary),[15000,12000,6000,5000,5000,2000,1000]);
});
test('a wrong selection is listed as a problem and never moves another pick',()=>{
 const order=[[1,1,'0001'],[1,2,'0002']],why=picks=>readDraft({order,picks}).problems.map(p=>p.why);
 assert.deepEqual(why([[1,2,'0002','5',10,false]]),['a selection out of turn']);assert.deepEqual(why([[1,1,'0009','5',10,false]]),['a selection by a team that doesn’t hold the pick']);
 assert.deepEqual(why([[1,1,'0001','5',10,false],[1,2,'0002','5',11,false]]),['a player selected twice']);assert.deepEqual(why([[1,1,'0001','5',10,false],[1,1,'0001','6',11,false]]),['a second selection for the same pick']);
});
test('the replay clock moves only when it plays, stops at the end, and finds the next moment',()=>{
 const c=replayClock({from:0,to:100000,speed:10000});c.tick(5000);assert.equal(c.at,0);c.play();c.tick(2000);assert.equal(c.at,20000);c.pause();c.tick(2000);assert.equal(c.at,20000);c.play();c.tick(60000);assert.deepEqual([c.at,c.playing,c.ended],[100000,false,true]);
 assert.equal(nextMoment([5,9,2],5),9);assert.equal(nextMoment([5],5),null);
 const t=ROOMS.events.faa.rows[100][0]*1000;assert.equal(recordsUntil(ROOMS,'faa',t).at(-1)[0]*1000,t);
});

// ---------- found in the December 24 review ----------
test('a player is won or open, never both: a later nomination or a late page can’t reopen a recorded win',()=>{
 const event=auctionEvent(ROOMS,'faa'),t=ROOMS.events.faa.opensAt,H=3600,now=(t+27*H)*1000,where=(b,id)=>['open','settled','noResult'].filter(k=>b[k].some(p=>p.playerId===id));
 const rows=[[t,'N','0001','1',1000,null],[t+24*H+60,'W','0001','1',1000,null]],again=readAuction([...rows,[t+26*H,'N','0002','1',1000,null],[t+26*H+5,'B','0003','1',2000,null]],{event,now});
 assert.deepEqual(where(again,'1'),['settled']);assert.deepEqual([again.byPlayer.get('1').wonBy,again.byPlayer.get('1').amount],['0001',1000]);assert.deepEqual(again.problems.map(p=>p.why),['nominated after he was won','a bid after he was won']);
 // MFL's page still lists him, or lists someone whose time ran out here: one place each, and the difference is marked.
 const late=withPage(readAuction(rows,{event,now}),new Map([['1',{price:1000,leader:'0001',closesAt:now+5000}]]),{now});assert.deepEqual(where(late,'1'),['settled']);assert.deepEqual(late.differs,['1']);
 const gone=(t+30*H)*1000,back=withPage(readAuction([[t,'N','0001','2',1000,null]],{event,now:gone}),new Map([['2',{price:3000,leader:'0004',closesAt:gone+5000}]]),{now:gone});assert.deepEqual(where(back,'2'),['open']);assert.equal(back.byPlayer.get('2').leader,'0004');
 for(const id of ['era','faa'])for(const r of ROOMS.events[id].rows.filter((_,i)=>i%25===0)){const b=readAuction(ROOMS.events[id].rows,{event:auctionEvent(ROOMS,id),now:r[0]*1000});for(const p of b.byPlayer.keys())assert.equal(where(b,p).length,1,p);}
});
test('a nomination and a bid in the same second read as one auction, whichever comes first in the list',()=>{
 const event=auctionEvent(ROOMS,'faa'),t=ROOMS.events.faa.opensAt,now=(t+60)*1000,N=[t,'N','0001','1',1000,null],B=[t,'B','0002','1',4000,null],C=[t,'B','0003','1',6000,null],other=[t,'N','0005','2',1000,null];
 for(const rows of [[N,B,C,other],[B,N,other,C],[C,B,other,N],[other,C,N,B]]){
  const b=readAuction(rows,{event,now}),p=b.byPlayer.get('1');assert.deepEqual(b.problems,[]);assert.deepEqual(p.earlier,[],'a dropped nomination that never happened');assert.deepEqual([p.nominatedBy,p.leader,p.price,p.steps.length],['0001','0003',6000,3]);
 }
 // Two players in one second keep the order they came in.
 const two=[[t,'N','0001','9',1000,null],[t,'N','0002','3',1000,null]];assert.deepEqual(inOrder(two),two);
 for(const id of ['era','faa'])assert.deepEqual(inOrder(ROOMS.events[id].rows),ROOMS.events[id].rows,'2026 order unchanged');
});
test('a traded Round 6 pick is flagged, on draft day, for a later year, and when a team already holds two at the opening; 2026 had none',()=>{
 const order=[[5,1,'0001'],[6,1,'0001'],[6,2,'0002']],why=trades=>readDraft({order,trades}).problems.map(p=>p.why);
 assert.deepEqual(why([[10,'0001','0002',['d2027-5-01'],['p99']]]),[]);
 const d=readDraft({order,trades:[[10,'0001','0002',['d2027-6-01'],['p99']]]});assert.deepEqual(d.problems.map(p=>p.why),['a Round 6 pick can’t be traded']);assert.deepEqual(d.slots.map(s=>s.sixTraded),[false,true,false]);assert.equal(d.slots[1].holder,'0002','MFL’s record still decides who holds it');
 assert.deepEqual(why([[10,'0001','0002',['f2028-6-0001'],['p99']]]),['a Round 6 pick can’t be traded']);
 assert.deepEqual(readDraft({order:[[6,1,'0001'],[6,2,'0001']]}).problems.map(p=>p.why),['a team holds more than one Round 6 pick']);
 const real=readDraft(D);assert.ok(real.slots.every(s=>!s.sixTraded));assert.deepEqual(real.problems,[]);
});
test('cut then rebid: a rookie drafted this year, or won in the Expired Rookie Auction, was under contract when he was released',()=>{
 const pick=D.picks[20],won=ROOMS.events.era.rows.find(r=>r[1]==='W'),cut=(at,team,id)=>({...ROOMS,faa:{...ROOMS.faa,cuts:[...ROOMS.faa.cuts,[at,team,id,false]]}});
 // The contract goes with him in a trade, so the team that releases him is blocked, whoever drafted him.
 for(const team of [pick[2],pick[2]==='0001'?'0002':'0001']){const r=cutBlock(cut(pick[4]+86400,team,pick[3]),team,pick[3]);assert.deepEqual([r.ok,r.code],[false,'own_cut']);}
 assert.equal(cutBlock(cut(won[0]+86400,won[2],won[3]),won[2],won[3]).code,'own_cut');
 const other=pick[2]==='0001'?'0002':'0001';assert.equal(cutBlock(cut(pick[4]+86400,pick[2],pick[3]),other,pick[3]).ok,true,'only the team that released him');
 assert.equal(cutBlock(cut(pick[4]-86400,pick[2],pick[3]),pick[2],pick[3]).ok,true,'released before he was drafted: no contract yet');
 assert.equal(cutBlock(ROOMS,'0007','13130').ok,true,'a tagged player may be bid on again');
});
