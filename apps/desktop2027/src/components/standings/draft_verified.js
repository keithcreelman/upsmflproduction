import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell,PositionChip} from '../cell/cell.js';
import {franchiseById,SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {Note} from '../../screens/shared.js';
import {TIERS} from '../../core/tier.js';
const team=id=>id?FranchiseCell({franchise:franchiseById(id)}):'Historical franchise not mapped';
const field=(id,label,values,change,selected)=>h('label',{class:'fo-field',for:id},label,h('select',{class:'field',id,on:{change:e=>change(e.target.value)}},values.map(([v,t])=>h('option',{value:v,selected:String(v)===String(selected)},t))));
const teamOptions=[['all','All franchises'],...SIM_FRANCHISES.map(f=>[f.id,f.name])];
export function RecordedDraftPicks(draft,viewingId){
 let scope=viewingId,round='all';
 const result=h('div',{class:'fo-results'}),count=h('p',{class:'muted',role:'status'});
 const year=draft.inventory[0].year;
 function refresh(){
  const rows=draft.inventory.filter(p=>(scope==='all'||p.holderFranchiseId===scope)&&(round==='all'||p.round===Number(round))).sort((a,b)=>a.round-b.round||a.originalFranchiseId.localeCompare(b.originalFranchiseId));
  count.textContent=rows.length+' recorded picks · '+rows.filter(p=>p.olderRecordDiffers).length+' differ from older report';
  result.replaceChildren(DataTable({caption:year+' recorded pick inventory',rows,mineKey:p=>p.holderFranchiseId===viewingId,columns:[
   {key:'round',label:'Round',id0:true,sortable:true},
   {key:'originalFranchiseId',label:'Original franchise',render:p=>team(p.originalFranchiseId)},
   {key:'holderFranchiseId',label:'Recorded holder',render:p=>team(p.holderFranchiseId)},
   {key:'slot',label:'Official slot',render:()=> 'Not set / verified'},
   {key:'olderRecordDiffers',label:'Earlier report',render:p=>p.olderRecordDiffers?'Different recorded holder':'Same recorded holder'}
  ]}));
 }
 refresh();
 return h('section',{class:'fo-panel',dataset:{tier:TIERS.verified.id},'aria-labelledby':'draft-inventory-title'},
  h('h3',{id:'draft-inventory-title'},'Draft picks · recorded read-only'),
  Note(year+' inventory · '+draft.inventory.length+' picks across Rounds 1–5 · source '+draft.snapshotDate),
  h('div',{class:'fo-controls'},field('verified-draft-holder','Recorded holder',teamOptions,v=>{scope=v;refresh();},scope),field('verified-draft-round','Round',[['all','All recorded rounds'],...[1,2,3,4,5].map(r=>[String(r),'Round '+r])],v=>{round=v;refresh();},round)),
  count,result,
  Note('Source integrity and full round coverage checked; current ownership has not been independently reconciled to raw MFL future-pick transactions. '+draft.olderMismatches+' holders differ from the older April projection. No official slot, Round 6 assignment, forfeiture, trade eligibility or salary is inferred.'),
  h('details',null,h('summary',null,'Sources'),Note('Franchise asset record '+draft.assetsCommit.slice(0,8)+' generated '+draft.inventoryAt+'; earlier projection '+draft.olderAt+'. Current franchise labels are used for IDs. Local review only.')));
}
export function RecordedDraftResults(draft,{historical=false,viewingId}={}){
 const years=[...new Set(draft.history.map(p=>p.year))].sort((a,b)=>b-a),current=years[0];
 let year=historical?years[1]??current:current,scope='all',round='all',query='';
 const result=h('div',{class:'fo-results'}),count=h('p',{class:'muted',role:'status'});
 function refresh(){
  const rows=draft.history.filter(p=>p.year===year&&(scope==='all'||p.franchiseId===scope)&&(round==='all'||p.round===Number(round))&&(!query||p.name.toLowerCase().includes(query)||p.playerId.includes(query)));
  count.textContent=rows.length+' recorded selections · '+(year===current?'MFL and draft history matched':'Historical export only');
  result.replaceChildren(DataTable({caption:year+' recorded draft selections',rows,mineKey:p=>p.franchiseId===viewingId,columns:[
   {key:'round',label:'Round',id0:true},{key:'slot',label:'Pick'},
   {key:'franchiseId',label:'Selecting franchise',render:p=>team(p.franchiseId)},
   {key:'name',label:'Player',sortable:true,render:p=>h('span',null,p.name,h('small',{class:'muted gd-block'},'MFL ID '+p.playerId))},
   {key:'position',label:'Recorded position',render:p=>p.position?h('span',null,PositionChip(p.position),' ',p.position):'Not recorded'}
  ]}));
 }
 refresh();
 return h('section',{class:'fo-panel',dataset:{tier:TIERS.verified.id},'aria-labelledby':'draft-results-title'},
  h('h3',{id:'draft-results-title'},historical?'Draft history · recorded read-only':'Draft results · '+TIERS.verified.label),
  Note(historical?draft.history.length+' historical selection records · '+years.at(-1)+'–'+current:'All '+draft.verifiedSelections+' recorded '+current+' draft selections match the MFL draftResults export and draft history.'),
  h('div',{class:'fo-controls'},
   historical?field('verified-draft-year','Draft season',years.map(y=>[String(y),String(y)]),v=>{year=Number(v);refresh();},year):null,
   field('verified-draft-team','Selecting franchise',teamOptions,v=>{scope=v;refresh();},scope),
   field('verified-draft-results-round','Round',[['all','All rounds'],...[1,2,3,4,5,6].map(r=>[String(r),'Round '+r])],v=>{round=v;refresh();},round),
   h('label',{class:'fo-field',for:'verified-draft-search'},'Search player or MFL ID',h('input',{id:'verified-draft-search',type:'search',class:'field',on:{input:e=>{query=e.target.value.trim().toLowerCase();refresh();}}}))),
  count,result,Note('Earlier historical seasons are recorded history only, not independently checked against each year’s MFL export. Unmapped historical franchise IDs are not assigned a current team. Current franchise labels are used for known IDs; no owner names, contract application or acquisition eligibility is inferred.'),
  h('details',null,h('summary',null,'Sources'),Note('MFL snapshot '+draft.snapshotDate+'; history generated '+draft.historyAt+'. Git revision '+draft.sourceCommit.slice(0,8)+'. Local review only.')));
}
