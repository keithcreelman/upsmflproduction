// Market with league data: the free-agent list, cap and roster context, trade planning and completed moves. Bids and offers start through
// startAction (kit/act.js); this file has no way to send.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {Button} from '../controls/controls.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {playerIndex} from '../../data/player_index.js';
import {dateLabel,timeLabel} from '../../format/index.js';
import {Note} from '../../screens/shared.js';
import {openPlayerProfile} from '../player/profile.js';
import {PlayerButton} from '../player/parts.js';
import {toggles} from '../player/browse.js';
import {MyBids} from '../market/bid_page.js';
const size=50;
export {RELEASE_DAYS,FREE_AGENT_VIEWS,recentReleases,freeAgentView,FreeAgents as VerifiedMarket} from '../market/free_agents.js';
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const none=text=>h('span',{class:'muted'},text);
export {MarketSummary} from '../market/strip.js';
export const MarketBids=(snapshot,franchiseId)=>MyBids(snapshot,franchiseId);
export {MarketTrades} from '../market/trades.js';
/** Completed blind bids and first-come adds, newest first: one row a move. */
export const marketResults=transactions=>(transactions?.rows||[]).filter(r=>(r.kind==='blindBid'||r.kind==='freeAgent')&&r.added.length);
export function MarketResults(snapshot,franchiseId){
 const index=playerIndex(snapshot),names=new Map((snapshot.transactions?.players||[]).map(p=>[p.playerId,p.name])),all=marketResults(snapshot.transactions);
 let kind='all',who='all',scope='all',shown=size;
 const result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'}),more=h('div',{class:'player-more'});
 const people=refs=>h('span',{class:'market-people'},refs.filter(r=>r[0]==='p').map(r=>{const id=r.slice(1),p=index.byId.get(id);return p?PlayerButton({...p,injury:null},(x,opener)=>openPlayerProfile(x.id,opener,{snapshot}),{pos:true}):h('span',null,names.get(id)??'MFL player '+id);}));
 function refresh(){
  const list=all.filter(r=>(kind==='all'||r.kind===kind)&&(who==='all'||r.franchiseId===who)),rows=list.slice(0,shown);
  count.textContent=list.length+(list.length===1?' completed move':' completed moves')+(list.length>rows.length?' · first '+rows.length+' shown':'');
  result.replaceChildren(rows.length?DataTable({caption:'Completed bids and adds',tableClass:'market-ledger',columns:[{key:'added',label:'Added',id0:true,render:r=>people(r.added)},{key:'team',label:'UPS team',render:r=>team(r.franchiseId)},{key:'how',label:'How',render:r=>r.kind==='blindBid'?'Blind bid':'First-come'},
    {key:'amount',label:'Bid',num:true,render:r=>r.amount===null?none(r.kind==='blindBid'?'Not recorded':'No bid'):Money({value:r.amount})},{key:'removed',label:'Dropped',render:r=>r.removed.length?people(r.removed):none('Nobody')},{key:'at',label:'When',render:r=>dateLabel(r.at*1000)+', '+timeLabel(r.at*1000)}],rows,mineKey:r=>who==='all'&&r.franchiseId===franchiseId}):Note('No completed moves match.'));
  more.replaceChildren(...(list.length>rows.length?[Button({label:'Show '+Math.min(size,list.length-rows.length)+' more',onClick:()=>{const from=shown;shown+=size;refresh();result.querySelectorAll('tbody tr')[from]?.querySelector('button')?.focus();}})]:[]));
 }
 const scopes=toggles('Results',[['all','League results'],['mine','My results']],'all',v=>{scope=v;who=v==='mine'?franchiseId:'all';teams.value=who;shown=size;refresh();});
 const kinds=toggles('Type',[['all','All'],['blindBid','Blind bids'],['freeAgent','First-come adds']],'all',v=>{kind=v;shown=size;refresh();});
 const teams=h('select',{class:'field',id:'market-results-team',on:{change:e=>{who=e.target.value;scopes.set(who===franchiseId?'mine':who==='all'?'all':'');shown=size;refresh();}}},[['all','All franchises'],...SIM_FRANCHISES.map(f=>[f.id,f.name])].map(([v,t])=>h('option',{value:v},t)));
 refresh();
 return [scopes.node,kinds.node,h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'market-results-team'},'UPS franchise',teams)),count,result,more,Note('Winning bids and completed adds this season. Another team’s losing bids are never shown. MFL doesn’t say why a bid lost, so yours aren’t explained here.')];
}
