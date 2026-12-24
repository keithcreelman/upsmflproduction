// Market with league data: the free-agent list, cap and roster context, trade planning and completed moves. Bids and offers start through
// startAction (kit/act.js); this file has no way to send.
import {todayOr,nowOr} from '../../data/today.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {Button} from '../controls/controls.js';
import {SIM_FRANCHISES,franchiseById} from '../../data/sim_franchises.js';
import {playerIndex,playerName,matchesPlayer,release} from '../../data/player_index.js';
import {rosterLimit,ofLimit} from '../../data/roster_limit.js';
import {POSITIONS,snapshotDateLabel,dateLabel,timeLabel,isAmount} from '../../format/index.js';
import {Note} from '../../screens/shared.js';
import {openPlayerProfile} from '../player/profile.js';
import {weeksText} from './as_of.js';
import {PlayerButton,StarButton,points,projectedCell,projectedNote,freeAgentScores,watchlist} from '../player/parts.js';
import {toggles} from '../player/browse.js';
import {actionNote,session,liveRead} from '../kit/act.js';
import {tradeWindow} from '../../data/trade_core.js';
import {easternDay} from '../../data/cap_team.js';
import {MyBids,bidGroups,bidCount} from '../market/bids.js';
import {AcquireButton,addsLine,watchAdds} from '../market/add.js';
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
/** Cap room and active roster, then what the open section needs: the trade deadline for trades, the bidding schedule for the rest. `cap` is the answer of capRoom() in src/data/cap_room.js; no cap math happens here. */
export function MarketSummary(snapshot,franchiseId,cap=null,section='Free agents'){
 const index=playerIndex(snapshot),known=cap!==null&&isAmount(cap.room)&&!cap.missing?.length,mine=index.players.filter(p=>p.franchiseId===franchiseId);
 const count=s=>mine.filter(p=>p.rosterStatus===s).length,active=count('ROSTER'),most=rosterLimit(snapshot),open=most.limit===null?null:most.limit-active;
 const box=(label,value,note)=>h('div',null,h('p',{class:'market-summary-label'},label),h('b',{class:'market-big'},value),h('p',{class:'muted cap'},note));
 const trades=section==='Trade war room',deadline=snapshot.calendar?.rows.find(r=>r.key==='tradeDeadline'&&r.season===index.season)?.start??null;
 const finals=snapshot.calendar?.rows.find(r=>r.key==='finals'&&r.season===index.season)?.start??null,over=finals!==null&&Date.parse(todayOr(snapshot.snapshotDate))>Date.parse(finals)+4*86400000;
 // The schedule is a standing fact; what is open right now comes only from the league's own answer.
 const usual='Blind bids run Thursday to Sunday at 9:00 AM ET. First-come adds open after the Sunday run.',moment=at=>dateLabel(at*1000)+', '+timeLabel(at*1000);
 const windowNow=h('span',null,'Thursday to Sunday'),windowNote=h('span',null,usual+' This is the usual schedule, not what is open now.');
 if(!trades&&!over)watchAdds(r=>{
  if(r.state!=='ready')return;const {window:w,closes,nextRunAt:run}=r.data,next=run?'Next run '+moment(run)+'.':'The next run isn’t known.';
  windowNow.textContent={bbid:'Blind bids open',fcfs:'First-come adds open'}[w]??'Closed right now';
  windowNote.textContent=w==='fcfs'?(closes?'Until '+moment(closes)+', or a player’s kickoff if that is sooner. ':'Until each player’s kickoff. ')+next:w==='bbid'?next+' First-come adds open after the Sunday run.':run?next:usual;
 });
 // The signed-in owner's own bids, as MFL has them. Nobody else's are ever asked for.
 const mineIn=session().signedIn&&session().fid===franchiseId,bidsNow=h('span',null,'My bids');
 if(!trades&&!over&&mineIn)liveRead('myBids').then(r=>{const g=bidGroups(r);if(g)bidsNow.textContent=bidCount(g);});
 // Trades: the league deadline, and after it the last day for rookies whose contracts are up. Both come from the league calendar.
 const tradeBox=()=>{
  const t=tradeWindow(snapshot),name=index.season+' trade deadline';if(t.state==='unknown'||deadline===null)return box(name,'Not available','The date isn’t on the league calendar here');
  if(t.unsure)return box(name,snapshotDateLabel(deadline),'Today, at a kickoff whose time isn’t known here. Treated as closed.');
  if(t.state==='open')return box(name,snapshotDateLabel(deadline),easternDay(nowOr(Date.now())/1000)===deadline?'Deadline today':'Offers must be accepted by then');
  const last=snapshot.calendar.rows.find(r=>r.season===index.season+1&&r.key==='tagDeadline')?.start??null,day=todayOr(snapshot.snapshotDate);
  if(t.state==='offseason')return last===null||day>last?box('Trades','Open','The '+index.season+' deadline has passed and trades are open again.'):box('Expired rookie trades',day===last?'Deadline today':snapshotDateLabel(last),'The last day to trade a player whose rookie contract is up. Other trades stay open.');
  return box(name,snapshotDateLabel(deadline),'Passed.'+(t.reopens?' Trades open again after the last game on '+snapshotDateLabel(t.reopens)+'.':''));
 };
 return h('div',{class:'market-summary'+(trades?' trades':''),role:'group','aria-label':trades?'Your cap room, roster and the trade deadline':'Your cap room, roster and bids'},
  box(index.season+(known&&cap.room<0?' over the cap':' cap room'),Money({value:known?Math.abs(cap.room):null}),known?[Money({value:cap.used}),' of ',Money({value:cap.limit}),' used']:'Cap figures aren’t complete'),
  box('Active roster',ofLimit(active,most),(open===null?most.why:open>0?open+(open===1?' open spot':' open spots'):'Full: an add needs a drop')+' · IR '+count('INJURED_RESERVE')+' and taxi '+count('TAXI_SQUAD')+' don’t count'),
  trades?tradeBox():[over?box('Window','Season over','Blind bids and first-come adds run during the season.'):box('Window',windowNow,windowNote),
  box('Your bids',session().signedIn?h('a',{class:'ulink',href:'#/market/my-bids'},bidsNow):'Sign in to see',session().signedIn?'Only you can see them.':'Private to you.')]);
}
export function VerifiedMarket(snapshot,franchiseId){
 const index=playerIndex(snapshot),watch=watchlist(franchiseId),releases=recentReleases(index,snapshot.transactions),releaseOf=new Map(releases.map(x=>[x.player.id,x.move]));
 let view='recent',pos='all',query='',sort='recentPPG',shown=size,adds=null,buttons=[];
 const result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap',tabindex:'-1'}),more=h('div',{class:'player-more'});
 const open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:()=>{result.querySelectorAll('[data-star]').forEach(b=>{const on=watch.has(b.dataset.star);b.textContent=on?'★':'☆';b.setAttribute('aria-pressed',String(on));});}});
 const pair=(games,ppg)=>games?h('span',{class:'market-period'},h('span',{class:'muted'},games+' · '),h('strong',null,points(ppg))):none('None');
 const star={key:'watch',label:h('span',{role:'img','aria-label':'Watchlist'},'☆'),render:p=>StarButton(p,watch,()=>{if(view==='watch'){refresh();count.focus();}})};
 const name={key:'name',label:'Player',id0:true,render:p=>PlayerButton(p,open,{pos:true})};
 const action={key:'action',label:'Action',render:p=>{const b=AcquireButton({snapshot,franchiseId,player:p,describedBy:'market-bid-note',read:adds});buttons.push(b);return h('span',{class:'market-act'},b.node,b.reason);}};
 const note=h('p',{class:'market-bid-note',id:'market-bid-note'}),say=()=>{note.textContent=[actionNote(franchiseId),addsLine(adds)].filter(Boolean).join(' ');};
 say();watchAdds(r=>{adds=r;buttons.forEach(b=>b.set(r));say();});
 const recent={key:'recentPPG',label:'Recent, '+weeksText(Math.max(1,index.through-3),index.through),sub:'games · PPG',num:true,render:p=>pair(p.recentGames,p.recentPPG)},season={key:'ppg',label:'Regular season',sub:'games · PPG',num:true,render:p=>pair(p.games,p.ppg)};
 const now=index.projections,proj=now?[{key:'projected',label:'Projected',sub:'Week '+now.week,num:true,render:p=>projectedCell(p.projected)}]:[];
 const total=index.everyoneThrough&&index.basis!=='everyone'?{key:'points',label:'Points',sub:'regular season',num:true,render:p=>p.points===null?none('None'):points(p.points)}
  :{key:'rank',label:'Rank',sub:'regular season',num:true,render:p=>p.pointsRank?p.pos+p.pointsRank.rank:none('No rank')};
 // On a phone the button comes right after the name, so nobody has to scroll sideways to bid.
 const phone=globalThis.innerWidth<600,placed=list=>phone?[name,action,star,...list.filter(c=>![name,action,star].includes(c))]:list;
 const columns=()=>placed(view==='released'?[star,name,{key:'from',label:'Released by',render:p=>team(releaseOf.get(p.id).franchiseId)},{key:'when',label:'Released',render:p=>{const at=releaseOf.get(p.id).at*1000;return dateLabel(at)+', '+timeLabel(at);}},...proj,recent,season,action]
  :[star,name,...proj,recent,season,total,action]);
 function refresh(){
  buttons=[];const list=freeAgentView(index,view,{pos,query,watched:watch.ids(),releases,sort});
  // Releases read newest first unless another order is picked.
  if(view==='released'&&sort==='recentPPG')list.sort((a,b)=>releaseOf.get(b.id).at-releaseOf.get(a.id).at||byName(a,b));
  const rows=list.slice(0,shown),total=index.players.filter(p=>!p.franchiseId).length;
  count.replaceChildren(h('b',null,list.length.toLocaleString('en-US')+' of '+total.toLocaleString('en-US')),' free agents'+({recent:' with a score in the last four weeks',linebackers:' · linebackers with a score in the last four weeks',kickers:' · kickers and punters with a score in the last four weeks',released:' released by a UPS team in the last '+RELEASE_DAYS+' days',watch:' on your watchlist',every:''}[view])+(list.length>rows.length?' · first '+rows.length+' shown':''));
  result.replaceChildren(rows.length?DataTable({caption:'Free agent list',tableClass:'market-ledger',columns:columns(),rows}):Note(view==='watch'&&!query?'No free agents saved yet. Use the star next to a player to keep him here.':'No free agents match. Try “Every free agent” to search the whole list.'));
  more.replaceChildren(...(list.length>rows.length?[Button({label:'Show '+Math.min(size,list.length-rows.length)+' more',onClick:()=>{const from=shown;shown+=size;refresh();result.querySelectorAll('tbody tr')[from]?.querySelector('.fo-player')?.focus();}})]:[]));
 }
 const change=fn=>v=>{fn(v);shown=size;refresh();};
 const views=FREE_AGENT_VIEWS.map(([v,label])=>h('button',{type:'button',class:'market-preset','aria-pressed':String(v===view),on:{click:()=>pickView(v)}},label+(v==='released'?' ('+releases.length+')':'')));
 const pickView=change(v=>{view=v;views.forEach((b,i)=>b.setAttribute('aria-pressed',String(FREE_AGENT_VIEWS[i][0]===v)));});
 const position=toggles('Position',[['all','All'],...POSITIONS.map(p=>[p,p])],'all',change(v=>{pos=v;}));
 // Typing a name searches the whole free-agent list, whichever view is open, so a player without a score can still be found.
 const search=h('input',{class:'field',type:'search',id:'market-search',placeholder:'Any free agent',on:{input:e=>{const v=e.target.value;if(v.trim()&&view!=='every'&&view!=='watch')pickView('every');change(x=>{query=x;})(v);}}});
 const order=h('select',{class:'field',id:'market-sort',on:{change:e=>change(v=>{sort=v;})(e.target.value)}},[['recentPPG','Recent PPG'],...(now?[['projected','Projected, Week '+now.week]]:[]),['ppg','Regular-season PPG'],['games','Regular-season games'],['points','Regular-season points'],['name','Name']].map(([v,t])=>h('option',{value:v},t)));
 refresh();
 return [h('div',{class:'market-toolbar'},position.node,h('div',{class:'fo-controls'},h('label',{class:'fo-field player-search',for:'market-search'},'Search',search),h('label',{class:'fo-field',for:'market-sort'},'Sort by',order))),
  note,
  h('div',{class:'market-workspace'},h('aside',{class:'market-side','aria-label':'Saved views'},h('h3',null,'Saved views'),...views,h('p',{class:'muted cap market-preset-note'},'Presets are filters you choose, not recommendations.')),h('div',{class:'market-results'},count,result,more)),
  Note('Recent is '+weeksText(Math.max(1,index.through-3),index.through)+'. Regular season is '+weeksText(1,index.regularThrough)+'. '+(freeAgentScores(index)??'Games and ranks count only weeks a player was on a UPS active roster, so most free agents have none.')+' A missing score is not a zero.'),now?Note(projectedNote(index)):null].filter(Boolean);
}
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
