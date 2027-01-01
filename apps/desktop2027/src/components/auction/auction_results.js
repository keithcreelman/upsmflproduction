// Auctions › Results: My results, League results and Auction summary. Facts only. The winning bid is the auction's own record and never changes; the contract
// it started with, a longer contract chosen later and each year's salary are separate facts in separate columns. No grades and no advice.
import {viewState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {PositionChip} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {Label} from '../label/label.js';
import {Note} from '../../screens/shared.js';
import {csvText} from '../../screens/statistics.js';
import {StackTable,saveFile,search,select,teams} from '../draft/bits.js';
import {sectionHref} from '../kit/kit.js';
import {searchKey} from '../../data/player_index.js';
import {AUCTION_HISTORY} from '../../data/auction_history.js';
import {AUCTION_RULES} from '../../live_rooms/rules.js';
import {rookiePast} from '../../live_rooms/auction_facts.js';
import {dayAndTime} from '../../live_rooms/auction_parts.js';
import {todayOr} from '../../data/today.js';
import {POSITIONS,snapshotDateLabel,weekdayDateLabel,plural,moneyExact} from '../../format/index.js';
import {auctionHref} from './auction_head.js';
import {ownOr,tabFor} from '../kit/own.js';
import {totals,byTeam,byPosition,byDay} from './auction_model.js';
import {afterWin,contractsById,nominationRows,seasonRows} from './auction_past.js';
import {Bars,SectionHead,dash,fname,inOrder,kv,link,pill,playerCell,quiet,teamLink} from './auction_bits.js';

const IDS=teams.map(([id])=>id),FULL='1-year Auction',shortDay=at=>dayAndTime(at*1000).replace(/^\w+ /,'').replace(/,.*/,''),money=v=>v===null?'Not available':moneyExact(v),known=v=>v===null?quiet('Not available'):Money({value:v});
/** The three views, each with its own address. My results comes first when somebody is signed in. */
export const RESULTS=Object.freeze(['My results','League results','Auction summary']);
export const ResultTabs=(section,event,id)=>h('nav',{class:'fo-nav kit-tabs ar-subtabs','aria-label':'Results'},RESULTS.map((s,i)=>h('a',{class:'ubtn',href:auctionHref(s,event),'aria-current':s===section?'page':null,'data-fk':'sub:'+i},tabFor(id)(s),i?null:h('small',null,'default when signed in'))));
/** The same table on a wide screen and as labeled lines on a phone, sorted from its headings or from one list. */
function sortList(id,options,sort,change){return select(id,'Sort',options.map(([k,t])=>[k,t]),options.some(([k])=>k===sort.key+':'+sort.dir)?sort.key+':'+sort.dir:'',v=>{const [key,dir]=v.split(':');change({key,dir});});}
const focusSort=(node,key)=>node.querySelector('.sortbtn[data-k="'+key+'"]')?.focus();
/** Where an expired rookie came from and what he cost before: {from, salary}. Each null when it isn't on record. */
const rookieOf=(snapshot,replay)=>id=>replay?rookiePast(replay.era.pool,snapshot.season,snapshot.draft?.history,id):{from:null,salary:null};
function retention(snapshot){
 const end=snapshot.calendar?.rows.find(r=>r.season===snapshot.season&&r.key==='freeAgentAuction')?.end??null,over=!!end&&end<todayOr(snapshot.snapshotDate);
 return {over,long:'To FA Auction close'+(over?' (ended '+snapshotDateLabel(end).replace(/, \d{4}$/,'')+')':end?'':' (date not set)'),short:over?'Ended '+snapshotDateLabel(end).replace(/, \d{4}$/,''):'Until the FA Auction closes'};
}

// ---------- my results ----------
export function MyResults({snapshot,id,event,wins,replay}){
 const contracts=contractsById(snapshot),faa=event==='faa',from=rookieOf(snapshot,replay),kept=retention(snapshot),year=snapshot.season,out=h('div',{class:'ar-block'}),head=h('div',null),all=wins.map(w=>({...w,after:afterWin(w,{snapshot,contracts}),from:faa?null:from(w.playerId).from}));
 const memory=viewState('auction:mine:'+event,{who:id,pos:'all',here:false,query:'',sort:{key:'amount',dir:'desc'}});let {who,pos,here,query,sort}=memory.now;
 const value={name:r=>r.name,at:r=>r.at,amount:r=>r.amount,total:r=>r.after.total,from:r=>r.from?fname(r.from):null},mine=()=>all.filter(r=>r.franchiseId===who);
 const Later=r=>r.after.state==='left'?quiet('Left the roster'):r.after.state==='again'&&!faa?'Acquired again later'+/( by .+| as .+| in .+)?$/.exec(r.after.election.replace('Left, then acquired again',''))[0]+'; now '+money(r.after.salaryNow):r.after.election;
 const Schedule=r=>r.after.schedule?r.after.schedule.map(v=>moneyExact(v)).join(' · '):dash(r.after.state==='left'?'Not on this roster now':'A different contract now');
 const columns=[{key:'name',label:'Player',id0:true,sortable:true,render:r=>playerCell(r,snapshot)},...(faa?[]:[{key:'from',label:'Expired from',sortable:true,render:r=>r.from?fname(r.from):quiet('Not available')}]),{key:'at',label:'Won',num:true,sortable:true,render:r=>shortDay(r.at)},{key:'amount',label:'Winning bid',num:true,sortable:true,render:r=>h('b',null,known(r.amount))},{key:'first',label:'Initial contract',render:()=>FULL},
  ...(faa?[]:[{key:'kept',label:'Retention',render:()=>quiet(kept.long)}]),{key:'later',label:faa?'Later election':'Later election or status',render:Later},
  ...(faa?[{key:'schedule',label:'Salary schedule from '+year,render:Schedule},{key:'total',label:'Total value',num:true,sortable:true,render:r=>r.after.total===null?dash(r.after.state==='left'?'Not on this roster now':'Not available'):known(r.after.total)}]
   :[{key:'schedule',label:'Salary now',sub:'as of '+snapshotDateLabel(snapshot.contracts?.snapshotDate??snapshot.snapshotDate),render:r=>r.after.state==='again'?known(r.after.salaryNow):Schedule(r)}])].map(c=>c.sortable?{...c,sortValue:()=>0}:c);
 const shown=()=>inOrder(mine().filter(r=>(pos==='all'||r.pos===pos)&&(!here||r.after.state!=='left')&&(!query||searchKey(r.name).includes(query))),sort,value,(a,b)=>b.amount-a.amount||a.at-b.at);
 const save=()=>saveFile('ups-'+year+'-'+(faa?'free-agent':'expired-rookie')+'-auction-'+who+'.csv',csvText([['Player','Position',...(faa?[]:['Expired from']),'Won','Winning bid','Initial contract','Later election or status','Salary by year from '+year,'Total value'],...shown().map(r=>[r.name,r.pos,...(faa?[]:[r.from?fname(r.from):null]),snapshotDateLabel(dateIn(r.at)),r.amount,FULL,r.after.election,r.after.schedule?.join(' / ')??null,r.after.total])]));
 const tools=h('div',{class:'ar-tools'}),filters=h('div',{class:'ar-pills',role:'group','aria-label':'Show'}),order=h('div',{class:'ar-order'});
 function draw(focus){
  memory.put({who,pos,here,query,sort});
  const rows=mine(),t=totals(rows),list=shown(),back=focus??(tools.contains(document.activeElement)?document.activeElement.dataset.fk:null);
  head.replaceChildren(SectionHead(ownOr(who,'My results','Results for this team'),fname(who)+' · '+plural(t.won,'player')+' won · '+(t.won?money(t.spent):moneyExact(0))+' in winning bids'));
  filters.replaceChildren(pill('mine:all','All · '+rows.length,!here,()=>{here=false;draw();}),pill('mine:here','Still on roster · '+rows.filter(r=>r.after.state!=='left').length,here,()=>{here=!here;draw();}));
  order.replaceChildren(sortList('mine-sort',[['amount:desc','Winning bid'],['at:asc','Day won'],['name:asc','Player'],...(faa?[['total:desc','Total value']]:[['from:asc','Expired from']])],sort,s=>{sort=s;draw();order.querySelector('select').focus();}));
  out.replaceChildren(list.length?StackTable({caption:fname(who)+' auction wins',rows:list,sort,onSort:s=>{sort=s;draw();focusSort(out,s.key);},rowClass:r=>r.after.state==='left'?'ar-gone':null,columns}):h('p',{class:'muted'},rows.length?'No players match.':fname(who)+' won nobody in this auction.'));
  if(back)tools.querySelector('[data-fk="'+back+'"]')?.focus();
 }
 tools.append(search('mine-find','Player',v=>{query=v;draw();},query),filters,select('mine-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,v=>{pos=v;draw();}),select('auction-team','Team',teams,who,v=>{who=v;draw();}),h('span',{class:'ar-grow'}),order,h('button',{type:'button',class:'ubtn sm','data-fk':'mine:csv',on:{click:save}},'Export CSV'));
 draw();
 return [h('section',{class:'ar-block'},head,tools,out,h('p',{class:'ar-foot'},'The winning bid is the auction’s record and never changes. The first contract, a later choice and the salaries are separate facts, from the contracts MFL lists on '+snapshotDateLabel(snapshot.contracts?.snapshotDate??snapshot.snapshotDate)+', so a front-loaded contract can start above the winning bid. “Left the roster” doesn’t mean nothing happened later: see ',link('Activity & history',sectionHref('front-office','Activity & History')),'. '+(faa?'Longer contracts are chosen in ':'A win stays on record even if he left and came back. Longer contracts are chosen in '),link('Decisions & Cap Plan',sectionHref('front-office','Decisions & Cap Plan')),'.'))];
}
const dateIn=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date(at*1000));

// ---------- league results ----------
const PAGE=40;
export function LeagueResults({snapshot,id,event,wins,replay}){
 const faa=event==='faa',rows=byTeam(wins,IDS),some=rows.filter(r=>r.won),t=totals(wins),kept=retention(snapshot),past=rookieOf(snapshot,replay),all=wins.map(w=>faa?w:{...w,...past(w.playerId)}),back=r=>!faa&&r.from===r.franchiseId;
 const memory=viewState('auction:all:'+event,{who:'all',pos:'all',query:'',shown:PAGE,only:false,sort:{key:'amount',dir:'desc'}});let {who,pos,query,shown,only,sort}=memory.now;
 const out=h('div',{class:'ar-block'}),note=h('span',{role:'status',class:'ar-note'}),filters=h('div',{class:'ar-pills',role:'group','aria-label':'Show'}),order=h('div',{class:'ar-order'}),value={name:r=>r.name,pos:r=>r.pos,team:r=>fname(r.franchiseId),amount:r=>r.amount,at:r=>r.at,from:r=>r.from?fname(r.from):null,salary:r=>r.salary??null};
 const bars=(list,text)=>Bars(list.map(r=>({label:fname(r.franchiseId),value:r.spent,text:text(r),mine:r.franchiseId===id})),'Winning bids by franchise');
 const columns=(faa?[{key:'name',label:'Player',id0:true,sortable:true,render:r=>playerCell(r,snapshot,{place:false})},{key:'pos',label:'Pos',sortable:true,render:r=>r.pos??quiet('Not listed')},{key:'team',label:'Won by',sortable:true,render:r=>teamLink(r.franchiseId)},{key:'at',label:'Won',num:true,sortable:true,render:r=>shortDay(r.at)}]
  :[{key:'name',label:'Player',id0:true,sortable:true,render:r=>playerCell(r,snapshot)},{key:'from',label:'Expired from',sortable:true,render:r=>r.from?fname(r.from):quiet('Not available')},{key:'salary',label:'Prior rookie salary',num:true,sortable:true,render:r=>r.salary===null||r.salary===undefined?quiet('Not available'):Money({value:r.salary})},{key:'team',label:'Won by',sortable:true,render:r=>h('span',{class:'ar-wonby'},teamLink(r.franchiseId),back(r)?h('span',{class:'state actual'},'Original franchise'):null)},{key:'at',label:'Won',num:true,sortable:true,render:r=>shortDay(r.at)}])
  .concat([{key:'amount',label:'Winning bid',num:true,sortable:true,render:r=>h('b',null,known(r.amount))}],faa?[]:[{key:'kept',label:'Retention',render:()=>quiet(kept.short)}]).map(c=>c.sortable?{...c,sortValue:()=>0}:c);
 function draw(focus){
  memory.put({who,pos,query,shown,only,sort});
  const list=inOrder(all.filter(r=>(who==='all'||r.franchiseId===who)&&(pos==='all'||r.pos===pos)&&(!only||back(r))&&(!query||searchKey(r.name+' '+fname(r.franchiseId)).includes(query))),sort,value,(a,b)=>a.at-b.at),page=list.slice(0,shown),rest=list.length-page.length;
  note.textContent=(list.length===all.length?'all ':'')+plural(list.length,'player')+(faa?'':' won · '+money(totals(list).spent)+' in winning bids')+(rest?' · first '+page.length+' shown':'');
  if(!faa)filters.replaceChildren(pill('all:all','All · '+all.length,!only,()=>{only=false;draw('all:all');}),pill('all:back','Original franchise · '+all.filter(back).length,only,()=>{only=!only;draw('all:back');}));
  order.replaceChildren(sortList('all-sort',[['amount:desc','Winning bid'],['at:asc','Day won'],['name:asc','Player'],['team:asc','Won by']],sort,s=>{sort=s;draw();order.querySelector('select').focus();}));
  out.replaceChildren(...[page.length?StackTable({caption:'Every player won',rows:page,sort,onSort:s=>{sort=s;shown=PAGE;draw();focusSort(out,s.key);},mineKey:r=>r.franchiseId===id,columns}):h('p',{class:'muted'},'No players match.'),
   rest?h('div',{class:'player-more'},h('button',{type:'button',class:'ubtn',on:{click:()=>{const at=shown;shown+=PAGE;draw();out.querySelectorAll('tbody tr')[at]?.querySelector('button')?.focus();}}},'Show '+Math.min(PAGE,rest)+' more')):null].filter(Boolean));
  if(focus)filters.querySelector('[data-fk="'+focus+'"]')?.focus();
 }
 const set=fn=>v=>{fn(v);shown=PAGE;draw();},title=SectionHead(faa?'All acquisitions':'League results');title.append(note);
 const list=h('section',{class:'ar-block'},title,h('div',{class:'ar-tools'},search('auction-search','Player or franchise',set(v=>{query=v;}),query),faa?null:filters,select('auction-won-by','Won by',[['all','All franchises'],...teams],who,set(v=>{who=v;})),select('auction-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,set(v=>{pos=v;})),h('span',{class:'ar-grow'}),order),out,
  h('p',{class:'ar-foot'},faa?'Winning bids only. Later contracts are in each player’s own history.':'“Original franchise” means the team he expired from won him back, on the same terms as anyone. The record of the win isn’t rewritten.'));
 draw();
 const compare=h('section',{class:'ar-block'},SectionHead('Franchise comparison','sortable · franchise names open the franchise'),StackTable({caption:'Auction results by franchise',rows,sort:{key:'spent',dir:'desc'},mineKey:r=>r.franchiseId===id,columns:[{key:'team',label:'Franchise',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>teamLink(r.franchiseId)},{key:'won',label:'Players won',num:true,sortable:true},{key:'spent',label:'Winning bids',num:true,sortable:true,render:r=>known(r.spent)},{key:'average',label:'Average bid',num:true,sortable:true,render:r=>r.won?r.average===null?quiet('Not available'):Money({value:Math.round(r.average)}):dash('Won nobody')}]}));
 if(faa)return [h('div',{class:'ar-half'},h('section',{class:'ar-block'},SectionHead('Winning bids by franchise',snapshot.season+' · sorted by total',Label({family:'data',value:'actual'})),bars(rows,r=>money(r.spent)),h('p',{class:'ar-foot'},'Totals of winning bids only. They are not cap room, contract value or a ranking of teams.')),compare),list];
 const opened=nominationRows(replay,'era'),again=all.filter(back).length,last=Math.max(...wins.map(w=>w.at));
 return [h('div',{class:'ar-split'},list,h('aside',{class:'ar-side'},h('section',null,SectionHead('Winning bids by franchise',String(snapshot.season),Label({family:'data',value:'actual'})),bars(some,r=>money(r.spent)+' · '+r.won),h('p',{class:'ar-foot'},'Bar: total winning bids. The figure after it is players won. Franchises that won nobody aren’t listed. Totals only, not a ranking.')),
  h('section',null,SectionHead('Key facts'),kv([['Pool',replay?String(replay.era.pool.length):'Not available'],['Nominated',opened?opened.length+' · by '+plural(new Set(opened.map(r=>r[2])).size,'franchise'):'Not available'],['Back to the original franchise',replay?String(again):'Not available'],['Last player auction resolved',dayAndTime(last*1000)],['Winning bids in all',money(t.spent)]]),h('p',null,link('Auction summary →',auctionHref('Auction summary',event)))))),compare];
}

// ---------- auction summary ----------
export function Summary({snapshot,id,event,wins,replay,both}){
 const faa=event==='faa',rules=AUCTION_RULES[event],t=totals(wins),opened=nominationRows(replay,event),missing=opened?opened.length-t.won:null,open=moneyExact(rules.opening),atOpening=wins.filter(w=>w.amount===rules.opening).length,last=Math.max(...wins.map(w=>w.at)),x=snapshot.transactions,e=replay?.events[event];
 const seasons=seasonRows({history:AUCTION_HISTORY,season:snapshot.season,wins:both,replay}).reverse(),positions=byPosition(wins,POSITIONS),days=byDay(wins),top=wins.filter(r=>r.amount!==null).sort((a,b)=>b.amount-a.amount||a.at-b.at).slice(0,10);
 const tile=(k,v)=>h('div',null,h('dt',null,k),h('dd',null,v)),finalAt=e&&(faa?weekdayDateLabel(e.lastNominationDay).replace(/, \d{4}$/,'').replace(',',''):dayAndTime(e.opensAt*1000+rules.windows*rules.window));
 return [h('dl',{class:'ar-tiles'},faa?null:tile('Pool',replay?String(replay.era.pool.length):'Not available'),tile('Nominations',opened?String(opened.length):'Not available'),tile('Players won',String(t.won)),tile('Winning bids, total',money(t.spent)),tile('Won at '+open,atOpening+' of '+t.won)),
  h('div',{class:'ar-half'},h('section',{class:'ar-block'},SectionHead('Timeline'),kv([['First nomination',opened?.length?dayAndTime(opened[0][0]*1000):'Not available'],[faa?'Final nomination day':'Final nomination window ended',finalAt??'Not available'],['Last player auction resolved',dayAndTime(last*1000)],['Highest winning bid',t.top?t.top.name+' · '+money(t.top.amount)+' · '+fname(t.top.franchiseId):'Not available'],['Average winning bid',t.average===null?'Not available':moneyExact(Math.round(t.average))]]),
    missing?h('p',{class:'ar-foot'},plural(missing,'nomination')+(missing===1?' has':' have')+' no recorded win in MFL’s log; the log doesn’t explain '+(missing===1?'it.':'them.')):null),
   h('section',{class:'ar-block'},SectionHead('Winning bids by season',(faa?'Free Agent Auction ':'Expired Rookie Auction ')+seasons[0].season+'–'+snapshot.season,Label({family:'data',value:'actual'})),Bars(seasons.map(s=>({label:String(s.season),value:s[event]?.total??null,text:s[event]?money(s[event].total):'none in May',mine:s.season===snapshot.season})),'Winning bids by season'),h('p',{class:'ar-foot'},'Same source as ',link('History',auctionHref('History',event)),'. Totals only; no comparison of value.'+(faa?'':' Before 2025 the opening bid was the prior salary plus '+open+', so prices aren’t comparable.')))),
  h('div',{class:'ar-half'},h('section',{class:'ar-block'},SectionHead('Highest winning bids'),StackTable({caption:'Highest winning bids',rows:top,mineKey:r=>r.franchiseId===id,columns:[{key:'name',label:'Player',id0:true,render:r=>playerCell(r,snapshot)},{key:'team',label:'Won by',render:r=>teamLink(r.franchiseId)},{key:'amount',label:'Winning bid',num:true,render:r=>known(r.amount)}]})),
   h('section',{class:'ar-block'},SectionHead('By position'),DataTable({caption:'Winning bids by position',tableClass:'dt-text dr-wide',rows:positions,columns:[{key:'pos',label:'Position',id0:true,render:p=>p.pos?PositionChip(p.pos):'Not listed'},{key:'won',label:'Won',num:true},{key:'spent',label:'Winning bids',num:true,render:p=>known(p.spent)},{key:'average',label:'Average bid',num:true,render:p=>p.average===null?quiet('Not available'):Money({value:Math.round(p.average)})}]}))),
  h('section',{class:'ar-block'},SectionHead('Day by day'),StackTable({caption:'Auction wins by day',rows:days,columns:[{key:'date',label:'Day',id0:true,render:d=>weekdayDateLabel(d.date)},{key:'won',label:'Players won',num:true},{key:'spent',label:'Winning bids',num:true,render:d=>known(d.spent)},{key:'top',label:'Highest that day',render:d=>d.top?d.top.name+' · '+money(d.top.amount):null}]})),
  x.otherAuctionWins?Note('MFL also lists '+x.otherAuctionWins+' auction wins from '+snapshotDateLabel(x.otherAuctionFrom)+' to '+snapshotDateLabel(x.otherAuctionTo)+', outside both league auctions. None of those players joined a roster from them, so they aren’t counted here.'):null].filter(Boolean);
}
