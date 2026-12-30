// Prepare › My picks, and every franchise's picks behind the switch beside it: who had each pick first, who holds it, where it can still land and what it can cost.
// Only MFL's list makes a slot official. Until then a place is a projection from the playoffs and says so.
import {viewState} from '../../core/view_state.js';
import {ownOr,your} from '../kit/own.js';
import {officeTeam} from '../../data/cap_team.js';
import {openDesk,lo,hi} from '../front_office/desk.js';
import {h} from '../../lib/dom.js';
import {DataTable} from '../table/table.js';
import {Money} from '../money/money.js';
import {sectionHref} from '../kit/kit.js';
import {Note} from '../../screens/shared.js';
import {store} from '../../core/store.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
import {SIM_FRANCHISES} from '../../data/sim_franchises.js';
import {DRAFT_BOOK} from '../../data/draft_book.js';
import {alertChoices} from '../../data/alert_choices.js';
import {capRoom,nextRoomNote,nextRoomText} from '../../data/cap_room.js';
import {ROOKIE_SCHEDULE,isAmount,moneyExact,plural,rookieSalary,snapshotDateLabel} from '../../format/index.js';
import {whenLabel} from '../standings/calendar_verified.js';
import {placesText} from '../game_day/playoffs/words.js';
import {ROUND_SIX_POSITIONS} from './draft_model.js';
import {draftPlan,orderBoard,laterPicks} from './order_model.js';
import {pickTrades} from './history_model.js';
import {mockShelf} from './mock_model.js';
import {pickLabel} from '../game_day/playoffs/model.js';
import {team,fname,range,fact,heading,sourced,readOn,lines,quiet,select,STATE_WORDS,StackTable,teams} from './bits.js';
const LAST=ROOKIE_SCHEDULE.rounds,NO_SIX='League rule: Round '+LAST+' picks can’t be traded';
export const draftDate=(snapshot,year)=>snapshot.calendar?.rows.find(r=>r.key==='rookieDraft'&&r.season===year)??null;
export const orderLine=view=>!view.sides?'The playoffs set the order for Rounds 1 to 5. The playoff teams aren’t set yet.':view.moment==='over'?'The playoffs are over. The order isn’t official until MFL lists it.':'The playoffs set the order for Rounds 1 to 5. It isn’t official until MFL lists it.';
const amounts=(a,b)=>a===b?moneyExact(a):moneyExact(a)+' to '+moneyExact(b);
const NotVerified=()=>h('span',{class:'dr-warn'},'Not verified'),check=()=>h('span',{class:'dr-check'},h('span',{class:'dr-on'},'Server check'),NotVerified());
const link=(text,href)=>h('a',{class:'ulink',href},text);
/** Mine or every franchise's: two addresses, one page. */
export const Whose=(all,id)=>h('div',{class:'dr-whose',role:'group','aria-label':'Whose picks'},[[ownOr(id,'Mine','This team'),'My picks',!all,'Mine'],['All franchises','All picks',all,'All franchises']].map(([t,page,on,k])=>h('a',{class:'dr-sub-link',href:sectionHref('rookie-draft',page),'aria-current':on?'true':null,'data-fk':'whose:'+k},t)));
const projected=p=>p.places?h('small',{class:'muted'},'Projected '+placesText(p.places,p.round??1)+', not official. '+STATE_WORDS[p.state]+'. ',link('Game Day › Playoffs',sectionHref('game-day','Playoffs'))):p.state==='draw'?null:h('small',{class:'muted'},'Not known yet. Set by the playoffs');
const slotCell=p=>h('span',{class:'dr-spot'},h('b',null,p.state==='draw'?'Set at the Round '+LAST+' Order Reveal':'Not set'),projected(p));
/** What this team's picks count on next season's cap, {min, max}: the Cap Plan's own sum with no other move in it, taxi choices included. null when it can't be told. */
export function rookieCap(snapshot,id){
 const t=snapshot.contracts?officeTeam(snapshot,id):null;if(!t)return null;const v=openDesk(snapshot,t).none.rook,min=lo(v),max=hi(v);return isAmount(min)&&isAmount(max)?{min,max}:null;
}
export function MyPicks(snapshot,id){
 const mine=draftPlan(snapshot,id),date=draftDate(snapshot,mine.year),next=capRoom({snapshot,franchiseId:id,season:snapshot.season+1}),room=next.season===mine.year&&isAmount(next.room)?next.room:null,cost=rookieCap(snapshot,id)??{min:mine.min,max:mine.max},after=room===null?null:[room-cost.max,room-cost.min],later=laterPicks(snapshot.season),n=mine.rows.length;
 const read=readOn(snapshot.draft.snapshotDate),saved=mockShelf(store,id).saved.length,on=alertChoices(store).get().draft!==false,era=snapshot.calendar?.rows.find(r=>r.key==='expiredRookieAuction'&&r.season===mine.year);
 const alert=text=>h('li',null,h('span',{class:'dr-on'},on?'On':'Off'),h('span',null,text));
 return [Whose(false,id),h('dl',{class:'dr-facts'},
   fact('Draft date',date?.start?whenLabel(date):'Not configured yet',date?.start?date.basis==='rule'?'Expected by league rule. The commissioner hasn’t confirmed it.':'On the UPS calendar':'Added to the UPS calendar when set'),
   fact('Round '+LAST+' Order Reveal','Not configured yet',h('span',null,'A separate event before the draft. ',link('Round '+LAST+' order',sectionHref('rookie-draft','Round 6 order')))),
   fact('Draft order','Official order: not set','Set from MFL after the '+snapshot.season+' playoffs (UPS Championship and Hawktuah Bowl)'),
   fact('Draft room','The draft isn’t running','Opens on draft day')),
  h('div',{class:'dr-two dr-picks-two'},h('div',null,
    h('section',null,sourced(your(id,'Your')+' '+mine.year+' picks','One pick record, shared with Front Office and the Trade war room · MFL future picks, '+read),StackTable({caption:your(id,'Your')+' '+mine.year+' picks',rows:mine.rows,mineKey:()=>true,columns:[
     {key:'round',label:'Round',id0:true,render:p=>'Round '+p.round},
     {key:'from',label:'Original franchise',render:p=>h('span',{class:'dr-orig'},team(p.originalFranchiseId),p.own?null:h('small',{class:'muted'},'acquired by trade'))},
     {key:'spot',label:'Slot',render:slotCell},
     {key:'range',label:'Projected rookie salary',sub:'salary schedule · not a contract',render:p=>h('span',{class:'dr-spot'},h('span',null,range(p.range),' a year'+(p.range.min===p.range.max?'':' by slot')+' · '+ROOKIE_SCHEDULE.years+' years'+(p.round===1?' + 4th-year option':'')+(p.tradeable?'':' · '+ROUND_SIX_POSITIONS.join(', '))+' ',h('span',{class:'dp-from ulab'},'Calculated')),p.range.min===p.range.max?null:h('small',{class:'muted'},'Projected: narrows as the order forms. The exact scheduled salary comes once the order is official'))},
     {key:'note',label:'Can it be traded?',render:p=>p.tradeable?check():h('span',{class:'dr-spot'},h('span',null,h('span',{class:'ulab dr-no'},'Not tradeable')),h('small',{class:'muted'},NO_SIX))}]}),
     Note(orderLine(mine.view))),
    h('section',null,sourced(your(id,'Your')+' own '+mine.year+' picks, traded','MFL future picks, '+read),mine.traded.length?StackTable({caption:your(id,'Your')+' own '+mine.year+' picks held by other franchises',rows:mine.traded,columns:[
     {key:'round',label:'Round',id0:true,render:p=>'Round '+p.round},{key:'from',label:'Original franchise',render:()=>fname(id)},{key:'holder',label:'Now held by',render:p=>h('span',{class:'dr-from'},'Traded · now held by ',team(p.holderFranchiseId))},{key:'spot',label:'Projected slot',render:p=>p.places?h('span',{class:'muted'},placesText(p.places,p.round)+', not official'):quiet('Not known yet')}]}):h('p',{class:'muted'},ownOr(id,'None. You still hold all of your own picks.','None. This team still holds all of its own picks.')),
     h('p',{class:'dr-src'},'Forfeited or owed picks: ',NotVerified(),' (no league-wide record yet). Compensation picks: none awarded in league history.')),
    h('section',null,sourced(your(id,'Your')+' '+later[0].year+' picks','By league rule'),h('p',null,ownOr(id,'You have your','This team has its')+' own pick in all '+LAST+' rounds. '+later[0].year+' picks can’t be traded until the '+mine.year+' season opens.'),
     Note('Round 1 will cost '+amounts(later[0].range.min,later[0].range.max)+' a season, Round 2 '+moneyExact(later[1].range.min)+', Rounds 3 to 5 '+moneyExact(later[2].range.min)+' each and Round 6 '+moneyExact(later[5].range.min)+'.'))),
   h('div',{class:'dr-rail'},
    h('section',null,heading('Projected '+mine.year+' rookie salaries, if '+(n===1?'the pick is':n===2?'both picks are':'all '+n+' picks are')+' used'),lines([
     ['Projected '+mine.year+' cap room, before rookies',room===null?'Not available':nextRoomText(next)],
     ['Counts on the '+mine.year+' cap',h('span',null,range(cost),' ',h('span',{class:'dr-warn'},'Projected'))],
     after?['Projected '+mine.year+' cap room, after rookies',after[0]<0?'Up to '+moneyExact(-after[0])+' over':h('strong',null,next.atMost?'At most ':'',range({min:after[0],max:after[1]})),after[0]<0?'is-over':null]:null]),
     h('details',{class:'player-how'},h('summary',null,'How this is worked out'),lines([
     ['Salaries, if every pick is on the active roster',h('span',null,range(mine),' a season ',h('span',{class:'dr-warn'},'Provisional'))],
     cost.min===cost.max?null:['Why a range',[mine.top.min===mine.top.max?null:'The Round 1 slot isn’t set.',cost.min<mine.min?'A Round 2 to '+LAST+' pick on the taxi squad doesn’t count.':null].filter(Boolean).join(' ')],
     ['Contracts already won','None: the '+mine.year+' draft hasn’t happened'],
     ['Cost of picks still to make',h('span',null,range(mine))],
     ['Round 1, can’t go on the taxi squad',mine.top.max?range(mine.top):'No pick'],
     ['Rounds 2 to 6, not counted while on the taxi squad',Money({value:mine.later})],
     next.penalties?['Known '+mine.year+' penalties',Money({value:next.penalties})]:null,
     ['Contract and cap','None until a selection is confirmed; kept apart from confirmed contracts and cap'],
     ['Source',link('From Front Office',sectionHref('front-office','Decisions & Cap Plan'))]]),
     room===null?null:h('p',{class:'dr-src'},nextRoomNote(next)+' MFL contracts, '+readOn(snapshot.rosters?.snapshotDate??snapshot.snapshotDate)+'.'))),
    h('section',null,heading('Mock draft'),h('p',null,'Practice privately against the current order. Nothing is sent to MFL and no one is notified.'),h('div',{class:'dr-acts'},h('a',{class:'ubtn pri',href:sectionHref('rookie-draft','Mock draft')},'Start a mock draft'),h('a',{class:'ubtn',href:sectionHref('rookie-draft','Mock draft')},'Past mocks ('+saved+')'))),
    h('section',null,h('div',{class:'dr-head'},heading('Draft notifications'),h('p',{class:'dr-src'},link('Settings ›','#/settings'))),h('ul',{class:'dr-alerts'},['Draft scheduled · order made official','An owned pick is three picks away · on the clock','Pick confirmed · draft changes and corrections · contract issues'].map(alert)),h('p',{class:'dr-src'},'Factual only. This site can’t send alerts yet, so your choice waits until it can. Discord draft posts continue.')),
    h('section',null,heading('Other events'),h('p',{class:'dr-src'},'Expired Rookie Auction: its own event in ',link('Auctions','#/auctions'),', '+(era?.start?whenLabel(era):'date not configured yet')+'.'),h('ul',{class:'dr-links'},[['Look for a trade',sectionHref('market','Trade war room')],['Rookie contract rules','#/rules-help/contracts']].map(([t,href])=>h('li',null,link(t,href)))))))];
}
/** Every trade on record that moved one future pick, oldest first. null when the longer record isn't in this build. */
function chainOf(pick,year){
 if(!DRAFT_BOOK)return null;
 return pickTrades(DRAFT_BOOK).flatMap(t=>t.sides.filter(s=>s.gave.some(i=>i.kind==='future'&&i.year===year&&i.round===pick.round&&i.original===pick.from)).map(s=>({at:t.at,date:t.date,from:s,to:t.sides.find(x=>x!==s)}))).sort((a,b)=>a.at-b.at);
}
let asked=null;
export function AllPicks(snapshot,id){
 const board=orderBoard(snapshot),cells=board.rows.flatMap(r=>[...r.cells.map(c=>({from:r.franchiseId,round:c.round,holder:c.holder,row:r})),{from:r.franchiseId,round:LAST,holder:r.franchiseId,row:r}]),kept=viewState('draft:picks',{who:id,cell:null});let {who}=kept.now;
 const same=p=>cells.find(c=>asked&&c.from===asked.from&&c.round===asked.round)??p,first=()=>cells.find(c=>c.holder===who&&c.round<LAST&&c.from!==who)??cells.find(c=>c.holder===who);
 let at=(kept.now.cell&&cells.find(c=>c.from===kept.now.cell.from&&c.round===kept.now.cell.round))||same(first());const out=h('div',{class:'fo-results'}),detail=h('section',{class:'dr-rail dr-pick-detail','aria-labelledby':'dr-pick-name'}),away=board.rows.flatMap(r=>r.cells.filter(c=>c.holder!==r.franchiseId)).length,total=board.rows.length*(LAST-1);
 const open=c=>{at=c;asked={from:c.from,round:c.round};kept.put({cell:asked});draw();releaseAnnouncement('pick');announce('pick',title(c)+': held by '+(c.holder?fname(c.holder):'an unknown franchise'));};
 const title=c=>fname(c.from)+'’s '+board.year+' round '+c.round+' pick';
 const cell=(c)=>{const own=c.holder===c.from,mark=c.holder===who,six=c.round===LAST;
  return h('button',{type:'button',class:'dr-cell'+(mark&&!own?' is-mine':'')+(own?' is-own':''),'aria-pressed':String(c===at),'data-fk':'pick:'+c.from+c.round,on:{click:()=>open(c)}},h('span',{class:'sr-only'},title(c)+': '),c.holder===null?'Not available':own?'Own'+(six?' · not tradeable':''):fname(c.holder));};
 function side(){
  const six=at.round===LAST,yours=at.holder===id,chain=six?[]:chainOf(at,board.year);
  const moves=six?NO_SIX:chain===null?h('span',{class:'dr-warn'},'Not available'):chain.length?h('ol',{class:'dr-chain'},chain.map(t=>h('li',null,(t.from.name??'Not on record')+' → '+(t.to?.name??'Not on record'),h('small',{class:'muted'},snapshotDateLabel(t.date))))):at.holder===at.from?'Never traded, by the trades on record':h('span',{class:'dr-warn'},'Not available');
  detail.replaceChildren(h('section',null,h('h2',{class:'dr-h',id:'dr-pick-name'},title(at)),lines([
    ['Original franchise',fname(at.from)],['Current franchise',at.holder?fname(at.holder):'Not available'],
    ['Slot',six?'Set at the Round '+LAST+' Order Reveal':'Not set · official from MFL'],
    six?null:['Position',at.row.places?h('span',null,'Provisional: '+placesText(at.row.places,at.round)+'. '+STATE_WORDS[at.row.state]+' (projected in ',link('Game Day › Playoffs',sectionHref('game-day','Playoffs')),')'):'Not known yet. Set by the playoffs'],
    ['Trade history',moves],['Compensation pick','No'],['Forfeited or owed',NotVerified()]])),
   h('section',null,h('h2',{class:'dr-h'},'Can it be traded?'),lines([['Ownership',(yours?'Yours':at.holder?fname(at.holder)+'’s':'Not available')+' (MFL record, '+readOn(snapshot.draft.snapshotDate)+')'],['Trade eligibility',six?h('span',{class:'ulab dr-no'},'Not tradeable'):check()]]),
    h('p',{class:'dr-src'},'Owning a pick doesn’t by itself make it tradeable. Round '+LAST+' picks never are.'),
    six?null:h('p',{class:'dr-acts'},h('a',{class:'ubtn'+(yours?' pri':''),href:sectionHref('market','Trade war room')},yours?'Trade this pick':'Look for a trade'),h('span',{class:'dr-src'},'opens Market’s Trade war room'))));
 }
 function draw(){
  const key=out.contains(document.activeElement)?document.activeElement.dataset.fk:null;
  out.replaceChildren(StackTable({caption:'Who had each '+board.year+' pick first, and who holds it now',tableClass:'dr-board',rows:board.rows,columns:[
   {key:'team',label:'Original franchise',id0:true,render:r=>team(r.franchiseId)},...Array.from({length:LAST},(_,i)=>i+1).map(round=>({key:'r'+round,label:'Round '+round,render:r=>cell(cells.find(c=>c.from===r.franchiseId&&c.round===round))}))]}));
  side();if(key)out.querySelector('[data-fk="'+CSS.escape(key)+'"]')?.focus({preventScroll:true});
 }
 draw();kept.put({cell:{from:at.from,round:at.round}});
 return [h('div',{class:'dr-whose-bar'},Whose(true,who),select('draft-board-team','Highlight',teams,who,v=>{who=v;kept.put({who});draw();}),h('span',{class:'dr-src dr-end'},'Rows: original franchise · cells: who holds the pick now')),
  h('div',{class:'dr-two dr-picks-two'},h('div',null,out),detail),
  h('p',{class:'dr-src dr-foot'},h('span',null,away+' of '+total+' tradeable '+board.year+' picks are held by another franchise'),h('span',null,'Slots: not set until MFL records the order'),h('span',null,'Highlighted: held by '+(who===id?'you':'the franchise you choose')),h('span',null,'MFL future picks, '+readOn(snapshot.draft.snapshotDate))),
  h('p',{class:'dr-src'},orderLine(board.view)+' A team’s place is the same in Rounds 1 to 5. An extra pick after 1.12 or 3.12 is added only if the league awards one. It never moves another pick.'),
  h('details',{class:'player-how'},h('summary',null,'What each franchise holds'),StackTable({caption:'What each franchise holds in '+board.year,mineKey:r=>r.id===id,rows:SIM_FRANCHISES.map(f=>({id:f.id,...draftPlan(snapshot,f.id)})),columns:[{key:'team',label:'Held by',id0:true,render:r=>team(r.id)},
    {key:'n',label:'Picks',num:true,render:r=>String(r.rows.length)},{key:'what',label:'Which picks',render:r=>h('ul',{class:'dr-picks'},r.rows.map(p=>h('li',null,'Round '+p.round+(p.own?'':', from '+fname(p.originalFranchiseId)))))},{key:'cost',label:'Cost a season',render:r=>range(r)}]}))];
}
/** What each pick costs, by slot. */
export function Salaries(){
 const rows=[...Array.from({length:10},(_,i)=>[pickLabel(i+1),rookieSalary({round:1,pick:i+1})]),['1.11 and 1.12',rookieSalary('1.11')],['Round 2',rookieSalary('2.01')],['Rounds 3 to 5',rookieSalary('3.01')],['Round 6',rookieSalary('6.01')]];
 return h('details',{class:'player-how'},h('summary',null,'What every pick costs'),DataTable({caption:'Rookie salaries',tableClass:'dt-text',rows,columns:[{key:0,label:'Pick',id0:true},{key:1,label:'A season',num:true,render:r=>Money({value:r[1]})},{key:'t',label:plural(3,'season'),num:true,render:r=>Money({value:r[1]*ROOKIE_SCHEDULE.years})},{key:'o',label:'4th-year option',num:true,render:(r)=>/^1\./.test(r[0])?Money({value:r[1]+ROOKIE_SCHEDULE.optionRaise}):h('span',{class:'muted'},'None')}]}));
}
