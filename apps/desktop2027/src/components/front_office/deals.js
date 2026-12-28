// Pieces the off-season views share: salary boxes, the list of checks, the cap table and the two buttons. The rules live in src/data; nothing here decides one.
import { leagueNow } from '../../live/league_clock.js';
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {DataTable} from '../table/table.js';
import {canStart,startAction,actionNote} from '../kit/act.js';
import {store} from '../../core/store.js';
import {evaluatePlan} from '../../data/plan.js';
import {planBook,fromOlder,moveKey} from '../../data/plans.js';
import {deskFor,midway,moveWords,say,usd,CAP} from './desk.js';
import {LIMITS} from '../../data/restructure.js';
import {kindOpen,notOpenYet} from '../../data/cap_season.js';
import {contractType,atMost,moneyExact} from '../../format/index.js';
import {chargesFor} from './league_facts.js';
import {roomBasis} from '../../data/cap_room.js';
import {money} from './parts.js';
import {openingNote} from '../../data/cap_team.js';
export const typeWords=status=>{const t=contractType(status);return [t.label,...t.modifiers.map(m=>m.toLowerCase())].join(' · ');};
const KINDS={cut:'the cut',ext:'the extension',tag:'the tag',mym:'the MYM',opt:'the rookie option',rs:'the restructure',up:'the move up from taxi'};
/**
 * Puts a move worked out here into the plan that is open, where the move it replaces was. A player has one of each kind, and only a restructure can go
 * with another move. put(move) -> what happened, in words: what it replaced, whether it counts, and any other move that stopped counting.
 */
export const plansFor=team=>({put:m=>{
 const book=planBook(store,team.franchiseId,team.season+1),d=deskFor(team),[move]=fromOlder([m]),see='See Cap Plan.';
 if(!move)return 'That move couldn’t be added to your plan.';
 const now=book.plan.moves;if(now.some(z=>moveKey(z)===moveKey(move))){const s=d?.statusOf(book.plan);return 'Already in your plan. '+see+(s?' Your plan now: '+midway(s.text)+'.':'');}
 const stays=z=>z.k==='trade'||z.id!==move.id||z.k!==move.k&&[z.k,move.k].includes('rs')&&[z.k,move.k].some(k=>k==='ext'||k==='mym'),gone=now.filter(z=>!stays(z)),i=now.findIndex(z=>!stays(z));
 const kept={...move,since:leagueNow()},next=i<0?now.concat(kept):now.flatMap((z,k)=>k===i?[kept]:stays(z)?[z]:[]),set=()=>book.setMoves(next);
 const also=d?d.alter(set):(set(),''),put=d?.x.items.find(z=>moveKey(z.m)===moveKey(move)),of=gone.length?' in place of: '+gone.map(z=>d?moveWords(d,z):KINDS[z.k]).join('; '):'';
 // what is already wrong with the plan is said too, unless this move is what broke it and that was just said
 const state=d?.statusOf(book.plan),still=!state||/breaks a rule/.test(also)||put&&!put.ok&&state.key==='out'?'':'Your plan now: '+midway(state.text)+'.';
 return [put&&!put.ok?'Added to your plan'+of+', but it isn’t counted. '+put.why:'Added to your plan'+of+'.',also,see,still,book.kept?'':'This browser won’t keep it after this visit.'].filter(Boolean).join(' ');
}});
/** A salary box. onInput gets whole dollars, or null while what is typed isn't a number. */
export const salaryBox=(id,label,value,onInput,describedBy)=>h('label',{class:'fo-field',for:id},label,h('input',{id,class:'field num',type:'number',inputmode:'numeric',min:LIMITS.step,step:LIMITS.step,value,'aria-describedby':describedBy||null,on:{input:e=>{const t=e.target.value.trim();onInput(/^\d+$/.test(t)?Number(t):null);}}}));
/** checks: [ok (true, false, or null for not known), words]. The result is in words, never color alone. */
export const Checks=(checks,id)=>h('ul',{class:'fo-checks',id,'aria-live':'polite'},checks.filter(Boolean).map(([ok,text])=>h('li',{class:ok===true?'ok':ok===false?'no':'open'},h('strong',null,ok===true?'OK':ok===false?'Fix this':'Not known'),' ',text)));
export function loadedCheck(plan){
 const {after,limit,unknown}=plan.loaded,over=after>limit&&plan.problems.some(p=>/loaded contracts/.test(p));
 return [over?false:unknown&&after+unknown>limit?null:true,'Loaded contracts after this: '+after+' of '+limit+(unknown?', and '+unknown+' that can’t be told':'')+'.'];
}
/** The cap by season before and after. The planned season's room is a projection; a later season's holds only if the limit stays, and is said to. Until every charge on it is known, that room is the most it could be. */
export function RoomTable(plan,caption='Cap before and after'){
 const over=plan.years.find(y=>y.year===plan.season&&y.roomAfter<0);   // no less than this much over: more charges can only add to it
 const most=v=>plan.upTo&&v!==null?atMost(v):money(v),later=salary=>h('span',{class:'muted'},salary===null?money(null):moneyExact(CAP-salary)),change=y=>y.roomAfter===null||y.roomBefore===null?null:y.roomAfter-y.roomBefore;
 const table=DataTable({caption,rows:plan.years,columns:[{key:'year',label:'Season',id0:true,render:y=>String(y.year)},
  {key:'a',label:'Salaries now',num:true,render:y=>money(y.salaryBefore)},{key:'b',label:'Salaries after',num:true,render:y=>money(y.salaryAfter)},...(plan.years.some(y=>y.penalty!==0)?[{key:'p',label:'Cut penalties',num:true,render:y=>money(y.penalty)}]:[]),
  {key:'c',label:'Room now',num:true,render:(y)=>y.year>plan.season?later(y.salaryBefore):most(y.roomBefore)},{key:'d',label:'Room after',num:true,render:y=>y.year>plan.season?later(y.salaryAfter):h('strong',null,most(y.roomAfter))},
  {key:'e',label:'Change',num:true,render:y=>y.year>plan.season?y.salaryBefore===null||y.salaryAfter===null?money(null):h('span',{class:'muted'},y.salaryBefore>y.salaryAfter?'+':'',money(y.salaryBefore-y.salaryAfter)):change(y)===null?money(null):h('span',null,change(y)>0?'+':'',money(change(y)))}]});
 const later1=plan.years.filter(y=>y.year>plan.season).map(y=>y.year),basis=h('p',{class:'muted cap'},plan.season+' room is '+roomBasis(1)+'.'+(later1.length?' '+later1.join(' and ')+' room holds '+roomBasis(2,CAP)+'.':''));
 return over?h('div',null,table,basis,h('p',{class:'fo-warn fo-over'},'This would put you '+moneyExact(-over.roomAfter)+' over the '+usd(CAP)+' limit in '+over.year+'. The limit applies from the Free Agent Auction to the end of the season.')):h('div',null,table,basis);
}
export function planOf(team,moves){
 const next=team.off.ahead>0,charges=next?chargesFor(team.franchiseId,team.off.season):null,plan=evaluatePlan(team,moves,{charges});
 return {...plan,upTo:next&&!(plan.chargesComplete&&!charges.waiting)};
}
/** open: whether this move's own window is open; an extension can be open before the off-season is. The review button (it starts the shared review) and a button that keeps the move in the Cap Plan. ready: every rule passes. */
export function Buttons(team,{label,id,args,estimate,move,ready,open=kindOpen(team.off,id),later=null}){
 const off=team.off;
 const note=open!==true?'You can plan now. '+(later??openingNote(off)):[actionNote(team.franchiseId),(args?.season??args?.forSeason)>team.season?notOpenYet(off.season):null].filter(Boolean).join(' ');
 return [h('div',{class:'fo-tools-end'},id?Button({label,variant:'pri',disabled:!ready||open!==true||!canStart(team.franchiseId),describedBy:'fo-deal-note',onClick:e=>startAction({id,args,estimate,opener:e.currentTarget})}):null,
  Button({label:'Add to Cap Plan',disabled:!ready,onClick:()=>say(plansFor(team).put(move))})),h('p',{class:'muted cap',id:'fo-deal-note'},note)];
}
const typedWork=new Map();
/**
 * What an owner typed and hasn't sent, kept for this visit, so a page that draws itself again (new league data, or Refresh) doesn't lose it. what: a name for it, with the team and player.
 * base: what it was worked from. When that has changed, the old typing is dropped, never carried onto a different contract. -> { get, set }, null for nothing kept.
 */
export const kept=(what,base)=>{const sign=JSON.stringify(base);return{get:()=>{const x=typedWork.get(what);return x?.sign===sign?x.value:null;},set:value=>{if(value===null)typedWork.delete(what);else typedWork.set(what,{sign,value});}};};
