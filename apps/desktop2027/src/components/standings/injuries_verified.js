import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {PlayerCell,FranchiseCell} from '../cell/cell.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {TIERS} from '../../core/tier.js';
import {Note} from '../../screens/shared.js';
import {snapshotDateLabel} from '../../format/index.js';
const statusNames={ROSTER:'Roster',INJURED_RESERVE:'Injured reserve',TAXI_SQUAD:'Taxi squad'};
export function injuryRows(snapshot){
 const players=new Map(snapshot.rosters.rows.map(p=>[p.playerId,p]));
 return snapshot.injuries.rows.map(i=>({...players.get(i.playerId),...i}));
}
export function VerifiedInjuries(snapshot,viewingId){
 const rows=injuryRows(snapshot),statuses=[...new Set(rows.map(r=>r.status))].sort();
 let franchise=viewingId,status='all';
 const result=h('div',{class:'fo-results'}),summary=h('p',{role:'status',class:'muted'});
 const columns=[
  {key:'name',label:'Player',id0:true,sortable:true,render:p=>PlayerCell({name:p.name,pos:p.position,team:p.nflTeam})},
  {key:'status',label:'MFL listing',sortable:true},
  {key:'detail',label:'Injury',sortable:true,render:p=>p.detail??'Not recorded'},
  {key:'expectedReturn',label:'Expected return',render:p=>p.expectedReturn??'Not recorded'},
  {key:'franchiseId',label:'UPS franchise',sortable:true,render:p=>FranchiseCell({franchise:franchiseById(p.franchiseId)})},
  {key:'rosterStatus',label:'Roster status',sortable:true,render:p=>statusNames[p.rosterStatus]}
 ];
 function refresh(){
  const visible=rows.filter(p=>(franchise==='all'||p.franchiseId===franchise)&&(status==='all'||p.status===status));
  summary.textContent=visible.length+' of '+rows.length+' listed UPS roster players';
  result.replaceChildren(visible.length?DataTable({caption:'Recorded MFL injury listings',rows:visible,columns,sort:{key:'name',dir:'asc'},mineKey:p=>franchise==='all'&&p.franchiseId===viewingId}):Note('No listed players match. Players without a listing are not confirmed healthy.'));
 }
 const field=(id,label,value,options,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>{change(e.target.value);refresh();}}},options.map(([v,t])=>h('option',{value:v,selected:v===value},t))));
 refresh();
 return h('section',{class:'fo-panel',dataset:{tier:TIERS.verified.id},'aria-labelledby':'verified-injuries-title'},
  h('h3',{id:'verified-injuries-title'},'Injury listings · '+TIERS.verified.label),
  Note('UPS roster players on MFL’s injury list, '+snapshotDateLabel(snapshot.injuries.snapshotDate)+'.'),
  h('div',{class:'fo-controls'},
   field('verified-injury-team','UPS franchise',franchise,[['all','All franchises'],...SIM_FRANCHISES.map(f=>[f.id,f.name])],v=>{franchise=v;}),
   field('verified-injury-status','MFL listing',status,[['all','All listings'],...statuses.map(s=>[s,s])],v=>{status=v;})),
  summary,result,
  Note('MFL can keep a Questionable, Doubtful or Out listing after the game it was for. Check the current game status before setting a lineup.'));
}
