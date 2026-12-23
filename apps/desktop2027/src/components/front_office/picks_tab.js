// Draft Picks: the picks this team holds, the ones it traded away, and every team's picks.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {StatePanel} from '../state/state.js';
import {FranchiseCell} from '../cell/cell.js';
import {franchiseById,SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {plural} from '../../format/index.js';
import {field,block} from './parts.js';
import {picksHeld} from '../draft/draft_model.js';
const team=id=>id&&franchiseById(id)?FranchiseCell({franchise:franchiseById(id)}):h('span',{class:'muted'},'Not identified');
export function PicksTab(snapshot,franchiseId){
 const all=snapshot.draft?.inventory;
 if(!all?.length)return [StatePanel({kind:'unavailable',title:'Draft picks aren’t available right now'})];
 const year=all[0].year,order=(a,b)=>a.round-b.round||a.originalFranchiseId.localeCompare(b.originalFranchiseId),gone=all.filter(p=>p.originalFranchiseId===franchiseId&&p.holderFranchiseId!==franchiseId).sort(order);
 const out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'});
 let who=franchiseId;
 const draw=()=>{
  const rows=all.filter(p=>who==='all'||p.holderFranchiseId===who).sort(order);
  count.textContent=who==='all'?plural(rows.length,'tradeable pick'):picksHeld(rows.length);
  out.replaceChildren(rows.length?DataTable({caption:year+' picks held',tableClass:'dt-text fo-wide',rows,mineKey:who==='all'?p=>p.holderFranchiseId===franchiseId:null,columns:[
   {key:'round',label:'Round',id0:true,render:p=>'Round '+p.round},{key:'from',label:'Original team',render:p=>team(p.originalFranchiseId)},
   ...(who==='all'?[{key:'holder',label:'Held by',render:p=>team(p.holderFranchiseId)}]:[]),{key:'how',label:'How',render:p=>p.originalFranchiseId===p.holderFranchiseId?'Own pick':'Traded'}]}):h('p',{class:'muted'},'No '+year+' picks.'));
 };
 draw();
 return [h('div',{class:'fo-two'},
  block(year+' picks',h('div',{class:'fo-controls'},field('Team','fo-pick-team',[...SIM_FRANCHISES.map(f=>[f.id,f.name]),['all','All teams']],franchiseId,v=>{who=v;draw();}),count),out,h('p',{class:'muted cap'},'Pick numbers inside a round are set after the season.')),
  block('Your '+year+' picks held by others',gone.length?DataTable({caption:'Your '+year+' picks held by others',tableClass:'dt-text fo-wide',rows:gone,columns:[{key:'round',label:'Round',id0:true,render:p=>'Round '+p.round},{key:'holder',label:'Held by',render:p=>team(p.holderFranchiseId)}]}):h('p',{class:'muted'},'None. You still have all of your own picks.')))];
}
