// Cap Plan: the off-season in date order, the seasons ahead, a one-player what-if and every team side by side.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {Segmented} from '../controls/controls.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {offseason,allTeams,dayLabel,openingWords,RULES} from '../../data/cap_team.js';
import {NEXT_SEASON_LEAVES_OUT} from '../../data/cap_room.js';
import {plural} from '../../format/index.js';
import {money,field,block,facts} from './parts.js';
import {PlanBuilder} from './plan_builder.js';
import {ChargesAhead,Deadlines} from './league_facts.js';
import {viewParts,keepView,sectionSlug} from '../kit/kit.js';
const VIEWS=[{id:'offseason',label:'Off-season'},{id:'seasons',label:'Seasons'},{id:'whatif',label:'What if'},{id:'compare',label:'Compare teams'}];
const later=text=>h('span',{class:'muted'},text);
export function PlanTab(snapshot,team){
 const state={view:VIEWS.find(v=>sectionSlug(v.label)===viewParts()[0])?.id??VIEWS[0].id};
 const body=h('div',{class:'fo-plan'}),draw=()=>body.replaceChildren(...{offseason:()=>Offseason(snapshot,team),seasons:()=>Seasons(team),whatif:()=>PlanBuilder(team),compare:()=>Compare(snapshot,team)}[state.view]());
 draw();
 return [h('div',{class:'fo-tools'},Segmented({name:'fo-plan',label:'Cap plan view',options:VIEWS,value:state.view,onChange:v=>{state.view=v;keepView('front-office','Cap Plan',sectionSlug(VIEWS.find(x=>x.id===v).label));draw();}})),body];
}
function Offseason(snapshot,team){
 const next=team.off.season,y=team.plan[team.off.ahead],ending=team.rows.filter(r=>r.finalYear).length;
 return [h('div',{class:'fo-two'},
  block('Your '+next+' off-season, in date order',DataTable({caption:'Dates for the '+next+' off-season',tableClass:'dt-text fo-wide',rows:offseason(snapshot,team),columns:[
   {key:'day',label:'When',render:r=>r.day?h('span',null,r.key==='opens'?openingWords(team.off):dayLabel(r.day),h('small',{class:'muted gd-block'},r.basis==='rule'?'From the league’s date rule':'Set')):later('Date not set')},
   {key:'title',label:'What happens',id0:true,render:r=>h('span',null,h('strong',null,r.title),h('small',{class:'muted gd-block'},r.detail))},
   {key:'days',label:'Days left',num:true,render:r=>r.days===null?h('span',{class:'muted'},h('span',{'aria-hidden':'true'},'–'),h('span',{class:'sr-only'},'Not known')):r.days<0?later('Passed'):r.days===0?'Today':String(r.days)}]})),
  block('Where you stand for '+next,facts([
   [next+' salaries',money(y.salary),plural(y.players,'player')+' on the cap, '+team.rows.filter(r=>r.status==='taxi'&&r.years.length>1).length+' on taxi'],
   ['Room so far',money(y.room),y.room!==null&&y.room<0?'Over. You have until the auction to get under.':NEXT_SEASON_LEAVES_OUT],
   ['Loaded contracts',team.loaded.count+' of '+team.loaded.limit,team.loaded.unknown?team.loaded.unknown+' more can’t be told.':'Counting contracts that run into '+next+'.'],
   ['Ending with '+team.season,plural(ending,'contract')],
   ['Roster',team.counts.active+' of '+RULES.rosterMax+' active','The minimum is '+RULES.rosterMin+'.'],
   ['Cap floor',money(RULES.floor),'Reach it during the auction or by the contract deadline.']]))),ChargesAhead(team),Deadlines(team)];
}
function Seasons(team){
 return [block('Seasons ahead',DataTable({caption:'Salaries and room by season',rows:team.plan,columns:[
  {key:'year',label:'Season',id0:true,render:y=>String(y.year)},{key:'players',label:'Players on the cap',num:true,render:y=>String(y.players)},
  {key:'salary',label:'Salaries',num:true,render:y=>money(y.salary)},{key:'adjustments',label:'Adjustments',num:true,render:(y)=>y.projected?later('Not known yet'):money(y.adjustments)},
  {key:'room',label:'Room',num:true,render:y=>y.season>team.season+1?later('Commitments only'):h('span',null,money(y.room),y.projected?' so far':'')}]}),
  h('p',{class:'muted cap'},(team.season+1)+' uses this season’s limit, which isn’t set for next season yet. '+NEXT_SEASON_LEAVES_OUT)),ChargesAhead(team)];
}
function Compare(snapshot,team){
 const rows=allTeams(snapshot,SIM_FRANCHISES.map(f=>f.id));
 return [block('Every team’s cap',DataTable({caption:'Cap by team',tableClass:'fo-wide',rows,mineKey:t=>t.franchiseId===team.franchiseId,sort:{key:'room',dir:'desc'},columns:[
  {key:'team',label:'Franchise',id0:true,sortable:true,sortValue:t=>franchiseById(t.franchiseId).name,render:t=>FranchiseCell({franchise:franchiseById(t.franchiseId)})},
  {key:'used',label:team.season+' counted',num:true,sortable:true,sortValue:t=>t.cap.used,render:t=>money(t.cap.used)},{key:'adj',label:'Of that, adjustments',num:true,sortable:true,sortValue:t=>t.cap.adjustments,render:t=>money(t.cap.adjustments)},
  {key:'room',label:team.season+' room',num:true,sortable:true,sortValue:t=>t.cap.room,render:t=>h('strong',null,money(t.cap.room))},
  {key:'next',label:(team.season+1)+' salaries',num:true,sortable:true,sortValue:t=>t.plan[1].salary,render:t=>money(t.plan[1].salary)},{key:'nextRoom',label:(team.season+1)+' room so far',num:true,sortable:true,sortValue:t=>t.plan[1].room,render:t=>money(t.plan[1].room)},
  {key:'active',label:'Active roster',num:true,sortable:true,sortValue:t=>t.counts.active,render:t=>t.counts.active+' of '+RULES.rosterMax}]}))];
}
