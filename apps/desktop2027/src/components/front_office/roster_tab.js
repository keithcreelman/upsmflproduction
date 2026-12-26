// Roster & Contracts: the table everything starts from (contracts_table.js) and how the cap is counted.
import {weeksText} from '../standings/as_of.js';
import {h} from '../../lib/dom.js';
import {nextRoomNote} from '../../data/cap_room.js';
import {atMost,moneyExact} from '../../format/index.js';
import {money} from './parts.js';
import {ContractsTable} from './contracts_table.js';
import {Byes} from './byes.js';
import {planHref,Go,table} from './desk.js';
export function RosterTab(d){
 const {team}=d;
 return [ContractsTable(d,'roster'),h('p',{class:'fo-row'},Go('Every contract in the league',planHref('contracts'))),Byes(d),Reconcile(team),
  h('p',{class:'muted cap'},'Totals by position leave out taxi and count injured reserve at half in '+team.season+'. Points, per game and position ranks are the regular season, '+weeksText(1,team.regularThrough)+'. '+(team.rows.some(r=>r.player?.fullSeason)?'Points count every week MFL scored a player, whoever had him. Ranks compare every player at his position.':'Points count only weeks a player was on a UPS active roster, so a total can be lower than his full season. Ranks compare those points.'))];
}
/** How this team's number is built, season by season. */
function Reconcile(team){
 const taxi=team.rows.filter(r=>r.status==='taxi'),off=taxi.every(r=>r.contract)?taxi.reduce((a,r)=>a+r.contract.currentSalary,0):null;
 const {plan,season}=team,row=(item,pick,strong)=>({item,strong,...Object.fromEntries(plan.map((y,i)=>['y'+i,pick(y,i)]))});
 const rows=[row('Active salaries',y=>y.active),row('Injured reserve',y=>y.ir),row('Taxi squad',()=>0),row('Adjustments and penalties',(y,i)=>i===1?y.penalties:y.adjustments),row('Counted',(y,i)=>i?null:y.used,true),row('Effective cap room',(y,i)=>y.room,true)];
 // While a charge may be missing, next season's room is the most it can be, never a settled number.
 const amount=(r,i)=>plan[i].atMost&&r.item==='Effective cap room'?atMost(r['y'+i]):money(r['y'+i]);
 const blank=(r,i)=>i>0&&(r.item==='Counted'||r.item==='Adjustments and penalties')?'Not known yet':i>1&&r.item==='Effective cap room'?'Not known yet':money(null);
 return h('section',{class:'fo-block',id:'fo-reconciliation',tabindex:'-1','aria-labelledby':'fo-reconcile-title'},h('h3',{id:'fo-reconcile-title'},'How the cap is counted'),
  table('Cap by part and season',[['Part','l'],...plan.map((y,i)=>String(y.year)+(y.projected&&i===1?' so far':''))],rows.map(r=>[r.strong?h('strong',null,r.item):r.item,...plan.map((y,i)=>r['y'+i]===null?h('span',{class:'muted'},blank(r,i)):r.strong?h('strong',null,amount(r,i)):amount(r,i))]),{stack:true}),
  h('p',{class:'muted cap'},'Adjustments are cut penalties, traded salary and fines. Injured reserve counts at half in '+season+' and in full after that. Taxi players don’t count until they are called up'+(taxi.length&&off!==null?': your '+taxi.length+' would add '+moneyExact(off):'')+'. '+(season+1)+' uses this season’s limit. '+nextRoomNote(plan[1])));
}
