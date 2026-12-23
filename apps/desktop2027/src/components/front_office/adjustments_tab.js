// Adjustments & Penalties: what is on this season's cap besides salaries. The total must equal MFL's; if the entries aren't loaded, only the total shows.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {StatePanel} from '../state/state.js';
import {dayLabel,easternDay} from '../../data/cap_team.js';
import {cutsAhead} from '../../data/cap_season.js';
import {liveRead} from '../kit/act.js';
import {plural} from '../../format/index.js';
import {money,signed,block,facts} from './parts.js';
const WORDS={'Cut Penalty':'Cut penalty','Traded Salary':'Traded salary','FA Auction Fine':'Auction fine',Rounding:'Rounding',Other:'Other'};
const NTH=['','First','Second','Third','Fourth','Fifth'];
export function adjustmentWords(item){
 if(item.category==='Cut Penalty')return [item.playerName??'Player not identified',item.cutDate?'cut '+dayLabel(item.cutDate):null].filter(Boolean).join(' · ');
 if(item.category==='Traded Salary')return item.detail?.kind==='three_team'?'Settled in a three-team trade':'Settled in a trade';
 if(item.category==='FA Auction Fine')return item.detail?(NTH[item.detail.nth]??item.detail.nth+'th')+' missed nomination · '+dayLabel(item.detail.date):'Missed nomination';
 return item.category==='Rounding'?'Cut penalties rounded to the nearest thousand':'No category recorded';
}
export function AdjustmentsTab(snapshot,team){
 const {cap,season}=team,listed=snapshot.adjustments?.teams?.find(t=>t.franchiseId===team.franchiseId)??null,agrees=listed&&listed.total===cap.adjustments;
 const charged=team.cap.adjustments===null?null:cap.adjustments>0?'These take away room.':cap.adjustments<0?'These add room.':'Nothing added or taken away.';
 return [h('div',{class:'fo-two'},
  block('On your '+season+' cap',
   agrees?DataTable({caption:season+' cap adjustments',tableClass:'dt-text fo-wide',rows:listed.items,foot:{posted:'Total',amount:signed(listed.total)},columns:[
     {key:'posted',label:'Posted',render:r=>r.posted?dayLabel(r.posted):h('span',{class:'muted'},'Not recorded')},{key:'category',label:'Type',render:r=>WORDS[r.category]},{key:'what',label:'Detail',render:adjustmentWords},{key:'amount',label:'Amount',num:true,render:r=>signed(r.amount)}]})
    :[facts([['Total',signed(cap.adjustments),charged]]),StatePanel({kind:'unavailable',title:listed?'The entries don’t add up to MFL’s total':'The separate entries aren’t available here yet',body:listed?'They are hidden until they match.':'The total is MFL’s salary total for your team, less your salaries. MFL lists each entry.'})],
   agrees?h('p',{class:'muted cap'},'The total matches MFL. '+(charged??'')):null),
  h('div',null,Ahead(snapshot,team),
   block('Rulings and owed picks',StatePanel({kind:'unavailable',title:'Not available here yet',body:'This doesn’t mean there are none.'}))))];
}
/** What next season's cap already carries: the league's own list when it can be read, otherwise the cuts that lead to it. An amount nobody has is never $0. */
function Ahead(snapshot,team){
 const next=team.season+1,cuts=cutsAhead(snapshot,team.franchiseId,easternDay),box=h('div');
 const names=[...new Set((cuts??[]).map(c=>c.name).filter(Boolean))].sort();
 box.append(cuts===null?StatePanel({kind:'unavailable',title:'Not available here yet',body:'A cut made since the '+team.season+' auction is charged to '+next+'.'})
  :h('div',null,h('p',null,h('strong',null,'Total not known. '),cuts.length?'You have made '+plural(cuts.length,'cut')+' since the '+team.season+' auction began. Their penalties are charged to '+next+'; small one-year contracts cost nothing. The amounts aren’t available here yet, so they aren’t in your '+next+' room.':'You have made no cuts since the '+team.season+' auction began. Traded salary and fines for '+next+' aren’t available here yet.'),
   names.length?h('details',{class:'fo-cuts'},h('summary',null,'Players you cut'),h('p',{class:'muted'},names.join(', '))):null));
 liveRead('nextSeason').then(r=>{
  const mine=r?.data?.season===next&&r.data.teams.find(t=>t.id===team.franchiseId);if(!mine||!box.isConnected)return;
  const known=Number.isFinite(mine.total),open=mine.waiting||!mine.complete;
  box.replaceChildren(...[mine.rows?.length?DataTable({caption:next+' cap charges so far',tableClass:'dt-text fo-wide',rows:mine.rows.map(x=>({...x,category:x.kind})),foot:known?{category:'Total so far',amount:signed(mine.total)}:undefined,columns:[{key:'category',label:'Type',render:x=>WORDS[x.kind]??'Other'},{key:'what',label:'Detail',render:x=>[x.playerName,x.cutDate?'cut '+dayLabel(x.cutDate):null].filter(Boolean).join(' · ')||h('span',{class:'muted'},'Not recorded')},{key:'amount',label:'Amount',num:true,render:x=>signed(x.amount)}]})
    :h('p',null,known&&!open?'Nothing is charged to '+next+' yet.':'Total not known.'),open||!known?h('p',{class:'muted cap'},'More may be added: not every charge has been worked out.'):null].filter(Boolean));
 });
 return block('Charged to '+next,box);
}
