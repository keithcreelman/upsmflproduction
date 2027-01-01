// Prepare › Prospects: the rookie class with where the NFL drafted each player and where the player stands in the UPS draft, and the owner's private rank beside it.
// The NFL draft position is a fact, not a ranking. Rankings from outside UPS stay off this page until their sources are cleared.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {StatePanel} from '../state/state.js';
import {toggles} from '../player/browse.js';
import {searchKey} from '../../data/player_index.js';
import {plural} from '../../format/index.js';
import {nflSpot,nflWords,nflOrder} from './prospect_facts.js';
import {workbench,Star,StatusChip,MEANING,ProspectLink,openImport,dropOwnList,say} from './prospect_tools.js';
import {ROUND_SIX_TEXT} from '../../live_rooms/draft_engine.js';
import {select,search,heading,quiet,button,StackTable,redraw} from './bits.js';
import {ProspectProfile,prospectAsked} from './prospect_profile.js';
export {lists,saveOwnList,dropOwnList,leagueStatus,StatusChip} from './prospect_tools.js';
export {nflSpot} from './prospect_facts.js';
const view={show:'all',pos:'all',query:'',sort:'nfl'},FIRST=30;
followState('draft:prospects',view);
/** The position filters, in the order the league lists them. */
export const PLACES=Object.freeze(['QB','RB','WR','TE','PK','PN','DL','LB','DB']);
const SHOW=[['all','Available and not available'],['open','Available'],['board','On my board'],['star','On my Watchlist (Rookie Draft)']];
export const ListPicker=(w,then)=>select('dr-list','Class',w.all.map(l=>[l.id,l.label]),w.list.id,v=>{w.use(v);then();document.getElementById('dr-list')?.focus();});
export const SampleNote=w=>w.list.real===false?h('div',{class:'dr-practice',role:'note'},h('b',null,'Sample players'),h('span',null,'Nobody here is real. The '+w.year+' class isn’t listed yet: MFL adds it around the '+w.year+' NFL draft. Use this to try the tools, or import your own list.')):w.list.id==='mine'?h('p',{class:'dr-lede'},'Your own list for '+w.year+', in the order of your file. The names aren’t checked against MFL, so their draft status isn’t verified.'):null;
export function Prospects(snapshot,id){
 const w=workbench(snapshot,id),asked=prospectAsked();
 if(asked){const found=w.list.rows.find(p=>p.id===asked)??w.all.flatMap(l=>l.rows.map(p=>({p,l}))).find(x=>x.p.id===asked);
  if(found?.l)w.use(found.l.id);return ProspectProfile(w,found?.p??found??null);}
 const out=h('div',{class:'dr-view'}),body=h('div',{class:'dr-view'}),count=h('p',{role:'status',class:'muted cap dp-count',tabindex:'-1'});let shown=FIRST;
 const ORDER={nfl:(a,b)=>nflOrder(a)-nflOrder(b),mine:(a,b)=>(w.ranks().get(a.id)??9e4)-(w.ranks().get(b.id)??9e4)||nflOrder(a)-nflOrder(b),name:(a,b)=>a.name.localeCompare(b.name),college:(a,b)=>(a.college??'~').localeCompare(b.college??'~')||nflOrder(a)-nflOrder(b),list:(a,b)=>a.rank-b.rank};
 const sorts=()=>[['nfl','NFL draft position'],['mine','My rank'],['name','Name'],['college','College'],...(w.list.id==='mine'?[['list','My file’s order']]:[])];
 const sortNow=()=>w.list.id==='mine'?view.fileSort??'list':view.sort==='list'?'nfl':view.sort;
 const rowsNow=()=>{const b=w.book(),by=ORDER[sortNow()],ranks=sortNow()==='mine'?w.ranks():null,cmp=ranks?(a,c)=>(ranks.get(a.id)??9e4)-(ranks.get(c.id)??9e4)||nflOrder(a)-nflOrder(c):by;
  return w.list.rows.filter(p=>(view.pos==='all'||p.pos===view.pos)&&(view.show==='all'||(view.show==='open'?w.statusOf(p).status==='Available':view.show==='board'?b.rank(p.id):b.star(p.id)))&&(!view.query||searchKey(p.name+' '+(p.college??'')+' '+(p.team??'')).includes(view.query))).sort((a,c)=>cmp(a,c)||a.name.localeCompare(c.name));};
 const act=(fn,text)=>{fn();draw();if(text)say(text);};
 function draw(){
  const b=w.book(),rows=rowsNow(),part=rows.slice(0,shown),ranks=w.ranks(),rankText=id=>ranks.get(id)??null;
  const acts=p=>h('span',{class:'dr-acts'},b.rank(p.id)||w.gone(p)?null:button('Rank',()=>act(()=>b.add(p.id),p.name+' is last on your board.'),{name:'Rank '+p.name+' last on your board',fk:'rank:'+p.id}),
   w.gone(p)&&!b.queued(p.id)?null:button(b.queued(p.id)?'Queued ✓':'+ Queue',()=>act(()=>b.queued(p.id)?b.dequeue(p.id):b.enqueue(p.id)),{name:b.queued(p.id)?'Queued: '+p.name+'. Take out':'Queue '+p.name,fk:'q:'+p.id}));
  count.textContent=rows.length?plural(rows.length,'player')+(rows.length>part.length?' · first '+part.length+' shown':''):'';
  const open=w.list.rows.filter(p=>w.statusOf(p).status==='Available').length;
  redraw(body,[rows.length?StackTable({caption:w.list.label+' prospects',tableClass:'dr-prospects dp-list',rows:part,rowClass:p=>w.gone(p)?'is-gone':null,columns:[
   {key:'mine',label:'My rank',sub:'private',num:true,render:p=>rankText(p.id)===null?quiet('—'):h('b',null,String(rankText(p.id)))},
   {key:'name',label:'Prospect',id0:true,render:p=>h('span',{class:'dp-name'},Star(w,p,draw),ProspectLink(w,p))},{key:'pos',label:'Pos',render:p=>p.pos??quiet('Not listed')},{key:'team',label:'NFL team',render:p=>p.team==='FA'?quiet('None'):p.team??quiet('Not listed')},
   {key:'nfl',label:'NFL draft position',sub:'a fact',render:p=>nflSpot(p)??quiet(w.list.real?nflWords(p):'Not available')},{key:'college',label:'College',render:p=>p.college??quiet('Not listed')},
   {key:'status',label:'Draft status',render:p=>w.status(p)},{key:'acts',label:h('span',{class:'sr-only'},'Your board'),bare:true,render:acts}]}):
   StatePanel({kind:'empty',title:view.show==='board'?'Your board is empty':view.show==='star'?'Nobody on your watchlist has the Rookie Draft tag':'No prospects match',body:view.show==='board'?'Use Rank beside a prospect, or import a list on My board.':view.show==='star'?'Use the star beside a prospect.':null}),
   rows.length>part.length?button('Show more',()=>{shown+=FIRST;draw();},{fk:'more'}):null,count,
   h('section',{class:'dp-legend','aria-labelledby':'dp-legend-h'},h('div',{class:'dp-head'},h('h3',{id:'dp-legend-h'},'Draft status'),h('details',{class:'dm-help dp-more'},h('summary',null,'What each status means'),h('p',null,'Statuses come from MFL’s draft results and rosters. A player who is Selected or On a UPS roster can’t be picked. Restricted depends on the pick: '+ROUND_SIX_TEXT+' Not verified means the record is missing something, so the player can’t be selected until it’s settled.'))),h('div',null,MEANING.map(([s,text])=>h('span',null,StatusChip(s),' ',text))),
    h('p',{class:'muted cap'},open+' '+(w.list.real===false?'sample players':w.list.year+' rookies')+' still available · NFL draft position is a fact, your rank is private · Prospects no longer available keep your rank and notes'),
    h('p',{class:'muted cap'},'After the draft, whether an unselected rookie can be added is Market’s eligibility check. A player is locked only for a real temporary restriction, with the reason and how to acquire the player. It is checked again when the draft ends, and says Not verified when the check can’t finish.'),
    h('p',{class:'muted cap'},'External rankings: hidden until their sources are cleared'))],()=>count);
 }
 function frame(){
  draw();
  out.replaceChildren(...[h('h2',{class:'sr-only'},'Prospects'),h('div',{class:'dp-tools'},search('dr-prospect-search','Search prospect, college or NFL team',v=>{view.query=v;shown=FIRST;draw();},view.query,true),
    toggles('Position',[['all','All'],...PLACES.map(p=>[p,p])],view.pos,v=>{view.pos=v;shown=FIRST;draw();}).node,
    h('div',{class:'dp-tools-end'},w.all.length>1?ListPicker(w,()=>{shown=FIRST;view.show='all';frame();}):null,select('dp-show','Show',SHOW,view.show,v=>{view.show=v;shown=FIRST;draw();}),select('dp-sort','Sort',sorts(),sortNow(),v=>{if(w.list.id==='mine')view.fileSort=v;else view.sort=v;draw();}))),
   SampleNote(w),w.list.id==='mine'?h('div',{class:'fo-controls'},button('Import a new list',e=>openImport(w,e.currentTarget,frame),{fk:'import'}),button('Remove my list',()=>{dropOwnList(id,w.year);w.refresh();frame();say('Your list was removed. Your board for it is kept.');},{fk:'remove-list'})):null,body].filter(Boolean));
 }
 frame();return w.all.some(l=>l.real)?[out]:[h('p',{class:'dr-lede dr-no-class'},'The latest rookie class: Not available.'),out];
}
