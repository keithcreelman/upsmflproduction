// The live draft room. The board moves on only when MFL shows a selection. Time passed is shown; there is no countdown and nothing picks for anyone.
// Today it plays back the 2026 draft. A pick stops at the last step: nothing is sent.
import {h} from '../lib/dom.js';
import {keepPlace} from '../lib/keep_place.js';
import {store} from '../core/store.js';
import {placeFor} from '../core/whose.js';
import {PositionChip} from '../components/cell/cell.js';
import {DataTable} from '../components/table/table.js';
import {Money} from '../components/money/money.js';
import {Label} from '../components/label/label.js';
import {StatePanel} from '../components/state/state.js';
import {openPlayerProfile} from '../components/player/profile.js';
import {Note} from '../screens/shared.js';
import {franchiseById,SIM_FRANCHISES} from '../data/sim_franchises.js';
import {playerIndex,searchKey} from '../data/player_index.js';
import {ROOMS_REPLAY} from '../data/live_rooms_replay.js';
import {ROOMS_SERVER} from './connection.js';
import {createFeed} from './server_feed.js';
import {POSITIONS,ROOKIE_SCHEDULE,plural,moneyExact} from '../format/index.js';
import {whenLabel} from '../components/standings/calendar_verified.js';
import {sectionHref} from '../components/kit/kit.js';
import {names,SPEEDS} from './replay.js';
import {readDraft,eligible,contractFor,untilNext,slotName} from './draft_engine.js';
import {practiceDesk,withPracticePicks,practicePickWhy,practiceSlots,ANSWERS} from './practice.js';
import {createReplay,createLive,endedAs,lookOnReturn,behindLine,othersLine,aheadLine,sentHere,clockText,when,choice,pick,privateQueue,finalStep,refuse,requestId,speak,spanText,STALE,staleLine,connectionButton,practiceTag,settleButtons} from './room_kit.js';

const fname=id=>franchiseById(id).name;
const STATUS={Available:'available',Selected:'selected','Selection pending':'pending','On a UPS roster':'rostered',Restricted:'restricted','Not verified':'notVerified'};
const StatusLabel=s=>Label({family:'draft',value:STATUS[s]});
// Where the board comes from: the 2026 record, or in a practice draft on one Mac, the room server (connection.js).
const LIVE=ROOMS_SERVER?.practice===true?ROOMS_SERVER:null,DATA=LIVE?LIVE.league:ROOMS_REPLAY,D=DATA?.draft??null,WHO=DATA?names(DATA):new Map();
const ON_CLOCK='Practice: you’re on the clock';
let kept=null;
if(LIVE)lookOnReturn(()=>kept?[kept.feed]:[]);
function theRoom(){
 if(kept)return kept;
 if(LIVE){const feed=createFeed({server:LIVE,id:'draft',keepIn:team=>sentHere(team,'draft'),hidden:()=>document.hidden});return kept={feed,replay:createLive(feed),view:'board',by:'round',round:null,team:null,pos:'all',query:'',only:'available',shown:40,practice:true,get lostAt(){return feed.lostAt;},mine:new Map()};}
 const first=D.picks[0][4]*1000,to=D.picks.at(-1)[4]*1000+60000,from=first-60000,rounds=[...new Set(D.order.map(o=>o[0]))];
 kept={view:'board',by:'round',round:null,team:null,pos:'all',query:'',only:'available',shown:40,practice:false,lostAt:null,answer:'normal',mine:new Map(),
  replay:createReplay({name:'draft',from,to,speeds:SPEEDS.draft,start:1,times:[...D.picks.map(p=>p[4]*1000),...D.trades.map(t=>t[0]*1000)],jump:'Choose a round',
   days:[...rounds.map(r=>({at:r===1?from:D.picks.filter(p=>p[0]<r).at(-1)[4]*1000,label:'Round '+r})),{at:to,label:'The end'}]})};
 return kept;
}
function practiceOf(room,teamId){
 if(!room.mine.has(teamId)){
  const p={picks:new Map(),stopped:new Set(),notices:[]};if(room.feed){p.desk=room.feed.desk;room.mine.set(teamId,p);return p;}
  p.desk=practiceDesk({now:()=>room.replay.clock.at,answer:()=>room.answer,check:r=>{const why=whyNot(room,teamId,r.target,r.player);return why?{ok:false,why}:{ok:true};},place:r=>p.picks.set(r.target,{playerId:r.player,at:Math.floor(room.replay.clock.at/1000)}),statusOf:()=>'Selected'});
  room.mine.set(teamId,p);
 }
 return room.mine.get(teamId);
}
/** The server version: this team's own picks that MFL shows and the shared board hasn't read yet. */
const early=(room,teamId)=>!room.feed?.board?[]:room.feed.desk.ahead(teamId).filter(x=>x.kind==='pick'&&x.player&&!room.feed.board.picks.some(p=>slotName(p[0],p[1])===x.target));
const picksOf=(room,teamId)=>room.feed?{picks:[...room.feed.board.picks,...early(room,teamId).map(x=>[...x.target.split('.').map(Number),teamId,x.player,Math.floor(x.at/1000),false])],trades:room.feed.board.trades,swapped:new Map()}:room.practice?withPracticePicks(D,practiceOf(room,teamId).picks):{picks:D.picks,trades:D.trades,swapped:new Map()};
const draftAt=(room,teamId,now=room.lostAt??room.replay.clock.at)=>{const {picks,trades}=picksOf(room,teamId),b=room.feed?.board;return b?readDraft({order:b.order,picks,trades,opensAt:b.event.opensAt},Math.max(now,...[...picks.map(p=>p[4]),...trades.map(t=>t[0])].map(s=>s*1000))):readDraft({order:D.order,picks,trades},now);};
/** The picks practice changed, by label. Empty when practice is off. */
const changedIn=(room,teamId,draft,now=room.lostAt??room.replay.clock.at)=>{if(room.feed||!room.practice||!practiceOf(room,teamId).picks.size)return {slots:new Set(),taken:new Map()};
 const real=readDraft({order:D.order,picks:D.picks,trades:D.trades},now);return {slots:practiceSlots(draft,real,{mine:practiceOf(room,teamId).picks,swapped:picksOf(room,teamId).swapped}),taken:real.taken};};
const statusOf=(draft,slot,id)=>eligible(slot,{pos:WHO.get(id)?.pos??null,takenBy:draft.taken.get(id)??null,held:D.onRosters.includes(id)});
/** Why this team can't take this player with this pick now, or null. */
function whyNot(room,teamId,label,playerId){
 if(room.lostAt!==null)return STALE;const draft=draftAt(room,teamId),slot=draft.current;
 if(!slot||slot.label!==label)return 'That pick has already been made.';if(slot.holder!==teamId)return fname(slot.holder)+' is on the clock.';
 const s=statusOf(draft,slot,playerId);if(!s.ok)return s.why;
 return room.practice&&!room.feed?practicePickWhy(D,practiceOf(room,teamId).picks,label,playerId,WHO):null;
}
export function DraftRoom(snapshot,teamId){
 const date=snapshot.calendar?.rows.find(r=>r.key==='rookieDraft'&&r.season>snapshot.season),next=date?.start?'Next: Rookie Draft, '+whenLabel(date)+(date.basis==='rule'?', expected by league rule':'')+'.':'The next Rookie Draft has no date yet.';
 if(!D)return [StatePanel({kind:'empty',title:'No draft is running',body:next}),h('p',null,h('a',{class:'ulink',href:sectionHref('rookie-draft','My picks')},'See the picks you hold'))];
 const room=theRoom();if(!room.feed)return drawDraft(snapshot,teamId,room,next);
 // The server version waits for a board before it draws anything. The page looks again by itself.
 const page=h('div',{class:'lr-room'}),say=h('div',null),{feed}=room,tell=()=>say.replaceChildren(StatePanel(feed.note?{kind:'empty',title:'There’s no board yet',body:feed.note}:feed.lostAt!==null?{kind:'error',title:'The board couldn’t be read',body:'This page keeps trying.'}:{kind:'loading',title:'Reading the board…'}));
 const show=()=>page.replaceChildren(...drawDraft(snapshot,teamId,room,next)[0].childNodes);
 if(feed.board)show();else{tell();page.replaceChildren(room.replay.strip(),say);room.replay.watch(()=>{if(!say.isConnected)return false;if(feed.board){show();return false;}tell();return true;});}
 return [page];
}
function drawDraft(snapshot,teamId,room,next){
 const {replay,feed=null}=room,index=playerIndex(snapshot),queue=privateQueue(teamId,DATA.season),me=()=>practiceOf(room,teamId),mine=placeFor(store,teamId),unsentKey=mine.key('draftpick.'+teamId);
 const pinned=h('div',{class:'lr-pin'}),clock=h('strong',{class:'num'}),notices=h('div',{class:'lr-notices'}),body=h('div',{class:'lr-main'}),rail=h('aside',{class:'lr-rail','aria-label':'My draft'}),tools=h('div',{class:'lr-tools'}),count=h('p',{role:'status',class:'muted cap'});
 let draft=draftAt(room,teamId),changed=changedIn(room,teamId,draft),signature='',seen=replay.clock.at;room.team??=teamId;
 const nameOf=id=>WHO.get(id)?.name??'Name not listed',posOf=id=>WHO.get(id)?.pos??null;
 const Player=id=>h('span',{class:'dr-player'},posOf(id)?PositionChip(posOf(id)):null,index.byId.has(id)?h('button',{type:'button',class:'ubtn fo-player','data-fk':'p:'+id,on:{click:e=>openPlayerProfile(id,e.currentTarget,{snapshot})}},nameOf(id)):h('b',null,nameOf(id)));
 /** Says Practice beside a pick practice changed, and beside a player who isn't where 2026 had him because of it. */
 const Mark=s=>changed.slots.has(s.label)||pending(s.label)?practiceTag():null,moved=id=>{const s=draft.taken.get(id);return s?changed.slots.has(s.label):room.practice&&changed.taken.has(id);},PlayerMark=id=>moved(id)?practiceTag():null;
 const Queue=id=>h('button',{type:'button',class:'research-star','data-fk':'queue:'+id,'aria-label':'My queue: '+nameOf(id),'aria-pressed':String(queue.has(id)),on:{click:()=>{queue.has(id)?queue.remove(id):queue.add(id);paint(true);}}},queue.has(id)?'★':'☆');
 const myTurn=()=>draft.current?.holder===teamId,waiting=()=>room.practice?me().desk.waiting(teamId):[],pending=label=>waiting().some(r=>r.target===label);
 const unsent=()=>{const u=mine.store.get(unsentKey,null);return u&&!!u.practice===room.practice&&draft.current?.label===u.slot&&myTurn()&&WHO.has(u.player)?u:null;};
 const deal=slot=>{const c=contractFor(slot);return moneyExact(c.salary)+' a year for '+c.years+' years'+(c.option?', with a 4th-year option at '+moneyExact(c.option.salary):'');};

 /** The server version only: what has to be true before a pick can be started. Returns why not, or null. */
 async function notReady(){
  if(!feed||room.lostAt!==null)return null;me().notices=me().notices.filter(t=>!t.startsWith('Practice: your selection'));await feed.readOwn();const own=feed.own(teamId);paint(true);
  if(!own)return ['Sign in as this team',feed.signedInAs()?'You’re signed in as '+fname(feed.signedInAs())+'. You can only act for your own team.':feed.why??'Your own team couldn’t be read. Try again in a moment.'];
  return own.actions.on?null:['Picks are paused',own.actions.why];
 }
 // ---------- make a pick ----------
 async function take(id,opener){
  const early=await notReady();if(early)return refuse(...early,opener);
  replay.pause();me().notices=me().notices.filter(t=>!t.startsWith(ON_CLOCK));const slot=draft.current,why=slot?whyNot(room,teamId,slot.label,id):'The draft is over.';if(why)return refuse('You can’t pick him now',why,opener);
  if(pending(slot.label))return refuse('Not confirmed yet','Your selection at '+slot.label+' isn’t confirmed. Check it before you try again.',opener);
  mine.store.set(unsentKey,{slot:slot.label,player:id,practice:room.practice});paint(true);
  // the pick is for the team that has it as this window opens, whatever happens before the press. If it was traded or used by then, the server refuses it
  const holder=slot.holder;
  finalStep({title:'Pick '+nameOf(id)+' at '+slot.label,confirm:room.practice?'Make practice pick':'Make pick',opener,
   practice:room.practice?async()=>{
    // the board may have moved on while the window was open. It isn't read again for this press: the server checks MFL's own list before anything is sent
    if(feed){const now=whyNot(room,teamId,slot.label,id);if(now)return {step:'refused',why:now};}
    return me().desk.submit({id:requestId(),kind:'pick',team:holder,target:slot.label,player:id});}:null,after:r=>{if(r.step==='confirmed')mine.store.set(unsentKey,null);paint(true);},
   lines:[[posOf(id),WHO.get(id).nfl].filter(Boolean).join(', ')+(slot.original===teamId?'':'. This pick came from '+fname(slot.original)+'.'),'By league rule he gets '+deal(slot)+'.',slot.round===1?'A Round 1 pick can’t go on your taxi squad.':null,'He’s yours once MFL shows the selection. His contract is checked separately.'].filter(Boolean)});
 }
 const PickButton=id=>h('button',{type:'button',class:'ubtn pri','data-fk':'pick:'+id,'aria-label':'Pick '+nameOf(id),on:{click:e=>take(id,e.currentTarget)}},'Pick');

 // ---------- views ----------
 const via=s=>s.holder===s.original&&!s.sixTraded?null:h('small',{class:'lr-sub'},'pick from '+fname(s.original)+(s.sixTraded?'. Round 6 picks can’t be traded.':''));
 function Cell(s){
  const now=s===draft.current,wait=pending(s.label);
  return h('td',{class:['lr-slot',s.holder===teamId?'is-mine':'',now?'is-now':''].join(' ').trim(),'aria-current':now?'true':null},h('small',null,s.label+' · '+fname(s.holder)),wait?StatusLabel('Selection pending'):s.playerId?Player(s.playerId):now?h('b',null,'On the clock'):null,' ',Mark(s),via(s));
 }
 function Board(){
  const rounds=[...new Set(draft.slots.map(s=>s.round))],most=Math.max(...draft.slots.map(s=>s.pick));count.textContent=draft.made.length+' of '+draft.slots.length+' picks made'+(changed.slots.size?' · '+plural(changed.slots.size,'pick')+' changed by practice, not 2026':'');
  const grid=h('div',{class:'dt-scroll lr-grid',role:'region',tabindex:'0','aria-label':'Draft board'},h('table',{class:'dt'},h('caption',{class:'sr-only'},'Draft board, one column for each round'),h('thead',null,h('tr',null,h('th',{scope:'col'},'Pick'),rounds.map(r=>h('th',{scope:'col'},'Round '+r)))),
   h('tbody',null,Array.from({length:most},(_,i)=>h('tr',null,h('th',{scope:'row',class:'num'},String(i+1)),rounds.map(r=>{const s=draft.slots.find(x=>x.round===r&&x.pick===i+1);return s?Cell(s):h('td',null);}))))));
  const round=room.round??String(draft.current?.round??rounds.at(-1)),list=draft.slots.filter(s=>room.by==='round'?s.round===Number(round):s.holder===room.team);
  const narrow=h('div',{class:'lr-narrow'},h('div',{class:'lr-tools'},choice('Board','lr-by',[['round','By round'],['team','By team']],room.by,v=>{room.by=v;paint(true);},{hide:true}),
    room.by==='round'?choice('Round','lr-round',rounds.map(r=>[String(r),String(r)]),round,v=>{room.round=v;paint(true);}):pick('lr-team','Team',SIM_FRANCHISES.map(f=>[f.id,f.name]),room.team,v=>{room.team=v;paint(true);})),
   h('ol',{class:'lr-slots'},list.map(s=>h('li',{class:[s.holder===teamId?'is-mine':'',s===draft.current?'is-now':''].join(' ').trim()||null},h('b',{class:'num'},s.label),h('span',{class:'lr-slot-team'},fname(s.holder),via(s)),h('span',null,pending(s.label)?StatusLabel('Selection pending'):s.playerId?Player(s.playerId):s===draft.current?h('b',null,'On the clock'):h('span',{class:'muted'},'Not picked'),Mark(s))))));
  return [grid,narrow];
 }
 const ids=D?[...new Set([...D.prospects,...D.picks.map(p=>p[3])])].filter(id=>WHO.get(id)?.name).sort((a,b)=>nameOf(a).localeCompare(nameOf(b))):[];
 function Players(){
  const slot=draft.current,all=ids.map(id=>({id,s:statusOf(draft,slot,id)})),rows=all.filter(({id,s})=>(room.only==='all'||room.only==='queue'&&queue.has(id)||room.only==='available'&&s.ok)&&(room.pos==='all'||posOf(id)===room.pos)&&(!room.query||searchKey(nameOf(id)).includes(room.query)));
  count.textContent=plural(rows.length,'player')+', by name. This list has no rankings.';if(!rows.length)return [StatePanel({kind:'empty',title:'No players match'})];
  const page=rows.slice(0,room.shown),turn=myTurn()&&!pending(slot.label);
  return [DataTable({caption:'Players in this draft',tableClass:'dt-text dr-wide lr-prospects',rows:page,columns:[{key:'q',label:h('span',{class:'sr-only'},'My queue'),render:r=>Queue(r.id)},{key:'player',label:'Player',id0:true,render:r=>h('span',null,Player(r.id),PlayerMark(r.id))},{key:'nfl',label:'NFL team',render:r=>WHO.get(r.id).nfl??h('span',{class:'muted'},'Not listed')},
    {key:'status',label:'Status',render:r=>h('span',{class:'lr-you'},StatusLabel(r.s.status),r.s.ok?null:h('small',null,r.s.why))},...(turn?[{key:'act',label:h('span',{class:'sr-only'},'Pick'),render:r=>r.s.ok?PickButton(r.id):null}]:[])]}),
   rows.length>page.length?h('div',{class:'player-more'},h('button',{type:'button',class:'ubtn','data-fk':'lr-more',on:{click:()=>{room.shown+=40;paint(true);}}},'Show '+Math.min(40,rows.length-page.length)+' more')):null].filter(Boolean);
 }
 function MyList(){
  const list=queue.ids().filter(id=>WHO.has(id));count.textContent=list.length?'Your own order. Only you see it, in this browser.':'';if(!list.length)return [StatePanel({kind:'empty',title:'Your queue is empty',body:'Use the star next to a player to add him.'})];
  return [h('ol',{class:'lr-queue'},list.map((id,i)=>{const s=statusOf(draft,draft.current,id),gone=s.status==='Selected';
   return h('li',{class:gone?'is-gone':null},h('b',{class:'num'},String(i+1)),h('span',{class:'lr-queue-name'},Player(id),PlayerMark(id),s.ok?null:h('small',{class:'muted'},s.why)),h('span',{class:'lr-queue-act'},myTurn()&&s.ok?PickButton(id):null,
    h('button',{type:'button',class:'ubtn','data-fk':'up:'+id,'aria-label':'Move '+nameOf(id)+' up',disabled:i===0,on:{click:()=>{queue.move(id,-1);paint(true);}}},'↑'),h('button',{type:'button',class:'ubtn','data-fk':'down:'+id,'aria-label':'Move '+nameOf(id)+' down',disabled:i===list.length-1,on:{click:()=>{queue.move(id,1);paint(true);}}},'↓'),
    h('button',{type:'button',class:'ubtn','data-fk':'off:'+id,'aria-label':'Take '+nameOf(id)+' out of my queue',on:{click:()=>{queue.remove(id);paint(true);}}},'Remove')));}))];
 }
 const asset=ref=>{const now=/^d\d{4}-(\d)-(\d\d)$/.exec(ref),later=/^f(\d{4})-(\d)-(\d{4})$/.exec(ref);return now?now[1]+'.'+now[2]:later?later[1]+' Round '+later[2]+(' ('+fname(later[3])+')'):ref[0]==='p'?nameOf(ref.slice(1)):'Something not listed';};
 function Activity(){
  const list=[...draft.made.map(s=>({at:s.at,s})),...draft.trades.map(t=>({at:t.at,t}))].sort((a,b)=>b.at-a.at);count.textContent=list.length?'Newest first':'Nothing has happened yet';if(!list.length)return [StatePanel({kind:'empty',title:'Nothing has happened yet'})];
  return [h('ol',{class:'lr-feed'},list.map(({at,s,t})=>h('li',{class:(s?s.holder===teamId:[t.a,t.b].includes(teamId))?'is-mine':null},h('span',{class:'muted lr-when'},when(at)),s?h('span',null,s.label+' · '+fname(s.holder)+' picked ',Player(s.playerId),s.byCommissioner?h('small',{class:'lr-sub'},'Entered by the commissioner'):null,Mark(s)):
    h('span',null,h('b',null,'Trade: '),fname(t.a)+' sent '+t.gaveA.map(asset).join(', ')+' to '+fname(t.b)+' for '+t.gaveB.map(asset).join(', ')))))];
 }
 const VIEW={board:Board,players:Players,list:MyList,activity:Activity};

 // ---------- always in view ----------
 function pin(){
  const n=untilNext(draft,teamId),slot=draft.current,cell=(label,value,cls)=>h('div',{class:cls??null},h('small',null,label),typeof value==='string'?h('strong',null,value):value);
  return h('div',{class:'lr-pin-in lr-pin-draft'+(myTurn()?' is-turn':'')},feed?practiceTag():changed.slots.size||waiting().length?practiceTag('Practice draft, not 2026'):null,cell(slot?'On the clock · '+slot.label:'Draft',slot?fname(slot.holder):draft.done?'Finished':'Not started'),cell(draft.clockFrom===null?'Time':'Since the last pick',clock),cell('Your next pick',n?n.slot.label+(n.picks?' · '+plural(n.picks,'pick')+' away':' · now'):'None left'),
   h('button',{type:'button',class:'ubtn pri','data-fk':'lr-make',disabled:!myTurn(),on:{click:()=>{room.view='players';room.only='available';Tools();paint(true);body.scrollIntoView({block:'nearest'});tools.querySelector('#lr-search')?.focus();}}},'Make a pick'));
 }
 function Rail(){
  const mine=draft.slots.filter(s=>s.holder===teamId),spend=mine.filter(s=>s.playerId).reduce((n,s)=>n+contractFor(s).salary,0),u=unsent(),wait=waiting();
  return [u&&!wait.length?h('section',{class:'lr-waiting'},h('h2',null,u.practice?'Practice: not sent yet':'Not sent yet'),h('div',null,h('span',null,nameOf(u.player)+' at '+u.slot),h('span',{class:'lr-queue-act'},h('button',{type:'button',class:'ubtn pri','data-fk':'unsent',on:{click:e=>take(u.player,e.currentTarget)}},'Review'),h('button',{type:'button',class:'ubtn','data-fk':'unsent-off',on:{click:()=>{mine.store.set(unsentKey,null);paint(true);}}},'Discard')))):null,
   wait.length?h('section',{class:'lr-waiting'},h('h2',null,'Practice: not confirmed'),wait.map(r=>h('div',null,h('span',null,'Your selection at '+r.target),settleButtons(r,me().desk,(x,found)=>{if(x.step==='confirmed')mine.store.set(unsentKey,null);const text='Practice: your selection at '+r.target+': '+found;me().notices.unshift(text);speak(text);paint(true);})))):null,
   h('section',null,h('h2',null,'My picks'),mine.length?h('ul',{class:'lr-mine'},mine.map(s=>h('li',null,h('span',{class:'dr-player'},h('b',{class:'num'},s.label),s.playerId&&!pending(s.label)?Player(s.playerId):h('span',{class:'muted'},pending(s.label)?'Selection pending':s===draft.current?'On the clock':'Not picked yet'),Mark(s)),h('span',{class:'lr-mine-end'},Money({value:contractFor(s).salary}),h('small',{class:'muted'},'a year'))))):h('p',{class:'muted'},'You hold no picks in this draft.'),
     Note('Salaries come from the league’s rookie scale. '+(spend?(mine.some(s=>changed.slots.has(s.label))?'Practice total, your selections so far: ':'Your selections so far: ')+moneyExact(spend)+' a year.':''))),
   h('section',null,h('h2',null,'Up next'),h('ol',{class:'lr-next'},draft.next.slice(0,6).map(s=>h('li',null,h('b',{class:'num'},s.label),' ',fname(s.holder),' ',Mark(s)))),draft.next.length?null:h('p',{class:'muted'},'No picks left.')),
   h('p',null,h('a',{class:'ulink',href:sectionHref('market','Trade war room')},'Trade a pick'))].filter(Boolean);
 }
 function paint(force=false){
  if(feed){for(const x of feed.news()){const text='Practice: your selection at '+x.target+': '+endedAs(x);me().notices.unshift(text);speak(text);force=true;if(x.step==='confirmed')mine.store.set(unsentKey,null);}
   const slot=draftAt(room,teamId).current,text=ON_CLOCK+(slot?' at '+slot.label:'')+'.';if(slot?.holder===teamId&&!me().stopped.has(slot.label)){me().stopped.add(slot.label);me().notices.unshift(text);speak(text);force=true;}else if(slot?.holder!==teamId)me().notices=me().notices.filter(t=>!t.startsWith(ON_CLOCK));}
  const now=replay.clock.at;draft=draftAt(room,teamId);changed=changedIn(room,teamId,draft);clock.textContent=draft.done?'Final':draft.clockFrom===null?'Before the first pick':room.lostAt!==null?'Not up to date':clockText(now-draft.clockFrom);
  const sign=[feed?[feed.version,!!behindLine(feed,now),JSON.stringify(feed.own(teamId)),waiting().map(r=>r.id+r.step+r.why),early(room,teamId).map(x=>x.target)].join():'',draft.made.length,draft.trades.length,room.lostAt===null?'':spanText(now-room.lostAt)].join('|');if(!force&&sign===signature)return;signature=sign;
  keepPlace(layout,null,()=>{pinned.replaceChildren(pin());notices.replaceChildren(...[staleLine(room,now),feed?behindLine(feed,now):null,feed?othersLine(feed.own(teamId)):null,...early(room,teamId).map(x=>aheadLine('your pick at '+x.target)),feed&&feed.own(teamId)?.actions.on===false?h('p',{class:'lr-notice is-out'},feed.own(teamId).actions.why):null,...(room.practice?me().notices.slice(0,2):[]).map(t=>h('p',{class:'lr-notice'},t))].filter(Boolean));body.replaceChildren(...VIEW[room.view]());rail.replaceChildren(...Rail());});
 }
 /** In practice the replay stops when this team comes on the clock, once for each pick. Play lets the 2026 pick stand. */
 function stopForMe(){
  if(feed)return;
  const before=seen,now=replay.clock.at;seen=now;if(!room.practice||room.lostAt!==null||now<=before||!replay.clock.playing)return;
  const d=draftAt(room,teamId),slot=[...d.made.filter(s=>s.at>before),d.current].find(s=>s&&s.holder===teamId&&!me().picks.has(s.label)&&!me().stopped.has(s.label));if(!slot)return;
  me().stopped.add(slot.label);const last=d.slots[slot.index-1]?.at??null,text=ON_CLOCK+' at '+slot.label+'. Make a practice pick, or press Play to keep the 2026 pick.';me().notices.unshift(text);speak(text);
  replay.pause();if(last!==null&&slot.at!==null){seen=last;replay.go(last);}paint(true);
 }
 function Tools(){
  const set=(name,key)=>v=>{room[key]=v;room.shown=40;Tools();paint(true);tools.querySelector('[data-fk="'+name+':'+v+'"]')?.focus();};
  tools.replaceChildren(choice('Show','lr-dview',[['board','Board'],['players','Players'],['list','My queue'],['activity','Activity']],room.view,set('lr-dview','view'),{hide:true}),
   ...(room.view==='players'?[choice('Filter','lr-only',[['available','Available'],['queue','In my queue'],['all','Everyone']],room.only,set('lr-only','only'),{hide:true}),h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'lr-search'},'Player',h('input',{id:'lr-search',type:'search',class:'field',value:room.query,on:{input:e=>{room.query=searchKey(e.target.value);room.shown=40;paint(true);}}})),pick('lr-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],room.pos,v=>{room.pos=v;room.shown=40;paint(true);}))]:[]));
 }
 const answers=h('div',{class:'lr-answers'}),Answers=()=>answers.replaceChildren(...(room.practice&&!feed?[pick('lr-answer','When I send',ANSWERS,room.answer,v=>{room.answer=v;}),h('button',{type:'button',class:'ubtn','data-fk':'lr-clear',on:{click:()=>{room.mine.delete(teamId);if(mine.store.get(unsentKey,null)?.practice)mine.store.set(unsentKey,null);speak('Your practice picks are cleared.');paint(true);}}},'Clear my practice picks'),connectionButton(room,()=>paint(true))]:[]));
 const about=h('p',{class:'muted cap'}),explain=()=>{replay.practice(room.practice);about.textContent=feed?'Practice: a made-up draft with made-up players. Nothing goes to MFL.':room.practice?'Practice: the replay stops when you’re on the clock. If another team took your player later in 2026, it gets the one you passed on. If you use a pick that was traded in 2026, that trade doesn’t happen. Anything marked Practice isn’t a 2026 result. Nothing goes to MFL.':'These are the real 2026 selections and trades. Nothing here is live, and nothing is sent.';};
 const practice=h('label',{class:'lr-practice'},h('input',{type:'checkbox',id:'lr-practice',checked:room.practice,on:{change:e=>{room.practice=e.target.checked;room.lostAt=null;Answers();explain();paint(true);}}}),'Practice picks');
 const layout=h('div',{class:'lr-layout'},h('div',{class:'lr-work'},tools,count,body),rail);
 Tools();Answers();explain();const strip=feed?replay.strip():replay.strip(practice,answers);paint(true);
 replay.watch(()=>{if(!layout.isConnected)return false;stopForMe();paint();return true;});
 return [h('div',{class:'lr-room'},feed?null:h('p',{class:'lr-off'},h('b',null,'No draft is running now. '),next),strip,about,pinned,notices,layout)];
}
