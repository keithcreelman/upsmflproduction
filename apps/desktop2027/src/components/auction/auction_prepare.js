// Auctions › Prepare: where this team stands with its plan counted, who may be available beside the owner's own private targets, and behind a press the dates, the rules and what every franchise has paid. The spending plan is the Cap Plan's own (front_office/auction_plan.js), worked out by the same planner. Dates come from the league
// calendar; one nobody has set says so. The plan is this owner's own and never leaves the browser. No suggested target and no advice.
import {ownOr,your} from '../kit/own.js';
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
import {SAVED_DATES,leagueDates} from '../../data/league_dates_2027.js';
import {NOMINATION_FINES} from '../../data/auction_fines.js';
import {todayOr,nowOr} from '../../data/today.js';
import {moneyExact,plural,weekdayDateLabel,easternTimeLabel,isAmount} from '../../format/index.js';
import {auctionHref} from './auction_head.js';
import {nominationRows} from './auction_past.js';
import {ResearchBrief} from './auction_research.js';
import {openDesk} from '../front_office/desk.js';
import {AuctionPlan,Strategies,suppose,wonHere} from '../front_office/auction_plan.js';
import {TryPrice} from '../front_office/auction_view.js';
import {Notices,WhosePlan} from '../front_office/plan_panel.js';
import {openStarts} from '../front_office/plan_board.js';
import {spendOf} from '../front_office/plan_money.js';
import {words} from '../front_office/desk.js';
import {keepPlace} from '../../lib/keep_place.js';
import {officeTeam} from '../../data/cap_team.js';
import {SectionHead,dash,fname,kv,link,playerCell,quiet} from './auction_bits.js';
import {halfUpText} from '../../data/half_up.js';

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
/** room: what the plan leaves to spend, and players: how many it still has to find; with them the targets are added up against both. */
function PlanTable({snapshot,id,index,most,whole=false,room=null,players=null,desk=null}){
 const watch=watchlist(id),plan=privatePlan(id),needs=spotsNextSeason(snapshot,id,index),step=FAA.increment,out=h('div',{class:'ar-block'}),said=h('p',{role:'status',class:'muted cap'});
 const box=(r,key,attrs)=>h('input',{class:'field','data-fk':'plan:'+key+':'+r.playerId,'aria-label':(key==='target'?'Your target for ':'Your note on ')+(r.name??'this player'),autocomplete:'off','data-no-record':'',value:key==='target'?r.target??'':r.note,...attrs,on:{change:e=>{
  const now=plan.get(r.playerId),next={target:now?.target??null,note:now?.note??''};
  if(key==='target'){const t=Number(e.target.value);if(e.target.value!==''&&!(t>0&&t%step===0)){said.textContent='Not saved: use steps of '+moneyExact(step)+'.';return;}next.target=t>0?t:null;const at=desk?.(),on=at&&next.target&&wonHere(at,r.playerId);if(on&&on.amt!==next.target)at.change(()=>at.book.edit((_,p)=>{p.buys.find(b=>b.id===on.id).amt=next.target;}),(r.name??'This player')+' is counted at '+moneyExact(next.target)+' in your plan now.');}else next.note=e.target.value.trim();
  plan.set(r.playerId,next);said.textContent='Saved in this browser.';sum.replaceChildren(...adds());}}});
 const d=desk?.()??null,win=r=>{const on=wonHere(desk(),r.playerId);return h('button',{type:'button',class:'ubtn sm ap-if','data-fk':'ap-if:'+r.playerId,'aria-pressed':String(!!on),'aria-label':(on?'Counted at '+moneyExact(on.amt):'If I win')+': '+(r.name??'this player'),on:{click:()=>suppose(desk(),{id:r.playerId,pos:r.pos,price:plan.get(r.playerId)?.target})}},on?'Counted at '+moneyExact(on.amt):'If I win');};
 const sum=h('p',{class:'ar-sum'}),adds=()=>{const set=planRows(index,watch,plan).filter(r=>r.target&&!(desk&&wonHere(desk(),r.playerId)));if(!set.length||room===null)return [];const spent=set.reduce((n,r)=>n+r.target,0),left=room-spent,more=players===null?0:Math.max(0,players-set.length);return [h('b',null,plural(set.length,'target')+': '+moneyExact(spent)+'. '),left<0?h('b',{class:'ar-why'},moneyExact(-left)+' more than your plan leaves.'):'At most '+moneyExact(left)+' would be left'+(more?' for '+plural(more,'more player')+', about '+moneyExact(Math.floor(left/more/step)*step)+' each.':'.')];};
 function draw(){
  const rows=planRows(index,watch,plan),shown=most?rows.slice(0,most):rows;
  out.replaceChildren(rows.length?StackTable({caption:'Your plan',tableClass:'ar-plan-table',rows:shown,columns:[...(whole?[{key:'star',label:h('span',{class:'sr-only'},'Watchlist'),render:r=>h('button',{type:'button',class:'research-star','data-fk':'star:'+r.playerId,'aria-label':'Watchlist: '+(r.name??'this player'),'aria-pressed':String(r.starred),on:{click:()=>{watch.toggle(r.playerId);draw();out.querySelector('[data-fk="star:'+r.playerId+'"]')?.focus();}}},r.starred?'★':'☆')}]:[]),
    {key:'name',label:'Watchlist',id0:true,render:r=>playerCell(r,snapshot)},...(whole?[{key:'team',label:'Team now',render:r=>r.player?.franchiseId?fname(r.player.franchiseId):quiet(r.player?'Free agent':'Not listed')},{key:'ppg',label:snapshot.season+' PPG',num:true,render:r=>Number.isFinite(r.player?.ppg)?halfUpText(r.player.ppg):dash('Not available')}]:[]),
    {key:'fills',label:'Fills',render:r=>{const f=opensFor(needs?{now:needs}:null,r.pos);return f===null?quiet('Not verified'):f||quiet('No open spot');}},{key:'target',label:'Your target',num:true,render:r=>box(r,'target',{type:'number',inputmode:'numeric',min:step,step})},...(d?[{key:'won',label:'In your scenario',render:win}]:[]),{key:'note',label:'Note',render:r=>box(r,'note',{type:'text',maxlength:120})}]})
   :h('p',{class:'muted'},'Star a player to add them here, then set the most you would pay.'),...(shown.length<rows.length?[h('p',null,link('All '+rows.length+' in My targets →',auctionHref('My targets','faa')))]:[]),sum,said);sum.replaceChildren(...adds());
 }
 draw();
 return {node:out,draw};
}
const OWN=()=>h('p',{class:'ar-foot'},'Your numbers, private to this browser.');

// ---------- the Free Agent Auction ----------
function CantBid(snapshot,id,replay,season){
 const index=playerIndex(snapshot),names=new Map((replay?.players??[]).map(p=>[p[0],p])),mine=[...new Map((replay?.faa.cuts??[]).filter(c=>c[1]===id).map(c=>[c[2],c])).values()].map(([at,,player])=>{const p=index.byId.get(player)??null,cut=cutBlock(replay,id,player);return {playerId:player,player:p,name:p?.name??names.get(player)?.[1]??null,pos:p?.pos??names.get(player)?.[2]??null,at,cut};});
 return h('section',{class:'ar-block'},SectionHead(ownOr(id,'Who you can’t bid on','Who this team can’t bid on'),'cut, then bid again · checked at every nomination and bid'),
  kv([[ownOr(id,'Entered the offseason under contract, then you cut him','Entered the offseason under contract, then cut by this team'),h('b',{class:'ar-why'},ownOr(id,'Blocked for you','Blocked for this team'))],[ownOr(id,'His contract had expired, you tagged him, then cut him','His contract had expired, then tagged and cut by this team'),h('span',null,h('b',{class:'ar-done'},'Eligible'),' (tag exception)')],['Expired rookie, released into the Expired Rookie Auction and not won there',h('span',null,h('b',{class:'ar-done'},'Eligible'),' (expired-rookie exception)')]]),
  h('p',{class:'ar-foot'},'It goes by his contract status entering the offseason, whenever the cut happens: there is no reset before the auction. Other franchises can bid on him. It applies to the Free Agent Auction only and ends when it closes.'),
  StatePanel({kind:'unavailable',title:your(id,'Your')+' '+season+' offseason cuts: not available yet',body:'They’re listed here once the '+season+' offseason starts.'}),
  replay?h('details',{class:'ar-how'},h('summary',null,your(id,'Your')+' '+snapshot.season+' offseason cuts · '+mine.length),mine.length?StackTable({caption:your(id,'Your')+' '+snapshot.season+' offseason cuts',rows:mine,columns:[{key:'name',label:'Player',id0:true,render:r=>playerCell(r,snapshot)},{key:'at',label:'Cut',num:true,render:r=>noYear(dayIn(r.at))},{key:'may',label:snapshot.season+' Free Agent Auction',render:r=>r.cut.ok?h('b',{class:'ar-done'},'Eligible'):r.cut.code==='own_cut'?h('b',{class:'ar-why'},ownOr(id,'Blocked for you','Blocked for this team')):h('span',{class:'ar-why'},'Contract not on record: ask the commissioner')}]}):h('p',{class:'muted'},'MFL lists none.')):null);
}
const dayIn=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date(at*1000));
/** The live plan worked out, what it leaves for next season's auction (the most it can be) and how many players are still to find. The Cap Plan's own figures. */
function toSpend(snapshot,id){const x=snapshot.contracts?openDesk(snapshot,officeTeam(snapshot,id)).x:null,after=x?.after[1]??null;return {x,room:Array.isArray(after)?after[1]:after,players:x?x.need:null};}
const daysTo=(day,from)=>Math.round((Date.parse(day)-Date.parse(from))/864e5);
/** Where the team stands, with the moves in its live plan counted: the same figures as the Cap Plan. */
function Standing({snapshot,id,season,d,when}){
 const x=d?.x,money=x?spendOf(d):null,moves=x?x.items.filter(i=>i.ok).length:0,lineup=x?openStarts(x):[],today=todayOr(snapshot.snapshotDate),next=when.find(w=>w.day&&w.day>=today)??null,tile=(label,big,...more)=>h('div',null,h('dt',null,label),h('dd',null,big),h('dd',{class:'ar-tn'},...more));
 const left=v=>Array.isArray(v)&&v[1]<0?'Over by '+moneyExact(-v[1]):typeof v==='number'&&v<0?'Over by '+moneyExact(-v):words(v),text=x?left(money.left):'Not available';
 return h('section',{class:'ar-stand','aria-label':ownOr(id,'Where you stand for ','Where this team stands for ')+season},h('dl',{class:'ar-tiles'},
  tile('To spend in '+season,text[0].toUpperCase()+text.slice(1),(moves?plural(moves,'planned move')+' and rookies counted':'As signed today, after rookies')+(money?.auction?', less '+moneyExact(money.auction)+' '+ownOr(id,'you’ve planned here','in this plan'):'')+'. ',link('Decisions & Cap Plan →',sectionHref('front-office','Decisions & Cap Plan'))),
  tile('Players to sign',x?String(x.need):'Not available',x?.need?'to reach '+FAA.rosterLeast+' when the auction closes':x?ownOr(id,'You already have ','It already has ')+FAA.rosterLeast+'.':''),
  tile('Starting spots open',x?String(18-x.lineup.filled):'Not available',lineup.length?lineup.join(' · '):x?'Every spot can be filled.':''),
  tile('Next date',next?noYear(next.day).replace(/^\w+, /,''):'Not set',next?next.name+', in '+plural(daysTo(next.day,today),'day')+'.':'The commissioner sets it.')),
  h('p',{class:'ar-foot'},next&&next.day>today?'No actions required now. '+(next.id==='cuts'?ownOr(id,'You only need to cut if you are over the roster limit then.','Cuts are needed only over the roster limit then.'):''):link('See the room →',auctionHref('Room','faa'))));
}
function Rules(){
 const [first,then,last]=NOMINATION_FINES.map(v=>moneyExact(v));
 return h('section',{class:'ar-block'},SectionHead('Nominations'),h('p',{class:'ar-foot'},'From the opening, '+FAA.nominations+' nominations are required each ET day until you can field a legal lineup. A missed day costs '+first+' this season and next for the first offense, then '+then+', then '+last+'; a 4th is a league-fit review. Extra nominations: a warning first, then the same amounts. Telling the league ahead of an absence voids the day.'));
}
const Fold=(title,note,...body)=>h('details',{class:'ar-how ar-fold'},h('summary',null,title,note?h('small',{class:'muted'},' '+note):null),...body);
function PrepareFaa({snapshot,id,wins,replay}){
 const d=dates(snapshot),{season}=d,opens=d.get('ups_fa_auction_start'),cuts=d.get('ups_last_day_for_cuts'),index=playerIndex(snapshot),desk=()=>openDesk(snapshot,officeTeam(snapshot,id),paint),has=!!snapshot.contracts,x=has?desk().x:null,targets=h('div',null),ways=h('div',{class:'ap-build ap-ways'}),stand=h('div',null),build=h('section',{class:'ar-block ap-build'}),past=replay?.events.faa.lastNominationDay,noon=opens.day?(d.row(season,'freeAgentAuction')?.time?easternTimeLabel(d.row(season,'freeAgentAuction').time):null):null;
 const rows=[['Cutdown deadline','A deadline only for a team over the roster limit',When(cuts),How(cuts,cuts.day?'48 hours before the opening':null)],['Auction opens','Automatic event',When(opens,noon),How(opens)],['Final nomination day','Automatic event',When(d.get('ups_faa_nom_deadline')),How(d.get('ups_faa_nom_deadline'),(d.get('ups_faa_nom_deadline').day?'on the league calendar':'Set separately')+(past?' ('+snapshot.season+': '+noYear(past)+')':''))],['Auction completes','Automatic event','When every player auction has resolved',quiet('12 days is the planning window, not a cutoff')],['Contract elections (MYAC)','Optional window, not a deadline',d.get('ups_contract_deadline').day?'Until '+When(d.get('ups_contract_deadline')):quiet('Not set'),How(d.get('ups_contract_deadline'),d.get('ups_contract_deadline').day?'the September contract deadline':null)]].map(([name,kind,when,how],key)=>({key,name,kind,when,how}));
 const when=[['cuts','cutdown deadline',cuts],['opens','the auction opens',opens],['last','final nomination day',d.get('ups_faa_nom_deadline')]].map(([key,name,v])=>({id:key,name,day:v.day}));
 let plan=null;const tryIt=h('div');
 /** The plan can change here, in Quick look or in another tab: the figures, the split and the targets are drawn again from it, and the list of players isn't. */
 function paint(){
  const d=has?desk():null;keepPlace(stand,null,()=>stand.replaceChildren(Standing({snapshot,id,season,d,when})));
  if(d)keepPlace(build,null,()=>build.replaceChildren(...[SectionHead(ownOr(id,'Build your auction','Try an auction plan'),'a plan, not bids'),WhosePlan(d),Notices(d),AuctionPlan(d,{bar:true})].flat(4).filter(Boolean)));
  if(d)keepPlace(tryIt,null,()=>tryIt.replaceChildren(TryPrice(d)));
  keepPlace(ways,null,()=>ways.replaceChildren(...[d?Strategies(d):null].flat(3).filter(Boolean)));
  keepPlace(targets,null,()=>{plan=PlanTable({snapshot,id,index,most:SHORT,...toSpend(snapshot,id),desk:has?desk:null});targets.replaceChildren(plan.node);});
 }
 paint();if(has){const {book}=desk(),off=book.watch(()=>(build.isConnected?paint():off()));}
 return [h('div',{class:'ar-prep ar-prep-faa'},stand,
  h('div',{class:'ar-work'},has?build:null,h('div',{class:'ar-side2'},h('section',{class:'ar-block'},SectionHead('Your targets','private · this browser only'),targets,OWN()),has?ComingUp(snapshot,id,{watched:()=>plan.draw(),page:10}):null)),ways,
  h('div',{class:'ar-folds'},
   has?Fold('Try a winning price','what a contract would cost each season, the same every year or loaded',tryIt):null,
   Fold('Dates','cutdown, opening, last nominations, contract elections',h('section',{class:'ar-block',id:'ar-calendar'},SectionHead('Milestones','from the league calendar',link('Full calendar','#/calendar')),StackTable({caption:'Milestones of the '+season+' Free Agent Auction',rows,columns:[{key:'name',label:'Milestone',id0:true,render:r=>h('span',null,h('b',null,r.name),h('small',{class:'muted ar-kind'},r.kind))},{key:'when',label:'When',render:r=>r.when},{key:'how',label:'Status',render:r=>r.how}]}),h('p',{class:'ar-foot'},'The cutdown deadline is always 48 hours before the opening. If the opening moves, it moves too. It doesn’t change how cut penalties are charged.'))),
   Fold(ownOr(id,'What applies to you','What applies to this team'),ownOr(id,'nominations, fines, and who you can’t bid on','nominations, fines, and who this team can’t bid on'),Rules(),CantBid(snapshot,id,replay,season),h('section',{class:'ar-block'},SectionHead('The pool'),h('p',{class:'ar-foot'},'Preliminary until the cutdown deadline: it can still change as owners cut players, and nothing can be nominated. After that it is confirmed against MFL, and a question about a player is settled before anyone can nominate that player.'))),
   Fold('What every franchise has paid','every auction since 2021',ResearchBrief({snapshot,id,wins:wins.faa,replay})),
   h('p',{class:'ar-links'},link('Franchise research →',auctionHref('Franchise research','faa')),link('Statistics →','#/statistics'),link('Auction rules →','#/rules-help/acquiring'))))];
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
 const {room,players}=event==='faa'?toSpend(snapshot,id):{},plan=PlanTable({snapshot,id,index:playerIndex(snapshot),whole:true,room:room??null,players});
 return [h('section',{class:'ar-block'},SectionHead('My targets',fname(id)+' · private · this browser · this franchise only'),plan.node,OWN()),snapshot.contracts?ComingUp(snapshot,id,{start:event,watched:plan.draw}):null].filter(Boolean);
}
