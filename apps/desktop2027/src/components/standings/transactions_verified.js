// Every recorded move this season, newest first, and where each traded pick went. Read-only: nothing here makes a move.
import {viewState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell,PositionChip} from '../cell/cell.js';
import {playerIndex} from '../../data/player_index.js';
import {openPlayerProfile} from '../player/profile.js';
import {Note} from '../../screens/shared.js';
import {franchiseById,SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {tradeStories,StoryLinks} from './center_mentions.js';
import {sectionHref} from '../kit/kit.js';
import {ownersIn} from '../league/move_owners.js';
import {amountOrUnknown,dateLabel,timeLabel,position,snapshotDateLabel} from '../../format/index.js';
const size=50;
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
export const CATEGORIES=Object.freeze([['all','All moves'],['trade','Trades'],['blindBid','Blind bids won'],['freeAgent','Free agents and releases'],['auction','Auction wins'],['draft','Draft selections'],['lists','IR and taxi squad'],['commissioner','Commissioner roster entries']]);
const GROUP={freeAgentAuction:'auction',expiredRookieAuction:'auction',ir:'lists',taxi:'lists'};
const inCategory=(row,c)=>c==='all'?row.kind!=='commissioner':(GROUP[row.kind]??row.kind)===c;
const month=at=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'numeric'}).format(new Date(at*1000));
const fname=id=>franchiseById(id).name;
export function pickLabel(ref){
 const [year,round,rest]=ref.slice(1).split('-');
 return ref[0]==='d'?year+' pick '+round+'.'+rest:year+' Round '+round+' pick ('+fname(rest)+')';
}
export function moveTitle(row){
 const {kind,added,removed}=row,money=row.amount===null?'':' · '+amountOrUnknown(row.amount);
 if(kind==='trade')return 'Trade with '+fname(row.partnerId);
 if(kind==='blindBid')return 'Blind bid won'+money;
 if(kind==='freeAgentAuction')return 'Free Agent Auction win'+money;
 if(kind==='expiredRookieAuction')return 'Expired Rookie Auction win'+money;
 if(kind==='draft')return 'Rookie Draft · '+pickLabel(removed[0]);
 if(kind==='ir')return 'Injured reserve';
 if(kind==='taxi')return 'Taxi squad';
 if(kind==='commissioner')return 'Commissioner roster entry';
 return added.length&&removed.length?'Free agent added, player released':added.length?'Free agent added':'Player released';
}
/** [label, refs] pairs. An empty trade side is said to be empty, never guessed. */
export function moveLines(row){
 const words={trade:['Received','Sent'],draft:['Selected',null],ir:['Placed on IR','Activated'],taxi:['Moved to taxi','Promoted']}[row.kind]??['Added',row.kind==='commissioner'?'Removed':'Released'];
 return [[words[0],row.added],[words[1],row.removed]].filter(([label,refs])=>label&&(refs.length||row.kind==='trade'));
}
/** The same trade read from the other side, so a franchise's own list always says what it sent and received. */
export const seenBy=(row,id)=>row.kind==='trade'&&row.partnerId===id?{...row,franchiseId:id,partnerId:row.franchiseId,added:row.removed,removed:row.added}:row;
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
const SIGNED=['blindBid','freeAgent','freeAgentAuction','expiredRookieAuction','draft'];
/** Players this move signed who are on that team now with no contract on record. Their terms are never worked out from anything else. */
export const unknownContracts=(row,known)=>SIGNED.includes(row.kind)?row.added.filter(x=>x[0]==='p').map(x=>known.get(x.slice(1))).filter(p=>p&&p.franchiseId===row.franchiseId&&!p.contract):[];
const etDay=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date(at*1000));
const go=(area,section,text)=>h('a',{class:'ulink',href:sectionHref(area,section)},text);
const team=id=>FranchiseCell({franchise:franchiseById(id)});
const field=(id,label,values,change,selected)=>h('label',{class:'fo-field',for:id},label,h('select',{class:'field',id,on:{change:e=>change(e.target.value)}},values.map(([v,t])=>h('option',{value:v,selected:v===selected},t))));
const teams=[['all','All franchises'],...SIM_FRANCHISES.map(f=>[f.id,f.name])];
/** history: the seasons with who owned each franchise, or null when this copy has none; then there is no owner filter. */
export function VerifiedMoves(snapshot,viewingId,{history=null}={}){
 const t=snapshot.transactions,known=playerIndex(snapshot)?.byId??new Map(),names=new Map(t.players.map(p=>['p'+p.playerId,p]));
 const owners=history?ownersIn(history,snapshot.season):[];
 const kept=viewState('league:moves',{category:'all',team1:'all',owner:'all',when:'all',query:'',page:0});let {category,team1,owner,when,query,page}=kept.now;if(owner!=='all'&&!owners.some(o=>o.id===owner))owner='all';
 const label=ref=>ref[0]==='p'?names.get(ref).name??'Name not listed':ref[0]==='m'?amountOrUnknown(Number(ref.slice(1)))+' in traded salary':pickLabel(ref);
 const item=ref=>{const p=ref[0]==='p'?names.get(ref):null;return h('li',null,p&&position(p.position)?[PositionChip(p.position),' ']:null,p&&known.has(p.playerId)?h('button',{type:'button',class:'ubtn fo-player tx-player',on:{click:e=>openPlayerProfile(p.playerId,e.currentTarget,{snapshot})}},label(ref)):label(ref));};
 const text=new Map(t.rows.map(r=>[r,[fname(r.franchiseId),r.partnerId?fname(r.partnerId):'',...[...r.added,...r.removed].flatMap(x=>[label(x),x[0]==='p'?x.slice(1):''])].join(' ').toLowerCase()]));
 const result=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted'}),pager=h('div',{class:'fo-controls'});
 const columns=[
  {key:'at',label:'Date',render:r=>h('span',{class:'tx-when'},dateLabel(r.at*1000),h('small',{class:'muted gd-block'},timeLabel(r.at*1000)))},
  {key:'franchiseId',label:'Franchise',id0:true,render:r=>team(r.franchiseId)},
  {key:'kind',label:'Move',render:r=>h('div',{class:'tx-move'},h('strong',null,moveTitle(r)),
   moveLines(r).map(([word,refs])=>h('div',{class:'tx-line'},h('span',{class:'muted'},word),refs.length?h('ul',null,refs.map(item)):h('span',null,'Nothing recorded'))),
   unknownContracts(r,known).length?h('small',{class:'gd-block'},'Contract details unavailable'):null,r.kind==='trade'?StoryLinks(tradeStories(snapshot.center,{day:etDay(r.at),teams:[r.franchiseId,r.partnerId],players:[...r.added,...r.removed].filter(x=>x[0]==='p').map(x=>names.get(x).name).filter(Boolean)})):null,
   r.byCommissioner&&r.kind!=='commissioner'?h('small',{class:'muted gd-block'},'Entered by the commissioner'):null)}
 ];
 const step=(word,off,by)=>h('button',{class:'ubtn',type:'button',disabled:off,on:{click:()=>{page+=by;refresh();pager.querySelector('button:not(:disabled)')?.focus();}}},word);
 function refresh(){
  kept.put({category,team1,owner,when,query,page});
  const has=(r,id)=>id==='all'||r.franchiseId===id||r.partnerId===id,mine=owner==='all'?'all':owners.find(o=>o.id===owner).franchiseId,who=mine==='all'?team1:mine;   // read from the owner's side
  const rows=t.rows.filter(r=>inCategory(r,category)&&has(r,team1)&&has(r,mine)&&(when==='all'||month(r.at)===when)&&(!query||text.get(r).includes(query))).map(r=>who==='all'?r:seenBy(r,who));
  const last=Math.max(0,Math.ceil(rows.length/size)-1);page=Math.min(page,last);const start=page*size;
  count.textContent=rows.length?rows.length.toLocaleString('en-US')+(rows.length===1?' move':' moves')+' · '+(start+1)+'–'+Math.min(start+size,rows.length)+' shown, newest first':'No moves match these filters.';
  result.replaceChildren(...(rows.length?[DataTable({caption:'Recorded league moves',tableClass:'dt-text tx-table',rows:rows.slice(start,start+size),columns,mineKey:r=>who==='all'&&[r.franchiseId,r.partnerId].includes(viewingId)})]:[]));
  pager.hidden=last===0;
  pager.replaceChildren(step('Newer moves',page===0,-1),h('span',null,'Page '+(page+1)+' of '+(last+1)),step('Older moves',page===last,1));
 }
 const change=set=>v=>{set(v);page=0;refresh();},months=[...new Set(t.rows.map(r=>month(r.at)))];
 refresh();
 const entries=t.rows.filter(r=>r.kind==='commissioner').length;
 return h('section',{'aria-labelledby':'moves-title'},
  h('h3',{id:'moves-title'},snapshot.season+' moves'),
  Note('From MFL’s transaction log, '+dateLabel(t.rows.at(-1).at*1000)+' to '+dateLabel(t.rows[0].at*1000)+'.'),
  h('div',{class:'fo-controls'},
   h('label',{class:'fo-field',for:'verified-move-search'},'Search player, pick or franchise',h('input',{class:'field',type:'search',id:'verified-move-search',value:query,on:{input:e=>change(v=>{query=v.trim().toLowerCase();})(e.target.value)}})),
   field('verified-move-category','Type',CATEGORIES,change(v=>{category=v;}),category),
   field('verified-move-team','Franchise',teams,change(v=>{team1=v;}),team1),
   owners.length?field('verified-move-owner','Owner in '+snapshot.season,[['all','All owners'],...owners.map(o=>[o.id,o.label])],change(v=>{owner=v;}),owner):null,
   field('verified-move-month','Month',[['all','All months'],...months.map(m=>[m,MONTHS[m-1]])],change(v=>{when=v;}),when)),
  count,result,pager,
  Note('Contract terms are not in this log, and neither is the salary of a free agent added without a bid. Losing blind bids are never shown.'),
  h('p',{class:'muted reading'},'Nothing is sent from this page. ',go('market','Trade war room','Trade war room'),' · ',go('front-office','Decisions & Cap Plan','Contract decisions'),' · ',go('market','Free agents','Free agents')),
  h('details',null,h('summary',null,'What’s listed and what isn’t'),
   Note('The moves add up to the '+snapshotDateLabel(t.snapshotDate)+' rosters, the draft results and who holds every future pick.'),
   Note('MFL logs a trade between two franchises at a time, so a three-team trade appears as separate trades, and a side can be empty.'),
   owners.length?Note('A move belongs to whoever owned the franchise that season, from the league’s ownership register. This log covers '+snapshot.season+' only, so earlier owners aren’t listed.'):null,
   entries?Note(entries+' commissioner roster entries, mostly a player removed and put straight back, are under their own type instead of All moves.'):null,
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
