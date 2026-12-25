// The Auctions page with league data: next dates and where every team stands, then this season's real results by team and by player.
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {FranchiseCell,PositionChip} from '../cell/cell.js';
import {Money} from '../money/money.js';
import {StatePanel} from '../state/state.js';
import {sectionFrom,sectionHref,keepView} from '../kit/kit.js';
import {toggles} from '../player/browse.js';
import {openPlayerProfile} from '../player/profile.js';
import {Note} from '../../screens/shared.js';
import {franchiseById,SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {playerIndex,contractText,searchKey} from '../../data/player_index.js';
import {NEXT_SEASON_LEAVES_OUT} from '../../data/cap_room.js';
import {POSITIONS,dateLabel,snapshotDateLabel,weekdayDateLabel,plural,isAmount,moneyExact} from '../../format/index.js';
import {EVENT_NAMES,whenLabel} from '../standings/calendar_verified.js';
import {AuctionHead,EVENTS,eventSlug,eventInAddress,momentInAddress} from './auction_head.js';
import {History} from './auction_history_page.js';
import {ROOMS_REPLAY} from '../../data/live_rooms_replay.js';
import {todayOr} from '../../data/today.js';
import {AuctionRoom} from '../../live_rooms/auction_room.js';
import {ComingUp,NextSpots} from '../../live_rooms/coming_up.js';
import {AUCTIONS,auctionWins,totals,byTeam,byPosition,byDay,teamStanding} from './auction_model.js';

/** Every address on the Auctions page. Results is one section with three views, and each of them has its own address. */
export const AUCTION_SECTIONS=Object.freeze(['Prepare','Room','My results','League results','Auction summary','History']);
const team=id=>FranchiseCell({franchise:franchiseById(id)}),fname=id=>franchiseById(id).name,ids=SIM_FRANCHISES.map(f=>f.id);
const none=text=>h('span',{class:'muted'},text);
const fact=(label,value,note)=>h('div',null,h('dt',null,label),h('dd',null,value),note?h('dd',{class:'muted cap'},note):null);
const heading=text=>h('h2',{class:'dr-h'},text);
const rounded=v=>v===null?null:Math.round(v);
const select=(id,label,options,value,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>change(e.target.value)}},options.map(([v,t])=>h('option',{value:v,selected:v===value},t))));
/** The largest known total, for the bars. null when no total is known. */
const most=rows=>{const known=rows.map(r=>r.spent).filter(isAmount);return known.length?Math.max(...known):null;};
/** The amount as a bar. The number is in the cell beside it, so the drawing is hidden from screen readers. */
function bar(value,max){
 const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg'),line=document.createElementNS(NS,'line');
 svg.setAttribute('class','au-bar');svg.setAttribute('width','100%');svg.setAttribute('aria-hidden','true');
 for(const [k,v] of [['x1','0'],['x2',(max&&isAmount(value)?value/max*100:0)+'%'],['y1','50%'],['y2','50%']])line.setAttribute(k,v);
 svg.append(line);return svg;
}
// Which auction the results pages show, kept while moving between them.
let kind=AUCTIONS[0].kind,event=null,redraw=()=>{};
const playerCell=(r,snapshot)=>h('span',{class:'dr-player'},r.pos?PositionChip(r.pos):null,r.player?h('button',{type:'button',class:'ubtn fo-player',on:{click:e=>openPlayerProfile(r.playerId,e.currentTarget,{snapshot})}},r.name??'Name not listed'):r.name??'Name not listed');
const nowCell=r=>!r.player?none('Not listed'):!r.player.franchiseId?none('Free agent'):r.player.franchiseId===r.franchiseId?'Same team':team(r.player.franchiseId);
const contractCell=r=>r.player?.franchiseId?contractText(r.player.contract):none('None');

const DATES=['tagDeadline','rookieDraft','expiredRookieAuction','cutDeadline','freeAgentAuction','contractDeadline'];
function Prepare(snapshot,id){
 const season=snapshot.season+1,rows=DATES.map(key=>({key,row:snapshot.calendar?.rows.find(r=>r.season===season&&r.key===key)??null,last:snapshot.calendar?.rows.find(r=>r.season===snapshot.season&&r.key===key)??null}));
 const standing=ids.map(f=>teamStanding(snapshot,f)),mine=standing.find(s=>s.franchiseId===id),room=c=>isAmount(c.room)&&!c.missing.length?c.room:null;
 const amount=c=>room(c)===null?none('Not available'):h('span',{class:room(c)<0?'au-over':null},room(c)<0?['Over by ',Money({value:-room(c)})]:Money({value:room(c)}));
 const salaries=c=>c.active===null||c.ir===null?null:c.active+c.ir;
 return [h('dl',{class:'dr-facts'},fact('Your '+season+' room',amount(mine.next),'Projected. '+NEXT_SEASON_LEAVES_OUT),fact('Already signed for '+season,mine.signed===null?'Not available':plural(mine.signed,'player'),salaries(mine.next)===null?null:h('span',null,Money({value:salaries(mine.next)}),' in salary')),
   fact('Contracts ending',mine.ending===null?'Not available':plural(mine.ending,'player'),'Final year is '+snapshot.season+'. Some can still be extended or tagged.'),fact('Your '+snapshot.season+' room today',amount(mine.now),null)),
  h('div',{class:'dr-two'},h('section',null,heading('Where every team stands for '+season),DataTable({caption:'Where every team stands for '+season,tableClass:'dt-text dr-wide',rows:standing,sort:{key:'next',dir:'desc'},mineKey:s=>s.franchiseId===id,columns:[
     {key:'team',label:'Team',id0:true,sortable:true,sortValue:s=>fname(s.franchiseId),render:s=>team(s.franchiseId)},{key:'next',label:season+' room, projected',num:true,sortable:true,sortValue:s=>room(s.next),render:s=>amount(s.next)},
     {key:'salary',label:season+' salaries signed',num:true,sortable:true,sortValue:s=>salaries(s.next),render:s=>Money({value:salaries(s.next)})},{key:'signed',label:'Players signed',num:true,sortable:true},{key:'ending',label:'Contracts ending',num:true,sortable:true},{key:'spots',label:season+' lineup',render:s=>NextSpots(snapshot,s.franchiseId)},
     {key:'now',label:snapshot.season+' room today',num:true,sortable:true,sortValue:s=>room(s.now),render:s=>amount(s.now)}]}),
    Note('Projected room uses this season’s cap limit and only what is signed today. '+NEXT_SEASON_LEAVES_OUT)),
   h('aside',{class:'dr-aside'},h('h2',null,'Next dates'),snapshot.calendar?h('ul',{class:'au-dates'},rows.map(({key,row,last})=>h('li',null,h('b',null,EVENT_NAMES[key]),h('span',null,row?.start?whenLabel(row):season+' date not set'),row?.basis==='rule'?h('small',{class:'muted'},'Expected by league rule, not confirmed'):!row?.start&&last?.start?h('small',{class:'muted'},snapshot.season+': '+whenLabel(last)):null))):Note('League dates aren’t available right now.'),
    h('p',null,h('a',{class:'ulink',href:'#/calendar'},'Full league calendar')),h('h3',null,'Get ready'),h('ul',{class:'dr-links'},[['Players and their contracts','#/players'],['Your Cap Plan',sectionHref('front-office','Cap Plan')],['Player statistics','#/statistics'],['Auction rules','#/rules-help/acquiring']].map(([t,href])=>h('li',null,h('a',{class:'ulink',href},t)))))),snapshot.contracts?ComingUp(snapshot,id):null].filter(Boolean);
}
const empty=()=>StatePanel({kind:'empty',title:'No wins are recorded for this auction'});
const when=rows=>{const days=byDay(rows);return days.length?snapshotDateLabel(days[0].date)+' to '+snapshotDateLabel(days.at(-1).date):null;};
function MyResults(snapshot,id,wins){
 let who=id;const out=h('div',{class:'fo-results'});
 function draw(){
  const rows=wins.filter(r=>r.franchiseId===who),t=totals(rows),kept=rows.filter(r=>r.player?.franchiseId===who).length;
  out.replaceChildren(h('dl',{class:'dr-facts'},fact('Players won',String(t.won)),fact('Winning bids',t.won?Money({value:t.spent}):'None'),fact('Highest',t.top?Money({value:t.top.amount}):'None',t.top?.name),fact('Still on the roster',t.won?kept+' of '+t.won:'None','As of '+snapshotDateLabel(snapshot.rosters?.snapshotDate??snapshot.snapshotDate))),
   rows.length?DataTable({caption:fname(who)+' auction wins',tableClass:'dt-text dr-wide',rows,sort:{key:'amount',dir:'desc'},columns:[{key:'name',label:'Player',id0:true,sortable:true,render:r=>playerCell(r,snapshot)},{key:'at',label:'Won',sortable:true,render:r=>dateLabel(r.at*1000)},
    {key:'amount',label:'Winning bid',num:true,sortable:true,render:r=>Money({value:r.amount})},{key:'now',label:'Held by now',render:nowCell},{key:'contract',label:'Contract now',render:contractCell}]}):h('p',{class:'muted'},fname(who)+' won nobody in this auction.'));
 }
 draw();
 return [h('div',{class:'fo-controls'},select('auction-team','Team',SIM_FRANCHISES.map(f=>[f.id,f.name]),who,v=>{who=v;draw();})),out];
}
const PAGE=60;
function LeagueResults(snapshot,id,wins){
 const rows=byTeam(wins,ids),max=most(rows);let who='all',pos='all',query='',shown=PAGE,sort={key:'amount',dir:'desc'};
 const out=h('div',{class:'fo-results'}),count=h('p',{role:'status',class:'muted cap'}),more=h('div',{class:'player-more'});
 const VALUE={amount:r=>r.amount,name:r=>r.name,at:r=>r.at,team:r=>fname(r.franchiseId)};
 function draw(){
  const v=VALUE[sort.key],sign=sort.dir==='desc'?-1:1;
  const list=wins.filter(r=>(who==='all'||r.franchiseId===who)&&(pos==='all'||r.pos===pos)&&(!query||searchKey(r.name).includes(query))).sort((a,b)=>{const x=v(a),y=v(b);return x===y?a.at-b.at:x===null?1:y===null?-1:(typeof x==='string'?x.localeCompare(y):x-y)*sign;});
  const page=list.slice(0,shown);count.textContent=list.length?plural(list.length,'player')+(list.length>page.length?' · first '+page.length+' shown':''):'No players match.';
  out.replaceChildren(...(page.length?[DataTable({caption:'Every player won',tableClass:'dt-text dr-wide',rows:page,sort,onSort:s=>{sort=s;shown=PAGE;draw();out.querySelector('.sortbtn[data-k="'+s.key+'"]')?.focus();},mineKey:r=>r.franchiseId===id,columns:[
   {key:'name',label:'Player',id0:true,sortable:true,render:r=>playerCell(r,snapshot)},{key:'team',label:'Won by',sortable:true,render:r=>team(r.franchiseId)},{key:'amount',label:'Winning bid',num:true,sortable:true,render:r=>Money({value:r.amount})},{key:'at',label:'Won',sortable:true,render:r=>dateLabel(r.at*1000)},
   {key:'now',label:'Held by now',render:nowCell},{key:'contract',label:'Contract now',render:contractCell}].map(c=>c.sortable?{...c,sortValue:()=>0}:c)})]:[]));
  more.replaceChildren(...(list.length>page.length?[h('button',{type:'button',class:'ubtn',on:{click:()=>{const from=shown;shown+=PAGE;draw();out.querySelectorAll('tbody tr')[from]?.querySelector('button')?.focus();}}},'Show '+Math.min(PAGE,list.length-page.length)+' more')]:[]));
 }
 const set=fn=>v=>{fn(v);shown=PAGE;draw();};
 draw();
 return [heading('By team'),DataTable({caption:'Auction results by team',tableClass:'dt-text dr-wide au-teams',rows,sort:{key:'spent',dir:'desc'},mineKey:r=>r.franchiseId===id,columns:[{key:'team',label:'Team',id0:true,sortable:true,sortValue:r=>fname(r.franchiseId),render:r=>team(r.franchiseId)},{key:'won',label:'Players won',num:true,sortable:true},
   {key:'spent',label:'Winning bids',num:true,sortable:true,render:r=>Money({value:r.spent})},{key:'bar',label:h('span',{class:'sr-only'},'Winning bids, drawn'),render:r=>bar(r.spent,max)},{key:'average',label:'Average',num:true,sortable:true,render:r=>r.won?Money({value:rounded(r.average)}):none('None')},{key:'top',label:'Highest',num:true,sortable:true,sortValue:r=>r.top?.amount??null,render:r=>r.top?h('span',null,Money({value:r.top.amount}),h('small',{class:'muted au-top'},r.top.name)):none('None')}]}),
  heading('Every player won'),h('div',{class:'fo-controls'},h('label',{class:'fo-field',for:'auction-search'},'Player',h('input',{id:'auction-search',type:'search',class:'field',on:{input:e=>set(v=>{query=searchKey(v);})(e.target.value)}})),
   select('auction-won-by','Won by',[['all','All teams'],...SIM_FRANCHISES.map(f=>[f.id,f.name])],who,set(v=>{who=v;})),select('auction-pos','Position',[['all','All'],...POSITIONS.map(p=>[p,p])],pos,set(v=>{pos=v;}))),count,out,more];
}
function Summary(snapshot,id,wins){
 const t=totals(wins),positions=byPosition(wins,POSITIONS),days=byDay(wins),maxPos=most(positions),maxDay=most(days),top=wins.filter(r=>r.amount!==null).sort((a,b)=>b.amount-a.amount||a.at-b.at).slice(0,10),x=snapshot.transactions;
 return [h('dl',{class:'dr-facts'},fact('Players won',String(t.won),when(wins)),fact('Winning bids',Money({value:t.spent})),fact('Average',Money({value:rounded(t.average)})),fact('Won at the lowest price',t.low===null?'Not available':t.atLow+' of '+t.won,t.low===null?null:'at '+moneyExact(t.low))),
  h('div',{class:'dr-two au-halves'},h('section',null,heading('Highest winning bids'),DataTable({caption:'Highest winning bids',tableClass:'dt-text dr-wide',rows:top,mineKey:r=>r.franchiseId===id,columns:[{key:'name',label:'Player',id0:true,render:r=>playerCell(r,snapshot)},{key:'team',label:'Won by',render:r=>team(r.franchiseId)},{key:'amount',label:'Winning bid',num:true,render:r=>Money({value:r.amount})}]})),
   h('section',null,heading('By position'),DataTable({caption:'Winning bids by position',tableClass:'dt-text dr-wide au-teams',rows:positions,columns:[{key:'pos',label:'Position',id0:true,render:p=>p.pos?PositionChip(p.pos):'Not listed'},{key:'won',label:'Won',num:true},{key:'spent',label:'Winning bids',num:true,render:p=>Money({value:p.spent})},{key:'bar',label:h('span',{class:'sr-only'},'Winning bids, drawn'),render:p=>bar(p.spent,maxPos)},{key:'average',label:'Average',num:true,render:p=>Money({value:rounded(p.average)})}]}))),
  h('section',null,heading('Day by day'),DataTable({caption:'Auction wins by day',tableClass:'dt-text dr-wide au-teams',rows:days,columns:[{key:'date',label:'Day',id0:true,render:d=>weekdayDateLabel(d.date)},{key:'won',label:'Players won',num:true},{key:'spent',label:'Winning bids',num:true,render:d=>Money({value:d.spent})},{key:'bar',label:h('span',{class:'sr-only'},'Winning bids, drawn'),render:d=>bar(d.spent,maxDay)},{key:'top',label:'Highest that day',render:d=>d.top?h('span',null,d.top.name+' · ',Money({value:d.top.amount})):none('None')}]})),
  x.otherAuctionWins?Note('MFL also lists '+x.otherAuctionWins+' auction wins from '+snapshotDateLabel(x.otherAuctionFrom)+' to '+snapshotDateLabel(x.otherAuctionTo)+', outside both league auctions. None of those players joined a roster from them, so they aren’t counted here.'):null];
}
const VIEW={'My results':MyResults,'League results':LeagueResults,'Auction summary':Summary};
const RESULTS=Object.keys(VIEW);
/** The section in the address. "results" is where the Results tab is spelled out in full. */
const here=()=>/^#\/auctions\/results\b/i.test(location.hash)?RESULTS[0]:sectionFrom(AUCTION_SECTIONS);
/** The auction that is open today, and the one that opens next, by the league calendar. */
export function eventsNow(snapshot){
 const today=todayOr(snapshot.snapshotDate),rows=EVENTS.flatMap(e=>(snapshot.calendar?.rows??[]).filter(r=>r.key===e.key&&r.start).map(r=>({...e,start:r.start,end:r.end})));
 return {running:rows.find(r=>r.start<=today&&r.end&&r.end>=today)??null,next:rows.filter(r=>r.start>today).sort((a,b)=>a.start.localeCompare(b.start))[0]??null};
}
export function LeagueAuctions({snapshot,franchise}){
 const section=here(),tab=RESULTS.includes(section)?'Results':section,index=playerIndex(snapshot),panel=h('div',{class:'dr-view ar-panel'}),top=h('div',null),now=eventsNow(snapshot);
 let moment=momentInAddress();event=eventInAddress()??event??(section==='History'?now.next?.id:null)??'faa';
 redraw=()=>{
  const kept=top.contains(document.activeElement)?document.activeElement.dataset.fk:null,season=tab==='Prepare'||tab==='History'?snapshot.season+1:snapshot.season;
  keepView('auctions',section,eventSlug(event));
  const head=AuctionHead({snapshot,tab,event,season,choose:id=>{event=id;redraw();}});top.replaceChildren(head.node);
  kind=event==='faa'?AUCTIONS[0].kind:AUCTIONS[1].kind;
  if(kept)top.querySelector('[data-fk="'+kept+'"]')?.focus({preventScroll:true});
  const wins=k=>auctionWins(snapshot.transactions,index,k);
  if(section==='Prepare')return panel.replaceChildren(...Prepare(snapshot,franchise.id));
  if(section==='Room'){const at=moment;moment=null;return panel.replaceChildren(...AuctionRoom(snapshot,franchise.id,{event,head,moment:at}));}
  if(section==='History'){if(!now.running)head.say('Off-season · no auction is running','off');return panel.replaceChildren(...History({snapshot,wins:{faa:wins(AUCTIONS[0].kind),era:wins(AUCTIONS[1].kind)},replay:ROOMS_REPLAY,...now}));}
  const rows=wins(kind);
  panel.replaceChildren(...[...(rows.length?VIEW[section](snapshot,franchise.id,rows):[empty()])].filter(Boolean));
 };
 redraw();
 return h('div',{class:'pg research-page dr-page au-league ar-page'},top,panel);
}
