// Market with league data: the free-agent list, cap and roster context, trade planning and completed moves. Bids and offers start through
// startAction (kit/act.js); this file has no way to send.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {Button} from '../controls/controls.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,playerName,matchesPlayer,release,ACTIVE_ROSTER_LIMIT} from '../../data/player_index.js';
import {POSITIONS,snapshotDateLabel,dateLabel,timeLabel,isAmount} from '../../format/index.js';
import {Note} from '../../screens/shared.js';
import {openPlayerProfile} from '../player/profile.js';
import {PlayerButton,StarButton,contractOf,points,watchlist} from '../player/parts.js';
import {toggles} from '../player/browse.js';
import {startAction,canStart,actionNote,session} from '../kit/act.js';
import {openBidSheet,MyBids} from '../market/bids.js';
const size=50,DAY=86400;
export const RELEASE_DAYS=14;
export const FREE_AGENT_VIEWS=Object.freeze([['recent','Highest recent points per game'],['linebackers','Linebackers, last 4 weeks'],['kickers','Kickers and punters'],['released','Recently released'],['watch','Watchlist'],['every','Every free agent']]);
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const none=text=>h('span',{class:'muted'},text);
/** Free agents a UPS team let go in the last two weeks of the move log, newest first. */
export function recentReleases(index,transactions){
 const last=transactions?.rows[0]?.at;if(!last)return [];
 return index.players.filter(p=>!p.franchiseId).map(p=>({player:p,move:release(p)})).filter(x=>x.move&&x.move.at>=last-RELEASE_DAYS*DAY).sort((a,b)=>b.move.at-a.move.at||a.player.id.localeCompare(b.player.id));
}
const byName=(a,b)=>(a.name??'￿').localeCompare(b.name??'￿')||a.id.localeCompare(b.id,'en',{numeric:true});
const highFirst=value=>(a,b)=>{const x=value(a),y=value(b);return x===null||y===null?(x===y?byName(a,b):x===null?1:-1):y-x||byName(a,b);};
/** The players in one saved view. The first three views need a score in the last four weeks; the rest show everyone who fits. */
export function freeAgentView(index,view,{pos='all',query='',watched=new Set(),releases=[],sort='recentPPG'}={}){
 const gone=new Set(releases.map(x=>x.player.id));
 const keep=p=>view==='every'?true:view==='watch'?watched.has(p.id):view==='released'?gone.has(p.id):p.recentGames>0&&(view!=='linebackers'||p.pos==='LB')&&(view!=='kickers'||['PK','PN'].includes(p.pos));
 const list=index.players.filter(p=>!p.franchiseId&&keep(p)&&(pos==='all'||p.pos===pos)&&matchesPlayer(p,query));
 return list.sort(sort==='name'?byName:highFirst(p=>p[sort]));
}
/** Cap room, active roster and the bidding schedule. `cap` is the answer of capRoom() in src/data/cap_room.js; no cap math happens here. */
export function MarketSummary(snapshot,franchiseId,cap=null){
 const index=playerIndex(snapshot),known=cap!==null&&isAmount(cap.room)&&!cap.missing?.length,mine=index.players.filter(p=>p.franchiseId===franchiseId);
 const count=s=>mine.filter(p=>p.rosterStatus===s).length,active=count('ROSTER'),open=ACTIVE_ROSTER_LIMIT-active;
 const box=(label,value,note)=>h('div',null,h('p',{class:'market-summary-label'},label),h('b',{class:'market-big'},value),h('p',{class:'muted cap'},note));
 return h('div',{class:'market-summary',role:'group','aria-label':'Your cap room, roster and bids'},
  box(index.season+(known&&cap.room<0?' over the cap':' cap room'),Money({value:known?Math.abs(cap.room):null}),known?[Money({value:cap.used}),' of ',Money({value:cap.limit}),' used']:'Cap figures aren’t complete'),
  box('Active roster',active+' of '+ACTIVE_ROSTER_LIMIT,(open>0?open+(open===1?' open spot':' open spots'):'Full: an add needs a drop')+' · IR '+count('INJURED_RESERVE')+' and taxi '+count('TAXI_SQUAD')+' don’t count'),
  box('Window','Blind bids · 9:00 AM ET','Runs Thursday to Sunday. First-come adds open after the Sunday run.'),
  box('Your bids',session().signedIn?h('a',{class:'ulink',href:'#/market/my-bids'},'My bids'):'Sign in to see',session().signedIn?'Only you can see them.':'Private to you.'));
}
export function VerifiedMarket(snapshot,franchiseId){
 const index=playerIndex(snapshot),watch=watchlist(franchiseId),releases=recentReleases(index,snapshot.transactions),releaseOf=new Map(releases.map(x=>[x.player.id,x.move]));
 let view='recent',pos='all',query='',sort='recentPPG',shown=size;
 const result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap',tabindex:'-1'}),more=h('div',{class:'player-more'});
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:()=>{result.querySelectorAll('[data-star]').forEach(b=>{const on=watch.has(b.dataset.star);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));});}});
 const pair=(games,ppg)=>games?h('span',{class:'market-period'},h('span',{class:'muted'},games+' · '),h('strong',null,points(ppg))):none('None');
 const two=(a,b)=>h('span',{class:'market-two'},a,h('small',null,b));
 const star={key:'watch',label:h('span',{role:'img','aria-label':'Watchlist'},'☆'),render:p=>StarButton(p,watch,()=>{if(view==='watch'){refresh();count.focus();}})};
 const name={key:'name',label:'Player',id0:true,render:p=>PlayerButton(p,open,{pos:true})};
 const action={key:'action',label:'Action',render:p=>h('button',{type:'button',class:'ubtn sm',disabled:!canStart(franchiseId),'aria-label':'Bid on '+playerName(p),'aria-describedby':'market-bid-note',on:{click:e=>openBidSheet({snapshot,franchiseId,playerId:p.id,opener:e.currentTarget})}},'Bid')};
 const recent={key:'recentPPG',label:two('Recent','games · PPG'),num:true,render:p=>pair(p.recentGames,p.recentPPG)},season={key:'ppg',label:two('Season','games · PPG'),num:true,render:p=>pair(p.games,p.ppg)};
 const columns=()=>view==='released'?[star,name,{key:'from',label:'Released by',render:p=>team(releaseOf.get(p.id).franchiseId)},{key:'when',label:'Released',render:p=>{const at=releaseOf.get(p.id).at*1000;return dateLabel(at)+', '+timeLabel(at);}},recent,season,action]
  :[star,name,recent,season,{key:'rank',label:two('Rank','season, position'),num:true,render:p=>p.pointsRank?p.pos+p.pointsRank.rank:none('No rank')},action];
 function refresh(){
  const list=freeAgentView(index,view,{pos,query,watched:watch.ids(),releases,sort});
  // Releases read newest first unless another order is picked.
  if(view==='released'&&sort==='recentPPG')list.sort((a,b)=>releaseOf.get(b.id).at-releaseOf.get(a.id).at||byName(a,b));
  const rows=list.slice(0,shown),total=index.players.filter(p=>!p.franchiseId).length;
  count.replaceChildren(h('b',null,list.length.toLocaleString('en-US')+' of '+total.toLocaleString('en-US')),' free agents'+({recent:' with a UPS score in the last four weeks',linebackers:' · linebackers with a UPS score in the last four weeks',kickers:' · kickers and punters with a UPS score in the last four weeks',released:' released by a UPS team in the last '+RELEASE_DAYS+' days',watch:' on your watchlist',every:''}[view])+(list.length>rows.length?' · first '+rows.length+' shown':''));
  result.replaceChildren(rows.length?DataTable({caption:'Free agent list',tableClass:'market-ledger',columns:columns(),rows}):Note(view==='watch'&&!query?'No free agents saved yet. Use the star next to a player to keep him here.':'No free agents match. Try “Every free agent” to search the whole list.'));
  more.replaceChildren(...(list.length>rows.length?[Button({label:'Show '+Math.min(size,list.length-rows.length)+' more',onClick:()=>{const from=shown;shown+=size;refresh();result.querySelectorAll('tbody tr')[from]?.querySelector('.fo-player')?.focus();}})]:[]));
 }
 const change=fn=>v=>{fn(v);shown=size;refresh();};
 const views=FREE_AGENT_VIEWS.map(([v,label])=>h('button',{type:'button',class:'market-preset','aria-pressed':String(v===view),on:{click:()=>pickView(v)}},label+(v==='released'?' ('+releases.length+')':'')));
 const pickView=change(v=>{view=v;views.forEach((b,i)=>b.setAttribute('aria-pressed',String(FREE_AGENT_VIEWS[i][0]===v)));});
 const position=toggles('Position',[['all','All'],...POSITIONS.map(p=>[p,p])],'all',change(v=>{pos=v;}));
 // Typing a name searches the whole free-agent list, whichever view is open, so a player without a score can still be found.
 const search=h('input',{class:'field',type:'search',id:'market-search',placeholder:'Any free agent',on:{input:e=>{const v=e.target.value;if(v.trim()&&view!=='every'&&view!=='watch')pickView('every');change(x=>{query=x;})(v);}}});
 const order=h('select',{class:'field',id:'market-sort',on:{change:e=>change(v=>{sort=v;})(e.target.value)}},[['recentPPG','Recent PPG'],['ppg','Season PPG'],['games','Season games'],['points','Season points'],['name','Name']].map(([v,t])=>h('option',{value:v},t)));
 refresh();
 return [h('div',{class:'market-toolbar'},position.node,h('div',{class:'fo-controls'},h('label',{class:'fo-field player-search',for:'market-search'},'Search',search),h('label',{class:'fo-field',for:'market-sort'},'Sort by',order))),
  h('p',{class:'market-bid-note',id:'market-bid-note'},actionNote(franchiseId)),
  h('div',{class:'market-workspace'},h('aside',{class:'market-side','aria-label':'Saved views'},h('h3',null,'Saved views'),...views,h('p',{class:'muted cap market-preset-note'},'Presets are filters you choose, not recommendations.')),h('div',{class:'market-results'},count,result,more)),
  Note('Recent is Weeks '+Math.max(1,index.through-3)+'–'+index.through+'. Games and ranks count only weeks a player was on a UPS active roster, so most free agents have none and a missing score is not a zero. NFL teams and injuries aren’t recorded here for free agents.')];
}
export const MarketBids=(snapshot,franchiseId)=>MyBids(snapshot,franchiseId);
/** Two rosters side by side with each player's real salary by season. No totals: cap answers come from Front Office. */
export function MarketTrades(snapshot,franchiseId){
 const index=playerIndex(snapshot),others=SIM_FRANCHISES.filter(f=>f.id!==franchiseId),seasons=[0,1,2].map(i=>index.season+i);
 let partner=others[0].id;const chosen={mine:[],theirs:[]},host=h('div',{class:'market-trade-content'});
 const deadline=snapshot.calendar?.rows.find(r=>r.key==='tradeDeadline'&&r.season===index.season)?.start??null,closed=deadline!==null&&index.snapshotDate>deadline;
 function side(key,id,title){
  const roster=index.players.filter(p=>p.franchiseId===id).sort((a,b)=>POSITIONS.indexOf(a.pos)-POSITIONS.indexOf(b.pos)||byName(a,b)),list=chosen[key];
  const select=h('select',{class:'field',id:'trade-'+key,on:{change:e=>{const p=index.byId.get(e.target.value);if(p){list.push(p);draw('#trade-'+key);}}}},h('option',{value:''},'Add a player'),roster.filter(p=>!list.includes(p)).map(p=>h('option',{value:p.id},playerName(p)+' · '+(p.pos??p.rawPos))));
  return h('section',{class:'market-trade-side'},h('h3',null,team(id)),h('label',{class:'fo-field',for:'trade-'+key},title,select),
   list.length?DataTable({caption:title,tableClass:'market-trade-table',columns:[{key:'name',label:'Player',id0:true,render:p=>PlayerButton(p,(x,opener)=>openPlayerProfile(x.id,opener,{snapshot}),{pos:true})},{key:'contract',label:'Contract',render:contractOf},...seasons.map((y,i)=>({key:'s'+i,label:String(y),num:true,render:p=>p.contract?.salarySchedule[i]!=null?Money({value:p.contract.salarySchedule[i]}):p.contract&&p.contract.endSeason<y?none('None'):Money({value:null})})),
     {key:'remove',label:h('span',{class:'sr-only'},'Remove'),render:p=>h('button',{type:'button',class:'ubtn sm','aria-label':'Remove '+playerName(p),on:{click:()=>{list.splice(list.indexOf(p),1);draw('#trade-'+key);}}},'Remove')}],rows:list}):Note('Nobody added yet.'));
 }
 function draw(focus){
  host.replaceChildren(h('div',{class:'market-trade-pair'},side('mine',franchiseId,'You send'),side('theirs',partner,'You receive')),
   h('p',{class:'market-bid-note',id:'trade-note'},closed?'Trading is closed for '+index.season+'. You can still compare here.':actionNote(franchiseId)),Button({label:'Review offer',variant:'pri',describedBy:'trade-note',disabled:closed||!canStart(franchiseId)||!chosen.mine.length||!chosen.theirs.length,
    onClick:e=>startAction({id:'trade_offer',opener:e.currentTarget,args:{to:partner,give:chosen.mine.map(p=>'P_'+p.id),get:chosen.theirs.map(p=>'P_'+p.id)}})}));
  if(focus)host.querySelector(focus)?.focus();
 }
 const pick=h('select',{class:'field',id:'trade-partner',on:{change:e=>{partner=e.target.value;chosen.theirs.length=0;draw();}}},others.map(f=>h('option',{value:f.id},f.name)));
 draw();
 return [closed?Note('The '+index.season+' trade deadline was '+snapshotDateLabel(deadline)+'.'):null,h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'trade-partner'},'Trade with',pick)),host].filter(Boolean);
}
/** Completed blind bids and first-come adds, newest first: one row a move. */
export const marketResults=transactions=>(transactions?.rows||[]).filter(r=>(r.kind==='blindBid'||r.kind==='freeAgent')&&r.added.length);
export function MarketResults(snapshot,franchiseId){
 const index=playerIndex(snapshot),names=new Map((snapshot.transactions?.players||[]).map(p=>[p.playerId,p.name])),all=marketResults(snapshot.transactions);
 let kind='all',who='all',shown=size;
 const result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'}),more=h('div',{class:'player-more'});
 const people=refs=>h('span',{class:'market-people'},refs.filter(r=>r[0]==='p').map(r=>{const id=r.slice(1),p=index.byId.get(id);return p?PlayerButton({...p,injury:null},(x,opener)=>openPlayerProfile(x.id,opener,{snapshot}),{pos:true}):h('span',null,names.get(id)??'MFL player '+id);}));
 function refresh(){
  const list=all.filter(r=>(kind==='all'||r.kind===kind)&&(who==='all'||r.franchiseId===who)),rows=list.slice(0,shown);
  count.textContent=list.length+(list.length===1?' completed move':' completed moves')+(list.length>rows.length?' · first '+rows.length+' shown':'');
  result.replaceChildren(rows.length?DataTable({caption:'Completed bids and adds',tableClass:'market-ledger',columns:[{key:'added',label:'Added',id0:true,render:r=>people(r.added)},{key:'team',label:'UPS team',render:r=>team(r.franchiseId)},{key:'how',label:'How',render:r=>r.kind==='blindBid'?'Blind bid':'First-come'},
    {key:'amount',label:'Bid',num:true,render:r=>r.amount===null?none(r.kind==='blindBid'?'Not recorded':'No bid'):Money({value:r.amount})},{key:'removed',label:'Dropped',render:r=>r.removed.length?people(r.removed):none('Nobody')},{key:'at',label:'When',render:r=>dateLabel(r.at*1000)+', '+timeLabel(r.at*1000)}],rows,mineKey:r=>who==='all'&&r.franchiseId===franchiseId}):Note('No completed moves match.'));
  more.replaceChildren(...(list.length>rows.length?[Button({label:'Show '+Math.min(size,list.length-rows.length)+' more',onClick:()=>{const from=shown;shown+=size;refresh();result.querySelectorAll('tbody tr')[from]?.querySelector('button')?.focus();}})]:[]));
 }
 const kinds=toggles('Type',[['all','All'],['blindBid','Blind bids'],['freeAgent','First-come adds']],'all',v=>{kind=v;shown=size;refresh();});
 const teams=h('select',{class:'field',id:'market-results-team',on:{change:e=>{who=e.target.value;shown=size;refresh();}}},[['all','All franchises'],...SIM_FRANCHISES.map(f=>[f.id,f.name])].map(([v,t])=>h('option',{value:v},t)));
 refresh();
 return [kinds.node,h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'market-results-team'},'UPS franchise',teams)),count,result,more,Note('Winning bids and completed adds this season. Bids that didn’t win aren’t shown.')];
}
