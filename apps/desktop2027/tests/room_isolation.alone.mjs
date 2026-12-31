// Whose auction and draft rooms these are. Every reader (each of the twelve owners, nobody signed in, and a copy with no sign-in) looks at every team, in the 2026 replays
// too. Anyone who isn't signed in as the team on screen gets the public board: the same words whoever they are and whichever team it is, worked out from nothing private.
// This is the page's own half. It isn't proof of what the league's server or MFL sends, which is checked apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {APP} from './lib/files.mjs';
import {readRooms,roomsModule} from '../scripts/lib/live_rooms_snapshot.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';

// Only a private build has the 2026 replay, so it is put in place for this file alone before the page's code is read
const source=roomsModule(readRooms(APP));registerHooks({load:(url,c,next)=>url.endsWith('/data/live_rooms_replay.js')?{format:'module',shortCircuit:true,source}:next(url,c)});
const {onPage,Piece}=await import('./lib/planner_page.mjs'),{setWhose}=await import('../src/core/whose.js'),{ROOMS_REPLAY:R}=await import('../src/data/live_rooms_replay.js'),{names}=await import('../src/live_rooms/replay.js');
const {auctionAt,auctionFrom,ownModel,publicModel}=await import('../src/live_rooms/auction_model.js'),{publicAt,publicWords}=await import('../src/live_rooms/auction_public.js');
const {publicWords:draftWords,DraftRoom}=await import('../src/live_rooms/draft_room.js'),{AuctionRoom}=await import('../src/live_rooms/auction_room.js'),{privatePlan,privateQueue}=await import('../src/live_rooms/room_kit.js');

const TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0')),READERS=[...TEAMS,'',null],s=readPinnedProjection(APP),WHO=names(R),as=who=>setWhose(who===null?null:()=>who);
const FAA=['2026-07-26T03:00:00Z','2026-07-31T21:00:00Z','2026-08-05T12:00:00Z'].map(Date.parse),ERA=[Date.parse('2026-05-27T00:00:00Z')];
/** What only an owner may read about a team, in any words the rooms use for it. */
const PRIVATE=/\b[Yy]ou(?:r|rs|’re|’ve|’d)?\b|\bMy\b|\bmy\b|My max|Raise max|At most \$|upper bound|kept back|Outbid|Not won|Not confirmed|[Pp]ractice bids?\b|Set years|Nominate\b|pushed to|Cap commitments|Watchlist/;
/** The page's words without the one line that names the team, and the pieces that could start something. */
const extra={IntersectionObserver:class{observe(){}disconnect(){}},requestAnimationFrame:()=>0,matchMedia:()=>({matches:true,addEventListener(){}}),innerWidth:1280,ResizeObserver:class{observe(){}disconnect(){}}};
const inPage=fn=>onPage(()=>{const was=Object.keys(extra).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);for(const [k,v] of Object.entries(extra))Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});try{return fn();}finally{for(const [k,d] of was)if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k];}});
const words=(nodes,team,said)=>nodes.map(n=>n.textContent).join('\n').replace(said(team),''),press=nodes=>nodes.flatMap(n=>n.all(x=>['BUTTON','INPUT','SELECT'].includes(x.tagName))).map(x=>x.attrs['data-fk']??x.attrs.id??'').filter(k=>!/^(p|q|more|lr-dview|lr-view|lr-layout|lr-round|card|replay|lr-pos|lr-only|ticker|s):?/.test(k)&&!['lr-search','lr-speed','lr-day','lr-more','lr-sort','lr-available','lr-settings',''].includes(k)&&!/^sort/.test(k));
// One page is open at a time, as in the app: the last one is gone before the next reader comes
let open=[];const leave=()=>{for(const n of open)n.isConnected=false;open=[];},show=nodes=>open=nodes;Piece.prototype.replaceWith=function(n){this.isConnected=false;open=[n];};
const auction=(who,team,event,at)=>{leave();as(who);return show(AuctionRoom(s,team,{event,moment:at}));},draft=(who,team)=>{leave();as(who);return show(DraftRoom(s,team));};

test('the auction room: twelve owners, nobody and a copy with no sign-in, on all twelve teams, only ever get another team’s public board',()=>inPage(()=>{
 for(const [event,times] of [['faa',FAA],['era',ERA]])for(const at of times){
  let same=null;
  // Every pair at the busiest moment of each auction; at the others, each kind of reader on every team
  for(const who of at===FAA[1]||event==='era'?READERS:['0001','',null])for(const team of TEAMS){
   if(who===team)continue;const nodes=auction(who,team,event,at),text=words(nodes,team,publicWords),where=JSON.stringify([event,new Date(at).toISOString(),who,team]);
   assert.ok(nodes[0].textContent.includes(publicWords(team)),where+' says what it is');same??=text;assert.equal(text,same,where+' differs from what everybody else gets');assert.deepEqual(press(nodes),[],where+' offers something that is the owner’s');
  }
  assert.equal(same.match(PRIVATE)?.[0]??null,null,event+': '+same.slice(Math.max(0,same.search(PRIVATE)-60),same.search(PRIVATE)+60));assert.match(same,/Nomination tracker/);
 }
 // the owner still gets their own, so the check above isn't passing on an empty page
 for(const team of TEAMS){const nodes=auction(team,team,'faa',FAA[1]),text=words(nodes,team,publicWords);assert.match(text,PRIVATE,team);assert.doesNotMatch(text,/This is the public board/);assert.ok(press(nodes).some(k=>/^bid:/.test(k)),team);}
 setWhose(null);
}));
test('the draft room: the same, on all twelve teams',()=>inPage(()=>{
 const mid=R.draft.picks[14][4]*1000;let same=null;
 const [first]=draft('0001','0001'),day=first.all(x=>x.attrs.id==='lr-day')[0];day.heard.change({target:{value:String(mid)}});
 for(const who of READERS)for(const team of TEAMS){
  if(who===team)continue;const nodes=draft(who,team),text=words(nodes,team,draftWords),where=JSON.stringify([who,team]);
  assert.ok(nodes[0].textContent.includes(draftWords(team)),where);same??=text;assert.equal(text,same,where+' differs from what everybody else gets');assert.deepEqual(press(nodes),[],where);
 }
 assert.doesNotMatch(same,PRIVATE);assert.match(same,/On the clock/);
 assert.match(words(draft('0004','0004'),'0004',draftWords),/My queue[\s\S]*My picks/);setWhose(null);
}));

test('what is handed to a public page holds nothing of an owner’s: no bidder who only pushed a price, no maximum, no money, no standing',()=>{
 const keys=(x,found=new Set())=>{if(x instanceof Map)for(const v of x.values())keys(v,found);else if(x instanceof Set)for(const v of x)keys(v,found);else if(x&&typeof x==='object')for(const [k,v] of Object.entries(x)){if(v!==undefined&&v!==null)found.add(k);keys(v,found);}return found;};
 let hidden=0;
 for(const [id,times] of [['faa',FAA],['era',ERA]])for(const now of times){
  const m=publicAt({data:R,id,now,who:WHO}),has=keys(m);for(const k of ['pushedBy','yours','max','maxima','mine','range','full','salary','adjustments','committed','available','unpriced'])assert.ok(!has.has(k),id+' has '+k);
  assert.equal(m.me,null);assert.ok(m.records.every(r=>r.length===5)&&m.teams.every(t=>typeof t.stand==='boolean'));for(const p of m.board.byPlayer.values()){assert.equal(m.status(p),null);const led=new Set(p.steps.map(x=>x.team));assert.ok([...p.bidders].every(t=>led.has(t)),'a bidder who never led is named');}
  hidden+=R.events[id].rows.filter(r=>r[5]&&r[0]*1000<=now).length;
 }
 assert.ok(hidden>50,'the record does hold what is being kept out');
 assert.throws(()=>publicModel(auctionAt({replay:R,id:'faa',team:'0003',now:FAA[1],who:WHO})),/worked out for nobody/);
});
test('an owner’s own room holds no other owner’s pushes, and of another team’s money only whether its roster is known',()=>{
 for(const team of TEAMS){
  const m=ownModel(auctionAt({replay:R,id:'faa',team,now:FAA[1],who:WHO}));assert.ok(m.me.stand&&typeof m.me.stand==='object');assert.equal(m.full,undefined);
  assert.ok(m.records.every(r=>!r[5]||r[5]===team),team);assert.ok(m.teams.every(t=>t.team===team||typeof t.stand==='boolean'),team);
  for(const p of m.board.byPlayer.values())for(const x of p.steps)assert.ok(!x.pushedBy||x.pushedBy===team);
 }
 // the same from the room server's kind of board: it hands nobody's name out for a push, and a public page asks for no owner's own answer
 const rows=R.events.faa.rows.filter(r=>r[0]*1000<=FAA[1]).map(r=>[...r.slice(0,5),r[5]?'':null]),board={event:{id:'faa',opensAt:R.events.faa.opensAt*1000,lastNominationDay:R.events.faa.lastNominationDay},records:rows,teams:[]};
 const m=publicModel(auctionFrom({board,own:null,team:null,now:FAA[1],who:WHO}));assert.ok([...m.board.byPlayer.values()].every(p=>p.steps.every(x=>!x.yours&&!x.pushedBy)));
});
test('what one owner kept or chose is gone for the next reader, on the page that is already open too',()=>inPage(()=>{
 const pick=R.players.find(([id])=>auctionAt({replay:R,id:'faa',team:null,now:FAA[1],who:WHO}).board.open.some(p=>p.playerId===id))[0];
 as('0008');privatePlan('0008').set(pick,{target:77000,note:'quiet plan'});const nodes=auction('0008','0008','faa',FAA[1]),all=()=>nodes.map(n=>n.textContent).join('\n');
 const box=nodes[0].all(x=>x.attrs.id==='lr-practice')[0];box.heard.change({target:{checked:true}});assert.match(all(),/Clear my practice bids/);
 for(const who of ['0005','',null]){as('0008');as(who);assert.ok(all().includes(publicWords('0008')),'the open page turned at once');assert.doesNotMatch(all(),/77,000|quiet plan|practice bids/i);}
 assert.doesNotMatch(words(auction('0005','0005','faa',FAA[1]),'0005',publicWords),/77,000|quiet plan|Clear my practice bids/,'the next owner’s own room starts clean');
 assert.doesNotMatch(words(auction('0008','0008','faa',FAA[1]),'0008',publicWords),/This is the public board|Clear my practice bids/,'back as its owner: their own room, practice off');
 // the draft: a queue, a rank and a note
 const rookie=R.draft.picks.at(-1)[3];privateQueue('0008',R.season).add(rookie);draft('0008','0008');assert.match(open[0].textContent,/My queue/);
 for(const who of ['0005','',null]){as('0008');as(who);assert.ok(open[0].textContent.includes(draftWords('0008')),'the open draft page turned at once');assert.doesNotMatch(open[0].textContent,/My queue|my rank/i);}
 setWhose(null);
}));
