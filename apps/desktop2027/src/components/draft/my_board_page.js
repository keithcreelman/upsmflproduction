// Prepare › My board: an owner's private order, tiers and notes, and the queue. A taken prospect stays, struck through, and the ranks after it close up.
// Only the signed-in owner sees it. Anyone looking at another team, the commissioner included, gets "Not shown".
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {StatePanel} from '../state/state.js';
import {connected,session} from '../kit/act.js';
import {DataTable} from '../table/table.js';
import {plural} from '../../format/index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {teamPicks,slotLabel} from './draft_model.js';
import {workbench,visiting,ProspectLink,openImport,exportBoard,hasBoard,dropOwnList,say} from './prospect_tools.js';
import {ListPicker,SampleNote} from './prospects_page.js';
import {heading,quiet,button,redraw} from './bits.js';
const view={taken:true,edit:false};
followState('draft:my-board',view);
const rows=list=>h('dl',{class:'dp-kv'},list.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v))));
/** Picks are league record, so they are the one thing everybody can see. */
function picksOwned(snapshot,id){
 const year=Math.max(...snapshot.draft.history.map(p=>p.year)),used=snapshot.draft.history.filter(p=>p.year===year&&p.franchiseId===id).map(slotLabel),held=teamPicks(snapshot.draft,id);
 return [used.length?year+': '+used.join(', ')+' (used)':null,held.rows.length?held.year+': '+held.rows.map(p=>'Round '+p.round+(p.own?'':' from '+franchiseById(p.originalFranchiseId).name)).join(', '):null].filter(Boolean).join('. ');
}
const NotShown=(snapshot,id,visit)=>h('section',{class:'dp-side-part'},h('h3',null,franchiseById(id).name+(visit?' · Draft board':' · My board')),h('p',{class:'dp-note'},visit?'This owner’s private board, queue, tiers and notes are not shown to you. Switching teams never shows, copies or changes them.':'Private board, queue, tiers and notes are not shown to the commissioner. Switching franchises never shows, copies or changes them.'),
 rows([['Board','Not shown'],['Queue','Not shown'],['Watchlist','Not shown'],['Picks owned','Shown (league record). '+picksOwned(snapshot,id)]]));
export function MyBoard(snapshot,id){
 if(connected()&&!session().signedIn)return [heading('Draft board'),StatePanel({kind:'unavailable',title:'A draft board is private to its owner',body:'Sign in as your own franchise to build yours.'})];
 if(visiting(id))return [heading('Draft board'),NotShown(snapshot,id,true)];
 const w=workbench(snapshot,id),out=h('div',{class:'dp-two'}),left=h('div',{class:'dr-view'}),status=h('p',{class:'sr-only',role:'status',tabindex:'-1'});
 const act=(fn,text)=>{fn();draw();if(text)say(text);};
 function draw(){
  const b=w.book(),by=w.by(),ranks=w.ranks(),order=b.order.map(i=>by.get(i)).filter(Boolean),shown=order.filter(p=>view.taken||!w.gone(p)),queue=b.queue.map(i=>by.get(i)).filter(Boolean),tagged=w.list.rows.filter(p=>b.star(p.id)&&!b.rank(p.id)),edit=view.edit&&order.length>0;
  /** Up and down go past the taken players between, so one press always changes the rank. */
  const step=(p,by_)=>{const near=(by_<0?order.slice(0,order.indexOf(p)).reverse():order.slice(order.indexOf(p)+1)).find(q=>!w.gone(q));if(near)b.place(p.id,b.rank(near.id));};
  const open=order.filter(p=>!w.gone(p)),say_=p=>p.name+' is now '+w.ranks().get(p.id)+'.';
  const field=(p,kind)=>kind==='tier'?h('input',{class:'field dp-tier',type:'number',min:'1',max:'20',inputmode:'numeric','aria-label':'Tier for '+p.name,value:b.tier(p.id)??'','data-fk':'tier:'+p.id,on:{change:e=>act(()=>b.setTier(p.id,Number.parseInt(e.target.value,10)),'Saved for '+p.name+'.')}})
   :h('input',{class:'field',maxlength:'200','aria-label':'Note for '+p.name,value:b.note(p.id),'data-fk':'note:'+p.id,on:{change:e=>act(()=>b.setNote(p.id,e.target.value),'Saved for '+p.name+'.')}});
  const columns=[{key:'mine',label:'My rank',num:true,render:p=>h('span',{class:'dr-rank'},ranks.get(p.id)??quiet('—'),edit&&!w.gone(p)?h('span',{class:'dr-move'},button('↑',()=>act(()=>step(p,-1),say_(p)),{name:'Move '+p.name+' up',fk:'rank-up:'+p.id,disabled:open[0]===p}),button('↓',()=>act(()=>step(p,1),say_(p)),{name:'Move '+p.name+' down',fk:'rank-down:'+p.id,disabled:open.at(-1)===p})):null)},
   {key:'name',label:'Prospect',id0:true,render:p=>h('span',{class:'dp-who'},ProspectLink(w,p),h('span',{class:'muted'},p.pos??'Position not listed'))},{key:'tier',label:'Tier',render:p=>edit?field(p,'tier'):b.tier(p.id)===null?quiet('—'):'Tier '+b.tier(p.id)},
   {key:'note',label:'My note',render:p=>edit?field(p,'note'):b.note(p.id)||quiet('—')},{key:'status',label:'Draft status',render:p=>w.status(p)},{key:'was',label:'Original rank',sub:'kept',num:true,render:p=>b.original(p.id)??quiet('—')},
   edit?{key:'acts',label:h('span',{class:'sr-only'},'Change'),bare:true,render:p=>h('span',{class:'dr-acts'},b.queued(p.id)?quiet('In queue'):button('+ Queue',()=>act(()=>b.enqueue(p.id),p.name+' is in your queue.'),{name:'Queue '+p.name,fk:'q:'+p.id}),button('Remove',()=>act(()=>b.drop(p.id),p.name+' left your board. The note and tier are kept.'),{name:'Remove '+p.name+' from your board',fk:'drop:'+p.id}))}:null].filter(Boolean);
  const cells=columns.map(c=>c.id0||c.bare?c:{...c,render:r=>[h('span',{class:'dr-lab','aria-hidden':'true'},c.label),h('span',{class:'dr-val'},c.render(r))]});
  redraw(left,[h('div',{class:'dp-head'},h('h3',null,'My board'),w.list.real===false?h('span',{class:'state provisional'},'Sample'):null,h('span',{class:'muted'},'my ranks, tiers and notes · private'),h('span',{class:'dp-list-pick'},w.all.length>1?ListPicker(w,frame):null,w.list.id==='mine'?button('Remove my list',()=>{dropOwnList(id,w.year);w.refresh();frame();say('Your list was removed. Your board for it is kept.');},{fk:'remove-list'}):null)),
   h('div',{class:'dp-tools'},button('Import',e=>openImport(w,e.currentTarget,frame),{fk:'import'}),button('Export',()=>exportBoard(w),{disabled:!hasBoard(w),fk:'export'}),button('Add from Watchlist (Rookie Draft tag)',()=>act(()=>tagged.forEach(p=>b.add(p.id)),plural(tagged.length,'prospect')+' added to your board.'),{disabled:!tagged.length,fk:'from-watch'}),
    order.length?h('button',{type:'button',class:'ubtn','aria-pressed':String(edit),'data-fk':'edit',on:{click:()=>{view.edit=!view.edit;draw();}}},edit?'Done':'Reorder and edit'):null,b.canUndo?button('Undo',()=>act(()=>b.undo(),'Undone.'),{fk:'undo'}):null,
    h('button',{type:'button',class:'ubtn dp-taken','aria-pressed':String(view.taken),'data-fk':'taken',on:{click:()=>{view.taken=!view.taken;draw();}}},'Taken prospects'+(view.taken?' ✓':''))),
   status,shown.length?DataTable({caption:'My board',tableClass:'dt-text dr-wide dr-stack dr-prospects dp-board',rows:shown,columns:cells}):StatePanel({kind:'empty',title:order.length?'Everyone on your board is taken':'Your board is empty',body:order.length?'Show taken prospects to see them.':'Use Rank on Prospects, or import a list. Your first order is kept as the original rank.'}),
   h('p',{class:'muted cap'},'A taken prospect stays on your board, struck through, with your tier and note kept for your post-draft review.'),b.kept?null:h('p',{class:'dp-note',role:'alert'},'This browser isn’t keeping your board. Export it before you leave.'),
   h('section',{class:'dp-queue'},h('div',{class:'dp-head'},h('h3',null,'My queue'),h('span',{class:'muted'},'private')),queue.length?h('ol',null,queue.map((p,i)=>h('li',null,h('b',{class:'dm-chip num'},String(i+1)),h('span',{class:'dp-who'},ProspectLink(w,p),h('span',{class:'muted'},p.pos??''),w.gone(p)?w.status(p):null),
     h('span',{class:'dr-move'},button('↑',()=>act(()=>b.nudgeQueue(p.id,-1)),{name:'Move '+p.name+' up in my queue',fk:'queue-up:'+p.id,disabled:i===0}),button('↓',()=>act(()=>b.nudgeQueue(p.id,1)),{name:'Move '+p.name+' down in my queue',fk:'queue-down:'+p.id,disabled:i===queue.length-1}),button('×',()=>act(()=>b.dequeue(p.id),p.name+' left your queue.'),{name:'Take '+p.name+' out of my queue',fk:'queue-off:'+p.id}))))):h('p',{class:'muted'},'Your queue is empty. Use + Queue on Prospects.'),
    h('p',{class:'dp-note'},'Nothing is picked from your queue for you. Automatic queue picks are a proposal waiting on a league vote.'))],()=>status);
 }
 function frame(){
  draw();
  const aside=h('div',{class:'dp-side'},h('section',{class:'dp-side-part'},h('h3',null,'If someone views your team'),h('p',{class:'muted'},'This is all the commissioner, or anyone else, sees here.')),NotShown(snapshot,id,false),
   h('section',{class:'dp-side-part'},h('h3',null,'Where your board lives'),rows([['Who can see it','Only you, signed in as your franchise'],['Desktop and phone','This browser only for now. It doesn’t reach your phone yet.'],['After the draft','Original ranks and notes kept for your own review']])));
  out.replaceChildren(h('div',{class:'dr-view'},...[SampleNote(w),left].filter(Boolean)),aside);
 }
 frame();return [h('h2',{class:'sr-only'},'My board'),out];
}
