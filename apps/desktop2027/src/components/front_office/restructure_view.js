// Restructure: move salary between a player's remaining years. The total and his average annual value (AAV) never change.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {dayLabel} from '../../data/cap_team.js';
import {positionText} from '../../data/player_index.js';
import {restructure,firstYearLeast,LIMITS} from '../../data/restructure.js';
import {moneyExact} from '../../format/index.js';
import {money,field,block,facts} from './parts.js';
import {askLeague} from '../kit/act.js';
import {leagueAnswer} from '../../data/league_answers.js';
import {salaryBox,Checks,loadedCheck,RoomTable,Buttons,planOf,typeWords,kept} from './deals.js';
export function RestructureView(team,{selected,onSelect}){
 const {season}=team.off,list=team.rows.filter(r=>r.actions.some(a=>a.key==='restructure')).sort((a,b)=>b.nextYears[0]-a.nextYears[0]);
 if(!list.length)return [block('Restructure',h('p',{class:'muted'},'Nobody on this roster can be restructured for '+season+'. A player needs at least two years left then, and rookie and taxi contracts don’t count.'))];
 let row=list.find(r=>r.id===selected)??list[0],to=row.nextYears.slice();
 const boxes=h('div',{class:'fo-controls fo-years'}),out=h('div',{class:'fo-whatif',role:'region','aria-label':'What changes'});
 const setLast=()=>{const n=to.length-1,rest=to.slice(0,n);to[n]=rest.includes(null)?null:row.nextYears.reduce((a,b)=>a+b,0)-rest.reduce((a,b)=>a+b,0);const last=boxes.querySelector('output');if(last)last.replaceChildren(to[n]===null?'Not known':moneyExact(to[n]));};
 // the league counts them for MFL's own season only
 const count=()=>{const d=season===team.season?leagueAnswer(team.franchiseId,'restructures'):null;return d?.limit??null;};
 const show=()=>{
  const used=count(),from=row.nextYears,total=from.reduce((a,b)=>a+b,0),least=firstYearLeast(total),typed=!to.includes(null),same=typed&&to.every((v,i)=>v===from[i]),r=typed?restructure({contractStatus:row.contract.contractStatus,from,to}):{ok:false};
  const move={id:row.id,kind:'restructure',to:to.slice()},plan=planOf(team,r.ok?[move]:[]),cut=r.ok&&loadedCheck(plan),small=typed&&to.some(v=>v<LIMITS.step),odd=typed&&to.some(v=>v%LIMITS.step);
  const checks=[[typed?true:false,typed?'The total stays '+moneyExact(total)+'.':'Enter a salary for each year.'],typed&&[to[0]>=least,'The first year must be at least '+moneyExact(least)+', 20% of the total'+(least===total/5?'.':' rounded up.')],small&&[false,'Every year must be at least '+moneyExact(LIMITS.step)+'.'],odd&&[false,'Use whole thousands.'],
   cut,used?[used.left>0,'Restructures used this season: '+used.used+' of '+used.max+'.']:[null,'Restructures used this season. A team gets '+LIMITS.restructures+'; how many are used isn’t shown here.']];
  out.replaceChildren(...[Checks(checks,'fo-restructure-checks'),same?h('p',{class:'muted'},'Change a year to see what it does.'):null,
   r.ok?facts([['Contract now',typeWords(row.contract.contractStatus)],['Contract after',typeWords(r.status),r.moved==='BL'?'Money moves later.':r.moved==='FL'?'Money moves earlier.':'The first year stays the same.'],['Guaranteed after',money(r.guaranteed),'75% of what is left.']]):null,
   r.ok?DataTable({caption:'His salary by season',rows:from.map((v,i)=>({year:season+i,now:v,after:to[i]})),columns:[{key:'year',label:'Season',id0:true,render:y=>String(y.year)},{key:'now',label:'Salary now',num:true,render:y=>money(y.now)},{key:'after',label:'Salary after',num:true,render:y=>h('strong',null,money(y.after))}]}):null,
   r.ok?RoomTable(plan):null,
   ...Buttons(team,{label:'Review restructure',id:'restructure',args:{playerId:row.id,season,to:to.slice()},move,ready:r.ok&&cut[0]!==false&&used?.left!==0,estimate:r.ok&&{title:'Restructure '+row.name,confirm:'Restructure him',lines:[...to.map((v,i)=>(season+i)+': '+moneyExact(v)+(v===from[i]?'':', was '+moneyExact(from[i]))),'Total '+moneyExact(total)+', guaranteed '+moneyExact(r.guaranteed),'Contract: '+typeWords(r.status),cut[1]]}})].filter(Boolean));
 };
 const draw=()=>{
  const mine=kept(['restructure',team.franchiseId,season,row.id].join(),row.nextYears);to=(mine.get()??row.nextYears).slice();
  boxes.replaceChildren(...to.map((v,i)=>i<to.length-1?salaryBox('fo-year-'+i,(season+i)+' salary',v,x=>{to[i]=x;setLast();mine.set(to.every((y,j)=>y===row.nextYears[j])?null:to.slice());show();},'fo-restructure-checks'):h('div',{class:'fo-field'},(season+i)+' salary',h('output',{class:'num fo-last'},moneyExact(v)),h('small',{class:'muted'},'What is left of the total'))));
  show();
 };
 draw();if(season===team.season)askLeague(team.franchiseId,'restructures',{},show);
 return [block('Restructure for '+season,h('p',{class:'muted'},team.off.deadline?'Open through '+dayLabel(team.off.deadline)+'.':'Closes at the '+season+' contract deadline, which isn’t set yet.'),
  h('div',{class:'fo-controls'},field('Player','fo-restructure-player',list.map(r=>[r.id,r.name+' · '+positionText(r)+' · '+r.nextYears.map(v=>moneyExact(v)).join(', ')]),row.id,v=>{row=list.find(r=>r.id===v);onSelect(v);draw();})),boxes,out)];
}
