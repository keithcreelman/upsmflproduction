import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {PositionChip,FranchiseCell} from '../cell/cell.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {POSITIONS,position,snapshotDateLabel} from '../../format/index.js';
import {Note} from '../../screens/shared.js';
import {TIERS} from '../../core/tier.js';
const fmt=v=>v==null?'Not recorded':v.toFixed(1);
const size=50;
const countText=n=>n==null?'Not recorded':String(n);
export function recordedMarketRosterRow(p,s){
 const recent=Array.isArray(s?.weeks)?s.weeks.slice(-4).filter(v=>v!==null):null;
 return {...p,nameSource:'Current roster directory',scoredWeeks:s?.scoredWeeks??null,ppg:s?.ppg??null,
   recentWeeks:recent===null?null:recent.length,recentPPG:recent?.length?recent.reduce((sum,v)=>sum+v,0)/recent.length:null};
}
// MFL can have the whole free-agent pool locked at once. Then the lock describes the moment of the snapshot, not each player.
export function VerifiedMarket(snapshot){
 const market=snapshot.market,locked=market.rows.filter(p=>p.locked).length,allLocked=locked>0&&locked===market.rows.length,stats=new Map(snapshot.playerScores.rows.map(p=>[p.playerId,p]));
 const owned=snapshot.rosters.rows.map(p=>recordedMarketRosterRow(p,stats.get(p.playerId)));
 const all=[...market.rows,...owned];
 let scope='free',query='',pos='all',coverage='all',order='recentPPG',page=0;
 const result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted'}),pager=h('div',{class:'fo-controls'});
 const field=(id,label,options,change)=>h('label',{class:'fo-field',for:id},label,h('select',{class:'field',id,on:{change:e=>{change(e.target.value);page=0;refresh();}}},options.map(([value,label])=>h('option',{value},label))));
 const columns=[
  {key:'name',label:'Player',id0:true,render:p=>h('span',{class:'market-player'},h('strong',null,p.name??'MFL player '+p.playerId),h('span',{class:'muted cap'},p.name?('ID '+p.playerId+' · '+p.nameSource):'Name not verified'))},
  {key:'position',label:'Recorded position',render:p=>p.position?PositionChip(p.position):'Not verified'},
  {key:'recentPPG',label:'Recent scored weeks · PPG',num:true,render:p=>countText(p.recentWeeks)+' · '+fmt(p.recentPPG)},
  {key:'ppg',label:'Season scored weeks · PPG',num:true,render:p=>countText(p.scoredWeeks)+' · '+fmt(p.ppg)},
  {key:'status',label:'Snapshot status',render:p=>p.franchiseId?FranchiseCell({franchise:franchiseById(p.franchiseId)}):h('span',null,p.locked&&!allLocked?'Locked (recorded)':'Listed free agent',h('small',{class:'muted gd-block'},'Current eligibility not verified'))}
 ];
 function refresh(){
  const rows=all.filter(p=>(scope==='all'||(scope==='free'&&!p.franchiseId)||(scope==='owned'&&p.franchiseId)||(scope==='locked'&&!p.franchiseId&&p.locked))&&
    (pos==='all'||(pos==='unknown'?!position(p.position):position(p.position)===pos))&&(coverage==='all'||(coverage==='names'&&p.name)||(coverage==='scores'&&p.scoredWeeks>0))&&
    (!query||[p.name,p.playerId].some(v=>v?.toLowerCase().includes(query))));
  rows.sort((a,b)=>{
   if(order==='name')return (a.name??'\uffff').localeCompare(b.name??'\uffff')||a.playerId.localeCompare(b.playerId);
   const x=a[order],y=b[order];return (x==null?y==null?0:1:y==null?-1:y-x)|| (a.name??'\uffff').localeCompare(b.name??'\uffff')||a.playerId.localeCompare(b.playerId);
  });
  const last=Math.max(0,Math.ceil(rows.length/size)-1);page=Math.min(page,last);
  const start=page*size,visible=rows.slice(start,start+size);
  count.textContent=rows.length+' matching players · '+(rows.length?start+1:0)+'–'+Math.min(start+size,rows.length)+' shown';
  result.replaceChildren(DataTable({caption:'Recorded market player pool',rows:visible,columns}));
  pager.replaceChildren(h('button',{class:'ubtn',type:'button',disabled:page===0,on:{click:()=>{page--;refresh();pager.querySelector('button:not(:disabled)')?.focus();}}},'Previous page'),
    h('span',null,'Page '+(page+1)+' of '+(last+1)),h('button',{class:'ubtn',type:'button',disabled:page===last,on:{click:()=>{page++;refresh();pager.querySelector('button:not(:disabled)')?.focus();}}},'Next page'));
 }
 refresh();
 return h('section',{class:'fo-panel',dataset:{tier:TIERS.verified.id},'aria-labelledby':'market-verified-title'},
  h('h3',{id:'market-verified-title'},'Free agents · '+TIERS.verified.label),
  Note(market.rows.length+' listed free agents, '+snapshotDateLabel(market.snapshotDate)+' · '+market.identified+' named · '+(allLocked?'MFL had all of them locked when this was recorded':locked+' recorded locked')),
  h('div',{class:'fo-controls'},
   h('label',{class:'fo-field',for:'verified-market-search'},'Search player or MFL ID',h('input',{class:'field',type:'search',id:'verified-market-search',on:{input:e=>{query=e.target.value.trim().toLowerCase();page=0;refresh();}}})),
   field('verified-market-scope','Player scope',[['free','Listed free agents'],['all','All recorded players'],['owned','Rostered'],['locked','Recorded locked']],v=>{scope=v;}),
   field('verified-market-pos','Recorded position',[['all','All positions'],...POSITIONS.map(p=>[p,p]),['unknown','Not verified']],v=>{pos=v;}),
   field('verified-market-coverage','Coverage',[['all','All records'],['names','Identified names'],['scores','Recorded scoring weeks']],v=>{coverage=v;}),
   field('verified-market-sort','Sort by',[['recentPPG','Recent PPG'],['ppg','Season PPG'],['scoredWeeks','Scored weeks'],['name','Name']],v=>{order=v;})),
  count,result,pager,
  Note('Free-agent listing is not eligibility to bid or add. Names and positions come from MFL’s player directory'+(market.directoryAsOf?' of '+snapshotDateLabel(market.directoryAsOf):'')+', then rookie records; players added since then show their MFL ID.'+' They are not current NFL roster or injury information. PPG is based on recorded UPS scoring weeks only, including prior roster assignments, not NFL games or complete free-agent performance. Missing scores are not zero. No acquisition action is connected.'),
  h('details',null,h('summary',null,'Source and verification'),Note('Free-agent export is disjoint from all '+snapshot.rosters.rows.length+' verified roster players. The MFL player directory, draft-history and prospect files supply names and positions only; no owner or contract fields are exposed. Git revision '+market.sourceCommit.slice(0,8)+'. Local read-only review.')));
}
