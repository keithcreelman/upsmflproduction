// Auctions › Prepare: the dates, the pool, who this team can't bid on, its own private plan and where it stands for next season. Dates come from the league
// calendar; one nobody has set says so. The plan is this owner's own and never leaves the browser. No suggested target and no advice.
import {h} from '../../lib/dom.js';

import {Money} from '../money/money.js';
import {Label} from '../label/label.js';
import {StatePanel} from '../state/state.js';
import {watchlist} from '../player/parts.js';
import {sectionHref} from '../kit/kit.js';
import {StackTable} from '../draft/bits.js';
import {privatePlan} from '../../live_rooms/room_kit.js';
import {opensFor} from '../../live_rooms/auction_facts.js';
import {dayAndTime} from '../../live_rooms/auction_parts.js';
import {ComingUp,spotsNextSeason} from '../../live_rooms/coming_up.js';
import {cutBlock} from '../../live_rooms/replay.js';
import {AUCTION_RULES,HOURS,easternTime} from '../../live_rooms/rules.js';
import {playerIndex} from '../../data/player_index.js';
import {nextRoomNote,nextRoomText} from '../../data/cap_room.js';
import {SAVED_DATES,leagueDates} from '../../data/league_dates_2027.js';
import {NOMINATION_FINES} from '../../data/auction_fines.js';
import {todayOr,nowOr} from '../../data/today.js';
import {moneyExact,plural,weekdayDateLabel,easternTimeLabel,isAmount} from '../../format/index.js';
import {auctionHref} from './auction_head.js';
import {teamStanding} from './auction_model.js';
import {nominationRows} from './auction_past.js';
import {ResearchBrief} from './auction_research.js';
import {SectionHead,dash,fname,kv,link,playerCell,quiet} from './auction_bits.js';

const FAA=AUCTION_RULES.faa,ERA=AUCTION_RULES.era,SHORT=6,longDay=d=>weekdayDateLabel(d),noYear=d=>weekdayDateLabel(d).replace(/, \d{4}$/,''),chip=(cls,text)=>h('span',{class:'state '+cls},text);
/** Every date of next season's auctions by its league-calendar name, each with where it came from. */
function dates(snapshot){
 const season=snapshot.season+1,all=new Map(leagueDates(SAVED_DATES,snapshot.calendar?.rows??[],season).map(r=>[r.id,r])),row=(y,key)=>snapshot.calendar?.rows.find(r=>r.season===y&&r.key===key&&r.start)??null;
 return {season,get:id=>all.get(id)??{day:null,time:null,expected:false},row};
}
const When=(d,time)=>d.day?longDay(d.day)+(time??d.time?' · '+(time??d.time):''):quiet('Not set'),How=(d,words)=>d.day?h('span',null,d.expected?chip('projected','Calculated'):chip('actual','Set'),' ',words??'on the league calendar'):quiet(words??'The commissioner sets it');

// ---------- this owner's own plan ----------
/** The watchlist and anything with a target or a note, one row each. */
export function planRows(index,watch,plan){
 const kept=plan.all();return [...new Set([...watch.ids(),...Object.keys(kept)])].map(id=>{const player=index.byId.get(id)??null;return {playerId:id,player,name:player?.name??null,pos:player?.pos??null,target:kept[id]?.target??null,note:kept[id]?.note??'',starred:watch.has(id)};}).sort((a,b)=>(b.target??-1)-(a.target??-1)||(a.name??'').localeCompare(b.name??''));
}
function PlanTable({snapshot,id,index,most,whole=false}){
 const watch=watchlist(id),plan=privatePlan(id),needs=spotsNextSeason(snapshot,id,index),step=FAA.increment,out=h('div',{class:'ar-block'}),said=h('p',{role:'status',class:'muted cap'});
 const box=(r,key,attrs)=>h('input',{class:'field','data-fk':'plan:'+key+':'+r.playerId,'aria-label':(key==='target'?'Your target for ':'Your note on ')+(r.name??'this player'),autocomplete:'off','data-no-record':'',value:key==='target'?r.target??'':r.note,...attrs,on:{change:e=>{
  const now=plan.get(r.playerId),next={target:now?.target??null,note:now?.note??''};
  if(key==='target'){const t=Number(e.target.value);if(e.target.value!==''&&!(t>0&&t%step===0)){said.textContent='Not saved: use steps of '+moneyExact(step)+'.';return;}next.target=t>0?t:null;}else next.note=e.target.value.trim();
  plan.set(r.playerId,next);said.textContent='Saved in this browser.';}}});
 function draw(){
  const rows=planRows(index,watch,plan),shown=most?rows.slice(0,most):rows;
  out.replaceChildren(rows.length?StackTable({caption:'Your plan',tableClass:'ar-plan-table',rows:shown,columns:[...(whole?[{key:'star',label:h('span',{class:'sr-only'},'Watchlist'),render:r=>h('button',{type:'button',class:'research-star','data-fk':'star:'+r.playerId,'aria-label':'Watchlist: '+(r.name??'this player'),'aria-pressed':String(r.starred),on:{click:()=>{watch.toggle(r.playerId);draw();out.querySelector('[data-fk="star:'+r.playerId+'"]')?.focus();}}},r.starred?'★':'☆')}]:[]),
    {key:'name',label:'Watchlist',id0:true,render:r=>playerCell(r,snapshot)},...(whole?[{key:'team',label:'Team now',render:r=>r.player?.franchiseId?fname(r.player.franchiseId):quiet(r.player?'Free agent':'Not listed')},{key:'ppg',label:snapshot.season+' PPG',num:true,render:r=>Number.isFinite(r.player?.ppg)?r.player.ppg.toFixed(1):dash('Not available')}]:[]),
    {key:'fills',label:'Fills',render:r=>{const f=opensFor(needs?{now:needs}:null,r.pos);return f===null?quiet('Not verified'):f||quiet('No open spot');}},{key:'target',label:'Your target',num:true,render:r=>box(r,'target',{type:'number',inputmode:'numeric',min:step,step})},{key:'note',label:'Note',render:r=>box(r,'note',{type:'text',maxlength:120})}]})
   :h('p',{class:'muted'},'Nobody yet. Star a player under Who may be available, on Players or in Market, and he appears here.'),...(shown.length<rows.length?[h('p',null,link('All '+rows.length+' in My targets →',auctionHref('My targets','faa')))]:[]),said);
 }
 draw();
 return {node:out,draw};
}
const OWN=()=>h('p',{class:'ar-foot'},'Your numbers, never suggested by UPS. Not shared, not visible to the commissioner, and not synced across devices.');

// ---------- the Free Agent Auction ----------
function CantBid(snapshot,id,replay,season){
 const index=playerIndex(snapshot),names=new Map((replay?.players??[]).map(p=>[p[0],p])),mine=[...new Map((replay?.faa.cuts??[]).filter(c=>c[1]===id).map(c=>[c[2],c])).values()].map(([at,,player])=>{const p=index.byId.get(player)??null,cut=cutBlock(replay,id,player);return {playerId:player,player:p,name:p?.name??names.get(player)?.[1]??null,pos:p?.pos??names.get(player)?.[2]??null,at,cut};});
 return h('section',{class:'ar-block'},SectionHead('Who you can’t bid on','cut, then bid again · checked at every nomination and bid'),
  kv([['Entered the offseason under contract, then you cut him',h('b',{class:'ar-why'},'Blocked for you')],['His contract had expired, you tagged him, then cut him',h('span',null,h('b',{class:'ar-done'},'Eligible'),' (tag exception)')],['Expired rookie, released into the Expired Rookie Auction and not won there',h('span',null,h('b',{class:'ar-done'},'Eligible'),' (expired-rookie exception)')]]),
  h('p',{class:'ar-foot'},'It goes by his contract status entering the offseason, whenever the cut happens: there is no reset before the auction. Other franchises can bid on him. It applies to the Free Agent Auction only and ends when it closes.'),
  StatePanel({kind:'unavailable',title:'Your '+season+' offseason cuts: not available yet',body:'They’re listed here once the '+season+' offseason starts.'}),
  replay?h('details',{class:'ar-how'},h('summary',null,'Your '+snapshot.season+' offseason cuts · '+mine.length),mine.length?StackTable({caption:'Your '+snapshot.season+' offseason cuts',rows:mine,columns:[{key:'name',label:'Player',id0:true,render:r=>playerCell(r,snapshot)},{key:'at',label:'Cut',num:true,render:r=>noYear(dayIn(r.at))},{key:'may',label:snapshot.season+' Free Agent Auction',render:r=>r.cut.ok?h('b',{class:'ar-done'},'Eligible'):r.cut.code==='own_cut'?h('b',{class:'ar-why'},'Blocked for you'):h('span',{class:'ar-why'},'Contract not on record: ask the commissioner')}]}):h('p',{class:'muted'},'MFL lists none.')):null);
}
const dayIn=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date(at*1000));
function Standing(snapshot,id,season){
 const s=teamStanding(snapshot,id),on=(snapshot.contracts?.rows??[]).filter(c=>c.franchiseId===id&&c.remainingYears>1),taxi=on.filter(c=>c.rosterStatus==='TAXI_SQUAD').length,next=s.next,salary=next.active===null||next.ir===null?null:next.active+next.ir,open=isAmount(next.room)&&!next.missing.length,prov=v=>h('span',null,Money({value:v}),' ',Label({family:'data',value:'provisional'})),opens=dates(snapshot).get('ups_last_day_for_cuts').day,early=!!opens&&todayOr(snapshot.snapshotDate)<opens;
 const [first,then,last]=NOMINATION_FINES.map(v=>moneyExact(v));
 return h('section',null,SectionHead('Where you stand for '+season,'the same figures as Front Office'),kv([[season+' contract salary · '+plural(on.length-taxi,'player')+(taxi?' + '+taxi+' taxi':''),salary===null?'Not available':prov(salary)],next.penalties?['Known '+season+' penalties',Money({value:next.penalties})]:null,['Effective '+season+' cap room',!open?'Not available':h('span',null,nextRoomText(next),' ',Label({family:'data',value:'provisional'}))],['Players under '+season+' contract by lineup slot',link('Cap Plan →',sectionHref('front-office','Cap Plan'))],['Contracts ending after '+snapshot.season,s.ending===null?'Not available':plural(s.ending,'player')],['Alerts now',early?'No actions required':link('See the room →',auctionHref('Room','faa'))]]),
  h('p',{class:'ar-foot'},nextRoomNote(next)+' Open roster spots are information, never an Alerts action. Alerts counts a required nomination or an official deadline, such as last cuts if your roster is over the limit then.'),
  h('p',{class:'ar-foot'},'From the opening, '+FAA.nominations+' nominations are required each ET day until you can field a legal lineup. A missed day costs '+first+' this season and next for the first offense, then '+then+', then '+last+'; a 4th is a league-fit review. Extra nominations: a warning first, then the same amounts. Telling the league ahead of an absence voids the day.'));
}
const Research=()=>h('section',null,SectionHead('Research'),kv([['Every franchise’s roster, contracts and auction history',link('Franchise research →',auctionHref('Franchise research','faa'))],['Production, opportunity, trends, injuries',link('Statistics →','#/statistics')],['Multi-year roster and money',link('Front Office › Cap Plan →',sectionHref('front-office','Cap Plan'))],['Historical comparables',quiet('coming later')],['Expected points, replacement value, winning contribution',quiet('once approved')],['Auction rules',link('Rules & Help →','#/rules-help/acquiring')]]));
function PrepareFaa({snapshot,id,wins,replay}){
 const d=dates(snapshot),{season}=d,opens=d.get('ups_fa_auction_start'),cuts=d.get('ups_last_day_for_cuts'),index=playerIndex(snapshot),plan=PlanTable({snapshot,id,index,most:SHORT}),past=replay?.events.faa.lastNominationDay,noon=opens.day?(d.row(season,'freeAgentAuction')?.time?easternTimeLabel(d.row(season,'freeAgentAuction').time):null):null;
 const rows=[['Cutdown deadline','Your deadline, only if over the roster limit',When(cuts),How(cuts,cuts.day?'48 hours before the opening':null)],['Auction opens','Automatic event',When(opens,noon),How(opens)],['Final nomination day','Automatic event',When(d.get('ups_faa_nom_deadline')),How(d.get('ups_faa_nom_deadline'),(d.get('ups_faa_nom_deadline').day?'on the league calendar':'Set separately')+(past?' ('+snapshot.season+': '+noYear(past)+')':''))],['Auction completes','Automatic event','When every player auction has resolved',quiet('12 days is the planning window, not a cutoff')],['Contract elections (MYAC)','Optional window, not a deadline',d.get('ups_contract_deadline').day?'Until '+When(d.get('ups_contract_deadline')):quiet('Not set'),How(d.get('ups_contract_deadline'),d.get('ups_contract_deadline').day?'the September contract deadline':null)]].map(([name,kind,when,how],key)=>({key,name,kind,when,how}));
 const left=h('div',null,h('section',{class:'ar-block',id:'ar-calendar'},SectionHead('Milestones','from the league calendar; none is guessed',link('Full calendar','#/calendar')),StackTable({caption:'Milestones of the '+season+' Free Agent Auction',rows,columns:[{key:'name',label:'Milestone',id0:true,render:r=>h('span',null,h('b',null,r.name),h('small',{class:'muted ar-kind'},r.kind))},{key:'when',label:'When',render:r=>r.when},{key:'how',label:'Status',render:r=>r.how}]}),h('p',{class:'ar-foot'},'The cutdown deadline is always 48 hours before the opening. If the opening moves, it moves too. It doesn’t change how cut penalties are charged.')),
  h('section',{class:'ar-block'},SectionHead('The pool','preliminary until the cutdown deadline, then confirmed'),h('div',{class:'ar-states'},h('div',null,h('small',null,'Now'),h('b',null,'Preliminary'),h('p',null,'Can still change as owners cut players. Research only; nothing can be nominated.')),h('div',null,h('small',null,cuts.day?'From '+noYear(cuts.day)+(cuts.time?', '+cuts.time:''):'From the cutdown deadline'),h('b',null,'Confirmed'),h('p',null,'Checked against MFL. A question about a player is settled before he can be nominated.')))),
  CantBid(snapshot,id,replay,season));
 const right=h('div',null,h('section',{class:'ar-block'},SectionHead('Your plan','private · this browser · this franchise only'),plan.node,OWN()),Standing(snapshot,id,season),Research());
 return [h('div',{class:'ar-prep'},left,right),ResearchBrief({snapshot,id,wins:wins.faa,replay}),snapshot.contracts?ComingUp(snapshot,id,{watched:plan.draw}):null].filter(Boolean);
}

// ---------- the Expired Rookie Auction ----------
/** What the commissioner's removals were, from MFL's own list: the first and last time a pool player was let go before the auction opened. */
function poolMade(snapshot,replay){
 if(!replay)return null;const pool=new Set(replay.era.pool.map(([p])=>'p'+p)),at=snapshot.transactions.rows.filter(t=>t.kind==='commissioner'&&t.at<replay.events.era.opensAt&&t.removed.some(x=>pool.has(x))).map(t=>t.at*1000);
 return at.length?[Math.min(...at),Math.max(...at)]:null;
}
function PrepareEra({snapshot,id,wins,replay}){
 const d=dates(snapshot),{season}=d,ext=d.get('ups_tag_deadline'),opens=d.get('ups_expired_rookie_auction_start'),e=replay?.events.era,first=nominationRows(replay,'era')?.[0]?.[0],made=poolMade(snapshot,replay),lastWin=wins.era.length?Math.max(...wins.era.map(w=>w.at))*1000:null,old=d.row(snapshot.season,'tagDeadline'),faaEnd=d.row(snapshot.season,'freeAgentAuction')?.end,draft=d.row(snapshot.season,'rookieDraft')?.start,no=quiet('Not available');
 const openTime=opens.day?opens.time??(d.row(season,'expiredRookieAuction')?.time?easternTimeLabel(d.row(season,'expiredRookieAuction').time):null):null,start=opens.day&&d.row(season,'expiredRookieAuction')?.time?easternTime(opens.day,d.row(season,'expiredRookieAuction').time):null,end=start?start+ERA.windows*ERA.window:null,now=nowOr(Date.parse(snapshot.snapshotDate+'T17:00:00Z')),clock=ms=>dayAndTime(ms).replace(/^\w+ \w+ \d+, /,''),calc=text=>h('span',null,text,' ',quiet('calculated'));
 const rows=[['Rookie extension deadline',old?noYear(old.start)+(old.time?' · '+easternTimeLabel(old.time):''):no,When(ext)],['Drops; pool created',made?dayAndTime(made[0]).replace(/ ET$/,'')+' to '+clock(made[1])+', by the commissioner':no,ext.day?'After the extension deadline':quiet('Not set')],['Pool verified; research',made&&e?noYear(dayIn(made[1]/1000))+' to '+noYear(dayIn(e.opensAt)):no,'From the drops until nominations open'],
  ['Nominations open',e?dayAndTime(e.opensAt*1000)+(first?' (first nomination '+clock(first*1000)+')':''):no,When(opens,openTime)],['Final nomination window ends',e?dayAndTime(e.opensAt*1000+ERA.windows*ERA.window):no,end?calc(dayAndTime(end)):quiet('Not set')],['Every player auction resolved',lastWin?dayAndTime(lastWin):no,'When each one closes, by MFL’s clock'],['Retention ends',faaEnd?noYear(faaEnd)+', when the Free Agent Auction closed':no,'When the '+season+' Free Agent Auction closes']].map(([name,was,next],i)=>({n:i+1,name,was,next}));
 const span=i=>{const a=start+i*ERA.window,b=a+ERA.window;return dayAndTime(a).replace(/ ET$/,'')+' – '+dayAndTime(b);},state=i=>now>=start+(i+1)*ERA.window?'past':now>=start+i*ERA.window?'now':'next',opened=nominationRows(replay,'era');
 return [h('section',{class:'ar-alerts','aria-label':'Alerts for this auction'},h('b',null,'Alerts'),h('span',null,'No actions required. This auction has no nomination obligation.')),
  h('div',{class:'ar-prep'},h('div',null,h('section',{class:'ar-block',id:'ar-calendar'},SectionHead('Calendar','seven separate events · '+snapshot.season+' as it ran, '+season+' from the league calendar',link('Full calendar','#/calendar')),StackTable({caption:'The Expired Rookie Auction, event by event',rows,columns:[{key:'n',label:'#',num:true},{key:'name',label:'Event',id0:true,render:r=>h('b',null,r.name)},{key:'was',label:String(snapshot.season),sub:'as it ran',render:r=>r.was},{key:'next',label:String(season),sub:'league calendar',render:r=>r.next}]}),
    h('p',{class:'ar-foot'},(draft?'The Rookie Draft ('+noYear(draft)+') overlaps but is its own event. ':'')+'A calculated date never opens anything; the league calendar does.'))),
   h('div',null,h('section',{class:'ar-block'},SectionHead('Nomination windows',String(season)),start?h('ol',{class:'ar-winlist'},Array.from({length:ERA.windows},(_,i)=>h('li',{class:'is-'+state(i)},h('b',null,'Window '+(i+1)),h('span',null,span(i)),h('span',null,state(i))))):h('p',{class:'muted'},'The opening isn’t set yet.'),h('p',{class:'ar-foot'},'Anchored at 6 AM and 6 PM ET, not rolling. At most one nomination per franchise per window; unused windows don’t carry over.')),
    h('section',null,SectionHead('Pool states'),kv([['Before the deadline','Preliminary · research only'],['After the drops','Confirmed'+(replay?' · '+replay.era.pool.length+' in '+snapshot.season+(opened?', '+opened.length+' nominated':''):'')],['Pool not verified','Nominations stay closed, with the reason']])),
    h('details',{class:'ar-how',open:''},h('summary',null,'How this works: the bidding clock'),h('ul',null,['Bidding runs '+ERA.clock/HOURS+' hours, as the rule says. When you’re signed in during the auction, the room shows MFL’s own closing time for each player.','After window '+ERA.windows+' ends, the auction reads Final bidding underway until every player auction resolves.'].map(t=>h('li',null,t)))))),
  snapshot.contracts?ComingUp(snapshot,id,{start:'era'}):null].filter(Boolean);
}
export const Prepare=x=>x.event==='faa'?PrepareFaa(x):PrepareEra(x);

// ---------- my targets ----------
export function MyTargets({snapshot,id,event}){
 const plan=PlanTable({snapshot,id,index:playerIndex(snapshot),whole:true});
 return [h('section',{class:'ar-block'},SectionHead('My targets',fname(id)+' · private · this browser · this franchise only'),plan.node,OWN()),snapshot.contracts?ComingUp(snapshot,id,{start:event,watched:plan.draw}):null].filter(Boolean);
}
