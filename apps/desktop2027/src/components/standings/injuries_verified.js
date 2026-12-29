// Players › Injuries: MFL's injury list for six groups of players. The designation, the injury and the expected return come first at every width. What is true of
// every row (MFL's dates aren't confirmed) is said once above the list; a row says only what is different about it: a season-end date, a date that has passed,
// a roster place he can't be started from. The NFL's own game status has a column when this copy has a current report for anyone shown.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {keepPlace} from '../../lib/keep_place.js';
import {DataTable} from '../table/table.js';
import {Label} from '../label/label.js';
import {Button} from '../controls/controls.js';
import {snapshotDateLabel} from '../../format/index.js';
import {openPlayerProfile} from '../player/profile.js';
import {PlayerButton,StarButton,TeamMark,watchlist,comparison} from '../player/parts.js';
import {PickBox,PickTray,markRows,onResearch} from '../player/research.js';
import {sectionHref} from '../kit/kit.js';
import {markSlides} from '../kit/slide.js';
import {toggles,dash,PAGE_SIZE,POSITION_ORDER} from '../player/browse.js';
import {Menu} from '../player/menu.js';
import {ask,dataOf} from '../player/facts.js';
import {playerIndex,playerName} from '../../data/player_index.js';
import {todayOr} from '../../data/today.js';
import {SCOPES,RETURN_KINDS,ROSTER_PLACE,sortChoices,injuryList,inScope,designationCounts,sortInjuries,lineupPlace,gameStatus,dayOf} from '../../data/injury_list.js';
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
/** How far off a day is, in days and then in whole weeks. Plain counting from today; it says nothing about how likely the date is. */
const away=(day,today)=>{const n=Math.round((Date.parse(day)-Date.parse(today))/864e5);return n===0?'today':n===1?'tomorrow':n<0?'':n<15?'in '+n+' days':'in '+Math.round(n/7)+' weeks';};
const remembered=followState('injuries',new Map());   // what each team's owner last chose here, kept for this visit
export function VerifiedInjuries(snapshot,viewingId){
 const index=playerIndex(snapshot),list=injuryList(snapshot,index),watch=watchlist(viewingId),picks=comparison(viewingId),season=snapshot.season,sorts=sortChoices(season),today=todayOr(list.day);
 if(!remembered.has(viewingId))remembered.set(viewingId,{scope:'rostered',pos:'all',status:'all',sort:'points',shown:PAGE_SIZE});
 const v=remembered.get(viewingId),root=h('section',{class:'pl-browse pl-injuries','aria-label':'Injury list'}),result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap',tabindex:'-1'}),more=h('div',{class:'player-more'}),chips=h('div'),line=h('p',{class:'pl-injury-line'}),mine=h('div');
 const read=list.readAt?etDayClock(list.readAt):snapshotDateLabel(list.day),week=snapshot.rosters?.week??null,context=()=>({franchiseId:viewingId,watched:watch.ids()});
 const later=()=>{if(root.isConnected)keepPlace(root,result.querySelector('.dt-scroll'),refresh);};
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot});
 const tray=PickTray({picks,nameOf:id=>index.byId.get(id)?playerName(index.byId.get(id)):null,onOpen:()=>{location.hash=sectionHref('players','Compare');},onClear:()=>count.focus()});
 let report=null;
 const change=fn=>x=>{fn(x);v.shown=PAGE_SIZE;refresh();};
 const has=key=>list.rows.filter(r=>inScope(r,key,context())).length,nameOf=key=>SCOPES.find(s=>s[0]===key)[1];
 const scopeMenu=Menu({label:'Show',value:'',items:()=>SCOPES.map(([key,text])=>({text,note:key==='changed'&&!list.compared?'nothing earlier to compare with':has(key).toLocaleString('en-US')+' listed',on:v.scope===key,pick:()=>change(()=>{v.scope=key;v.status='all';})()}))});
 const listed=()=>list.rows.filter(r=>inScope(r,v.scope,context())&&(v.pos==='all'||r.p.pos===v.pos));
 const positionMenu=Menu({label:'Position',value:'',items:()=>['all',...POSITION_ORDER].map(p=>({text:p==='all'?'All':p,on:v.pos===p,pick:()=>change(()=>{v.pos=p;})()}))});
 const sortMenu=Menu({label:'Sort',value:'',items:()=>sorts.map(([key,text])=>({text,on:v.sort===key,pick:()=>change(()=>{v.sort=key;})()}))});
 const two=(main,...under)=>h('span',{class:'pl-two'},h('span',null,main),under.some(Boolean)?h('small',null,under):null);
 function Listed(r){
  const c=r.change,was=v.scope==='changed'&&c?c.was===null?'Newly listed':r.status===null?'Was '+c.was:c.was===r.status?'Was '+(c.wasDetail??'no injury given'):'Was '+c.was:null;
  if(r.status===null)return two('No longer listed',was,' · not proof he is healthy');
  return was?two(Designation(r.status),was):Designation(r.status);
 }
 const short=date=>date.replace(', '+season,'');
 function Returns(r){
  const {kind,date,passed}=r.returns;if(r.status===null)return dash('Not listed');if(kind==='none')return h('span',{class:'muted'},'No date given');
  if(passed)return two(h('b',null,short(date)),h('strong',{class:'pl-passed'},'Date passed'));
  if(kind==='seasonEnd')return two(h('b',null,'Season end'),'MFL estimate');
  return two(h('b',null,short(date)),[kind==='unconfirmed'?null:KIND.get(kind)+', ',away(dayOf(date),today)]);
 }
 /** His UPS team and where he is on it. A place he can't be started from is the only thing said about the lineup. */
 function Place(r){if(!r.p.franchiseId)return h('span',{class:'muted'},'Free agent');const l=lineupPlace(r.p),place=ROSTER_PLACE[r.p.rosterStatus]??'Place not recorded';
  return h('span',{class:'pl-ups'},TeamMark(r.p),h('span',null,place,l.value===false?h('small',null,'Can’t start'):null));}
 function Report(r){const g=gameStatus(report,r.id);return !g?dash('No current NFL report'):two(g.status??'No game status',g.practice??null);}
 const columns=()=>[
  {key:'compare',label:'Cmp',render:r=>PickBox(r.p,playerName(r.p),picks)},{key:'watch',label:h('span',{role:'img','aria-label':'Watchlist'},'☆'),phone:'lead',phoneLabel:'',render:r=>StarButton(r.p,watch)},
  {key:'name',label:'Player',id0:true,phone:'name',render:r=>PlayerButton({...r.p,injury:null,bye:null},open,{pos:true})},{key:'status',label:'Designation',phone:'under',render:Listed},{key:'detail',label:'Injury',phone:'under',render:r=>r.detail??dash('MFL gives no injury')},{key:'return',label:'Expected return',phone:'under',render:Returns},
  {key:'franchiseId',label:'UPS roster',phone:'under',render:Place},{key:'points',label:season+' pts',num:true,phone:'under',render:r=>r.p.points===null?dash('No score'):r.p.points.toFixed(1)},
  report&&list.rows.some(r=>gameStatus(report,r.id))?{key:'report',label:'NFL game status',phone:'under',render:Report}:null].filter(Boolean);
 function refresh(){
  report=dataOf(ask('injuries',{},later));
  const all=listed(),counts=designationCounts(all);if(v.status!=='all'&&!counts.some(c=>c[0]===v.status))v.status='all';
  const rows=sortInjuries(all.filter(r=>v.status==='all'||r.status===v.status),v.sort),shown=rows.slice(0,v.shown),yours=list.rows.filter(r=>inScope(r,'mine',context()));
  scopeMenu.set(nameOf(v.scope));positionMenu.set(v.pos==='all'?'All':v.pos);sortMenu.set(sorts.find(s=>s[0]===v.sort)[1]);
  const bar=toggles('Designation',[['all',['All ',h('small',{class:'pl-n'},String(all.length))]],...counts.map(([s,n])=>[s,[s,' ',h('small',{class:'pl-n'},String(n))]])],v.status,change(x=>{v.status=x;})).node;
  bar.classList.add('is-slide');bar.querySelectorAll('button').forEach(b=>{b.dataset.fk='designation-'+b.dataset.value;});const on=chips.contains(document.activeElement)?document.activeElement.dataset.fk:null;chips.replaceChildren(...(counts.length?[bar]:[]));if(on)chips.querySelector('[data-fk="'+on+'"]')?.focus();markSlides(chips);
  mine.replaceChildren(...(yours.length&&v.scope!=='mine'?[h('button',{type:'button',class:'pl-yours',on:{click:()=>{change(()=>{v.scope='mine';v.pos='all';v.status='all';})();count.focus();}}},h('strong',null,yours.length===1?'1 of your players is listed':yours.length+' of your players are listed'),h('span',null,designationCounts(yours).map(([s,n])=>n+' '+s).join(' · ')))]:[]));
  line.replaceChildren(h('strong',null,'MFL injury report'+(week?', Week '+week:'')+', '+read+'.'),' Return dates are MFL’s and aren’t confirmed.');
  count.textContent=!rows.length?'':'Showing 1–'+shown.length.toLocaleString('en-US')+' of '+rows.length.toLocaleString('en-US')+(v.scope==='changed'?' changed since '+snapshotDateLabel(list.earlier):' listed');
  result.replaceChildren(rows.length?DataTable({caption:'MFL injury list',tableClass:'injury-ledger',rows:shown,columns:columns(),mineKey:r=>r.p.franchiseId===viewingId}):Note(v.scope==='changed'?list.compared?'Nothing on the list has changed since '+snapshotDateLabel(list.earlier)+'.':'There is no earlier read of the list to compare with, so nothing can be called changed.':
   v.scope==='watch'&&!watch.ids().size?'No players saved yet. Use the star next to a player to keep him here.':'No listed players match. A player who isn’t listed isn’t proven healthy.'));
  more.replaceChildren(...(rows.length>shown.length?[Button({label:'Show '+Math.min(PAGE_SIZE,rows.length-shown.length)+' more',onClick:()=>{const from=v.shown;v.shown+=PAGE_SIZE;refresh();result.querySelectorAll('tbody tr')[from]?.querySelector('.fo-player')?.focus();}})]:[]));
 }
 refresh();onResearch(root,()=>{if(v.scope==='watch')later();markRows(result,picks,watch);tray.draw();});
 root.append(h('div',{class:'pl-injury-bar'},scopeMenu.node,positionMenu.node,sortMenu.node),mine,chips,line,result,h('div',{class:'pl-foot'},count),more,tray.node,
  h('details',{class:'pl-help'},h('summary',null,'How to read this list'),
   h('p',null,'A return date that has passed never means a player is healthy: his designation stays until the report changes. MFL can also keep a game designation after the game it was for, so check a Questionable or Doubtful player before kickoff.'),
   h('p',null,'Season end is MFL’s estimate for a player it lists as out for the season. '+(list.rows.some(r=>gameStatus(report,r.id))?'NFL game status is the NFL’s own report; a dash means it has none for him.':'The NFL’s own game status isn’t available right now, so it has no column.')),
   h('p',null,'Injured players stay in every list and ranking.'+(list.retired?' '+list.retired+' players MFL lists as retired aren’t shown.':''))));
 return root;
}
