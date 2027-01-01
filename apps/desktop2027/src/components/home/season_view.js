// Home by time of year (R02 section 2 and 3; Home boards 1 to 12): the line under the header, and the spotlight. phase.js says what time of year it is; this file
// says it in words. A source that doesn't reach this site is named as not available. Nothing here guesses a pick, a bid, a result or an hour nobody has set.
import {h} from '../../lib/dom.js';
import {icon} from '../icons.js';
import {matchupHref} from '../standings/scores_verified.js';
import {FranchiseCell} from '../cell/cell.js';
import {Identity} from '../identity/identity.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {countdown,plural,weekdayDateLabel,easternTimeLabel,dateTimeLabel,snapshotDateLabel} from '../../format/index.js';
import {currentWeek,weekName,weekState,picksDecided,otherTeam,firstRoundHolder} from '../league/season_model.js';
import {weekModel} from '../game_day/week_model.js';
import {EVENT_NAMES,whenLabel} from '../standings/calendar_verified.js';
import {daysAhead,dayLine,OPENS} from '../../data/league_days.js';
import {weekOneDay} from '../../data/cap_cut.js';
import {connected,heldRead,liveRead} from '../kit/act.js';
import {leagueNow} from '../../live/league_clock.js';
import {daysBetween,BID_RUNS,unknownWhy} from './phase.js';
import {SEASON_LIMIT,AUCTION_LIMIT} from '../../data/roster_limit.js';
import {RULES} from '../../data/cap_team.js';
import {STARTERS} from '../../data/alerts_league.js';
import {offersText,draftCapital,tagsAhead} from './rail.js';
import {eligibleWords,allowedWords} from '../../data/tag_status.js';
import {lastConfirmed} from '../../data/league_season.js';
import {lineupGap} from './home_league.js';
import {Unofficial,isUnofficial,matchupOpen,overWord} from '../league/result_label.js';
import {halfUpText} from '../../data/half_up.js';
const link=(text,route)=>h('a',{class:'ulink',href:'#/'+route},text,' ',icon('arrow-right'));
const fname=id=>franchiseById(id)?.name??'Not available',team=id=>FranchiseCell({franchise:franchiseById(id)});
const andList=xs=>xs.length>1?xs.slice(0,-1).join(', ')+' and '+xs.at(-1):xs[0];
const kv=rows=>h('dl',{class:'ukv hfacts'},rows.filter(Boolean).flatMap(([label,value])=>[h('dt',null,label),h('dd',null,value)]));
const COUNT=['No','One','Two','Three','Four','Five'],NOT_HERE=text=>h('span',null,h('span',{class:'state not-verified'},'Not available'),' ',text);
const clockOf=ms=>dateTimeLabel(new Date(ms));
/** "Mon 6:00 AM ET" from a moment. */
const dayClock=ms=>clockOf(ms).replace(/^(\w{3}) \w{3} \d+, /,(_,day)=>day+' ');

/** What the league reads say about this week's games for one team, or null when nothing was read. */
export function weekFor(snapshot,week){const rosters=heldRead('rosters',{})?.data??null,games=heldRead('games',{week})?.data??null;return Number.isInteger(week)?weekModel({snapshot,week,rosters,games}):null;}
/** The first of this team's starters still to lock: {at} · {none:true} when every one has started · null when the kickoffs aren't known. */
export function firstLock(model,id){
 const t=model?.team(id);if(!t?.starterIds||!model.games)return null;
 const lines=t.starterIds.map(x=>t.lines.get(x)).filter(p=>p&&p.state!=='noGame');if(!lines.length||lines.some(p=>p.kickoff===null))return null;
 const ahead=lines.filter(p=>!p.started&&p.kickoff>model.now).map(p=>p.kickoff);return ahead.length?{at:Math.min(...ahead)}:{none:true};
}
/** Asked for once, then filled in where it stands, so a Home that is drawn often never asks twice. */
export function whenRead(week,node,draw){
 if(!connected()||!Number.isInteger(week)){return;}
 if(heldRead('games',{week})?.data&&heldRead('rosters',{})?.data)return;
 Promise.all([liveRead('games',{week}),liveRead('rosters',{})]).then(()=>{if(node.isConnected)draw();});
}
/** Has this week's first day come? Week 1 starts on weekOneDay; every later week starts on a Thursday, as the league calendar's playoff weeks do. */
export function weekBegun(season,week,today){
 if(!Number.isInteger(week))return false;const one=weekOneDay(season),toThursday=(11-new Date(one+'T00:00:00Z').getUTCDay())%7;
 return daysBetween(one,today)>=(week===1?0:toThursday+7*(week-1));
}
/** The next league date, or null. A row that only marks the first day of a playoff week is left out once that week has begun: the strip already names the week. */
export function nextDay(snapshot,phase){
 if(!snapshot.calendar)return null;const begun=weekBegun(snapshot.season,phase.week,phase.today);
 return daysAhead(snapshot.calendar).next.find(r=>!(begun&&['playoffs1','playoffs2','finals'].includes(r.key)&&r.start<=phase.today))??null;
}
const next=(snapshot,phase)=>{const r=nextDay(snapshot,phase);return r?[h('span',{class:'muted'},'Next '),dayLine(r)]:null;};
function weekRight(snapshot,id,phase,mine){
 const box=h('span',{class:'hcalendar-next'}),week=phase.week;
 const draw=()=>{const model=weekFor(snapshot,week),lock=id?firstLock(model,id):null,on=Number.isInteger(week)&&weekState(snapshot,week)==='on',begun=Boolean(id)&&Number.isInteger(week)&&weekState(snapshot,week)!=='final'&&weekBegun(snapshot.season,week,phase.today);
  box.replaceChildren(...(lock?.at?[h('b',{class:'hcount'},countdown(lock.at-leagueNow())),' ',h('span',{class:'muted'},'to '+(mine?'your':'this team’s')+' first lineup lock')]:on||lock?.none?[h('b',null,'Week '+week),' ',h('span',{class:'muted'},on&&!lock?.none?'games in progress':'every starter has started')]:begun?[h('span',{class:'muted'},'First lineup lock: '),'Not available']:next(snapshot,phase)??[]));};
 draw();whenRead(week,box,draw);return box;
}
const until=(phase,row,what)=>row?h('span',{class:'hcalendar-next'},h('b',{class:'hcount'},daysBetween(phase.today,row.start)>0?plural(daysBetween(phase.today,row.start),'day'):'Today'),' ',h('span',{class:'muted'},what+' '+weekdayDateLabel(row.start).replace(/, \d{4}$/,''))):null;
const NEXT_WORDS={tagDeadline:'until tags and rookie extensions close',rookieDraft:'until the Rookie Draft',expiredRookieAuction:'until the Expired Rookie Auction opens',cutDeadline:'until the last cuts before the Free Agent Auction',freeAgentAuction:'until the Free Agent Auction opens',contractDeadline:'until the contract deadline',playoffs1:'until the playoffs',playoffs2:'until round 2',finals:'until the finals',tradeDeadline:'until the trade deadline',mymDeadline:'until preseason MYMs close',extensionDeadline:'until preseason extensions close'};
const STAGES={early:'Contracts and cuts',prep:'Draft and auctions'};
/** The strip: {title, line, right}. facts null: nobody is signed in, so no team's own game is named. */
export function stripOf(snapshot,phase,{facts=null,id=null}={}){
 const {row,auction}=phase,week=phase.week??currentWeek(snapshot),round=weekName(snapshot,week),soon=()=>phase.next?until(phase,phase.next,phase.next.key===OPENS?'until the '+phase.next.season+' offseason opens':NEXT_WORDS[phase.next.key]??'until '+EVENT_NAMES[phase.next.key]):null;
 if(phase.id==='draft')return {title:'Rookie Draft '+row.season,line:(row.time?'Starts '+easternTimeLabel(row.time)+' · ':'')+'picks are entered by the commissioner as they are made',right:h('span',{class:'hcalendar-next'},'Today')};
 if(phase.id==='era'){const w=auction.window;return {title:'Expired Rookie Auction',line:auction.opensAt===null?'Opens '+weekdayDateLabel(row.start)+' · the opening hour isn’t set':'Nominations '+dayClock(auction.opensAt)+' to '+dayClock(auction.opensAt+auction.rules.window*auction.rules.windows)+' · six 12-hour windows',
  right:h('span',{class:'hcalendar-next'},...(!w?['Today']:w.phase==='before'?[h('b',{class:'hcount'},countdown(w.next-phase.now)),' ',h('span',{class:'muted'},'until it opens')]:w.phase==='over'?['Nominations closed']:['Window '+w.number+' of '+auction.rules.windows,' ',h('span',{class:'muted'},'closes in '+countdown(w.to-phase.now))]))};}
 if(phase.id==='faa'){const w=auction.window;return {title:'Free Agent Auction',line:(auction.opened===false?'Opens ':'Opened ')+(auction.opensAt===null?weekdayDateLabel(row.start):clockOf(auction.opensAt))+' · runs until every auction resolves',
  right:h('span',{class:'hcalendar-next'},...(!w?[]:w.phase==='before'?[h('b',{class:'hcount'},countdown(w.next-phase.now)),' ',h('span',{class:'muted'},'until it opens')]:w.phase==='over'?['Nominations closed']:['Nomination day '+w.number,' ',h('span',{class:'muted'},'ends in '+countdown(w.to-phase.now))]))};}
 if(phase.id==='deadline')return phase.closed?{title:'Trading closed',line:'The deadline passed at '+easternTimeLabel(row.time)+' · trading reopens in the offseason',right:h('span',{class:'hcalendar-next'},next(snapshot,phase))}
  :{title:'Trade deadline today',line:phase.closes===null?'The hour isn’t set':'Closes at '+easternTimeLabel(row.time)+' · then no trades until the offseason',right:phase.closes===null?null:h('span',{class:'hcalendar-next'},h('b',{class:'hcount'},countdown(phase.closes-phase.now)),' ',h('span',{class:'muted'},'to make a trade'))};
 if(phase.id==='champion'&&!phase.stage)return {title:snapshot.season+' season complete',line:fname(phase.champion.winner.franchiseId)+' won the UPS Championship',right:soon()};
 if(phase.id==='preseason')return {title:'Preseason',line:'Rosters and contracts are set before Week 1',right:until(phase,row,'until the contract deadline,')};
 if(phase.id==='unknown')return {title:phase.ends?'League calendar out of date':'Week not known',line:unknownWhy(phase),right:null};
 if(phase.id==='offseason'||phase.stage)return {title:(phase.stage?snapshot.season+1+' offseason · '+STAGES[phase.stage]:'Offseason'),line:phase.next?dayLine(phase.next):'The next league date isn’t set',right:soon()};
 const title=(phase.id==='playoffs'?'Playoffs · ':'')+'Week '+week+(round==='Regular season'?'':' · '+round);
 if(!facts)return {title,line:null,right:h('span',{class:'hcalendar-next'},next(snapshot,phase))};
 const mine=facts.mine,own=facts.game?.slots.find(s=>s.franchiseId===id),opponent=facts.game?.slots.find(s=>s.franchiseId&&s.franchiseId!==id),bowl=facts.path&&facts.path.side.key!=='championship'?facts.path.side.name+' · ':'',on=weekState(snapshot,week)==='on';
 const line=facts.game?bowl+(own.seed&&opponent?.seed?facts.game.slots.map(s=>'No. '+s.seed+' '+fname(s.franchiseId)).join(' at '):opponent?fname(id)+' against '+fname(opponent.franchiseId):fname(id)+' waits for an opponent')+(matchupOpen(snapshot,facts.game)?', if the Week '+(facts.game.week-1)+' results hold':'')
  :facts.path?bowl+'No game for '+fname(id)+' this week':(facts.games.length>1?(COUNT[facts.games.length]??facts.games.length)+' opponents this week':facts.games.length?fname(id)+' against '+andList(facts.games.map(g=>fname(otherTeam(g,id)))):'No game this week')+' · blind bids run '+BID_RUNS;
 return {title,line,right:weekRight(snapshot,id,phase,mine),on};
}
export function Strip(snapshot,phase,opts){const s=stripOf(snapshot,phase,opts);return h('div',{class:'hcalendar sx-band ondark'},h('div',{class:'sx-where'},h('strong',{class:'sx-title'},s.title),s.line?h('p',null,s.line):null,opts?.record?h('p',{class:'sx-record'},opts.record):null),opts?.figures?.length?h('div',{class:'sx-figs'},opts.figures.map(([label,value,note])=>h('div',{class:'sx-fig'},h('small',{class:'sx-k'},label),h('b',null,value),note?h('small',{class:'sx-n'},note):null))):null,h('div',{class:'sx-right'},s.right,opts?.after??null));}

export const Spot=(title,right,...body)=>h('section',{class:'hsec',id:'spotlight','aria-labelledby':'spotlight-h'},h('div',{class:'hsec-h'},h('h2',{id:'spotlight-h'},title),right),...body);
const one=v=>v===null||v===undefined?null:halfUpText(Number(v));
/** My matchups (board 1): this team's score so far, and each opponent beside it. Before kickoff there is no score, only MFL's projection, and it says so. */
/** Where one team stands in a week that isn't final, in a few words: a lineup that isn't complete, who is left to play, the projected finish. t: the team in weekFor(), or null. */
export const standsNow=(snapshot,week,t,mine)=>t?[lineupGap(snapshot,week,t.id),t.toPlay!==null&&t.toPlay!==undefined&&!(t.toPlay===0&&!t.started)?t.toPlay+' to play':null,t.finish?.total!=null?(mine?t.started?'projected final ':'projected ':'proj ')+one(t.finish.total):null].filter(Boolean).join(' · ')||(t.started?'':'Not started'):'Not started';
export function Matchups(snapshot,facts,id){
 const week=facts.week,host=h('div',{class:'hmatch-board'});
 const draw=()=>{
  const m=weekFor(snapshot,week);if(!m)return host.replaceChildren(h('p',null,'No game is on the schedule.'));
  const rivals=[...new Set(m.opponents(id))],me=m.team(id),said=t=>m.final?overWord(snapshot,week):standsNow(snapshot,week,t,t.id===id);
  const big=t=>t.points!==null?h('strong',{class:'num hbig'},one(t.points)):h('strong',{class:'hbig is-none'},t.started?'Not available':'–',t.started?null:h('span',{class:'sr-only'},' not started'));
  host.replaceChildren(h('div',{class:'hmatch-own'},team(id),big(me),h('span',{class:'muted cap'},said(me))),
   h('div',{class:'hmatch-opponents'},rivals.length?rivals.map(x=>{const t=m.team(x),gap=me.points!==null&&t.points!==null?Math.round((me.points-t.points)*10)/10:null,word=gap===null?null:gap>0?m.final?'Won':'Leading':gap<0?m.final?'Lost':'Trailing':'Tied';
    return h('div',{class:'hmatch-opponent'},h('div',{class:'hmatch-opponent-name'},h('a',{class:'hgo',href:matchupHref({week,franchiseA:id,franchiseB:x},id)},team(x),h('span',{class:'sr-only'},', Week '+week+' against '+fname(id)+', open the scoreboard')),h('small',{class:'muted'},said(t))),h('div',{class:'hmatch-nums'},big(t),word?h('span',{class:'hgap num is-'+(gap>0?'up':gap<0?'down':'even')},(gap>0?'+':gap<0?'−':'')+halfUpText(Math.abs(gap))):null,word?h('span',{class:'hchip is-'+(gap>0?'good':gap<0?'bad':'')},word):null));}):h('p',null,'No opponent this week.')));
 };
 draw();whenRead(week,host,draw);
 const s=snapshot.liveWeek?.week===week&&snapshot.liveWeek.readAt?h('p',{class:'muted cap'},(snapshot.liveWeek.teams?.some(t=>t.started&&(t.franchiseId===id||(weekFor(snapshot,week)?.opponents(id)??[]).includes(t.franchiseId)))?'Live · as of ':'Scores as of ')+dateTimeLabel(snapshot.liveWeek.readAt)):null;
 return Spot((facts.mine?'My matchups':'Matchups')+' · Week '+week,link('Game Day','game-day'),host,Unofficial(snapshot,week),s,RaceLine(snapshot,facts,id));
}
/** A team's official place in the race before the playoffs: 'race', 'clinched' or 'eliminated', from the league's own list and nowhere else. null when the list isn't
 *  here. It is never worked out from a forecast (R01 N9). The list, when the site is given one: snapshot.playoffStatus = {asOf, rows: [{franchiseId, status}]}. */
export function officialStatus(snapshot,id){const said=snapshot.playoffStatus?.rows?.find(r=>r.franchiseId===id)?.status;return ['race','clinched','eliminated'].includes(said)?said:null;}
/** In the race: the race line. Clinched: seeding. Eliminated: draft position and the picks at stake. Same plain facts for every team, and no label from a guess. */
export function RaceLine(snapshot,facts,id){
 const said=officialStatus(snapshot,id),mine=facts.mine,seed=facts.seed?'No. '+facts.seed+' in the standings now':'Not available',holder=firstRoundHolder(snapshot,id),year=snapshot.season+1,at=said&&snapshot.playoffStatus.asOf?' · as of '+snapshotDateLabel(snapshot.playoffStatus.asOf):'';
 const pick=!snapshot.draft?.inventory?'Not available':holder===id?(mine?'You hold it':'This team holds it'):'Held by '+fname(holder);
 return h('div',{id:'home-race',class:'hrace'},kv(said===null?[['Playoff status',NOT_HERE('The league’s clinched and eliminated list doesn’t reach this site yet.')],['Seed',seed]]
  :said==='race'?[['Playoff status','In the race'+at],['Seed',seed]]:said==='clinched'?[['Playoff status','Clinched a playoff place'+at],['Seeding',seed]]
  :[['Playoff status','Eliminated from the UPS Championship race'+at],[(mine?'Your':'Its own')+' '+year+' first-round pick',pick],['Picks held for '+year,draftCapital(snapshot,id,year)??'Not available']]),
  link(said==='eliminated'?'Rookie Draft':'Standings',said==='eliminated'?'rookie-draft':'league/standings'));
}
/** Trade deadline day (board 3). The teams' trades are in League pulse once; here is only how many this team made. */
export function TradeDeadline(snapshot,facts,id,phase){
 const {row,closed}=phase,mine=facts.mine,today=facts.moves?.filter(r=>r.kind==='trade'&&(r.franchiseId===id||r.partnerId===id)&&sameDay(r.at*1000,phase.now)),rows=[['Deadline',weekdayDateLabel(row.start)+(row.time?' · '+easternTimeLabel(row.time):' · the hour isn’t set')+(closed?' · passed':'')]];
 if(mine){const out=h('span',{class:'muted'},'Reading…');rows.push(['Offers to you',out]);liveRead('myOffers',{}).then(r=>out.replaceChildren(offersText(r)));}
 rows.push([mine?'Your trades today':'Trades today',!today?'Not available':today.length?plural(today.length,'trade')+' · listed in League pulse, under UPS Wire':'None recorded']);
 return Spot('Trade deadline',link('Market › Trade war room','market/trade-war-room'),kv(rows));
}
const DAYF=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}),sameDay=(a,b)=>DAYF.format(new Date(a))===DAYF.format(new Date(b));

/** The season's champion, for the weeks after the final. Only from the recorded final. */
export function Champion(snapshot,phase){
 const {winner,loser,hawktuah,season,week}=phase.champion,score=x=>x.points===null?'':' '+one(x.points);
 const soft=isUnofficial(snapshot,week);return Spot(season+' UPS '+(soft?'championship game':'champion'),link('League › History','league/history'),h('div',{class:'hchampion'},Identity({franchise:franchiseById(winner.franchiseId),slot:'eventBroadcast'}),
  h('div',null,h('p',{class:'fline hchamp-name'},fname(winner.franchiseId)),h('p',null,(soft?'Won against ':'Beat ')+fname(loser.franchiseId)+(winner.points===null?'':','+score(winner)+' to'+score(loser))+', in the Week '+week+' championship game. ',Unofficial(snapshot,week)),
   hawktuah?h('p',{class:'muted'},fname(hawktuah.franchiseId)+' won the Hawktuah Bowl.'):null)));
}
/** What a finished season leaves a team with (board 5, "Eliminated"). */
export function SeasonOver(snapshot,facts,id){
 const {path}=facts;if(!path)return null;const last=[...path.games].filter(g=>g.status==='final').at(-1),slot=last?.slots.find(s=>s.franchiseId===id),picks=last?picksDecided(path.side,last):null,pick=picks&&slot?.result?picks[slot.result==='W'?'winner':'loser']:null,holder=firstRoundHolder(snapshot,id);
 return kv([['Season',[path.side.name+' · seed '+path.seed+(last?' · '+(slot?.result==='W'?'won':slot?.result==='L'?'lost':'played')+' the '+last.title.replace(/^Game \d$/,weekName(snapshot,last.week)==='Round 1'?'Round 1 game':'semifinal'):''),' ',last?Unofficial(snapshot,last.week):null]],pick?['First-round pick',pick+' by the league’s draft-order rule'+(holder&&holder!==id?' · held by '+fname(holder):'')]:null]);
}
/** Rookie Draft day (board 9). The draft board doesn't reach this site live, so it never says who is on the clock. */
export function DraftDay(snapshot,facts,id,phase){
 const picks=snapshot.draft?.inventory?.filter(p=>p.year===phase.row.season&&p.holderFranchiseId===id).sort((a,b)=>a.round-b.round)??null;
 return Spot('Rookie Draft · today',link('Open the Draft Room','rookie-draft'),h('div',{class:'hnow'},h('p',null,h('b',null,'No pick clock and no auto-pick in UPS.'),' The commissioner enters each pick as it is made.'),h('p',null,NOT_HERE('The live draft board and who is on the clock don’t reach this site yet.'))),
  h('h3',{class:'hlabel'},(facts.mine?'My':'This team’s')+' picks in '+phase.row.season),picks===null?h('p',null,'The pick list isn’t available.'):picks.length?h('ul',{class:'hpicks'},picks.map(p=>h('li',null,h('b',null,'Round '+p.round),h('span',{class:'muted'},p.originalFranchiseId===id?'own pick':'from '+fname(p.originalFranchiseId))))):h('p',null,'None on record.'));
}
/** An auction that is on (boards 10 and 11): the rules of the window now, and a plain statement of what this site can't see. */
export function AuctionNow(snapshot,facts,id,phase){
 const {auction}=phase,w=auction.window,era=auction.id==='era',rules=auction.rules;
 const nominate=!w?['Nominations','The opening hour isn’t set']:w.phase==='before'?['Nominations','Open '+clockOf(w.next)]:w.phase==='over'?['Nominations','Closed. Open auctions run until each one resolves']
  :era?['Nominations',h('span',null,h('span',{class:'hchip'},'Optional'),' Up to one in window '+w.number+' of '+rules.windows+', until '+clockOf(w.to))]
  :['Nominations today',h('span',null,h('span',{class:'hchip is-warn'},'Required'),' Two until your roster can fill a legal lineup, then optional. The day ends at midnight ET')];
 return Spot(EVENT_NAMES[phase.row.key],link('Open Auctions','auctions'),kv([['Opened',auction.opensAt===null?weekdayDateLabel(phase.row.start):clockOf(auction.opensAt)],nominate,
   ['How a player is won','No new high bid for '+rules.clock/3600000+' hours'],auction.lastNominationDay?['Last day to nominate',weekdayDateLabel(auction.lastNominationDay)]:null]),
  h('h3',{class:'hlabel is-next'},facts.mine?'My auctions':'Auctions'),h('p',null,NOT_HERE('Open auctions, high bids and '+(facts.mine?'your':'a team’s')+' nominations so far don’t reach this site yet. MFL has them.')),
  h('p',{class:'muted cap'},era?'Every franchise may bid, original teams included.':'What a team can bid depends on its cap room and the roster spots it still has to fill. Both are in Front Office.'));
}
const CHIP={Optional:'',Required:'is-warn',Automatic:''};
const step=([title,kind,date,text,to,state])=>h('li',null,h('div',null,h('p',null,h('b',null,title),' ',h('span',{class:'hchip '+CHIP[kind]},kind)),h('p',{class:'muted cap'},text)),h('div',{class:'hstep-r'},h('span',{class:'num'},date),state?h('span',{class:'muted cap'},state):null,to?link(to[0],to[1]):null));
const dateOf=(rows,key,from)=>rows.find(r=>r.key===key&&(r.end??r.start)>=from)??null;
/** The offseason checklist (board 7): what is ahead, in the calendar's order, with which parts are a choice. Nothing here is counted as an alert. */
export function offseasonSteps(snapshot,facts,id,phase){
 const rows=(snapshot.calendar?.rows??[]).filter(r=>r.start).sort((a,b)=>a.start<b.start?-1:1),get=k=>dateOf(rows,k,phase.today),tags=tagsAhead(snapshot,id),last=lastConfirmed(snapshot),ends=last?last.contracts.rows.filter(r=>r.franchiseId===id&&r.remainingYears===1).length:facts.expiring,year=snapshot.season+1,when=r=>r?whenLabel(r):'Not set',left=r=>r?(n=>n>0?'in '+plural(n,'day'):'today')(daysBetween(phase.today,r.start)):null;
 const tag=get('tagDeadline'),draft=get('rookieDraft'),era=get('expiredRookieAuction'),cut=get('cutDeadline'),faa=get('freeAgentAuction'),contract=get('contractDeadline');
 const all=[[tag,['Tag and extension choices','Optional',when(tag),(ends===null?'Which contracts end isn’t available':plural(ends,'contract')+' end after '+snapshot.season+(tags?' · '+eligibleWords(tags)+'. '+allowedWords(tags):''))+'. Choosing none is allowed.',['Decisions & Cap Plan','front-office/decisions-and-cap-plan'],left(tag)]],
  [draft,['Rookie Draft','Automatic',when(draft),'Picks held for '+year+': '+(draftCapital(snapshot,id,year)??'not available')+'.',['Rookie Draft','rookie-draft'],left(draft)]],
  [era,['Expired Rookie Auction','Optional',when(era),'Up to one nomination in each of six 12-hour windows. None is required.',['Auctions','auctions'],left(era)]],
  [cut,['Last cuts before the Free Agent Auction','Optional',when(cut),'No cuts while the auction is on.',['Roster','front-office/roster'],left(cut)]],
  [faa,['Free Agent Auction','Required',when(faa),'Two nominations a day until the roster can fill a legal lineup.',['Auctions','auctions'],left(faa)]],
  [contract,['Contract deadline','Required',when(contract),'The active roster limit drops from '+AUCTION_LIMIT+' to '+SEASON_LIMIT+'. Multi-year deals for auction wins close.',['Decisions & Cap Plan','front-office/decisions-and-cap-plan'],left(contract)]]];
 const shown=all.filter(([r])=>r).sort((a,b)=>a[0].start<b[0].start?-1:1).map(([,x])=>x),unset=all.filter(([r])=>!r).map(([,x])=>x[0]);
 return [phase.unrecorded?h('p',{class:'muted'},'The '+snapshot.season+' final isn’t on record yet, so no champion is shown.'):null,
  shown.length?h('ol',{class:'hsteps'},shown.map(step)):h('p',null,'No league date is set yet.'),h('p',{class:'muted cap'},'Dates from the league calendar as of '+(snapshot.calendar?snapshotDateLabel(snapshot.calendar.snapshotDate):'not available')+(unset.length?'. No date set yet: '+unset.join(', '):'')+'.')];
}
/** The same list as the whole spotlight, for a season the planner doesn't cover yet. */
export const OffseasonList=(snapshot,facts,id,phase)=>Spot((facts.mine?'My offseason':'Offseason')+' checklist',link('Calendar','calendar'),offseasonSteps(snapshot,facts,id,phase));
/** This copy can't say what time of year it is, or which week: it says so and guesses nothing. */
export const NoCalendar=phase=>Spot(phase.ends?'League calendar':'This week',link('Calendar','calendar'),h('p',null,NOT_HERE(unknownWhy(phase)+'. MFL has the current week.')));
/** Between the Free Agent Auction and Week 1 (board 12). */
export function BeforeWeekOne(snapshot,facts,id,phase){
 const n=facts.active,limit=SEASON_LIMIT,least=RULES.rosterMin,over=n===null?null:n-limit,asOf=n===null?'':' Rosters as of '+snapshotDateLabel(snapshot.rosters.snapshotDate)+'.';
 return Spot('Before Week 1',link('Roster','front-office/roster'),h('ol',{class:'hsteps'},[
  ['Active roster at '+least+' to '+limit,'Required',whenLabel(phase.row),n===null?'The roster isn’t available, so this can’t be checked.':over>0?n+' active: '+plural(over,'player')+' to release, trade or move by the deadline.':n<least?n+' active: '+plural(least-n,'player')+' short of '+least+'.':n+' active. Within the limit.'+asOf,['Roster','front-office/roster'],n===null?'Couldn’t check':over>0||n<least?'Not met':'Met'],
  ['Multi-year deals and final-year extensions','Optional',whenLabel(phase.row),'They close at the contract deadline.',['Decisions & Cap Plan','front-office/decisions-and-cap-plan'],null],
  ['First blind-bid run','Optional','Not set','In the season, blind bids run '+BID_RUNS+'.',['Market','market'],null],
  ['Week 1 lineup','Required','Not set',STARTERS+' starters. Each one locks at his own kickoff.',['Lineup','game-day/my-matchup'],null]].map(step)));
}
