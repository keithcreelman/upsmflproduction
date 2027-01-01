// Every recorded move this season, newest first, and where each traded pick went. Read-only: nothing here makes a move.
import {viewState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell} from '../cell/cell.js';
import {Note} from '../../screens/shared.js';
import {franchiseById,SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {sectionHref} from '../kit/kit.js';
import {dateLabel,snapshotDateLabel} from '../../format/index.js';
import {MoveList,movesContext,startMoves} from '../moves/move_list.js';
export {pickLabel,moveTitle,moveLines,seenBy,unknownContracts} from './move_words.js';
const fname=id=>franchiseById(id).name;
/** Picks that changed hands, oldest trade first within each pick. */
export function tradedPicks(transactions,draft){
 const picks=new Map(),names=new Map(transactions.players.map(p=>['p'+p.playerId,p]));
 for(const row of [...transactions.rows].reverse()){
  if(row.kind==='draft'){const p=picks.get(row.removed[0]);if(p)p.selected=names.get(row.added[0]);continue;}
  if(row.kind!=='trade')continue;
  for(const [from,to,refs] of [[row.franchiseId,row.partnerId,row.removed],[row.partnerId,row.franchiseId,row.added]])for(const ref of refs){
   if(ref[0]!=='f'&&ref[0]!=='d')continue;
   if(!picks.has(ref))picks.set(ref,{ref,year:Number(ref.slice(1,5)),start:from,moves:[],selected:null});
   picks.get(ref).moves.push({at:row.at,to});
  }
 }
 const holders=new Map(draft.inventory.map(p=>['f'+p.year+'-'+p.round+'-'+p.originalFranchiseId,p.holderFranchiseId]));
 return [...picks.values()].map(p=>({...p,holder:p.moves.at(-1).to,agrees:p.ref[0]==='d'||holders.get(p.ref)===p.moves.at(-1).to})).sort((a,b)=>b.year-a.year||a.ref.localeCompare(b.ref));
}
const go=(area,section,text)=>h('a',{class:'ulink',href:sectionHref(area,section)},text);
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const field=(id,label,values,change,selected)=>h('label',{class:'fo-field',for:id},label,h('select',{class:'field',id,on:{change:e=>change(e.target.value)}},values.map(([v,t])=>h('option',{value:v,selected:v===selected},t))));
const teams=[['all','All franchises'],...SIM_FRANCHISES.map(f=>[f.id,f.name])];
/** The season's moves for the whole league: the same list as Front Office › Activity & History, which starts with one team. history: the seasons with who owned each franchise, or null
 *  when this copy has none; then there is no choosing by owner. */
export function VerifiedMoves(snapshot,viewingId,{history=null}={}){
 const t=snapshot.transactions,start=startMoves(''),kept=viewState('league:moves',start),d=movesContext(snapshot,viewingId),{node,note}=MoveList(d,{view:kept.now,home:'',history,save:v=>kept.put(v)});
 return h('section',{class:'mv-page','aria-labelledby':'moves-title'},
  h('h3',{id:'moves-title',class:'sr-only'},snapshot.season+' moves'),node,note,
  h('p',{class:'muted reading'},'Nothing is sent from this page. ',go('market','Trade war room','Trade war room'),' · ',go('front-office','Activity & History','Your team’s activity'),' · ',go('market','Free agents','Free agents')),
  h('details',null,h('summary',null,'What’s listed and what isn’t'),
   Note('Moves are from MFL’s transaction log, '+dateLabel(t.rows.at(-1).at*1000)+' to '+dateLabel(t.rows[0].at*1000)+'. They add up to the '+snapshotDateLabel(t.snapshotDate)+' rosters, the draft results and who holds every future pick.'),
   Note('The salary of a free agent added without a bid isn’t in that log. Losing waiver bids are never shown.'),
   Note('MFL logs a trade between two franchises at a time, so a three-team trade appears as separate trades, and a side can be empty.'),
   history?Note('A move belongs to whoever owned the franchise that season, from the league’s ownership register. This list covers '+snapshot.season+' only, so earlier owners aren’t listed.'):null,
   t.otherAuctionWins?Note('MFL also logged '+t.otherAuctionWins+' auction wins from '+snapshotDateLabel(t.otherAuctionFrom)+' to '+snapshotDateLabel(t.otherAuctionTo)+', outside both league auctions. None of those players joined a roster from them, so they are not listed.'):null,
   Note('Auction nominations and bids are not moves and are not listed.')));
}
export function VerifiedTradedPicks(snapshot,viewingId){
 const all=tradedPicks(snapshot.transactions,snapshot.draft),years=[...new Set(all.map(p=>p.year))];
 const kept=viewState('league:traded-picks',{year:years[0],who:'all'});let {year,who}=kept.now;
 const result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted'});
 const title=p=>p.ref[0]==='d'?'Pick '+p.ref.slice(6).replace('-','.'):'Round '+p.ref.slice(6,7);
 function refresh(){
  kept.put({year,who});
  const rows=all.filter(p=>p.year===year&&(who==='all'||p.start===who||p.moves.some(m=>m.to===who))),done=rows.some(p=>p.selected);
  count.textContent=rows.length?rows.length+(rows.length===1?' traded pick':' traded picks'):'No traded picks match these filters.';
  result.replaceChildren(...(rows.length?[DataTable({caption:year+' traded picks',tableClass:'dt-text tx-table',rows,mineKey:p=>who==='all'&&p.holder===viewingId,columns:[
   {key:'ref',label:year+' pick',id0:true,render:p=>h('span',null,title(p),h('small',{class:'muted gd-block'},(p.ref[0]==='d'?'First held by ':'Originally ')+fname(p.start)))},
   {key:'moves',label:'Trades',render:p=>h('ol',{class:'tx-path'},p.moves.map(m=>h('li',null,dateLabel(m.at*1000)+' to '+fname(m.to))))},
   done?{key:'selected',label:'Player selected',render:p=>p.selected?.name??'Not recorded'}:{key:'holder',label:'Holder now',render:p=>team(p.holder)}
  ]})]:[]));
 }
 refresh();
 return h('section',{'aria-labelledby':'traded-picks-title'},
  h('h3',{id:'traded-picks-title'},'Traded picks'),
  Note('Every pick traded since '+dateLabel(snapshot.transactions.rows.at(-1).at*1000)+', followed trade by trade. Holders as of '+snapshotDateLabel(snapshot.transactions.snapshotDate)+'.'),
  h('div',{class:'fo-controls'},field('verified-pick-year','Draft',years.map(y=>[String(y),String(y)]),v=>{year=Number(v);refresh();},String(year)),field('verified-pick-team','Franchise',teams,v=>{who=v;refresh();},who)),
  count,result,
  Note('A pick from the '+snapshot.season+' draft that was traded before this log begins starts with the franchise that held it then.'));
}
