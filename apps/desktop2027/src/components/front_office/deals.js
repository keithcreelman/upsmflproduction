// Pieces the off-season views share: salary boxes, the list of checks, the cap table and the two buttons. The rules live in src/data; nothing here decides one.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {DataTable} from '../table/table.js';
import {canStart,startAction,actionNote} from '../kit/act.js';
import {store} from '../../core/store.js';
import {evaluatePlan} from '../../data/plan.js';
import {planBook,fromOlder} from '../../data/plans.js';
import {LIMITS} from '../../data/restructure.js';
import {notOpenYet} from '../../data/cap_season.js';
import {contractType,atMost} from '../../format/index.js';
import {chargesFor} from './league_facts.js';
import {money} from './parts.js';
import {openingWords} from '../../data/cap_team.js';
export const typeWords=status=>{const t=contractType(status);return [t.label,...t.modifiers.map(m=>m.toLowerCase())].join(' · ');};
/** Puts a move worked out here into the plan that is open. A player has one of each kind, and only a restructure can go with another move. */
export const plansFor=team=>({put:m=>{const book=planBook(store,team.franchiseId,team.season+1),[move]=fromOlder([m]);if(!move)return false;
 book.setMoves(book.plan.moves.filter(z=>z.k==='trade'||z.id!==move.id||z.k!==move.k&&[z.k,move.k].includes('rs')&&[z.k,move.k].some(k=>k==='ext'||k==='mym')).concat(move));return book.kept;}});
/** A salary box. onInput gets whole dollars, or null while what is typed isn't a number. */
export const salaryBox=(id,label,value,onInput,describedBy)=>h('label',{class:'fo-field',for:id},label,h('input',{id,class:'field num',type:'number',inputmode:'numeric',min:LIMITS.step,step:LIMITS.step,value,'aria-describedby':describedBy||null,on:{input:e=>{const t=e.target.value.trim();onInput(/^\d+$/.test(t)?Number(t):null);}}}));
/** checks: [ok (true, false, or null for not known), words]. The result is in words, never color alone. */
export const Checks=(checks,id)=>h('ul',{class:'fo-checks',id,'aria-live':'polite'},checks.filter(Boolean).map(([ok,text])=>h('li',{class:ok===true?'ok':ok===false?'no':'open'},h('strong',null,ok===true?'OK':ok===false?'Fix this':'Not known'),' ',text)));
export function loadedCheck(plan){
 const {after,limit,unknown}=plan.loaded,over=after>limit&&plan.problems.some(p=>/loaded contracts/.test(p));
 return [over?false:unknown&&after+unknown>limit?null:true,'Loaded contracts after this: '+after+' of '+limit+(unknown?', and '+unknown+' that can’t be told':'')+'.'];
}
/** The cap by season before and after. Only the planned season has a room; later limits aren't set. Until every charge on it is known, that room is the most it could be. */
export function RoomTable(plan,caption='Your cap before and after'){
 const most=v=>plan.upTo&&v!==null?atMost(v):money(v),later=()=>h('span',{class:'muted'},'Limit not set'),change=y=>y.roomAfter===null||y.roomBefore===null?null:y.roomAfter-y.roomBefore;
 return DataTable({caption,rows:plan.years,columns:[{key:'year',label:'Season',id0:true,render:y=>String(y.year)},
  {key:'a',label:'Salaries now',num:true,render:y=>money(y.salaryBefore)},{key:'b',label:'Salaries after',num:true,render:y=>money(y.salaryAfter)},{key:'p',label:'Cut penalties',num:true,render:y=>money(y.penalty)},
  {key:'c',label:'Room now',num:true,render:(y)=>y.year>plan.season?later():most(y.roomBefore)},{key:'d',label:'Room after',num:true,render:y=>y.year>plan.season?later():h('strong',null,most(y.roomAfter))},
  {key:'e',label:'Change',num:true,render:y=>y.year>plan.season?h('span',{class:'muted'},'–'):change(y)===null?money(null):h('span',null,change(y)>0?'+':'',money(change(y)))}]});
}
export function planOf(team,moves){
 const next=team.off.ahead>0,charges=next?chargesFor(team.franchiseId,team.off.season):null,plan=evaluatePlan(team,moves,{charges});
 return {...plan,upTo:next&&!(plan.chargesComplete&&!charges.waiting)};
}
/** open: whether this move's own window is open; an extension can be open before the off-season is. The review button (it starts the shared review) and a button that keeps the move in the Cap Plan. ready: every rule passes. */
export function Buttons(team,{label,id,args,estimate,move,ready,open=team.off.open,later=null}){
 const said=h('span',{class:'muted',role:'status'}),off=team.off;
 const note=open!==true?'You can plan now. '+(later??(open===null?'The day reviews open isn’t set.':'Reviews open '+openingWords(off)+'.')):[actionNote(team.franchiseId),(args?.season??args?.forSeason)>team.season?notOpenYet(off.season):null].filter(Boolean).join(' ');
 return [h('div',{class:'fo-tools-end'},id?Button({label,variant:'pri',disabled:!ready||open!==true||!canStart(team.franchiseId),describedBy:'fo-deal-note',onClick:e=>startAction({id,args,estimate,opener:e.currentTarget})}):null,
  Button({label:'Add to Cap Plan',disabled:!ready,onClick:()=>{const kept=plansFor(team).put(move);said.textContent=kept?'Added to your plan. See Cap Plan.':'Added for this visit only: this browser won’t save it.';}}),said),h('p',{class:'muted cap',id:'fo-deal-note'},note)];
}
