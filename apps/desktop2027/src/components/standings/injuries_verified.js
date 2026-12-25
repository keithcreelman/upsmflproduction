// Players › Injuries: MFL's injury list for six groups of players. The designation, the return date with its kind, his UPS roster place, lineup eligibility
// and the NFL's own report are separate columns, because none of them says what another one means.
import {h} from '../../lib/dom.js';
import {keepPlace} from '../../lib/keep_place.js';
import {DataTable} from '../table/table.js';
import {Label} from '../label/label.js';
import {Button} from '../controls/controls.js';
import {snapshotDateLabel} from '../../format/index.js';
import {openPlayerProfile} from '../player/profile.js';
import {PlayerButton,TeamMark,watchlist} from '../player/parts.js';
import {toggles,dash,PAGE_SIZE,POSITION_ORDER} from '../player/browse.js';
import {Menu} from '../player/menu.js';
import {ask,dataOf} from '../player/facts.js';
import {playerIndex} from '../../data/player_index.js';
import {SCOPES,RETURN_KINDS,ROSTER_PLACE,sortChoices,injuryList,inScope,designationCounts,sortInjuries,lineupPlace,gameStatus} from '../../data/injury_list.js';
import {Note} from '../../screens/shared.js';
import {etDayClock} from '../../live/when.js';
import {listingOf} from '../../live/listing.js';

export function injuryRows(snapshot){
 const players=new Map(snapshot.rosters.rows.map(p=>[p.playerId,p]));
 return snapshot.injuries.rows.filter(i=>players.has(i.playerId)).map(i=>({...players.get(i.playerId),...i,status:listingOf(i.status)}));   // UPS rosters only
}
const KIND=new Map(RETURN_KINDS.map(([key,label])=>[key,label]));
const tone=s=>/^IR/.test(s)?'is-ir':/^(Out|Suspended|Holdout)$/.test(s)?'is-out':'is-maybe';
const Designation=status=>h('span',{class:'pl-listed '+tone(status)},status);
const remembered=new Map();   // what each team's owner last chose here, kept for this visit
export function VerifiedInjuries(snapshot,viewingId){
 const index=playerIndex(snapshot),list=injuryList(snapshot,index),watch=watchlist(viewingId),season=snapshot.season,sorts=sortChoices(season);
 if(!remembered.has(viewingId))remembered.set(viewingId,{scope:'rostered',pos:'all',status:'all',sort:'points',shown:PAGE_SIZE});
 const v=remembered.get(viewingId),root=h('section',{class:'pl-browse pl-injuries','aria-label':'Injury list'}),result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap',tabindex:'-1'}),more=h('div',{class:'player-more'}),scopes=h('div'),line=h('div',{class:'pl-keys pl-injury-line cap'});
 const read=list.readAt?etDayClock(list.readAt):snapshotDateLabel(list.day),week=snapshot.rosters?.week??null,context=()=>({franchiseId:viewingId,watched:watch.ids()});
 const later=()=>{if(root.isConnected)keepPlace(root,result.querySelector('.dt-scroll'),refresh);};
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:drawScopes});
 let report=null;
 const change=fn=>x=>{fn(x);v.shown=PAGE_SIZE;refresh();};
 function drawScopes(){
  const n=key=>list.rows.filter(r=>inScope(r,key,context())).length,bar=toggles('Show',SCOPES.map(([key,text])=>[key,key==='changed'&&!list.compared?text:[text,' ',h('small',{class:'pl-n'},n(key).toLocaleString('en-US'))]]),v.scope,change(x=>{v.scope=x;}));
  scopes.replaceChildren(bar.node);
 }
 const position=toggles('Position',POSITION_ORDER.map(p=>[p,p]),v.pos,x=>{v.pos=v.pos===x?'all':x;position.set(v.pos);v.shown=PAGE_SIZE;refresh();});
 const listed=()=>list.rows.filter(r=>inScope(r,v.scope,context())&&(v.pos==='all'||r.p.pos===v.pos));
 const statusMenu=Menu({label:'Designation',value:'',items:()=>[['all','All'],...designationCounts(listed()).map(([s,n])=>[s,s,n])].map(([key,text,n])=>({text,note:n===undefined?null:n+(n===1?' player':' players'),on:v.status===key,pick:()=>change(()=>{v.status=key;})()}))});
 const sortMenu=Menu({label:'Sort',value:'',items:()=>sorts.map(([key,text])=>({text,on:v.sort===key,pick:()=>change(()=>{v.sort=key;})()}))});
 const two=(main,...under)=>h('span',{class:'pl-two'},h('span',null,main),h('small',null,under));
 function Listed(r){
  const c=r.change,was=v.scope==='changed'&&c?c.was===null?'Newly listed':r.status===null?'Was '+c.was:c.was===r.status?'Was '+(c.wasDetail??'no injury given'):'Was '+c.was:null;
  if(r.status===null)return two('No longer listed',was,' · not proof he is healthy');
  return was?two(Designation(r.status),was):r.status==='Questionable'?two(Designation(r.status),'Injury update · not counted'):Designation(r.status);
 }
 function Returns(r){
  const {kind,date,passed}=r.returns;if(r.status===null)return dash('Not listed');if(kind==='none')return h('span',{class:'muted'},'Not available');
  if(passed)return two([date,' · ',h('strong',null,'Date passed')],'status unchanged · ',h('strong',null,KIND.get(kind)));
  return kind==='seasonEnd'?two('Through season end',h('strong',null,'MFL estimate'),' · MFL date '+date):two(date,h('strong',null,KIND.get(kind)),' · MFL, '+(list.readAt?'read ':'')+read);
 }
 function Lineup(r){const l=lineupPlace(r.p);return !r.p.franchiseId?dash('Not on a UPS roster'):l.value===null?Label({family:'data',value:'notVerified'}):l.value?'Eligible':'Not eligible · '+l.why;}
 function Report(r){
  const g=gameStatus(report,r.id);if(!g)return h('span',{class:'pl-unknown'},'Not verified');
  return two(g.status??'No game status',[g.practice,'NFL report'].filter(Boolean).join(' · '));
 }
 const columns=[
  {key:'name',label:'Player',id0:true,render:r=>PlayerButton({...r.p,injury:null,bye:null},open,{pos:true})},{key:'status',label:'Designation',render:Listed},{key:'detail',label:'Injury',render:r=>r.detail??dash('MFL gives no injury')},{key:'return',label:'Expected return',render:Returns},
  {key:'franchiseId',label:'UPS',render:r=>TeamMark(r.p)},{key:'place',label:'UPS roster status',render:r=>r.p.franchiseId?ROSTER_PLACE[r.p.rosterStatus]??'Not recorded':'Not on a UPS roster'},{key:'lineup',label:'Lineup',render:Lineup},
  {key:'points',label:season+' pts',num:true,render:r=>r.p.points===null?dash('No score'):r.p.points.toFixed(1)},{key:'report',label:'NFL game status',render:Report}];
 function refresh(){
  report=dataOf(ask('injuries',{},later));
  const all=listed(),counts=designationCounts(all);if(v.status!=='all'&&!counts.some(c=>c[0]===v.status))v.status='all';
  const rows=sortInjuries(all.filter(r=>v.status==='all'||r.status===v.status),v.sort),shown=rows.slice(0,v.shown);
  statusMenu.set(v.status==='all'?'All':v.status);sortMenu.set(sorts.find(s=>s[0]===v.sort)[1]);
  line.replaceChildren(h('strong',null,'MFL injury report'+(week?', Week '+week:'')+' · '+(list.readAt?'read ':'as of ')+read),h('span',null,counts.map(([s,n])=>s+' '+n).join(' · ')),h('span',{class:'pl-updated'},'This view sends no notifications'));
  count.textContent=!rows.length?'':'Showing 1–'+shown.length.toLocaleString('en-US')+' of '+rows.length.toLocaleString('en-US')+(v.scope==='changed'?' changed since '+snapshotDateLabel(list.earlier):' listed');
  result.replaceChildren(rows.length?DataTable({caption:'MFL injury list',tableClass:'injury-ledger',rows:shown,columns,mineKey:r=>r.p.franchiseId===viewingId}):Note(v.scope==='changed'?list.compared?'Nothing on the list has changed since '+snapshotDateLabel(list.earlier)+'.':'There is no earlier read of the list to compare with, so nothing can be called changed.':
   v.scope==='watch'&&!watch.ids().size?'No players saved yet. Use the star next to a player to keep him here.':'No listed players match. A player who isn’t listed isn’t proven healthy.'));
  more.replaceChildren(...(rows.length>shown.length?[Button({label:'Show '+Math.min(PAGE_SIZE,rows.length-shown.length)+' more',onClick:()=>{const from=v.shown;v.shown+=PAGE_SIZE;refresh();result.querySelectorAll('tbody tr')[from]?.querySelector('.fo-player')?.focus();}})]:[]));
 }
 drawScopes();refresh();
 root.append(scopes,h('div',{class:'pl-injury-bar'},position.node,h('div',{class:'pl-bar-end'},statusMenu.node,sortMenu.node)),line,result,
  h('p',{class:'pl-keys pl-return-key cap'},h('strong',null,'Expected return'),RETURN_KINDS.map(([,label,words])=>h('span',null,h('strong',null,label),' '+words)),h('span',{class:'pl-example'},'Example: ',h('strong',null,'Dec 14 · Date passed · status unchanged'),', still Out')),
  h('div',{class:'pl-foot'},count),more,
  h('div',{class:'pl-callout'},'A passed return date never means a player is healthy: the designation stays until the report changes. MFL can keep a game designation after the game it was for, so check it against the NFL’s game status (',h('span',{class:'pl-unknown'},'Not verified'),' where this copy has no current NFL report for him). Injury updates never count toward Alerts. Injured players stay in every list and ranking. Retired players show Retired, a separate status, never an expected return',list.retired?' ('+list.retired+' on MFL’s list, not shown here).':'.'));
 return root;
}
