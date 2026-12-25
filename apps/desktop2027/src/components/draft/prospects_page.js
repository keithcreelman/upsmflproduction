// Prepare › Prospects: the rookie class with what MFL and the NFL publish about each player, and the owner's private board beside it.
// The board (order, tiers, notes, stars, queue) is his own, in this browser. The list's order is its source's. Nothing here makes a pick or gives advice.
import {h} from '../../lib/dom.js';
import {PositionChip} from '../cell/cell.js';
import {openDialog} from '../dialog/dialog.js';
import {StatePanel} from '../state/state.js';
import {toggles} from '../player/browse.js';
import {Note} from '../../screens/shared.js';
import {store} from '../../core/store.js';
import {ownThings} from '../../core/whose.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
import {playerIndex,searchKey} from '../../data/player_index.js';
import {POSITIONS,plural,snapshotDateLabel} from '../../format/index.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {sampleClass,publishedOrder,readList,csv,FILE_COLUMNS} from '../../data/draft_class.js';
import {boardBook} from '../../data/draft_board.js';
import {STATUSES} from './mock_model.js';
import {slotLabel} from './draft_model.js';
import {fname,select,search,heading,quiet,button,StackTable,playerName,saveFile,redraw} from './bits.js';
/** The lists an owner can work from. A list that isn't here is left out, never faked. */
export function lists(snapshot,franchiseId){
 const year=snapshot.season+1,mine=ownThings(store).get('draftlist.'+franchiseId+'.'+year),own=mine&&Array.isArray(mine.rows)?mine.rows.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'):[];
 return [own.length?{id:'mine',label:'My own list',year,real:null,rows:own}:null,
  DRAFT_BOOK?.rookies?{id:String(DRAFT_BOOK.rookies.year),label:DRAFT_BOOK.rookies.year+' class',year:DRAFT_BOOK.rookies.year,real:true,asOf:DRAFT_BOOK.rookies.asOf,rows:publishedOrder(DRAFT_BOOK.rookies.rows)}:null,
  {id:'sample',label:year+' class (sample players)',year,real:false,rows:sampleClass()}].filter(Boolean);
}
export const saveOwnList=(franchiseId,year,rows)=>ownThings(store).set('draftlist.'+franchiseId+'.'+year,{v:1,rows});
export const dropOwnList=(franchiseId,year)=>ownThings(store).remove('draftlist.'+franchiseId+'.'+year);
export const nflSpot=p=>p.nfl?'Round '+p.nfl[0]+', pick '+p.nfl[1]:null;
/** One of the six statuses, and the UPS pick when he was drafted. A list we can't match to MFL is Not verified. */
export function leagueStatus(p,list,snapshot,index){
 if(p.hold)return {status:p.hold};
 if(list.id==='sample')return {status:p.pos?'Available':'Not verified'};
 if(list.id==='mine')return {status:'Not verified'};
 const made=snapshot.draft.history.find(x=>x.year===list.year&&x.playerId===p.id);if(made)return {status:'Selected',made};
 if(index.byId.get(p.id)?.franchiseId)return {status:'On a UPS roster',by:index.byId.get(p.id).franchiseId};
 return {status:p.pos?'Available':'Not verified'};
}
const TONE={Available:'confirmed',Selected:'replay','Selection pending':'provisional','On a UPS roster':'replay',Restricted:'error','Not verified':'not-verified'};
export const StatusChip=s=>h('span',{class:'state '+TONE[s]},s);
const remember={list:null,show:'all',pos:'all',query:'',sort:null};
export function Prospects(snapshot,id){
 const index=playerIndex(snapshot),out=h('div',{class:'dr-view'}),year=snapshot.season+1;
 let all=lists(snapshot,id),list=all.find(l=>l.id===remember.list)??all[0],shown=60;
 const body=h('div',{class:'dr-view'}),count=h('p',{role:'status',class:'muted cap',tabindex:'-1'});
 const board=()=>boardBook(store,id,list.id),say=text=>{releaseAnnouncement('draft-board');announce('draft-board',text);};
 const statusCell=p=>{const s=leagueStatus(p,list,snapshot,index);return h('span',{class:'dr-from'},StatusChip(s.status),s.made?h('small',{class:'muted'},slotLabel(s.made)+(s.made.franchiseId?', '+fname(s.made.franchiseId):'')):s.by?h('small',{class:'muted'},fname(s.by)):null);};
 const act=(fn,text)=>{fn();draw();if(text)say(text);};
 const star=p=>{const b=board(),on=b.star(p.id);return h('button',{type:'button',class:'ubtn dr-star','aria-pressed':String(on),'aria-label':'Star '+p.name,'data-fk':'star:'+p.id,on:{click:()=>act(()=>b.setStar(p.id,!on))}},on?'★':'☆');};
 const nameCell=p=>h('span',{class:'dr-player'},p.pos?PositionChip(p.pos):null,h('button',{type:'button',class:'ubtn fo-player','data-fk':'open:'+p.id,on:{click:e=>openCard(p,e.currentTarget)}},p.name));
 function openCard(p,opener){
  const b=board(),line=(k,v)=>[h('dt',null,k),h('dd',null,v??quiet('Not available'))];
  const place=h('input',{class:'field',id:'pc-rank',type:'number',min:'1',max:String(list.rows.length),inputmode:'numeric',value:b.rank(p.id)??''}),tier=h('input',{class:'field',id:'pc-tier',type:'number',min:'1',max:'20',inputmode:'numeric',value:b.tier(p.id)??''}),note=h('textarea',{class:'field',id:'pc-note',rows:'3',maxlength:'200'},b.note(p.id));
  const save=()=>{const at=Number.parseInt(place.value,10),t=Number.parseInt(tier.value,10);
   if(at>=1){if(!b.rank(p.id))b.add(p.id);if(b.rank(p.id)!==at)b.place(p.id,at);}else if(b.rank(p.id))b.drop(p.id);
   if((b.tier(p.id)??null)!==(t>=1&&t<=20?t:null))b.setTier(p.id,t);if(b.note(p.id)!==note.value.trim())b.setNote(p.id,note.value);draw();say('Saved for '+p.name+'.');};
  openDialog({title:p.name,returnFocus:opener,body:h('div',{class:'dr-card'},h('dl',{class:'ukv'},line('Position',p.pos),line('NFL team',p.team),line('NFL draft',nflSpot(p)??(list.real?'Not drafted':null)),line('College',p.college),line('Height and weight',p.height||p.weight?[p.height??'Height not available',p.weight?p.weight+' lb':'weight not available'].join(', '):null),line('Age',p.age==null?null:String(p.age)),
    line(list.id==='mine'?'Place in your file':'Place in this list',String(p.rank)),list.real?line('Average spot, other leagues',p.adp==null?'Not taken often enough to have one':p.adp.toFixed(1)+(p.adpDrafts?' in '+plural(p.adpDrafts,'draft'):'')):null,line('In UPS',statusCell(p))),
   h('div',{class:'dr-form'},h('h3',null,'Your board'),h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'pc-rank'},'My rank',place),h('label',{class:'fo-field',for:'pc-tier'},'My tier (1 to 20)',tier)),h('label',{class:'fo-field',for:'pc-note'},'My note',note),h('p',{class:'muted cap'},'Only you see this. Clear My rank to take a player off your board.')),
   index.byId.has(p.id)?h('p',null,playerName(p.id,p.name,snapshot,index),' ',quiet('opens the full player profile')):null),
   actions:[{label:'Cancel',reason:'cancel'},{label:'Save',variant:'pri',onClick:save}]});
 }
 const importer=opener=>{
  const file=h('input',{type:'file',id:'dl-file',accept:'.csv,.txt,.tsv,text/csv,text/plain',class:'field',on:{change:async e=>{const f=e.target.files?.[0];if(f){if(f.size>300000){told.replaceChildren(StatePanel({kind:'error',title:'That file is too big',body:'The most is 400 players.'}));return;}text.value=await f.text();check();}}}});
  const text=h('textarea',{class:'field',id:'dl-text',rows:'7',spellcheck:'false',placeholder:FILE_COLUMNS.join(',')+'\nFirst Last,WR,BUF,State,1,12,1,My note',on:{input:()=>check()}}),told=h('div',{role:'status'});let got=null;
  function check(){got=text.value.trim()?readList(text.value):null;told.replaceChildren(...(got?[h('p',null,h('b',null,plural(got.rows.length,'player')+' ready')),got.problems.length?h('ul',{class:'dr-problems'},got.problems.slice(0,12).map(p=>h('li',null,p)),got.problems.length>12?h('li',null,'and '+(got.problems.length-12)+' more'):null):null].filter(Boolean):[]));}
  openDialog({title:'Bring your own list',size:'large',returnFocus:opener,body:h('div',{class:'dr-card'},h('p',null,'Choose a file, or paste from a spreadsheet. The first row names the columns. Only “name” is needed, and the order of the rows is the order of your list.'),h('p',{class:'muted cap'},'Columns: '+FILE_COLUMNS.join(', ')+'.'),h('label',{class:'fo-field',for:'dl-file'},'File',file),h('label',{class:'fo-field',for:'dl-text'},'Or paste it here',text),told,h('p',{class:'muted cap'},'It stays in this browser. It replaces your last list and starts your board in the same order.')),
   actions:[{label:'Cancel',reason:'cancel'},{label:'Use this list',variant:'pri',keepOpen:true,onClick:api=>{if(!got?.rows.length){check();told.replaceChildren(StatePanel({kind:'error',title:'There are no players to use yet'}));return;}
    const kept=saveOwnList(id,year,got.rows);all=lists(snapshot,id);list=all.find(l=>l.id==='mine');remember.list='mine';remember.show='all';board().load(got.rows);api.close('done');frame();say(plural(got.rows.length,'player')+' in your list.'+(kept===false?' This browser won’t keep it after this visit.':''));}}]});
 };
 const exportBoard=()=>{const b=board(),by=new Map(list.rows.map(p=>[p.id,p])),ranked=b.order.map(i=>by.get(i)).filter(Boolean),rest=list.rows.filter(p=>!b.rank(p.id)&&(b.tier(p.id)||b.note(p.id)||b.star(p.id)));
  saveFile('ups-draft-board-'+list.id+'.csv',csv([[...FILE_COLUMNS,'my_rank','original_rank','list_rank','starred'],...[...ranked,...rest].map(p=>[p.name,p.pos,p.team,p.college,p.nfl?.[0],p.nfl?.[1],b.tier(p.id),b.note(p.id),b.rank(p.id),b.original(p.id),p.rank,b.star(p.id)?'yes':''])]));say('Your board was saved as a file.');};
 function view(){
  const b=board(),q=remember.query,by=new Map(list.rows.map(p=>[p.id,p]));
  const base=remember.show==='board'?b.order.map(i=>by.get(i)).filter(Boolean):remember.show==='queue'?b.queue.map(i=>by.get(i)).filter(Boolean):remember.show==='star'?list.rows.filter(p=>b.star(p.id)):list.rows;
  return base.filter(p=>(remember.pos==='all'||p.pos===remember.pos)&&(!q||searchKey(p.name+' '+(p.college??'')+' '+(p.team??'')).includes(q)));
 }
 const move=(p,name,rankOf,nudge)=>h('span',{class:'dr-move'},button('↑',()=>act(()=>nudge(p.id,-1),p.name+' is now '+rankOf(p.id)+'.'),{name:'Move '+p.name+' up',fk:name+'-up:'+p.id,disabled:rankOf(p.id)===1}),button('↓',()=>act(()=>nudge(p.id,1),p.name+' is now '+rankOf(p.id)+'.'),{name:'Move '+p.name+' down',fk:name+'-down:'+p.id,disabled:rankOf(p.id)===(name==='rank'?board().order:board().queue).length}));
 function draw(){
  const b=board(),rows=view(),part=rows.slice(0,shown),order=remember.show==='board',queue=remember.show==='queue',qAt=i=>b.queue.indexOf(i)+1;
  const add=p=>h('span',{class:'dr-acts'},star(p),order||queue?null:button(b.rank(p.id)?'Mine: '+b.rank(p.id):'Rank',()=>b.rank(p.id)?openCard(p,document.activeElement):act(()=>b.add(p.id),p.name+' is number '+b.rank(p.id)+' on your board.'),{name:b.rank(p.id)?'Mine: '+b.rank(p.id)+', '+p.name+'. Change it':'Rank '+p.name+' last on your board',fk:'rank:'+p.id}),
   queue?button('Remove',()=>act(()=>b.dequeue(p.id),p.name+' left your queue.'),{name:'Remove '+p.name+' from your queue',fk:'q:'+p.id}):button(b.queued(p.id)?'Queued':'Queue',()=>act(()=>b.queued(p.id)?b.dequeue(p.id):b.enqueue(p.id)),{name:b.queued(p.id)?'Queued: '+p.name+'. Take out':'Queue '+p.name,fk:'q:'+p.id}),
   order?button('Remove',()=>act(()=>b.drop(p.id),p.name+' left your board. The note and tier are kept.'),{name:'Remove '+p.name+' from your board',fk:'drop:'+p.id}):null);
  count.textContent=rows.length?plural(rows.length,'player')+(rows.length>part.length?' · first '+part.length+' shown':''):'';
  redraw(body,[count,rows.length?StackTable({caption:list.label+', '+{all:'every player',board:'my board',queue:'my queue',star:'starred'}[remember.show],tableClass:'dr-prospects',rows:part,sort:order||queue?null:remember.sort,onSort:s=>{remember.sort=s;},columns:[
   order?{key:'mine',label:'My rank',num:true,render:p=>h('span',{class:'dr-rank'},String(b.rank(p.id)),move(p,'rank',b.rank,b.nudge))}:queue?{key:'mine',label:'Turn',num:true,render:p=>h('span',{class:'dr-rank'},String(qAt(p.id)),move(p,'queue',qAt,b.nudgeQueue))}:null,
   {key:'rank',label:'List',num:true,sortable:!order&&!queue},{key:'name',label:'Player',id0:true,render:nameCell},
   {key:'tier',label:'My tier',num:true,render:p=>b.tier(p.id)===null?quiet('–'):String(b.tier(p.id))},
   {key:'nfl',label:'NFL draft',sortable:!order&&!queue,sortValue:p=>p.nfl?p.nfl[0]*100+p.nfl[1]:null,render:p=>nflSpot(p)??quiet(list.real?'Not drafted':'Not available')},{key:'team',label:'NFL team',render:p=>p.team==='FA'?quiet('None'):p.team},{key:'college',label:'College',render:p=>p.college},
   list.real?{key:'adp',label:'Average spot',sub:'other leagues',num:true,sortable:!order&&!queue,render:p=>p.adp==null?quiet('–'):p.adp.toFixed(1)}:null,
   list.id==='mine'?null:{key:'status',label:'In UPS',render:statusCell},{key:'acts',label:'Your board',bare:true,render:add}].filter(Boolean)}):
   StatePanel({kind:'empty',title:remember.show==='all'?'No players match':{board:'Your board is empty',queue:'Your queue is empty',star:'You haven’t starred anyone'}[remember.show],body:remember.show==='all'?null:'Go to All players and use '+{board:'Rank',queue:'Queue',star:'the star'}[remember.show]+'.'}),
   rows.length>part.length?button('Show more',()=>{shown+=60;draw();},{fk:'more'}):null,
   h('div',{class:'fo-controls'},button('Undo',()=>act(()=>b.undo(),'Undone.'),{disabled:!b.canUndo,fk:'undo'}),button('Save my board as a file',exportBoard,{disabled:!b.order.length&&!b.queue.length&&!list.rows.some(p=>b.tier(p.id)||b.note(p.id)||b.star(p.id)),fk:'export'}),b.kept?null:h('p',{class:'muted'},'This browser isn’t keeping your board. Save it as a file before you leave.'))],()=>count);
 }
 const source=()=>list.id==='mine'?h('p',{class:'dr-lede'},'Your own list for '+year+', in the order of your file. The names aren’t checked against MFL.'):list.real?h('p',{class:'dr-lede'},'The '+list.year+' class from MFL, as of '+snapshotDateLabel(list.asOf)+', already drafted here in '+list.year+'. Listed by average draft spot in other MFL leagues, then by NFL draft pick. Most of those leagues start one QB, so QBs go later there.')
  :h('div',{class:'dr-practice',role:'note'},h('b',null,'Sample players'),h('span',null,'Nobody here is real. The '+year+' class isn’t listed yet: MFL adds it around the '+year+' NFL draft. Use this to try the tools, or bring your own list.'));
 function frame(){
  remember.list=list.id;if(remember.show!=='all'&&!view().length&&remember.pos==='all'&&!remember.query)remember.show='all';
  const shows=toggles('Show',[['all','All players'],['board','My board'],['queue','My queue'],['star','Starred']],remember.show,v=>{remember.show=v;shown=60;draw();});
  draw();
  out.replaceChildren(heading('Prospects'),h('div',{class:'fo-controls'},select('dr-list','List',all.map(l=>[l.id,l.label]),list.id,v=>{list=all.find(l=>l.id===v);shown=60;remember.show='all';frame();document.getElementById('dr-list')?.focus();}),search('dr-prospect-search','Player, college or NFL team',v=>{remember.query=v;shown=60;draw();},remember.query),button('Bring your own list',e=>importer(e.currentTarget)),list.id==='mine'?button('Remove my list',()=>{dropOwnList(id,year);all=lists(snapshot,id);list=all[0];frame();say('Your list was removed. Your board for it is kept.');}):null),
   source(),shows.node,toggles('Position',[['all','All'],...POSITIONS.map(p=>[p,p])],remember.pos,v=>{remember.pos=v;shown=60;draw();}).node,body,
   h('details',{class:'player-how'},h('summary',null,'How this works'),Note('Your ranks, tiers, notes, stars and queue are private and stay in this browser. A player who gets drafted keeps them. The list’s own order never changes.'),Note('Your queue only keeps names handy. It never makes a pick for you.'),Note('In UPS shows one of: '+STATUSES.join(', ')+'.')));
 }
 frame();return all.some(l=>l.real)?[out]:[h('p',{class:'dr-lede dr-no-class'},'The latest rookie class: Not available in this copy.'),out];
}
