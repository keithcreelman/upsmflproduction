// Adjustments & Penalties: what is on this season's cap besides salaries. The total must equal MFL's; if the entries aren't loaded, only the total shows.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {StatePanel} from '../state/state.js';
import {dayLabel} from '../../data/cap_team.js';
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
  h('div',null,block('Charged to '+(season+1),StatePanel({kind:'unavailable',title:'Not available here yet',body:'A cut made since the '+season+' auction is charged to '+(season+1)+'. It isn’t in the '+(season+1)+' room above.'})),
   block('Rulings and owed picks',StatePanel({kind:'unavailable',title:'Not available here yet',body:'This doesn’t mean there are none.'}))))];
}
