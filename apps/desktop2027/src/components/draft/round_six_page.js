// History › Round 6 order: the random draw before the draft. The draw itself is the league's event. This page says where it stands and shows every past order.
import {h} from '../../lib/dom.js';
import {PositionChip} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {Note} from '../../screens/shared.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
import {ROOKIE_SCHEDULE,rookieSalary} from '../../format/index.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {ROUND_SIX_POSITIONS,slotLabel,draftPosition} from './draft_model.js';
import {pastPicks,sixOrders,sixPlaces,matchesTeamNumbers} from './history_model.js';
import {drawSix} from './mock_model.js';
import {team,fname,fact,select,heading,sourced,readOn,quiet,button,StackTable,madeByCell,playerName} from './bits.js';
import {playerIndex} from '../../data/player_index.js';
const LAST=ROOKIE_SCHEDULE.rounds,PER=ROOKIE_SCHEDULE.picksPerRound;
export function RoundSix(snapshot,id){
 const year=snapshot.season+1,index=playerIndex(snapshot),picks=pastPicks(snapshot.draft.history,DRAFT_BOOK),orders=sixOrders(picks),mine=sixPlaces(picks,id);let at=orders[0]?.year;
 const out=h('div',{class:'fo-results'});
 function past(){const o=orders.find(o=>o.year===at),inOrder=matchesTeamNumbers(o);
  out.replaceChildren(StackTable({caption:'Round 6 order in '+at,rows:o.slots.map((p,i)=>({slot:i+1,p})),mineKey:r=>r.p?.owner===id,columns:[{key:'slot',label:'Pick',id0:true,render:r=>slotLabel({round:LAST,slot:r.slot})},{key:'team',label:'Team',render:r=>r.p?madeByCell(r.p):quiet('Not recorded')},
   {key:'player',label:'Player',render:r=>r.p?h('span',{class:'dr-player'},draftPosition(r.p.position)?PositionChip(draftPosition(r.p.position)):null,playerName(r.p.playerId,r.p.name,snapshot,index)):null}]}),
   ...(inOrder?[Note('The '+at+' order is the same as the teams’ MFL team numbers, 1 to 12. It is shown as it was used.')]:[]));}
 const stage=h('div',{class:'dr-draw'});let order=null,open=0;
 const show=()=>{
  if(!order){stage.replaceChildren(h('p',null,'See how the reveal works. It uses its own pretend draw and changes nothing.'),button('Try a practice draw',()=>{order=drawSix(SIM_FRANCHISES.map(f=>f.id),crypto.getRandomValues(new Uint32Array(1))[0]>>>1);open=0;show();stage.querySelector('button')?.focus();},{fk:'draw'}));return;}
  stage.replaceChildren(h('div',{class:'dr-practice',role:'note'},h('b',null,'Practice'),h('span',null,'A pretend draw. It isn’t the '+year+' order.')),h('ol',{class:'dr-reveal',reversed:true},Array.from({length:PER},(_,i)=>PER-i).map(n=>{const on=PER-n<open;return h('li',{class:on?'is-open':null},h('span',{class:'dr-slot-n'},slotLabel({round:LAST,slot:n})),on?h('b',null,fname(order[n-1])):quiet('Not shown yet'));})),
   h('div',{class:'dr-acts'},open<PER?button('Show '+slotLabel({round:LAST,slot:PER-open}),()=>{open++;show();stage.querySelector('button')?.focus();releaseAnnouncement('draw');announce('draw',slotLabel({round:LAST,slot:PER-open+1})+': '+fname(order[PER-open]));},{pri:true}):null,open<PER?button('Show the rest',()=>{open=PER;show();stage.querySelector('button')?.focus();}):null,button('Clear',()=>{order=null;show();stage.querySelector('button')?.focus();})));
 };
 show();if(orders.length)past();
 return [heading('Round 6 Order Reveal'),h('dl',{class:'dr-facts'},fact(year+' order','Not drawn yet','No date is set. It is its own event before the draft.'),fact('Your pick','One, your own','Every team has one. It can’t be traded.'),fact('Cost',h('span',null,Money({value:rookieSalary({round:LAST,pick:1})}),' a season'),ROOKIE_SCHEDULE.years+' years. Can go on the taxi squad.'),fact('Who you can pick',ROUND_SIX_POSITIONS.join(', '),'A QB, RB, WR or TE picked in Round 6 costs you the pick.')),
  h('div',{class:'dr-two'},h('div',null,orders.length?h('section',null,sourced('Past Round 6 orders','MFL draft results, '+readOn(snapshot.draft.snapshotDate)),h('div',{class:'fo-controls'},select('six-year','Draft',orders.map(o=>[String(o.year),String(o.year)]),String(at),v=>{at=Number(v);past();})),out):null),
   h('aside',{class:'dr-aside'},h('h2',null,'How the draw works'),h('ul',{class:'dr-bullets'},['Every team has the same chance at every spot.','It has its own event before the draft. The order is revealed from 6.12 to 6.01.','The result is recorded, and it isn’t drawn again.','It has nothing to do with the order of Rounds 1 to 5.'].map(t=>h('li',null,t))),
    mine.length?[h('h3',null,'Where '+fname(id)+' has picked'),h('ul',{class:'dr-got'},mine.map(([y,s])=>h('li',null,h('span',null,String(y)),h('b',null,slotLabel({round:LAST,slot:s}))))) ]:null,h('h3',null,'Practice draw'),stage))];
}
