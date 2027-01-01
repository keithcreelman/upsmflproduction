// What Prospects, My board and a prospect's own page share: the lists an owner can work from, the six draft statuses, and an owner's private ranks.
// A list's order is its source's and never changes. The board (order, tiers, notes, stars, queue) is the owner's own. Nothing here makes a pick or gives advice.
import {h} from '../../lib/dom.js';
import {openDialog} from '../dialog/dialog.js';
import {StatePanel} from '../state/state.js';
import {store} from '../../core/store.js';
import {ownThings,whose} from '../../core/whose.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
import {playerIndex} from '../../data/player_index.js';
import {plural} from '../../format/index.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {sampleClass,publishedOrder,readList,csv,FILE_COLUMNS} from '../../data/draft_class.js';
import {boardBook} from '../../data/draft_board.js';
import {watchlist} from '../player/parts.js';
import {slotLabel} from './draft_model.js';
import {ranksLeft} from './prospect_facts.js';
import {Label} from '../label/label.js';
import {fname,saveFile} from './bits.js';
/** The lists an owner can work from. A list that isn't here is left out, never faked. */
export function lists(snapshot,franchiseId){
 const year=snapshot.season+1,mine=ownThings(store).get('draftlist.'+franchiseId+'.'+year),own=mine&&Array.isArray(mine.rows)?mine.rows.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'):[];
 return [own.length?{id:'mine',label:'My own list',year,real:null,rows:own}:null,
  DRAFT_BOOK?.rookies?{id:String(DRAFT_BOOK.rookies.year),label:DRAFT_BOOK.rookies.year+' class',year:DRAFT_BOOK.rookies.year,real:true,asOf:DRAFT_BOOK.rookies.asOf,rows:publishedOrder(DRAFT_BOOK.rookies.rows)}:null,
  {id:'sample',label:year+' class (sample players)',year,real:false,rows:sampleClass()}].filter(Boolean);
}
export const saveOwnList=(franchiseId,year,rows)=>ownThings(store).set('draftlist.'+franchiseId+'.'+year,{v:1,rows});
export const dropOwnList=(franchiseId,year)=>ownThings(store).remove('draftlist.'+franchiseId+'.'+year);
/** The six draft statuses and what each one means. */
export const MEANING=Object.freeze([['Available','can be selected now'],['Selected','confirmed by MFL'],['Selection pending','a submission is waiting for MFL'],['On a UPS roster','already on a franchise'],['Restricted','not allowed for this pick, e.g. offense in Round 6'],['Not verified','MFL record incomplete, e.g. no position']]);
const VALUE={Available:'available',Selected:'selected','Selection pending':'pending','On a UPS roster':'rostered',Restricted:'restricted','Not verified':'notVerified'};
export const StatusChip=(s,more)=>Label({family:'draft',value:VALUE[s],text:more?s+' · '+more:s});
/** One of the six statuses, and the UPS pick when the player was drafted. A list we can't match to MFL is Not verified. */
export function leagueStatus(p,list,snapshot,index){
 if(p.hold)return {status:p.hold};
 if(list.id==='sample')return {status:p.pos?'Available':'Not verified'};
 if(list.id==='mine')return {status:'Not verified'};
 const made=snapshot.draft.history.find(x=>x.year===list.year&&x.playerId===p.id);if(made)return {status:'Selected',made};
 if(index.byId.get(p.id)?.franchiseId)return {status:'On a UPS roster',by:index.byId.get(p.id).franchiseId};
 return {status:p.pos?'Available':'Not verified'};
}
const PLACE={list:null};
/** The list this visit is working from, with everything the pages ask about it. The same for Prospects, My board and a prospect's page. */
export function workbench(snapshot,id){
 const index=playerIndex(snapshot),year=snapshot.season+1,w={index,year,id,snapshot,all:lists(snapshot,id)};
 const find=key=>w.all.find(l=>l.id===key);
 w.list=find(PLACE.list)??w.all[0];
 w.use=key=>{w.list=find(key)??w.all[0];PLACE.list=w.list.id;seen.clear();};
 w.refresh=key=>{w.all=lists(snapshot,id);w.use(key);};
 const seen=new Map();
 w.statusOf=p=>{if(!seen.has(p.id))seen.set(p.id,leagueStatus(p,w.list,snapshot,index));return seen.get(p.id);};
 w.gone=p=>['Selected','On a UPS roster'].includes(w.statusOf(p).status);
 w.by=()=>new Map(w.list.rows.map(p=>[p.id,p]));
 w.book=()=>boardBook(store,id,w.list.id);
 w.ranks=()=>{const by=w.by();return ranksLeft(w.book(),i=>by.has(i)&&w.gone(by.get(i)));};
 w.status=p=>{const s=w.statusOf(p);return StatusChip(s.status,s.made?slotLabel(s.made)+(s.made.franchiseId?' '+fname(s.made.franchiseId):''):s.by?fname(s.by):null);};
 w.title=w.list.real===false?'sample players':'';
 return w;
}
export const say=text=>{releaseAnnouncement('draft-board');announce('draft-board',text);};
/** Signed in, and looking at another owner's team: that owner's private work isn't shown. */
export const visiting=id=>{const me=whose();return Boolean(me)&&me!==id;};
/** The Rookie Draft tag. A real player also goes on the owner's watchlist, so Players shows the same star. */
export function setTag(w,p,on){w.book().setStar(p.id,on);if(!w.index.byId.has(p.id))return;const watch=watchlist(w.id);if(on&&!watch.has(p.id))watch.toggle(p.id);}
export function Star(w,p,after){
 const on=w.book().star(p.id);
 return h('button',{type:'button',class:'ubtn dr-star','aria-pressed':String(on),'aria-label':'Watchlist, Rookie Draft: '+p.name,'data-fk':'star:'+p.id,on:{click:()=>{setTag(w,p,!on);after();}}},on?'★':'☆');
}
export const prospectHref=(p,tab)=>'#/rookie-draft/prospects/'+p.id+(tab?'/'+tab:'');
export const ProspectLink=(w,p)=>h('a',{class:'ubtn fo-player'+(w.gone(p)?' dr-gone':''),href:prospectHref(p),'data-fk':'open:'+p.id},p.name);

// ---------- a list in, a board out ----------
/** done(): the list was read and saved. It starts the board in the same order, and that order stays on record as the original rank. */
export function openImport(w,opener,done){
 const file=h('input',{type:'file',id:'dl-file',accept:'.csv,.txt,.tsv,text/csv,text/plain',class:'field',on:{change:async e=>{const f=e.target.files?.[0];if(f){if(f.size>300000){told.replaceChildren(StatePanel({kind:'error',title:'That file is too big',body:'The most is 400 players.'}));return;}text.value=await f.text();check();}}}});
 const text=h('textarea',{class:'field',id:'dl-text',rows:'7',spellcheck:'false',placeholder:FILE_COLUMNS.join(',')+'\nFirst Last,WR,BUF,State,1,12,1,My note',on:{input:()=>check()}}),told=h('div',{role:'status'});let got=null;
 function check(){got=text.value.trim()?readList(text.value):null;told.replaceChildren(...(got?[h('p',null,h('b',null,plural(got.rows.length,'player')+' ready')),got.problems.length?h('ul',{class:'dr-problems'},got.problems.slice(0,12).map(p=>h('li',null,p)),got.problems.length>12?h('li',null,'and '+(got.problems.length-12)+' more'):null):null].filter(Boolean):[]));}
 openDialog({title:'Import your list',size:'large',returnFocus:opener,body:h('div',{class:'dr-card'},h('p',null,'Choose a file, or paste from a spreadsheet. The first row names the columns. Only “name” is needed, and the order of the rows is the order of your list.'),h('p',{class:'muted cap'},'Columns: '+FILE_COLUMNS.join(', ')+'.'),h('label',{class:'fo-field',for:'dl-file'},'File',file),h('label',{class:'fo-field',for:'dl-text'},'Or paste it here',text),told,h('p',{class:'muted cap'},'It stays in this browser. It replaces your last list and starts your board in the same order. That order is kept as your original rank.')),
  actions:[{label:'Cancel',reason:'cancel'},{label:'Use this list',variant:'pri',keepOpen:true,onClick:api=>{if(!got?.rows.length){check();told.replaceChildren(StatePanel({kind:'error',title:'There are no players to use yet'}));return;}
   const kept=saveOwnList(w.id,w.year,got.rows);w.refresh('mine');w.book().load(got.rows);api.close('done');done();say(plural(got.rows.length,'player')+' in your list.'+(kept===false?' This browser won’t keep it after this visit.':''));}}]});
}
export const hasBoard=w=>{const b=w.book();return Boolean(b.order.length||b.queue.length||w.list.rows.some(p=>b.tier(p.id)||b.note(p.id)||b.star(p.id)));};
export function exportBoard(w){
 const b=w.book(),by=w.by(),left=w.ranks(),ranked=b.order.map(i=>by.get(i)).filter(Boolean),rest=w.list.rows.filter(p=>!b.rank(p.id)&&(b.tier(p.id)||b.note(p.id)||b.star(p.id)));
 saveFile('ups-draft-board-'+w.list.id+'.csv',csv([[...FILE_COLUMNS,'my_rank','original_rank','list_rank','starred','draft_status'],...[...ranked,...rest].map(p=>[p.name,p.pos,p.team,p.college,p.nfl?.[0],p.nfl?.[1],b.tier(p.id),b.note(p.id),left.get(p.id)??null,b.original(p.id),p.rank,b.star(p.id)?'yes':'',w.statusOf(p).status])]));say('Your board was saved as a file.');
}
