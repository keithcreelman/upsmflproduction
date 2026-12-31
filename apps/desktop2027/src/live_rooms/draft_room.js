// The live draft room. The board moves on only when MFL shows a selection. Time passed is shown; there is no countdown and nothing picks for anyone.
// Today it plays back the 2026 draft. A pick stops at the last step: nothing is sent.
// One screen: who is on the clock, the whole board, then the players still here beside the owner's own queue and the last picks. A phone shows them one at a time.
// The owner's own order, notes and queue are read here and shown only in their own list. The board never carries them.
// Anyone who isn't signed in as the team on screen gets the board as the whole league sees it. It is drawn for no team (teamId null), so nothing in it is an owner's own.
import {h} from '../lib/dom.js';
import {keepPlace} from '../lib/keep_place.js';
import {store} from '../core/store.js';
import {onWhose,placeFor} from '../core/whose.js';
import {PositionChip,FranchiseCell} from '../components/cell/cell.js';
import {DataTable} from '../components/table/table.js';
import {Money} from '../components/money/money.js';
import {Label} from '../components/label/label.js';
import {StatePanel} from '../components/state/state.js';
import {openPlayerProfile} from '../components/player/profile.js';
import {franchiseById,SIM_FRANCHISES} from '../data/sim_franchises.js';
import {playerIndex,searchKey} from '../data/player_index.js';
import {ROOMS_REPLAY} from '../data/live_rooms_replay.js';
import {ROOMS_SERVER} from './connection.js';
import {createFeed} from './server_feed.js';
import {plural,moneyExact,position,nflTeam,snapshotDateLabel} from '../format/index.js';
import {whenLabel} from '../components/standings/calendar_verified.js';
import {sectionHref} from '../components/kit/kit.js';
import {prospectFacts,nflWords,nflOrder,nflSpot,ranksLeft} from '../components/draft/prospect_facts.js';
import {DRAFT_BOOK} from '../data/draft_book.js';
import {firstOwner} from '../components/draft/history_model.js';
import {isCommissioner} from '../components/commissioner/access.js';
import {boardBook} from '../data/draft_board.js';
import {names,SPEEDS} from './replay.js';
import {noKind,NO_WORDS,pickSheet,checksFor,contractRows} from './draft_sheet.js';
import {readDraft,eligible,contractFor,untilNext,slotName,newestFirst,ROUND_SIX_TEXT} from './draft_engine.js';
import {practiceDesk,withPracticePicks,practicePickWhy,practiceSlots,ANSWERS} from './practice.js';
import {ownRoom,createReplay,createLive,endedAs,lookOnReturn,behindLine,othersLine,aheadLine,sentHere,clockText,when,choice,pick,privateQueue,refuse,requestId,speak,spanText,STALE,staleLine,connectionButton,practiceTag,settleButtons} from './room_kit.js';

const fname=id=>franchiseById(id).name;
/** Said to everyone who gets the public board: what it leaves out, and who has it. */
export const publicWords=id=>'This is the public draft board, the same for the whole league. '+fname(id)+'’s queue, ranks, notes and practice picks show only to its own signed-in owner.';
const STATUS={Available:'available',Selected:'selected','Selection pending':'pending','On a UPS roster':'rostered',Restricted:'restricted','Not verified':'notVerified'};
const StatusLabel=s=>Label({family:'draft',value:STATUS[s]});
// Where the board comes from: the 2026 record, or in a practice draft on one Mac, the room server (connection.js).
const LIVE=ROOMS_SERVER?.practice===true?ROOMS_SERVER:null,DATA=LIVE?LIVE.league:ROOMS_REPLAY,D=DATA?.draft??null,WHO=DATA?names(DATA):new Map();
const ON_CLOCK='Practice: you’re on the clock';
// “via” is the team that first had the pick (history_model.js). A practice draft isn't in the league's record: it knows only who held the pick when the draft opened.
const viaName=s=>firstOwner(LIVE?null:DRAFT_BOOK,{season:DATA?.season,round:s.round,pick:s.pick,holder:s.holder,original:s.original},fname);
let kept=null;
if(LIVE)lookOnReturn(()=>kept?[kept.feed]:[]);
/** What a reader chooses here, and what they practiced. It goes when they do; only the replay's own clock stays where it is. */
const choices=()=>({view:'players',layout:null,round:null,mineOnly:false,open:new Set(),pos:'all',query:'',only:'available',sort:null,shown:20,feedOpen:false,mine:new Map()});
onWhose(()=>{if(kept)Object.assign(kept,choices(),kept.feed?{}:{practice:false,lostAt:null,answer:'normal'});});
function theRoom(){
 if(kept)return kept;
 if(LIVE){const feed=createFeed({server:LIVE,id:'draft',keepIn:team=>sentHere(team,'draft'),hidden:()=>document.hidden});return kept={feed,replay:createLive(feed),...choices(),practice:true,get lostAt(){return feed.lostAt;}};}
 const first=D.picks[0][4]*1000,to=D.picks.at(-1)[4]*1000+60000,from=first-60000,rounds=[...new Set(D.order.map(o=>o[0]))];
 kept={...choices(),practice:false,lostAt:null,answer:'normal',
  replay:createReplay({name:'draft',from,to,speeds:SPEEDS.draft,start:1,times:[...D.picks.map(p=>p[4]*1000),...D.trades.map(t=>t[0]*1000)],jump:'Choose a round',
   days:[...rounds.map(r=>({at:r===1?from:D.picks.filter(p=>p[0]<r).at(-1)[4]*1000,label:'Round '+r})),{at:to,label:'The end'}]})};
 return kept;
}
/** Whether this team is practicing here. Nobody is, on the public board. */
const practicing=(room,teamId)=>teamId!==null&&room.practice;
function practiceOf(room,teamId){
 if(!ownRoom(teamId,room.feed))throw new Error('Not signed in as this team.');
 if(!room.mine.has(teamId)){
  const p={picks:new Map(),stopped:new Set(),notices:[],sent:new Map(),asked:new Set()};if(room.feed){p.desk=room.feed.desk;room.mine.set(teamId,p);return p;}
  p.desk=practiceDesk({now:()=>room.replay.clock.at,answer:()=>room.answer,check:r=>{const why=!ownRoom(teamId)?'You’re no longer signed in as this team.':whyNot(room,teamId,r.target,r.player);return why?{ok:false,why}:{ok:true};},place:r=>p.picks.set(r.target,{playerId:r.player,at:Math.floor(room.replay.clock.at/1000)}),statusOf:()=>'Selected'});
  room.mine.set(teamId,p);
 }
 return room.mine.get(teamId);
}
/** The server version: this team's own picks that MFL shows and the shared board hasn't read yet. */
const early=(room,teamId)=>teamId===null||!room.feed?.board?[]:room.feed.desk.ahead(teamId).filter(x=>x.kind==='pick'&&x.player&&!room.feed.board.picks.some(p=>slotName(p[0],p[1])===x.target));
const picksOf=(room,teamId)=>room.feed?{picks:[...room.feed.board.picks,...early(room,teamId).map(x=>[...x.target.split('.').map(Number),teamId,x.player,Math.floor(x.at/1000),false])],trades:room.feed.board.trades,swapped:new Map()}:practicing(room,teamId)?withPracticePicks(D,practiceOf(room,teamId).picks):{picks:D.picks,trades:D.trades,swapped:new Map()};
const readAt=(room,teamId,now,without=null)=>{const all=picksOf(room,teamId),picks=without?all.picks.filter(p=>slotName(p[0],p[1])!==without):all.picks,{trades}=all,b=room.feed?.board;return b?readDraft({order:b.order,picks,trades,opensAt:b.event.opensAt},Math.max(now,...[...picks.map(p=>p[4]),...trades.map(t=>t[0])].map(s=>s*1000))):readDraft({order:D.order,picks,trades},now);};
/** This team's own practice pick that went out and has no answer, though the stand-in already has it. Nobody has seen MFL show it, so it isn't a selection yet.
 *  Once a later pick is in, MFL has moved on by itself and its list is the answer. The server version needs none of this: its board is MFL's own list. */
const unseen=(room,teamId,draft)=>{if(room.feed||!practicing(room,teamId))return null;const p=practiceOf(room,teamId);
 return p.desk.waiting(teamId).map(r=>draft.slots.find(s=>s.label===r.target)).find(s=>s&&s.playerId!==null&&p.picks.get(s.label)?.playerId===s.playerId&&!draft.made.some(x=>x.index>s.index))?.label??null;};
const timeOf=(room,teamId)=>(teamId===null&&!room.feed?null:room.lostAt)??room.replay.clock.at;
/** The draft as everything on this page reads it. It stays on a pick until MFL is known to show the selection. */
const draftAt=(room,teamId,now=timeOf(room,teamId))=>{const draft=readAt(room,teamId,now),hold=unseen(room,teamId,draft);return hold?readAt(room,teamId,now,hold):draft;};
/** The picks practice changed, by label. Empty when practice is off. */
const changedIn=(room,teamId,draft,now=timeOf(room,teamId))=>{if(room.feed||!practicing(room,teamId)||!practiceOf(room,teamId).picks.size)return {slots:new Set(),taken:new Map()};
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
 if(!D)return [StatePanel({kind:'empty',title:'The draft isn’t running',body:next}),h('p',null,h('a',{class:'ulink',href:sectionHref('rookie-draft','My picks')},'See the picks you hold'))];
 const room=theRoom();let nodes=[];
 /** The owner's page or the public one, whichever this reader may have. */
 const draw=()=>{const own=ownRoom(teamId,room.feed);return nodes=drawDraft(snapshot,own?teamId:null,room,next,{looking:own?null:teamId,turned:()=>ownRoom(teamId,room.feed)!==own,turn});};
 function turn(){const [old]=nodes;if(old?.isConnected)old.replaceWith(...draw());}
 const off=onWhose(()=>{if(!nodes[0]?.isConnected&&!room.feed)return off();if(nodes.length)turn();});
 if(!room.feed)return draw();
 // The server version waits for a board before it draws anything. The page looks again by itself.
 const page=h('div',{class:'lr-room'}),say=h('div',null),{feed}=room,tell=()=>say.replaceChildren(StatePanel(feed.note?{kind:'empty',title:'There’s no board yet',body:feed.note}:feed.lostAt!==null?{kind:'error',title:'The board couldn’t be read',body:'This page keeps trying.'}:{kind:'loading',title:'Reading the board…'}));
 if(feed.board)return draw();
 tell();page.replaceChildren(room.replay.strip(),say);room.replay.watch(()=>{if(!say.isConnected)return false;if(feed.board){page.replaceWith(...draw());return false;}tell();return true;});
 return [page];
}
const POS=[['all','All'],['QB','QB'],['RB','RB'],['WR','WR'],['TE','TE'],['kick','PK/PN'],['idp','IDP']],IN={kick:['PK','PN'],idp:['DL','LB','DB']},inPos=(pos,want)=>want==='all'||(IN[want]??[want]).includes(pos);
const LAYOUTS=[['grid','Grid'],['round','By round'],['team','By franchise']];
/** Room for twelve picks across at a glance, for the grid at all, for two rounds side by side, and for one thing at a time. The words on the page don't depend on these. */
const WIDE=1200,GRID=1024,TWO=900,PHONE=700,wideNow=()=>globalThis.innerWidth;
/** What the page's heading says about the board, kept up to date while the room is drawn. */
// made the first time the page asks for it: this file is also read where there is no page
let stamp=null;
export const roomStamp=()=>D?(stamp??=h('span',{class:'dm-stamp'})):null;
/** teamId: the reader's own team, or null for the public board, and then looking is the team on screen. turned(): the reader isn't who this was drawn for; turn() draws it again. */
function drawDraft(snapshot,teamId,room,next,{looking=null,turned=()=>false,turn=()=>{}}={}){
 const {replay,feed=null}=room,index=playerIndex(snapshot),away=teamId===null,NOBODY={ids:()=>[],has:()=>false},queue=away?NOBODY:privateQueue(teamId,DATA.season),own=()=>boardBook(store,teamId,String(DATA.season)),me=()=>practiceOf(room,teamId),mine=away?null:placeFor(store,teamId),unsentKey=mine?.key('draftpick.'+teamId);
 const pinned=h('div',{class:'lr-pin dm-pin'}),clock=h('strong',{class:'num dm-elapsed'}),notices=h('div',{class:'lr-notices'}),waitbox=h('div',{class:'dm-wait'}),tabs=h('div',{class:'dm-tabs'}),board=h('section',{class:'dm-boardpart','aria-label':'Draft board'}),
  find=h('div',{class:'dm-find'}),list=h('div',{class:'dm-listpart'}),count=h('p',{role:'status',class:'muted cap'}),rail=h('aside',{class:'dm-rail','aria-label':away?'The draft so far':'My draft'}),foot=h('div',{class:'dm-foot'});
 let draft=draftAt(room,teamId),changed=changedIn(room,teamId,draft),signature='',seen=replay.clock.at,sheetClock=null;
 const nameOf=id=>WHO.get(id)?.name??'Name not listed',posOf=id=>WHO.get(id)?.pos??null,nflOf=id=>{const code=WHO.get(id)?.nfl??prospectFacts(id)?.team;return code?nflTeam(code):null;};
 const gridFits=()=>wideNow()>=GRID,layoutNow=()=>{const l=room.layout??(wideNow()>=WIDE?'grid':'round');return l==='grid'&&!gridFits()?'round':l;},phone=()=>wideNow()<PHONE;
 const NameButton=(id,cls='')=>index.byId.has(id)?h('button',{type:'button',class:('ubtn fo-player '+cls).trim(),'data-fk':'p:'+id,on:{click:e=>openPlayerProfile(id,e.currentTarget,{snapshot})}},nameOf(id)):h('b',{class:cls||null},nameOf(id));
 const Player=id=>h('span',{class:'dr-player'},posOf(id)?PositionChip(posOf(id)):null,NameButton(id));
 /** Says Practice beside a pick practice changed, and beside a player who isn't where 2026 had them because of it. */
 const Mark=s=>changed.slots.has(s.label)||pending(s.label)?practiceTag():null,moved=id=>{const s=draft.taken.get(id);return s?changed.slots.has(s.label):practicing(room,teamId)&&changed.taken.has(id);},PlayerMark=id=>moved(id)?practiceTag():null;
 const toggleQueue=id=>{queue.has(id)?queue.remove(id):queue.add(id);paint(true);};
 const Star=id=>h('button',{type:'button',class:'research-star','data-fk':'queue:'+id,'aria-label':'My queue: '+nameOf(id),'aria-pressed':String(queue.has(id)),on:{click:()=>toggleQueue(id)}},queue.has(id)?'★':'☆');
 const myTurn=()=>draft.current?.holder===teamId,waiting=()=>practicing(room,teamId)?me().desk.waiting(teamId):[],pending=label=>waiting().some(r=>r.target===label)&&draft.slots.find(s=>s.label===label)?.playerId===null,canPick=()=>myTurn()&&!pending(draft.current.label);
 /** The pick a player was sent for, while there is no answer. */
 const sentAt=id=>waiting().find(r=>pending(r.target)&&me().sent.get(r.target)===id)?.target??null;
 /** A plain no says how it ended, in the words of the pop-up. */
 const isNo=x=>!!x&&['refused','not_made'].includes(x.step)&&!x.notMatched&&!x.named,endOf=x=>isNo(x)?NO_WORDS[noKind(x)]+'. '+(x.why??''):endedAs(x);
 /** After a no, the choice stays here with the reason. It was sent, so it no longer reads as not sent. */
 const saidNo=(label,r)=>{const u=mine.store.get(unsentKey,null);if(u?.slot===label&&['refused','not_made'].includes(r.step))mine.store.set(unsentKey,{...u,no:{sent:noKind(r),why:r.why??null}});else if(r.step==='confirmed')mine.store.set(unsentKey,null);};
 const unsent=()=>{if(away)return null;const u=mine.store.get(unsentKey,null);return u&&!!u.practice===room.practice&&draft.current?.label===u.slot&&myTurn()&&WHO.has(u.player)?u:null;};

 /** The server version only: what has to be true before a pick can be started. Returns why not, or null. */
 async function notReady(){
  if(!feed||room.lostAt!==null)return null;me().notices=me().notices.filter(t=>!t.startsWith('Practice: your selection'));await feed.readOwn();const mineNow=feed.own(teamId);paint(true);
  if(!mineNow)return ['Sign in as this team',feed.signedInAs()?'You’re signed in as '+fname(feed.signedInAs())+'. You can only act for your own team.':feed.why??'Your own team couldn’t be read. Try again in a moment.'];
  return mineNow.actions.on?null:['Picks are paused',mineNow.actions.why];
 }
 // ---------- make a pick ----------
 async function take(id,opener){
  const early=await notReady();if(early)return refuse(...early,opener);
  replay.pause();me().notices=me().notices.filter(t=>!t.startsWith(ON_CLOCK));const slot=draft.current;if(slot&&pending(slot.label))return refuse('Not confirmed yet','Your selection at '+slot.label+' isn’t confirmed. Check it before you try again.',opener);
  const why=slot?whyNot(room,teamId,slot.label,id):'The draft is over.';if(why)return refuse('This player can’t be selected now',why,opener);
  mine.store.set(unsentKey,{slot:slot.label,player:id,practice:room.practice});paint(true);
  // the pick is for the team that has it as this window opens, whatever happens before the press. If it was traded or used by then, the server refuses it
  const holder=slot.holder,p=prospectFacts(id),rank=myRanks().get(id);
  const small=phone(),press=room.practice?'Submit practice pick':'Submit pick';sheetClock=small?h('strong',{class:'num'},clock.textContent):null;
  pickSheet({title:small?nameOf(id)+' at '+slot.label:'Select '+nameOf(id)+' with pick '+slot.label,confirm:small?press+' '+slot.label:press,opener,back:small?'Back to Available':null,
   band:small?h('div',{class:'dm-sheet-band'},h('small',null,'On the clock'),h('small',null,'Elapsed'),h('b',null,h('i',{class:'num'},slot.label),' '+fname(holder)+' · you'),sheetClock,h('small',null,'Not sent yet · kept on this device if the page reloads')):null,
   sub:[posOf(id)??'Position not listed',nflOf(id),p?.college,'NFL draft position: '+nflWords(p).toLowerCase(),rank?'my rank '+rank+' (private)':null].filter(Boolean).join(' · ')+(viaName(slot)?'. This pick was first '+viaName(slot)+'’s.':''),
   checks:checksFor({slot,team:fname(holder),pos:posOf(id),year:DATA.season,known:ids.includes(id)}),
   rows:[...contractRows(slot,DATA.season),[DATA.season+' cap room after','Not available. '+(feed?'This practice league has no salaries.':'What every team had left that day isn’t in the replay.')]],
   practice:room.practice?async()=>{
    // the board may have moved on while the window was open. It isn't read again for this press: the server checks MFL's own list before anything is sent
    if(feed){const now=whyNot(room,teamId,slot.label,id);if(now)return {step:'refused',why:now};}
    me().sent.set(slot.label,id);return me().desk.submit({id:requestId(),kind:'pick',team:holder,target:slot.label,player:id});}:null,after:r=>{saidNo(slot.label,r);paint(true);}});
 }
 /** Always here, so nobody has to look for it. It works only for the pick on the clock, and only for a player who may be taken with it. */
 const Select=(id,s)=>{const word=phone()?'Review':'Select';return h('button',{type:'button',class:'ubtn sm dm-select'+(canPick()&&s.ok?' pri':''),'data-fk':'pick:'+id,'aria-label':word+' '+nameOf(id),disabled:!canPick()||!s.ok||null,on:{click:e=>take(id,e.currentTarget)}},word);};

 // ---------- the board ----------
 const via=s=>{const from=viaName(s);return !from&&!s.sixTraded?null:h('small',{class:'dm-via'},'via '+(from??fname(s.original))+(s.sixTraded?'. Round 6 picks can’t be traded.':''));};
 const stateOf=s=>pending(s.label)?'pending':s.playerId?'made':s===draft.current?'now':'later',cls=s=>[s.holder===teamId?'is-mine':'','is-'+stateOf(s),!away&&room.mineOnly&&s.holder!==teamId?'is-dim':''].join(' ').trim();
 const roundsNow=()=>[...new Set(draft.slots.map(s=>s.round))],madeIn=list=>list.filter(s=>s.playerId!==null).length,SIX=()=>h('small',null,'IDP, PK, PN · not tradeable');
 function Cell(s){
  const at=stateOf(s);
  return h('td',{class:'lr-slot '+cls(s),'aria-current':at==='now'?'true':null},h('span',{class:'dm-no num'},s.label),' ',
   at==='pending'?[StatusLabel('Selection pending'),h('span',{class:'dm-who'},fname(s.holder))]:at==='made'?[NameButton(s.playerId,'dm-name'),h('span',{class:'dm-who'},(posOf(s.playerId)??'Position not listed')+' · '+fname(s.holder))]:at==='now'?[h('b',{class:'dm-name'},'On the clock'),h('span',{class:'dm-who'},fname(s.holder))]:h('span',{class:'dm-team'},fname(s.holder)),' ',Mark(s),via(s));
 }
 function Grid(){
  const rounds=roundsNow(),most=Math.max(...draft.slots.map(s=>s.pick));
  return h('div',{class:'lr-grid dm-scroll',role:'region',tabindex:'0','aria-label':'Draft board, rounds down and picks across'},h('table',{class:'dm-grid'},h('caption',{class:'sr-only'},'Draft board, one row for each round'),h('thead',{class:'sr-only'},h('tr',null,h('th',{scope:'col'},'Round'),Array.from({length:most},(_,i)=>h('th',{scope:'col'},'Pick '+(i+1))))),
   h('tbody',null,rounds.map(r=>h('tr',null,h('th',{scope:'row'},'Round '+r,r===6?SIX():null),Array.from({length:most},(_,i)=>{const s=draft.slots.find(x=>x.round===r&&x.pick===i+1);return s?Cell(s):h('td',null);}))))));
 }
 const roundNow=()=>Number(room.round??draft.current?.round??roundsNow().at(-1)),roundsShown=()=>{const all=roundsNow(),r=roundNow();return wideNow()<TWO?[r]:r===all.at(-1)?all.slice(-2):[r,r+1];};
 function Line(s){
  const at=stateOf(s);
  return h('li',{class:cls(s),'aria-current':at==='now'?'true':null},h('b',{class:'dm-no num'},s.label),h('span',{class:'dm-line'},at==='made'?[h('span',null,NameButton(s.playerId),' ',h('span',{class:'muted'},posOf(s.playerId)??'')),h('small',null,fname(s.holder)+' ',via(s))]:at==='now'?[h('b',null,'On the clock'),h('small',null,fname(s.holder)+' ',via(s))]:[h('span',null,fname(s.holder)),via(s)]),
   h('span',{class:'dm-line-end'},at==='pending'?StatusLabel('Selection pending'):at==='made'?h('span',{class:'state confirmed'},'✓ Selection confirmed'):at==='now'&&draft.clockFrom!==null?h('span',{class:'dm-line-time'},h('span',{class:'dm-elapsed num'}),' elapsed'):null,Mark(s)));
 }
 const Rounds=()=>h('div',{class:'dm-rounds'},roundsShown().map(r=>{const all=draft.slots.filter(s=>s.round===r),shown=!away&&room.mineOnly?all.filter(s=>s.holder===teamId):all;
  return h('section',null,h('div',{class:'dm-round-head'},h('h3',null,'Round '+r),h('small',null,madeIn(all)+' of '+all.length+' made'+(r===6?' · IDP, PK, PN · not tradeable':''))),shown.length?h('ol',{class:'dm-lines'},shown.map(Line)):h('p',{class:'muted'},'You hold no pick in this round.'));}));
 const MOST=4;
 function Card(id){
  const all=draft.slots.filter(s=>s.holder===id),open=room.open.has(id),list=open?all:all.slice(0,MOST),on=draft.current?.holder===id,more=all.length-MOST;
  return h('li',{class:'dm-card'+(on?' is-now':'')},h('div',{class:'dm-card-head'},h('h3',null,FranchiseCell({franchise:franchiseById(id)})),h('small',null,on?(pending(draft.current.label)?'Selection pending':'On the clock'):madeIn(all)+' made · '+plural(all.length,'pick'))),
   h('ul',null,list.map(s=>h('li',{class:'is-'+stateOf(s)},h('b',{class:'num'},s.label),h('span',null,pending(s.label)?StatusLabel('Selection pending'):s.playerId?[NameButton(s.playerId),' ',posOf(s.playerId)]:s===draft.current?h('b',null,'On the clock'):h('span',{class:'muted'},'To come'),' ',Mark(s),via(s))))),
   all.length?null:h('p',{class:'muted'},'Holds no picks in this draft.'),more>0?h('button',{type:'button',class:'linklike','data-fk':'card:'+id,'aria-expanded':String(open),on:{click:()=>{open?room.open.delete(id):room.open.add(id);paint(true);}}},open?'Fewer picks':'+'+more+' more '+(more===1?'pick':'picks'),h('span',{class:'sr-only'},', '+fname(id))):null);
 }
 const Teams=()=>h('ul',{class:'dm-cards'},(!away&&room.mineOnly?[teamId]:SIM_FRANCHISES.map(f=>f.id)).map(Card));
 function Board(){
  const layout=layoutNow(),set=v=>{room.layout=v;paint(true);},shown=roundsShown();
  return [h('h2',{class:'sr-only'},'Draft board'),h('div',{class:'dm-bar'},h('div',{class:'dm-switch',role:'group','aria-label':'Board layout'},LAYOUTS.filter(([v])=>v!=='grid'||gridFits()).map(([v,t])=>h('button',{type:'button','aria-pressed':String(layout===v),'data-fk':'lr-layout:'+v,on:{click:()=>set(v)}},t))),
    layout==='round'?h('div',{class:'dm-chips',role:'group','aria-label':'Round'},roundsNow().map(r=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(shown.includes(r)),'data-fk':'lr-round:'+r,on:{click:()=>{room.round=r;paint(true);}}},'Round '+r))):null,
    h('span',{class:'dm-space'}),away?null:h('button',{type:'button',class:'ubtn sm','data-fk':'lr-mine','aria-pressed':String(room.mineOnly),on:{click:()=>{room.mineOnly=!room.mineOnly;paint(true);}}},'My picks'),
    h('button',{type:'button',class:'ubtn pri dm-jump','data-fk':'lr-available',on:{click:()=>{layout.scrollIntoView({block:'start'});find.querySelector('#lr-search')?.focus({preventScroll:true});}}},'Available ('+openCount()+')')),
   layout==='grid'?Grid():layout==='round'?Rounds():Teams(),
   h('div',{class:'dm-legend'},h('span',null,draft.made.length+' of '+draft.slots.length+' picks made'+(changed.slots.size?' · '+plural(changed.slots.size,'pick')+' changed by practice, not '+DATA.season:'')),h('span',null,'Elapsed time since the last confirmed pick is the live measure'),away?null:h('span',null,layout==='round'?'Blue pick number: yours':layout==='team'?'Pick order inside each card':'Outlined: your picks'),h('span',null,LIVE?'“via”: who held it when the draft opened':'“via”: original franchise'),
    h('details',{class:'dm-help'},h('summary',null,'How the board works'),h('p',null,'The board moves on only when MFL shows a selection. A confirmed selection doesn’t mean the contract is applied: that is checked separately, on Results.'),h('p',null,'There is no countdown. A draft clock is a proposal and isn’t enforced. Nothing is picked for anyone.'),h('p',null,ROUND_SIX_TEXT+' Those picks can’t be traded.')))];
 }

 // ---------- the players ----------
 const ids=[...new Set([...D.prospects,...D.picks.map(p=>p[3])])].filter(id=>WHO.get(id)?.name),facts=id=>prospectFacts(id),byName=(a,b)=>nameOf(a).localeCompare(nameOf(b));
 /** The owner's ranks among the players still here: a taken player has none and the rest close up. */
 const myRanks=()=>away?new Map():ranksLeft(own(),id=>statusOf(draft,draft.current,id).status==='Selected');let ranks=new Map();
 const sortNow=()=>away&&(room.sort??'mine')==='mine'?'nfl':room.sort??(phone()?'mine':'nfl');
 const openCount=()=>ids.filter(id=>statusOf(draft,draft.current,id).ok).length;
 const SORT={nfl:(a,b)=>nflOrder(facts(a))-nflOrder(facts(b)),mine:(a,b)=>(ranks.get(a)??9e4)-(ranks.get(b)??9e4)||nflOrder(facts(a))-nflOrder(facts(b)),name:()=>0,pos:(a,b)=>(posOf(a)??'~').localeCompare(posOf(b)??'~')||nflOrder(facts(a))-nflOrder(facts(b))};
 const madeText=s=>s.label+' '+fname(s.holder);
 function Players(){
  const slot=draft.current,b=away?null:own();ranks=myRanks();const rows=ids.map(id=>({id,s:statusOf(draft,slot,id)})).filter(({id,s})=>(room.only==='all'||s.ok)&&inPos(posOf(id),room.pos)&&(!room.query||searchKey(nameOf(id)+' '+(facts(id)?.college??'')+' '+(nflOf(id)??'')).includes(room.query))).sort((a,c)=>SORT[sortNow()](a.id,c.id)||byName(a.id,c.id));
  count.textContent=openCount()+' of '+plural(ids.length,DATA.season+' rookie')+(rows.length===openCount()?'':' · '+rows.length+' shown');if(!rows.length)return [StatePanel({kind:'empty',title:'No prospects match',body:room.only==='all'?null:'Taken players are hidden. Choose Taken or restricted to see them.'})];
  const page=rows.slice(0,room.shown),rank=id=>ranks.get(id)??h('span',{class:'muted'},'—',h('span',{class:'sr-only'},'Not ranked')),name=r=>h('span',{class:r.s.status==='Selected'?'dm-gone':null},NameButton(r.id));
  const status=r=>{const at=draft.taken.get(r.id),sent=sentAt(r.id);if(sent)return h('span',{class:'lr-you'},StatusLabel('Selection pending'),h('small',null,'Your selection at '+sent));return h('span',{class:'lr-you'},StatusLabel(r.s.status),r.s.ok?null:h('small',null,at?madeText(at):r.s.why));},note=id=>b?.note(id)?h('small',{class:'dm-note'},'My note: '+b.note(id)):null;
  const node=phone()?h('ul',{class:'dm-people lr-prospects'},page.map(r=>h('li',{class:r.s.status==='Selected'?'is-gone':null},away?null:h('b',{class:'dm-rank num'},rank(r.id)),h('div',null,name(r),' ',PlayerMark(r.id),h('small',null,[posOf(r.id)??'Position not listed',nflOf(r.id)??'NFL team not listed',nflSpot(facts(r.id))?'NFL draft '+nflWords(facts(r.id)).toLowerCase():facts(r.id)?'not drafted by the NFL':'NFL draft position not available'].join(' · ')),note(r.id),status(r)),
     away?null:h('span',{class:'dm-people-act'},canPick()&&r.s.ok?Select(r.id,r.s):null,r.s.status==='Selected'&&!queue.has(r.id)?null:canPick()&&r.s.ok?Star(r.id):h('button',{type:'button',class:'ubtn','data-fk':'queue:'+r.id,'aria-pressed':String(queue.has(r.id)),'aria-label':'Queue '+nameOf(r.id),on:{click:()=>toggleQueue(r.id)}},queue.has(r.id)?'Queued ✓':'+ Queue')))))
   :DataTable({caption:'Prospects in this draft',tableClass:'dt-text dr-wide lr-prospects',rows:page,columns:[...(away?[]:[{key:'mine',label:'My rank',sub:'private',num:true,render:r=>rank(r.id)}]),{key:'player',label:'Prospect',id0:true,render:r=>h('span',{class:'dm-prospect'},away?null:Star(r.id),h('span',null,name(r),' ',PlayerMark(r.id),note(r.id)))},{key:'pos',label:'Pos',render:r=>posOf(r.id)??h('span',{class:'muted'},'Not listed')},{key:'nfl',label:'NFL',render:r=>nflOf(r.id)??h('span',{class:'muted'},'Not listed')},
    {key:'spot',label:'NFL draft position',render:r=>nflSpot(facts(r.id))??h('span',{class:'muted'},nflWords(facts(r.id)))},{key:'status',label:'Draft status',render:status},...(away?[]:[{key:'act',label:h('span',{class:'sr-only'},'Select'),render:r=>Select(r.id,r.s)}])]});
  return [node,rows.length>page.length?h('div',{class:'player-more'},h('button',{type:'button',class:'ubtn','data-fk':'lr-more',on:{click:()=>{room.shown+=40;paint(true);}}},'Show '+Math.min(40,rows.length-page.length)+' more')):null,h('p',{class:'cap muted'},away?'NFL draft position is a fact, not a ranking.':'My rank is your own and private. NFL draft position is a fact, not a ranking. '+rosterLine())].filter(Boolean);
 }
 function rosterLine(){
  if(feed||!snapshot.rosters)return 'Your roster by position: not available here.';
  const on=[...index.byId.values()].filter(p=>p.franchiseId===teamId&&p.rosterStatus==='ROSTER').map(p=>position(p.pos)),many=q=>on.filter(x=>x===q).length,odd=on.filter(x=>!x).length;
  return on.length?'Your active roster as of '+snapshotDateLabel(snapshot.rosters.snapshotDate??snapshot.snapshotDate)+', not on draft day: '+['QB','RB','WR','TE','PK','PN','DL','LB','DB'].map(q=>q+' '+many(q)).join(' · ')+(odd?' · position not listed '+odd:'')+'.':'Your roster by position: not available.';
 }

 // ---------- beside it: my queue, the last picks, my picks ----------
 function Queue(){
  const list_=queue.ids().filter(id=>WHO.has(id)),left=myRanks();
  return h('section',{class:'dm-queue'},h('h2',null,'My queue ',h('small',null,'private')),list_.length?h('ol',{class:'lr-queue'},list_.map((id,i)=>{const s=statusOf(draft,draft.current,id),gone=s.status==='Selected',rank=left.get(id),spot=nflSpot(facts(id)),btn=(fk,text,label,run,off)=>h('button',{type:'button',class:'ubtn sm','data-fk':fk+':'+id,'aria-label':label,disabled:off||null,on:{click:()=>{run();paint(true);}}},text);
    return h('li',{class:gone?'is-gone':null},h('b',{class:'dm-chip num'},String(i+1)),h('span',{class:'lr-queue-name'},h('span',{class:gone?'dm-gone':null},NameButton(id)),' ',posOf(id),' ',PlayerMark(id),h('small',{class:'muted'},[rank?'my rank '+rank:null,spot?'NFL draft '+spot.toLowerCase():null,sentAt(id)?'Selection pending at '+sentAt(id):s.ok?null:gone?'Selected '+madeText(draft.taken.get(id)):s.why].filter(Boolean).join(' · '))),
     h('span',{class:'lr-queue-act'},btn('up','↑','Move '+nameOf(id)+' up',()=>queue.move(id,-1),i===0),btn('down','↓','Move '+nameOf(id)+' down',()=>queue.move(id,1),i===list_.length-1),btn('off','×','Take '+nameOf(id)+' out of my queue',()=>queue.remove(id)),canPick()&&s.ok?Select(id,s):null));})):h('p',{class:'muted'},'Your queue is empty. Use '+(phone()?'+ Queue':'the star')+' beside a prospect.'),
   h('p',{class:'cap muted'},'Private. Only you see it, on this device. Nothing is picked for you from your queue.'));
 }
 const asset=ref=>{const now=/^d\d{4}-(\d)-(\d\d)$/.exec(ref),later=/^f(\d{4})-(\d)-(\d{4})$/.exec(ref);return now?now[1]+'.'+now[2]:later?later[1]+' Round '+later[2]+(' ('+fname(later[3])+')'):ref[0]==='p'?nameOf(ref.slice(1)):'Something not listed';};
 const entered=s=>s.byCommissioner?'entered by the commissioner':'entered by the owner';
 function Picked(){
  const all=newestFirst(draft),last=all.filter(x=>x.s).slice(0,3).map(x=>x.s);
  return h('section',{class:'dm-picked'},h('h2',null,'Just picked'),last.length?h('ol',{class:'dm-last'},last.map(s=>h('li',null,h('b',{class:'dm-chip num'},s.label),h('span',null,NameButton(s.playerId),' ',posOf(s.playerId),' ',Mark(s),h('small',{class:'muted'},fname(s.holder)+' · '+when(s.at)+' · '+entered(s)))))):h('p',{class:'muted'},'No picks yet.'),
   all.length?h('button',{type:'button',class:'linklike','data-fk':'lr-dview:activity','aria-expanded':String(room.feedOpen),on:{click:()=>{room.feedOpen=!room.feedOpen;paint(true);}}},room.feedOpen?'Hide all picks and trades':'All picks and trades'):null,
   room.feedOpen&&all.length?h('ol',{class:'lr-feed'},all.map(({at,s,t})=>h('li',{class:!away&&(s?s.holder===teamId:[t.a,t.b].includes(teamId))?'is-mine':null},h('span',{class:'muted lr-when'},when(at)),s?h('span',null,s.label+' · '+fname(s.holder)+' picked ',Player(s.playerId),s.byCommissioner?h('small',{class:'lr-sub'},'Entered by the commissioner'):null,Mark(s)):
    h('span',null,h('b',null,'Trade: '),fname(t.a)+' sent '+t.gaveA.map(asset).join(', ')+' to '+fname(t.b)+' for '+t.gaveB.map(asset).join(', '))))):null);
 }
 function MyPicks(){
  const list_=draft.slots.filter(s=>s.holder===teamId),cost=l=>l.reduce((n,s)=>n+contractFor(s).salary,0),won=list_.filter(s=>s.playerId),spend=cost(won),coming=cost(list_.filter(s=>!s.playerId)),taxi=cost(won.filter(s=>s.round>1));
  return h('section',{class:'dm-mypicks'},h('h2',null,'My picks'),list_.length?h('ul',{class:'lr-mine'},list_.map(s=>h('li',null,h('span',{class:'dr-player'},h('b',{class:'num'},s.label),s.playerId&&!pending(s.label)?Player(s.playerId):h('span',{class:'muted'},pending(s.label)?'Selection pending':s===draft.current?'On the clock':'Not picked yet'),Mark(s)),h('span',{class:'lr-mine-end'},Money({value:contractFor(s).salary}),h('small',{class:'muted'},'a year'))))):h('p',{class:'muted'},'You hold no picks in this draft.'),
   h('p',{class:'cap muted'},'Salaries come from the league’s rookie scale. '+(spend?(list_.some(s=>changed.slots.has(s.label))?'Practice total, your selections so far: ':'Your selections so far: ')+moneyExact(spend)+' a year. ':'')+(taxi?moneyExact(taxi)+' of it isn’t counted while those players are on the taxi squad. ':'')+(coming?'Picks still to come: '+moneyExact(coming)+' a year.':'')),h('p',null,h('a',{class:'ulink',href:sectionHref('market','Trade war room')},'Trade a pick')));
 }

 // ---------- always in view ----------
 function pin(){
  const slot=draft.current,left=draft.slots.filter(s=>s.holder===teamId&&s.playerId===null),up=draft.next.slice(0,3),off=away?null:untilNext(draft,teamId),part=(label,name,...value)=>h('div',{class:'dm-'+name},h('small',null,label),...value),picks=left.length?left.map(s=>s.label).join(' · '):'None left';
  const team=slot?fname(slot.holder)+(myTurn()?' · you':''):draft.done?'Draft finished':'Not started';
  return h('div',{class:'lr-pin-in lr-pin-draft dm-band'+(myTurn()?' is-turn':'')},feed?practiceTag():changed.slots.size||waiting().length?practiceTag('Practice draft, not '+DATA.season):null,
   part(slot?(pending(slot.label)?'Selection pending':'On the clock'):'Draft','clock',h('strong',{class:'dm-big'},slot?h('i',{class:'num'},slot.label):null,' ',team)),part(draft.clockFrom===null?'Time':'Elapsed','time',clock,h('small',{class:'dm-proposed'},'Draft clock: proposed, not enforced')),
   away?part('Picks made','left',h('span',null,draft.made.length+' of '+draft.slots.length)):part('Your picks left','left',h('span',null,picks),off&&off.picks?h('small',null,'Next in '+plural(off.picks,'pick')):null),part('Up next','next',h('span',null,up.length?up.map(s=>s.label+' '+fname(s.holder)).join(' · '):'No picks left')),
   h('p',{class:'dm-short'},(up.length?'Next: '+up[0].label+' '+fname(up[0].holder):'No picks left')+(away?'':' · your picks '+(left.length?picks:'none left'))));
 }
 const shownAt=label=>draft.slots.find(s=>s.label===label)?.playerId??null;
 function Waiting(){
  const u=unsent(),wait=waiting();
  return [u&&!wait.length?h('section',{class:'lr-waiting'},h('h2',null,(u.practice?'Practice: ':'')+(u.no?NO_WORDS[u.no.sent]:u.practice?'not sent yet':'Not sent yet')),u.no?h('p',{class:'cap'},(u.no.why?u.no.why+' ':'')+'The pick is still yours to make. Nothing is sent again by itself.'):null,h('div',null,h('span',null,nameOf(u.player)+' at '+u.slot),h('span',{class:'lr-queue-act'},h('button',{type:'button',class:'ubtn pri','data-fk':'unsent',on:{click:e=>take(u.player,e.currentTarget)}},u.no?'Review again':'Review'),h('button',{type:'button',class:'ubtn','data-fk':'unsent-off',on:{click:()=>{mine.store.set(unsentKey,null);paint(true);}}},'Discard')))):null,
   wait.length?h('section',{class:'lr-waiting'},h('h2',null,'Practice: not confirmed'),h('p',{class:'cap'},'Check MFL before you try again. Nothing is sent twice.'),wait.map(r=>h('div',null,h('span',null,'Your selection at '+r.target+(shownAt(r.target)?'. MFL’s list now shows '+nameOf(shownAt(r.target))+' there.':'')),settleButtons(r,me().desk,(x,found)=>{saidNo(r.target,x);const text='Practice: your selection at '+r.target+': '+(isNo(x)?endOf(x):found);me().notices.unshift(text);speak(text);paint(true);})))):null].filter(Boolean);
 }
 /** MFL went on by itself while this team's pick had no answer: its list is read once more, and nothing is sent. */
 function movedOn(){
  for(const r of waiting())if(r.step==='not_confirmed'&&shownAt(r.target)&&!me().asked.has(r.id)){me().asked.add(r.id);const p=me();
   p.desk.recheck(r.id).then(x=>{if(!x?.done)return;saidNo(r.target,x);const text='Practice: your selection at '+r.target+': '+endOf(x);p.notices.unshift(text);speak(text);paint(true);});}
 }
 function paint(force=false){
  if(turned())return page.isConnected?turn():undefined;   // nothing of this owner's is worked out again once they've left
  if(feed&&!away){for(const x of feed.news()){const text='Practice: your selection at '+x.target+': '+endOf(x);me().notices.unshift(text);speak(text);force=true;saidNo(x.target,x);}
   const slot=draftAt(room,teamId).current,text=ON_CLOCK+(slot?' at '+slot.label:'')+'.';if(slot?.holder===teamId&&!me().stopped.has(slot.label)){me().stopped.add(slot.label);me().notices.unshift(text);speak(text);force=true;}else if(slot?.holder!==teamId)me().notices=me().notices.filter(t=>!t.startsWith(ON_CLOCK));}
  const now=replay.clock.at;draft=draftAt(room,teamId);changed=changedIn(room,teamId,draft);if(!feed&&practicing(room,teamId))movedOn();
  const lost=away&&!feed?null:room.lostAt,time=draft.done?'Final':draft.clockFrom===null?'Before the first pick':lost!==null?'Not up to date':clockText(now-draft.clockFrom),tick=()=>{clock.textContent=time;if(sheetClock)sheetClock.textContent=time;for(const n of board.querySelectorAll('.dm-elapsed'))n.textContent=time;roomStamp().textContent='Updated '+when(lost??(feed?.readAt??now))+' · MFL-confirmed picks';};tick();
  const shape=[wideNow()>=WIDE,gridFits(),wideNow()>=TWO,phone()].join(),sign=[feed&&away?[feed.version,!!behindLine(feed,now)].join():feed?[feed.version,!!behindLine(feed,now),JSON.stringify(feed.own(teamId)),waiting().map(r=>r.id+r.step+r.why),early(room,teamId).map(x=>x.target)].join():'',draft.made.length,draft.trades.length,lost===null?'':spanText(now-lost),shape].join('|');if(!force&&sign===signature)return;signature=sign;
  const across=board.querySelector('.dm-scroll')?.scrollLeft??null;
  keepPlace(page,null,()=>{pinned.replaceChildren(pin());notices.replaceChildren(...[lost===null?null:staleLine(room,now),feed?behindLine(feed,now):null,feed&&!away?othersLine(feed.own(teamId)):null,...early(room,teamId).map(x=>aheadLine('your pick at '+x.target)),feed&&!away&&feed.own(teamId)?.actions.on===false?h('p',{class:'lr-notice is-out'},feed.own(teamId).actions.why):null,...(practicing(room,teamId)?me().notices.slice(0,2):[]).map(t=>h('p',{class:'lr-notice'},t))].filter(Boolean));
   waitbox.replaceChildren(...Waiting());board.replaceChildren(...Board());list.replaceChildren(...Players());rail.replaceChildren(...(away?[Picked()]:[Queue(),Picked(),MyPicks()]));Tabs();if(!away)Foot();},()=>page);
  tick();const grid=board.querySelector('.dm-scroll');if(grid)across===null?showNow(grid):grid.scrollLeft=across;
 }
 /** Where the board doesn't fit across, it opens at the pick on the clock. */
 function showNow(grid){const on=grid.querySelector('.is-now,.is-pending'),label=grid.querySelector('tbody th');if(on&&grid.scrollWidth>grid.clientWidth)grid.scrollLeft=on.offsetLeft-label.offsetWidth-(grid.clientWidth-label.offsetWidth-on.offsetWidth)/2;}
 /** In practice the replay stops when this team comes on the clock, once for each pick. Play lets the 2026 pick stand. */
 function stopForMe(){
  if(feed||away)return;
  const before=seen,now=replay.clock.at;seen=now;if(!room.practice||room.lostAt!==null||now<=before||!replay.clock.playing)return;
  const d=draftAt(room,teamId),slot=[...d.made.filter(s=>s.at>before),d.current].find(s=>s&&s.holder===teamId&&!me().picks.has(s.label)&&!me().stopped.has(s.label));if(!slot)return;
  me().stopped.add(slot.label);const last=d.slots[slot.index-1]?.at??null,text=ON_CLOCK+' at '+slot.label+'. Make a practice pick, or press Play to keep the 2026 pick.';me().notices.unshift(text);speak(text);
  replay.pause();if(last!==null&&slot.at!==null){seen=last;replay.go(last);}paint(true);
 }
 // ---------- one thing at a time, on a phone ----------
 const viewNow=()=>away&&room.view==='list'?'players':room.view;
 const VIEWS=()=>away?[['players','Available'],['board','Board']]:[['players','Available'],['list','My queue ('+queue.ids().filter(id=>WHO.has(id)).length+')'],['board','Board']];
 function show(v){room.view=v;page.dataset.view=v;paint(true);if(v==='board'){const g=board.querySelector('.dm-scroll');if(g)showNow(g);}}
 function Tabs(){tabs.replaceChildren(h('div',{class:'dm-switch',role:'group','aria-label':'Show'},VIEWS().map(([v,t])=>h('button',{type:'button','aria-pressed':String(viewNow()===v),'data-fk':'lr-dview:'+v,on:{click:()=>show(v)}},t))));}
 function Foot(){foot.replaceChildren(h('button',{type:'button',class:'ubtn'+(canPick()&&room.view!=='players'?' pri':''),'data-fk':'lr-make',disabled:!canPick()||room.view==='players'||null,on:{click:()=>{show('players');find.scrollIntoView({block:'start'});find.querySelector('#lr-search')?.focus({preventScroll:true});}}},'Select a prospect to review'),h('small',null,draft.current&&pending(draft.current.label)?'Your selection at '+draft.current.label+' isn’t confirmed. Check MFL first.':canPick()?'Nothing is picked for you from your queue.':draft.current?fname(draft.current.holder)+' is on the clock. Nothing is picked for you.':'Nothing is picked for you from your queue.'));}
 function Find(){
  const again=()=>{room.shown=20;Find();paint(true);},set=key=>v=>{const on=document.activeElement?.getAttribute('data-fk');room[key]=v;again();if(on)find.querySelector('[data-fk="'+on+'"]')?.focus();};
  const box=h('input',{id:'lr-search',type:'search',class:'field',placeholder:'Search prospects','aria-label':'Search prospects',value:room.query,on:{input:e=>{room.query=searchKey(e.target.value);room.shown=20;paint(true);}}});
  find.replaceChildren(box,choice('Position','lr-pos',POS,room.pos,set('pos'),{hide:true}),h('button',{type:'button',class:'ubtn sm','data-fk':'lr-only:all','aria-pressed':String(room.only==='all'),on:{click:()=>set('only')(room.only==='all'?'available':'all')}},'Taken or restricted'),h('span',{class:'dm-space'}),
   pick('lr-sort','Sort',[['nfl','NFL draft position'],...(away?[]:[['mine','My rank']]),['name','Name'],['pos','Position']],sortNow(),v=>{room.sort=v;room.shown=20;paint(true);}));
 }
 // ---------- the replay's own controls: one line on a desktop, behind a button on a phone ----------
 const answers=h('div',{class:'lr-answers'}),Answers=()=>answers.replaceChildren(...(practicing(room,teamId)&&!feed?[pick('lr-answer','When I send',ANSWERS,room.answer,v=>{room.answer=v;}),h('button',{type:'button',class:'ubtn','data-fk':'lr-clear',on:{click:()=>{room.mine.delete(teamId);if(mine.store.get(unsentKey,null)?.practice)mine.store.set(unsentKey,null);speak('Your practice picks are cleared.');paint(true);}}},'Clear my practice picks'),connectionButton(room,()=>paint(true))]:[]));
 const about=h('p',{class:'muted cap'}),explain=()=>{replay.practice(practicing(room,teamId));about.textContent=(feed?'':'No draft is running now. '+next+' ')+(feed?'Practice: a made-up draft with made-up players. Nothing goes to MFL.':practicing(room,teamId)?'Practice: the replay stops when you’re on the clock. If another team took your player later in 2026, it gets the one you passed on. If you use a pick that was traded in 2026, that trade doesn’t happen. Anything marked Practice isn’t a 2026 result. Nothing goes to MFL.':'These are the real 2026 selections and trades. Nothing here is live, and nothing is sent.');};
 const practice=away?null:h('label',{class:'lr-practice'},h('input',{type:'checkbox',id:'lr-practice',checked:room.practice,on:{change:e=>{room.practice=e.target.checked;room.lostAt=null;Answers();explain();paint(true);}}}),'Practice picks');
 const strip=feed||away?replay.strip(about):replay.strip(practice,answers,about),tools=strip.querySelector('.lr-replay-tools');strip.classList.add('dm-replay');
 if(tools){const more=h('div',{class:'dm-more',id:'dm-more'},...[...tools.children].slice(2)),open=h('button',{type:'button',class:'ubtn dm-set','data-fk':'lr-settings','aria-expanded':'false','aria-controls':'dm-more',on:{click:()=>{const on=strip.classList.toggle('is-open');open.setAttribute('aria-expanded',String(on));}}},'Replay settings');tools.append(open,more);}
 const layout=h('div',{class:'dm-cols'},h('section',{class:'dm-players','aria-labelledby':'dm-h-available'},h('div',{class:'dm-head'},h('h2',{id:'dm-h-available'},'Available'),count,away?null:h('details',{class:'dm-help'},h('summary',null,'When Select unlocks'),h('p',null,'Select works when your pick is on the clock and the player may be taken with it. The server checks both again before anything is sent.'))),find,list),rail);
 const page=h('div',{class:'lr-room dm-room'+(away?' is-public':''),tabindex:'-1',dataset:{view:viewNow()}},pinned,strip,away?h('p',{class:'lr-notice lr-public'},publicWords(looking)):null,isCommissioner()?h('p',{class:'dm-console'},h('a',{class:'ulink',href:'#/commissioner'},'Commissioner console')):null,notices,waitbox,tabs,board,layout,away?null:foot);
 Find();Answers();explain();paint(true);requestAnimationFrame(()=>{const g=board.querySelector('.dm-scroll');if(g)showNow(g);});
 const resized=()=>{if(!page.isConnected)return removeEventListener('resize',resized);paint();};addEventListener('resize',resized);
 replay.watch(()=>{if(!page.isConnected)return false;if(!turned())stopForMe();paint();return page.isConnected;});
 return [page];
}
