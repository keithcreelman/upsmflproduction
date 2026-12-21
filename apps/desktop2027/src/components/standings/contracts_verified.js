import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Money} from '../money/money.js';
import {PlayerCell} from '../cell/cell.js';
import {openDialog} from '../dialog/dialog.js';
import {Note} from '../../screens/shared.js';
import {TIERS} from '../../core/tier.js';
const statusNames={ROSTER:'Roster',INJURED_RESERVE:'Injured reserve',TAXI_SQUAD:'Taxi squad'};
const money=v=>Money({value:v,unknown:'notVerified'});
export function VerifiedContracts(snapshot,id,area){
 const c=snapshot.contracts,years=[c.season,c.season+1,c.season+2],summary=c.summaries.find(s=>s.franchiseId===id);
 const byId=new Map(c.rows.map(r=>[r.playerId,r]));
 const rows=snapshot.rosters.rows.filter(p=>p.franchiseId===id).map(p=>({...p,...byId.get(p.playerId)}));
 const fact=(label,value)=>[h('dt',null,label),h('dd',null,value)];
 function details(p,opener){
  openDialog({title:p.name+' · recorded contract',returnFocus:opener,size:'large',body:[
   Note('Verified read-only · snapshot '+c.snapshotDate),
   h('dl',{class:'ukv'},...fact('Contract type',p.contractStatus),...fact('Original term',p.term),...fact('Years remaining',p.remainingYears),...fact('Final season',p.endSeason),...fact('Recorded total contract value',money(p.tcv)),...fact('Recorded AAV segments',h('span',null,p.aavSegments.map((v,i)=>h('span',null,i?' / ':null,money(v))))),...fact('Recorded guarantee',p.guaranteeAmbiguous?'Multiple recorded amounts · not verified':money(p.recordedGuarantee))),
   DataTable({caption:'Remaining recorded salary schedule',rows:years.map((year,i)=>({year,salary:p.salarySchedule[i]})),columns:[{key:'year',label:'Season',id0:true},{key:'salary',label:'Salary',num:true,render:r=>r.salary===null?'No contract':money(r.salary)}]}),
   Note('Recorded guarantee is not a remaining guarantee or cut penalty. No action is available in this view.')
  ],actions:[{label:'Close',variant:'pri'}]});
 }
 const body=[];
 if(area==='Cap Plan'){
  const totals=[...summary.subtotals.map(s=>({label:statusNames[s.status],amounts:s.amounts})),{label:'Gross recorded obligations',amounts:summary.gross}];
  body.push(h('div',{class:'lg-summary'},[['Recorded MFL cap setting',money(summary.capSetting)],['Reported standings salary',money(summary.reportedSalary)],['Arithmetic difference (not spendable)',money(summary.reportedDifference)],['Operative cap room','Not verified']].map(([label,v])=>h('div',null,h('small',{class:'muted'},label),h('strong',null,v)))),
   DataTable({caption:'Gross obligations by current roster status',rows:totals,columns:[{key:'label',label:'Current roster status',id0:true},...years.map((y,i)=>({key:String(y),label:String(y),num:true,render:r=>money(r.amounts[i])}))]}),
   Note('The reported salary does not reconcile to roster salary using the recorded MFL IR setting ('+c.irPercent+'%). Taxi, IR relief, penalties and adjustments have not been reconciled. The difference is arithmetic only, not spendable cap room. Future obligations exclude new contracts, draft picks and future adjustments.'));
 }else{
  let query='',status='all',term='all';
  const result=h('div',{class:'fo-results'}),count=h('p',{class:'muted',role:'status'});
  const columns=[{key:'name',label:'Player',id0:true,sortable:true,render:p=>h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>details(p,e.currentTarget)}},PlayerCell({name:p.name,pos:p.position,team:p.nflTeam}))},
   {key:'rosterStatus',label:'Roster status',sortable:true,render:p=>statusNames[p.rosterStatus]},
   {key:'contractStatus',label:'Contract',sortable:true},{key:'remainingYears',label:'Years left',num:true,sortable:true},
   ...years.map((y,i)=>({key:i===0?'currentSalary':String(y),label:String(y),num:true,sortable:i===0,render:p=>p.salarySchedule[i]===null?'—':money(p.salarySchedule[i])}))];
  function refresh(){
   const filtered=rows.filter(p=>(!query||p.name.toLowerCase().includes(query))&&(status==='all'||status===p.rosterStatus)&&(term==='all'||p.remainingYears===1));
   count.textContent=filtered.length+' of '+rows.length+' recorded contracts';
   result.replaceChildren(DataTable({caption:'Recorded roster and contracts',rows:filtered,columns}));
  }
  const field=(id,label,options,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>{change(e.target.value);refresh();}}},options.map(([value,label])=>h('option',{value},label))));
  refresh();
  body.push(h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'verified-contract-search'},'Player search',h('input',{id:'verified-contract-search',class:'field',type:'search',on:{input:e=>{query=e.target.value.trim().toLowerCase();refresh();}}})),field('verified-contract-status','Roster status',[['all','All players'],...Object.entries(statusNames)],v=>{status=v;}),field('verified-contract-term','Contract term',[['all','All contracts'],['final','Final year']],v=>{term=v;})),count,result,Note('Select a player to view the recorded salary schedule. A dash means no remaining recorded contract in that season. Contract actions remain separate simulations.'));
 }
 return h('section',{class:'fo-panel',dataset:{tier:TIERS.verified.id},'aria-labelledby':'verified-contract-title'},h('h3',{id:'verified-contract-title'},area+' · '+TIERS.verified.label),Note('Recorded contracts · '+c.snapshotDate+' (UTC date) · local review only'),...body,h('details',null,h('summary',null,'Source and verification'),Note('Roster and salary exports reconciled against franchise assets for '+c.rows.length+' contracts. Git revision '+c.sourceCommit.slice(0,8)+'. No transaction reconstruction or current live feed.')));
}
