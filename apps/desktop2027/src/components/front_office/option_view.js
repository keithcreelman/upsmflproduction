// Rookie options: a first-round pick from 2025 or later can have a fourth year, at his third-year salary plus $5,000. What it costs, when it is decided, and
// what the other choices are. The review ends with sending switched off, like every other one: nothing here can use an option.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {kindOpen} from '../../data/cap_season.js';
import {extensionPrice,openingNote,RULES} from '../../data/cap_team.js';
import {positionText} from '../../data/player_index.js';
import {moneyExact} from '../../format/index.js';
import {canStart,startAction,actionNote} from '../kit/act.js';
import {money,Name,field,block,facts} from './parts.js';
import {table,words,changeWords,lo,hi,known} from './desk.js';
import {ActionTag} from './action_tag.js';

const UNSETTLED='The league hasn’t settled what is guaranteed once an option is used.';
const terms=r=>r.actions.find(a=>a.key==='option')?.option,RAISE=moneyExact(RULES.optionRaise);
/** What the review says. */
export function optionLines(r){
 const o=terms(r);
 return {title:'Rookie option: '+r.name,confirm:'Use the option',lines:[o.year+': '+moneyExact(o.salary)+', his '+o.last+' salary of '+moneyExact(o.third)+' plus '+RAISE+'.','Decided '+o.when+'.','He can be extended after the '+o.year+' season, not in the same summer as the option.',UNSETTLED]};
}
const pickWords=r=>r.pick.year+', '+r.pick.round+'.'+String(r.pick.slot).padStart(2,'0');
export function OptionView(d,{selected,onSelect}){
 const {team}=d,list=team.rows.filter(r=>r.actions.some(a=>a.key==='option')).sort((a,b)=>a.end-b.end||a.name.localeCompare(b.name));
 const rule=h('p',null,'Every first-round pick from 2025 on comes with one optional extra year. It costs his third-year salary plus '+RAISE+', and it goes with him in a trade.');
 if(!list.length)return [block('Rookie options',rule,h('p',{class:'muted'},'You have no first-round pick from 2025 or later on a rookie contract.'))];
 let row=list.find(r=>r.id===selected)??list[0];const out=h('div');
 const draw=()=>{
  const o=terms(row),open=o.state==='now'||(o.state==='later'&&team.off.season===o.last&&kindOpen(team.off,'option')===true),move={id:row.id,k:'opt'},held=d.holds(move),result=d.withMoves([move]),none=d.none,shut=o.state==='closed';
  const one=extensionPrice(row,1,team.season),two=extensionPrice(row,2,team.season),priced=row.contract.remainingYears<=2;
  const years=(p,n)=>p.ok?Array.from({length:n},(_,i)=>(p.from+i)+': '+moneyExact(p.next)).join(', '):p.reason;
  const later=o.state==='later'&&!open?team.off.season===o.last?openingNote(team.off):'It is decided in '+o.last+', so there is nothing to review yet. You can plan it now.':actionNote(team.franchiseId);
  out.replaceChildren(
   facts([...row.years.map((v,i)=>[String(team.season+i),money(v)]),[o.year+' with the option',h('strong',null,money(o.salary)),moneyExact(o.third)+' plus '+RAISE],['Decide',shut?'Deadline passed':o.when[0].toUpperCase()+o.when.slice(1),shut?null:'The rules name no opening day.'],['Guaranteed after that','Not settled',UNSETTLED]]),
   block('Your choices',table('Your choices with '+row.name,[['Choice','l'],['What it costs','l'],['What comes next','l']],[
    {class:held?'is-on':null,cells:['Use the option',o.year+': '+moneyExact(o.salary),'He can be extended after '+o.year+'.']},
    ...(priced?[['Extend one year instead',years(one,1),'The option is gone.'],['Extend two years instead',years(two,2),'The option is gone.']]:[['Extend instead','Priced once he is in his last year or the season before it','The option is gone.']]),
    ['Do neither','Nothing','After '+o.last+' you can still extend him by the '+o.year+' rookie deadline. If not, he goes to the Expired Rookie Auction. Whether he could be tagged instead isn’t settled.']],{stack:true})),
   block('Your cap room',table('Your cap room with the option',[['Room','l'],...d.Y.map(String)],[['Now',...none.room.map(v=>words(v))],['With the option',...result.room.map(v=>words(v))],['Change',...result.room.map((v,i)=>difference(none.room[i],v))]],{stack:true})),
   h('div',{class:'fo-tools-end'},Button({label:'Review option',variant:'pri',disabled:shut||!open||!canStart(team.franchiseId),describedBy:'fo-option-note',onClick:e=>startAction({id:'rookie_option',args:{playerId:row.id,season:o.last},estimate:optionLines(row),opener:e.currentTarget})}),
    Button({label:held?'Take out of Cap Plan':'Add to Cap Plan',disabled:shut&&!held,onClick:()=>{d.toggle(move);draw();}})),
   h('p',{class:'muted cap',id:'fo-option-note'},shut?'The '+o.last+' contract deadline has passed.':[later,'Nothing is sent from here: option requests are switched off.'].filter(Boolean).join(' ')));
 };
 draw();
 return [block('Rookie options',rule,table('Your first-round picks with an option',[['Player','l'],['Drafted','l'],['Decide','l'],['Option year','l']],list.map(r=>{const o=terms(r);return [Name(r,{pos:true}),pickWords(r),o.state==='closed'?'Deadline passed':[ActionTag('option',o.state==='now'?'open':'can'),h('small',{class:'gd-block'},o.when[0].toUpperCase()+o.when.slice(1))],[moneyExact(o.salary),' ',h('small',null,'in '+o.year)]];}),{stack:true})),
  block('One player',h('div',{class:'fo-controls'},field('Player','fo-option-player',list.map(r=>[r.id,r.name+' · '+positionText(r)]),row.id,v=>{row=list.find(r=>r.id===v);onSelect(v);draw();})),out)];
}
/** The change in room, only when both sides are known. */
const difference=(a,b)=>known(a)&&known(b)?changeWords(b-a):lo(a)!=null&&lo(b)!=null?changeWords(lo(b)-lo(a)):hi(a)!=null&&hi(b)!=null?changeWords(hi(b)-hi(a)):'Not known';
