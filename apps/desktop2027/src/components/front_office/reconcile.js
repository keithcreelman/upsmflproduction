// How a team's cap number is built, part by part and season by season, from what it is already committed to. It opens from the figures at the top of every Front Office page.
import {h} from '../../lib/dom.js';
import {nextRoomNote,roomBasis} from '../../data/cap_room.js';
import {atMost,moneyExact} from '../../format/index.js';
import {money} from './parts.js';
import {table} from './desk.js';
/** How this team's number is built, season by season. */
export function Reconcile(team){
 const taxi=team.rows.filter(r=>r.status==='taxi'),off=taxi.every(r=>r.contract)?taxi.reduce((a,r)=>a+r.contract.currentSalary,0):null;
 const {plan,season}=team,row=(item,pick,strong)=>({item,strong,...Object.fromEntries(plan.map((y,i)=>['y'+i,pick(y,i)]))});
 const rows=[row('Active salaries',y=>y.active),row('Injured reserve',y=>y.ir),row('Taxi squad',()=>0),row('Adjustments and penalties',(y,i)=>i===1?y.penalties:y.adjustments),row('Counted',(y,i)=>!i?y.used:y.used===null?null:i===1&&y.penalties!==null?y.used+y.penalties:y.used,true),row('Effective cap room',(y,i)=>y.assumed?y.assumed.room:y.room,true)];
 // While a charge may be missing, next season's room is the most it can be, never a settled number.
 const least=(r,i)=>i<2&&r.item==='Counted'&&(plan[i].atMost||i===1&&plan[i].penalties===null),amount=(r,i)=>i<2&&plan[i].atMost&&r.item==='Effective cap room'?atMost(r['y'+i]):least(r,i)?h('span',null,'At least ',money(r['y'+i])):money(r['y'+i]);
 const blank=(r,i)=>r.item==='Adjustments and penalties'&&i>0?i>1?'None yet':'Not known here':money(null);
 return h('section',{class:'fo-block',id:'fo-reconciliation',tabindex:'-1','aria-labelledby':'fo-reconcile-title'},h('h3',{id:'fo-reconcile-title'},'How the cap is counted'),
  table('Cap by part and season',[['Part','l'],...plan.map((y,i)=>h('span',null,String(y.year),h('small',{class:'gd-block'},roomBasis(i,y.limit,y.atMost))))],rows.map(r=>[r.strong?h('strong',null,r.item):r.item,...plan.map((y,i)=>r['y'+i]===null?h('span',{class:'muted'},blank(r,i)):r.strong?h('strong',null,amount(r,i)):amount(r,i))]),{stack:true}),
  h('p',{class:'muted cap'},'Adjustments are cut penalties, traded salary and fines. Injured reserve counts at half in '+season+' and in full after that. Taxi players don’t count until they are called up'+(taxi.length&&off!==null?': this team’s '+taxi.length+' would add '+moneyExact(off):'')+'. '+'The league’s limit is '+moneyExact(plan[0].limit)+' a season until it is changed; nothing has been announced for '+(season+2)+' or later, so those columns hold only if it stays. '+nextRoomNote(plan[1])));
}
