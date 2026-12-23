// Tags: what each position costs, who can be tagged on each side, one pick for each, and what the picks do to the cap.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {DataTable} from '../table/table.js';
import {calendarDay,dayLabel} from '../../data/cap_team.js';
import {tagBoard,tagPriceList,tagBasis} from '../../data/tag_plan.js';
import {TAG_BANDS} from '../../data/tag_prices.js';
import {notOpenYet} from '../../data/cap_season.js';
import {moneyExact} from '../../format/index.js';
import {money,Name,block} from './parts.js';
import {canStart,startAction,actionNote} from '../kit/act.js';
import {RoomTable,planOf,plansFor} from './deals.js';
const SIDES=[['offense','Offense','QB, RB, WR and TE'],['defense','Defense, kickers and punters','DL, LB, DB, PK and PN']],picked=new Map();   // this visit's picks, by franchise
// The rank every page shows. Prices put tied players in name order, so one tied across a price line can be priced a line lower: that is said.
const unranked=r=>['PK','PN'].includes(r.pos);
export const tiedBelow=({tag,rank})=>rank&&tag.rank>rank.rank&&tag.band!=null&&TAG_BANDS[tag.group][tag.band].from>rank.rank?'He is tied on points. The estimate counts him as '+tag.group+' '+tag.rank+'.':null;
const priceOf=t=>t.price===null?h('span',{class:'muted'},'No estimate'):h('strong',null,t.atLeast?'At least ':'',money(t.price));
export function TagsView(snapshot,team){
 const {season,ahead,open}=team.off,cycle=team.season+1,board=tagBoard(snapshot,cycle),by=calendarDay(snapshot,cycle,'tagDeadline');
 // Once MFL opens the season, last season's ending contracts are over and MFL lists no terms for them.
 if(!ahead)return [block('Tags for '+season,h('p',{class:'muted'},'MFL no longer lists the contracts that ended, so tag prices can’t be shown here yet.'))];
 const list=team.rows.filter(r=>r.actions.some(a=>a.key==='tag')),unsided=list.filter(r=>!r.tag.side),out=h('div'),picks=picked.get(team.franchiseId)??{};picked.set(team.franchiseId,picks);
 for(const [side] of SIDES)if(!list.some(r=>r.id===picks[side]))delete picks[side];
 const table=([side,title,who])=>{
  const rows=list.filter(r=>r.tag.side===side).sort((a,b)=>(b.tag.price??-1)-(a.tag.price??-1)||a.name.localeCompare(b.name));
  return block(title,h('p',{class:'muted cap'},who+'. You get one.'),rows.length?DataTable({caption:title+' players you can tag',tableClass:'dt-text fo-wide',rows,columns:[
   {key:'name',label:'Player',id0:true,render:r=>Name(r,{pos:true})},{key:'rank',label:'Points rank',num:true,sortable:true,sortValue:r=>unranked(r)?null:r.rank?.rank??null,render:r=>unranked(r)?h('span',{class:'muted'},'Not used'):r.rank?r.pos+' '+r.rank.rank:h('span',{class:'muted'},'None')},
   {key:'price',label:'Estimate',num:true,sortable:true,sortValue:r=>r.tag.price,render:r=>priceOf(r.tag)},
   {key:'why',label:'Why',render:r=>h('span',{class:'fo-why'},[r.tag.why,tiedBelow(r),...(r.tag.notes??[]),r.kind==='Extension'&&r.joined?.kind==='trade'?'If his last team extended him, he can’t be tagged.':null].filter(Boolean).join(' '))},
   {key:'pick',label:'Your pick',render:r=>{const on=picks[side]===r.id,b=Button({label:on?'Picked':'Pick',variant:'sm',onClick:()=>{if(on)delete picks[side];else picks[side]=r.id;draw();out.querySelector('[data-pick="'+r.id+'"]')?.focus();}});b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',(on?'Picked: ':'Pick ')+r.name);b.dataset.pick=r.id;return b;}}]})
   :h('p',{class:'muted'},'None of your expiring contracts are on this side.'));
 };
 function draw(){
  const rows=SIDES.map(([side])=>list.find(r=>r.id===picks[side])).filter(Boolean),moves=rows.map(r=>({id:r.id,kind:'tag'})),said=h('span',{class:'muted',role:'status'});
  out.replaceChildren(h('div',{class:'fo-two'},h('div',null,SIDES.map(table),unsided.length?h('p',{class:'muted'},'MFL lists no position for '+unsided.map(r=>r.name).join(', ')+', so no tag price.'):null),h('div',null,
   block('Your picks',rows.length?h('ul',{class:'fo-list'},rows.map(r=>h('li',null,h('span',{class:'fo-chip act'},r.tag.side==='offense'?'Offense':'Defense'),h('div',{class:'fo-entry'},h('span',null,h('strong',null,r.name),' ',priceOf(r.tag)),
     Button({label:'Review tag',variant:'sm',disabled:open!==true||r.tag.price===null||!canStart(team.franchiseId),describedBy:'fo-tag-note',onClick:e=>startAction({id:'tag',args:{playerId:r.id,season},estimate:tagLines(r,season),opener:e.currentTarget})}))))):h('p',{class:'muted'},'Pick up to one player from each side. Tags are optional.'),
    h('p',{class:'muted cap',id:'fo-tag-note'},open===true?[actionNote(team.franchiseId),notOpenYet(season)].filter(Boolean).join(' '):'You can plan now. Reviews open with the off-season.'),
    rows.length?[RoomTable(planOf(team,moves)),h('div',{class:'fo-tools-end'},Button({label:'Add to Cap Plan',onClick:()=>{const kept=moves.map(m=>plansFor(team).put(m)).every(Boolean);said.textContent=kept?'Added to your plan. See Cap Plan, What if.':'Added for this visit only: this browser won’t save it.';}}),said)]:null),
   block('Price by position',DataTable({caption:cycle+' tag prices by points rank',rows:tagPriceList(board).flatMap(g=>g.rows.map((r,i)=>({...r,group:i?'':g.group==='PK'?'PK/PN':g.group}))),columns:[{key:'group',label:'Position',id0:true,render:r=>r.group||h('span',{class:'sr-only'},'Same position')},{key:'words',label:'Points rank'},{key:'price',label:'Price',num:true,render:r=>r.price===null?'His average plus '+moneyExact(1000):money(r.price)}]}),
    h('p',{class:'muted cap'},'A tag costs this price or 110% of his average at the '+(cycle-1)+' contract deadline, whichever is higher.')))));
 }
 draw();
 return [h('p',null,'Tags for '+cycle+' are due '+(by?'by '+dayLabel(by.start):'on a day that isn’t set')+'. ',h('span',{class:'muted'},tagBasis(board))),out];
}
export const tagLines=(r,season)=>({title:'Tag '+r.name,confirm:'Tag him',source:'This price is an estimate.',lines:[season+': '+(r.tag.atLeast?'at least ':'')+(r.tag.price===null?'price not known':moneyExact(r.tag.price)),r.tag.why,...(r.tag.notes??[]),'Uses your '+r.tag.side+' tag for '+season+'.','He can’t be extended after this. He goes to the next auction.']});
