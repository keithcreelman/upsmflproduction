// The practice draft follows the real rules: who holds each pick, the salary scale, Round 6 for DL, LB, DB, PK and PN only, and Round 6 picks that never move.
import test from 'node:test';
import assert from 'node:assert/strict';
import {revealAt} from '../src/components/draft/reveal_model.js';
import {readFileSync} from 'node:fs';
import {season} from './browser/sample_league.mjs';
import {STATUSES,TOTAL,MOST_SAVED,chance,shuffled,drawSix,newMock,slotsOf,onClock,statusIn,pick,takeBack,giveSlot,pretendPick,runTo,roundCounts,haul,readMock,mockShelf} from '../src/components/draft/mock_model.js';
import {sampleClass} from '../src/data/draft_class.js';
import {APP} from './lib/files.mjs';
const SRC=APP+'/src';
const {s,ids}=season(),players=sampleClass(),SIX=['DL','LB','DB','PK','PN'];
const inventory=structuredClone(s.draft.inventory);inventory.find(p=>p.originalFranchiseId===ids[0]&&p.round===2).holderFranchiseId=ids[5];
const history=[...Array(9)].flatMap((_,i)=>[1,2,3,4,5,6].map(round=>({year:2020+i%3,round,slot:i+1,position:round===6?['LB','DB','DT'][i%3]:['RB','WR','WR','QB'][i%4]})));
const make=(over={})=>newMock({id:'k1',name:'Mock',at:1,me:ids[0],year:2027,list:'sample',order:ids,drawn:drawSix(ids,7),seed:7,...over}),opts={players,history,inventory};
const memory=()=>{const m=new Map();return {get:k=>m.get(k)??null,set:(k,v)=>{m.set(k,structuredClone(v));return true;},m};};
test('72 slots: six rounds of twelve in the same order, a traded pick used by its holder, Round 6 by the draw',()=>{
 const slots=slotsOf(make(),inventory);assert.equal(TOTAL,72);assert.equal(slots.length,72);
 assert.deepEqual([slots[0].label,slots[11].label,slots[12].label,slots[71].label],['1.01','1.12','2.01','6.12']);
 assert.deepEqual([slots[12].earnedBy,slots[12].team],[ids[0],ids[5]]);assert.deepEqual([slots[24].earnedBy,slots[24].team],[ids[0],ids[0]]);
 assert.deepEqual(slots.slice(60).map(x=>x.team),drawSix(ids,7));assert.ok(slots.slice(60).every(x=>x.earnedBy===null));
 assert.deepEqual([...slots.slice(60).map(x=>x.team)].sort(),[...ids].sort(),'each team once');
 assert.equal(slotsOf(make(),inventory.filter(p=>!(p.originalFranchiseId===ids[1]&&p.round===1)))[1].team,null,'an unlisted holder is never guessed');
});
test('Round 6 refuses a QB, RB, WR or TE, allows DL, LB, DB, PK and PN, and never guesses an unknown position',()=>{
 const m=make(),at=pos=>players.find(p=>p.pos===pos);
 for(const pos of ['QB','RB','WR','TE']){assert.equal(statusIn(m,at(pos),6),'Restricted');assert.equal(statusIn(m,at(pos),5),'Available');}
 for(const pos of SIX)assert.equal(statusIn(m,at(pos),6),'Available');
 assert.equal(statusIn(m,players.find(p=>p.pos===null),1),'Not verified');
 assert.equal(statusIn(m,players.find(p=>p.hold==='On a UPS roster'),1),'On a UPS roster');assert.equal(statusIn(m,players.find(p=>p.hold==='Selection pending'),1),'Selection pending');
 assert.deepEqual([...STATUSES],['Available','Selected','Selection pending','On a UPS roster','Restricted','Not verified']);
 const six={...m,picks:Array.from({length:60},(_,i)=>'z'+i)};assert.equal(pick(six,at('WR')),null);assert.ok(pick(six,at('PK')));
});
test('a player goes once, an unavailable player never goes, and undo gives the slot back',()=>{
 const m=make(),one=pick(m,players[0],true);assert.equal(pick(one,players[0]),null);assert.equal(pick(one,players[30]),null);assert.equal(m.picks.length,0,'the draft before is untouched');
 assert.equal(onClock(one),1);assert.deepEqual(one.mine,[0]);const back=takeBack(one);assert.deepEqual([back.picks,back.mine,onClock(back)],[[],[],0]);assert.deepEqual(takeBack(m).picks,[]);
});
test('pretend trades: a later pick can move in Rounds 1 to 5; a pick already made and every Round 6 pick can’t',()=>{
 const m=pick(make(),players[0]);assert.equal(giveSlot(m,0,ids[3]),null);assert.equal(giveSlot(m,60,ids[3]),null);assert.equal(giveSlot(m,71,ids[3]),null);
 assert.equal(slotsOf(giveSlot(m,59,ids[3]),inventory)[59].team,ids[3]);assert.equal(slotsOf(giveSlot(giveSlot(m,12,ids[3]),12,null),inventory)[12].team,ids[5],'back to the real holder');
});
test('other teams: a whole draft runs to 72 legal picks, the same way every time, and stops when your team is up',()=>{
 for(const way of ['past','list'])for(const seed of [1,2,3,99]){
  const m=make({seed,way}),end=runTo(m,opts);assert.equal(end.picks.length,72);assert.equal(new Set(end.picks).size,72);
  const by=new Map(players.map(p=>[p.id,p]));assert.ok(end.picks.slice(60).every(id=>SIX.includes(by.get(id).pos)),'Round 6 positions');assert.ok(end.picks.every(id=>by.get(id).pos&&!by.get(id).hold));
  assert.deepEqual(runTo(m,opts).picks,end.picks);
 }
 const mine=runTo(make({me:ids[4]}),{...opts,stop:ids[4]});assert.equal(mine.picks.length,4);assert.equal(runTo(make(),{...opts,most:1}).picks.length,1);
});
test('other teams, by past drafts: only positions UPS took in that round, then the first one left on the list; counts leave out what isn’t recorded',()=>{
 assert.deepEqual(roundCounts([{round:1,position:'WR'},{round:1,position:'WR'},{round:1,position:'CB+S'},{round:1,position:''},{round:2,position:'QB'}],1),{WR:2,DB:1});
 for(let seed=0;seed<40;seed++){const p=pretendPick(make({seed}),players,history);assert.ok(['RB','WR','QB'].includes(p.pos));assert.equal(p,players.find(x=>x.pos===p.pos));}
 assert.equal(pretendPick(make({way:'list'}),players,history),players[0]);assert.equal(pretendPick(make(),players,[]),players[0],'no past drafts: the list');assert.equal(pretendPick(make(),[],history),null);
});
test('the draw: every order has the same twelve teams, and over many draws each team lands first about as often as any other',()=>{
 const first={};for(let seed=0;seed<6000;seed++){const d=drawSix(ids,seed*7919);first[d[0]]=(first[d[0]]??0)+1;}
 assert.equal(Object.keys(first).length,12);assert.ok(Object.values(first).every(n=>n>400&&n<600),JSON.stringify(first));   // 500 each if fair; the bounds are over four standard deviations
 assert.deepEqual(shuffled([1,2,3],()=>0),[2,3,1]);assert.ok(Array.from({length:500},(_,i)=>chance(5,i)).every(x=>x>=0&&x<1));
});
test('what you drafted costs what the scale says, and only Round 1 counts when the rest go to the taxi squad',()=>{
 const end=runTo(make(),opts),mine=haul(end,opts),slot=mine.rows.at(-1).label;
 assert.match(slot,/^6\./);assert.deepEqual(mine.rows.map(r=>r.label),['1.01','3.01','4.01','5.01',slot],'its Round 2 pick was traded');
 assert.equal(mine.cost,15000+2000+2000+2000+1000);assert.equal(mine.top,15000);
});
test('saved mocks: read back whole or not at all, at most six, one owner’s never mixed with another’s',()=>{
 const m=pick(make(),players[0],true);assert.deepEqual(readMock(structuredClone(m)),m);
 for(const bad of [null,{},{...m,order:ids.slice(1)},{...m,drawn:[...ids.slice(1),ids[1]]},{...m,picks:['a','a']},{...m,picks:Array(73).fill(0).map((_,i)=>'s'+i)},{...m,given:{60:ids[0]}},{...m,given:{3:'9999'}},{...m,way:'best'},{...m,v:2}])assert.equal(readMock(bad),null);
 const store=memory(),shelf=mockShelf(store,ids[0]);for(let i=0;i<MOST_SAVED;i++)assert.equal(shelf.save({...m,id:'k'+i}),true);
 assert.equal(shelf.save({...m,id:'k99'}),false);assert.equal(shelf.save({...m,id:'k0',name:'Again'}),true,'an update still fits');shelf.forget('k3');shelf.set(m);
 const again=mockShelf(store,ids[0]);assert.equal(again.saved.length,MOST_SAVED-1);assert.equal(again.saved[0].name,'Again');assert.deepEqual(again.now,m);assert.deepEqual([mockShelf(store,ids[1]).saved,mockShelf(store,ids[1]).now],[[],null]);
});
test('practice can’t reach anyone: the mock’s files have no network code and the page says nothing is sent',()=>{
 for(const f of ['mock_model.js','mock_page.js','round_six_page.js','reveal_stage.js','reveal_model.js'])assert.doesNotMatch(readFileSync(SRC+'/components/draft/'+f,'utf8'),/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|outbox|SENDS_ENABLED/,f);
 assert.match(readFileSync(SRC+'/components/draft/mock_page.js','utf8'),/Mock draft'\),h\('span',null,'Private and hypothetical · nothing is sent to MFL, Discord or the league/);
});
test('the Round 6 reveal gives away one spot at a time, last pick first, and never hints at the rest',()=>{
 const order=['0007','0003','0012','0001','0005','0009','0002','0011','0004','0008','0010','0006'];
 for(let open=0;open<=12;open++){const v=revealAt(order,open),text=JSON.stringify(v.spots);assert.deepEqual(v.spots.map(s=>s.pick),[12,11,10,9,8,7,6,5,4,3,2,1]);assert.deepEqual(v.spots.filter(s=>s.team).map(s=>s.team),[...order].reverse().slice(0,open));
  for(const hidden of order.slice(0,12-open))assert.ok(!text.includes(hidden));assert.deepEqual(v.left,order.slice(0,12-open).sort());assert.equal(v.next,open<12?12-open:null);assert.equal(v.done,open===12);}
 assert.equal(revealAt(order,40).shown,12);assert.equal(revealAt(order,-1).shown,0);
});
