// What if: several moves tried together, in order, with the room and roster count after each. Saved in this browser for this franchise. Never sent.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {DataTable} from '../table/table.js';
import {extensionPrice} from '../../data/cap_team.js';
import {positionText} from '../../data/player_index.js';
import {loadedLeast} from '../../data/cap_extension.js';
import {KINDS,moveEffect,evaluatePlan} from '../../data/plan.js';
import {moneyExact,plural} from '../../format/index.js';
import {askLeague} from '../kit/act.js';
import {chargesFor} from './league_facts.js';
import {store} from '../../core/store.js';
import {money,field,block,facts} from './parts.js';
import {salaryBox,Checks,RoomTable,plansFor} from './deals.js';
export function PlanBuilder(team){
 const saved=plansFor(team),{season}=team.off;
 const has=(r,...keys)=>r.actions.some(a=>keys.includes(a.key));
 // a contract that ends before the planned season has nothing left to cut
 const kindsFor=r=>[...(r.nextYears[0]>0?[['cut','Cut him']]:[]),...(has(r,'extend','extendLater')?[['1','Extend one year'],['2','Extend two years'],['loaded','Extend two years, loaded']]:[]),...(has(r,'tag')&&team.off.ahead?[['tag','Tag him']]:[]),...(has(r,'restructure')?[['restructure','Restructure']]:[])];
 const planned=new Set(saved.all().map(m=>m.id)),list=team.rows.filter(r=>r.contract&&(kindsFor(r).length||planned.has(r.id))).sort((a,b)=>Number(b.nextYears[0]>0)-Number(a.nextYears[0]>0)||(a.nextYears[0]>0?b.nextYears[0]-a.nextYears[0]:b.contract.currentSalary-a.contract.currentSalary));
 if(!list.some(r=>kindsFor(r).length))return [block('What if',h('p',{class:'muted'},'None of your contracts can be changed for '+season+'.'))];
 let row=list.find(r=>kindsFor(r).length),kind=kindsFor(row)[0][0],first=null,to=null,charges=null;
 let again=()=>{};
 const maker=h('div'),result=h('div'),said=h('p',{role:'status',class:'muted cap'});
 const move=()=>kind==='cut'||kind==='tag'?{id:row.id,kind}:kind==='restructure'?{id:row.id,kind,to:to.slice()}:{id:row.id,kind:'extend',years:kind==='1'?1:2,...(kind==='loaded'?{first}:{})};
 function drawMaker(){
  const kinds=kindsFor(row);if(!kinds.length)kinds.push(['cut','Cut him']);if(!kinds.some(([k])=>k===kind))kind=kinds[0][0];
  const preview=h('div'),even=kind==='loaded'?extensionPrice(row,2,team.season):null,extra=[];
  const show=()=>{const blank=kind==='loaded'&&first===null||kind==='restructure'&&to.includes(null),e=blank?{ok:false,reason:'Enter a salary for each year.'}:moveEffect(team,row,move());
   preview.replaceChildren(h('p',{id:'fo-try'},e.ok?null:h('strong',null,'Not possible. '),e.ok?e.text:e.reason),Button({label:saved.all().some(m=>m.id===row.id)?'Replace his move':'Add to plan',variant:'pri',disabled:!e.ok,onClick:()=>{const kept=saved.put(move());said.textContent=row.name+' is in your plan.'+(kept?'':' This browser won’t save it after this visit.');drawMaker();drawPlan();}}));};
  if(kind==='loaded'){first=even.ok?loadedLeast(even):null;if(even.ok)extra.push(salaryBox('fo-plan-first','First added year, '+even.from,first,v=>{first=v;show();},'fo-try'));}
  if(kind==='restructure'){to=row.nextYears.slice();const total=to.reduce((a,b)=>a+b,0),last=h('output',{class:'num fo-last'},moneyExact(to.at(-1)));
   to.slice(0,-1).forEach((v,i)=>extra.push(salaryBox('fo-plan-year-'+i,(season+i)+' salary',v,x=>{to[i]=x;const rest=to.slice(0,-1);to[to.length-1]=rest.includes(null)?null:total-rest.reduce((a,b)=>a+b,0);last.textContent=to.at(-1)===null?'Not known':moneyExact(to.at(-1));show();},'fo-try')));
   extra.push(h('div',{class:'fo-field'},(season+to.length-1)+' salary',last));}
  maker.replaceChildren(h('div',{class:'fo-controls'},field('Player','fo-whatif-player',list.map(r=>[r.id,r.name+' · '+positionText(r)]),row.id,v=>{row=list.find(r=>r.id===v);drawMaker();maker.querySelector('#fo-whatif-player').focus();}),
   field('Move','fo-whatif-move',kinds,kind,v=>{kind=v;drawMaker();maker.querySelector('#fo-whatif-move').focus();}),extra),preview);show();again=show;
 }
 function drawPlan(){
  const moves=saved.all(),p=evaluatePlan(team,moves,{charges}),off=p.items.filter(i=>!i.ok).length;
  const why=charges===null?'Penalties already headed to '+season+' aren’t known here, so they aren’t taken off.':moneyExact(p.charges)+' already on your '+season+' cap is taken off.'+(p.chargesComplete?'':' More may still be added.');
  result.replaceChildren(block('Your '+season+' plan',
   moves.length?DataTable({caption:'Moves in your plan',tableClass:'dt-text fo-wide',rows:p.items,columns:[{key:'who',label:'Player',id0:true,render:i=>i.row?.name??'Player no longer yours'},{key:'kind',label:'Move',render:i=>KINDS[i.move.kind]},{key:'text',label:'What it does',render:i=>i.ok?i.text:h('span',null,h('strong',null,'Left out. '),i.reason)},
     {key:'room',label:season+' room after it',num:true,render:i=>money(i.room)},{key:'go',label:'Change',render:i=>{const b=Button({label:'Remove',variant:'sm',onClick:()=>{saved.remove(i.move.id);said.textContent='Removed from your plan.';drawMaker();drawPlan();}});b.setAttribute('aria-label','Remove '+(i.row?.name??'this move'));return b;}}]}):h('p',{class:'muted'},'No moves yet. Add one above.'),
   p.problems.length?Checks(p.problems.map(t=>[false,t]),'fo-plan-problems'):null,
   facts([[season+' room',h('span',null,money(p.years[0].roomBefore),' before, ',money(p.years[0].roomAfter),' after'),p.years[0].roomAfter!==null&&p.years[0].roomAfter<0?'Over. You have until the auction to get under.':why],['Players signed for '+season,p.roster.before+' before, '+p.roster.after+' after','Taxi isn’t counted. An active roster is '+p.roster.min+' to '+p.roster.max+'.'],
    ['Loaded contracts',p.loaded.after+' of '+p.loaded.limit,p.loaded.unknown?plural(p.loaded.unknown,'contract')+' can’t be told.':null],['Tags',p.tags.offense+' offense, '+p.tags.defense+' defense','One of each.']]),
   RoomTable(p,'Your cap with and without the plan'),
   h('p',{class:'muted cap'},[off?plural(off,'move')+' left out because the rules or your roster changed.':null,'Rookies and auction wins aren’t included.',store.persistent?'Saved in this browser only.':'This browser won’t save it after this visit.','Nothing here is sent.'].filter(Boolean).join(' ')),
   moves.length?Button({label:'Clear the plan',onClick:()=>{saved.clear();said.textContent='Plan cleared.';drawMaker();drawPlan();}}):null));
 }
 // Penalties already charged to the planned season, and the league's own cut prices, when this copy can ask for them.
 const taken=()=>{const mine=chargesFor(team.franchiseId,season);if(mine&&Number.isFinite(mine.total))charges={total:mine.total,complete:mine.complete===true&&!mine.waiting};};
 taken();drawMaker();drawPlan();
 askLeague(team.franchiseId,'nextSeason',{},()=>{taken();drawPlan();});askLeague(team.franchiseId,'cutPrices',{},()=>{again();drawPlan();});
 return [block('What if',maker,said),result];
}
