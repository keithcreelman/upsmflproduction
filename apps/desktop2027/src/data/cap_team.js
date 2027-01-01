// One team's Front Office, worked out from the league data this page was built with. Pure data, no page code; nothing here can send anything.
//
// Cap room comes only from cap_room.js. A missing part stays null, never $0.
import {tagHold} from './tag_holds.js';
import {CAP_BACK} from './trade_season.js';
import {nowOr,todayOr} from './today.js';
import {contractView,lastConfirmed} from './league_season.js';
import {position,contractType,moneyExact,dateLabel,timeLabel} from '../format/index.js';
import {capRoom} from './cap_room.js';
import {playerIndex,playerName,contractText,NO_POSITION,NFL_BYES} from './player_index.js';
import {SEASON_LIMIT} from './roster_limit.js';
import {commitments} from './cap_adjustments.js';
import {cutStop} from './cut_window.js';
import {cutCost,SEASON_WEEKS,cutChargeSeason,contractStartWeeks,taxiEligible,weekOf,PICKUPS} from './cap_cut.js';
import {priceExtension,loadExtension} from './cap_extension.js';
import {offseasonOf,weeksFinished,kindOpen} from './cap_season.js';
import {canMove,loadedKind,LIMITS} from './restructure.js';
import {tagBoard,tagEstimate} from './tag_plan.js';
import {leagueAnswer,leagueWide,leagueCut} from './league_answers.js';
import {tagLimit,limitNow,tagAnswer,noExtension,limitWord,CHECK} from './tag_limits.js';
import {TAXI,DEFENSE,taxiVerdict,countedWeeks,earlierCallups,joinHistory,APART_CUT,taxiRoom,usedWords,nth} from './taxi_rule.js';
import {activeIn2025} from './taxi_2025.js';
import {CALLUP_HISTORY} from './callup_history.js';
import {usesWeek} from './callup_week.js';
import {savedWeeks} from './nfl_weeks_2026.js';
// League rules (docs/league_context_v1.md): roster 27 to 30 once the contract deadline has passed (roster_limit.js has today's limit), floor $260,000, four MYMs a season, option pays $5,000 over the third year.
export const RULES=Object.freeze({rosterMin:27,rosterMax:SEASON_LIMIT,floor:260000,midYearDeals:4,midYearDays:14,windowDays:28,optionRaise:5000,optionFrom:2025,smallCut:5000});
export const GROUPS=Object.freeze(['Quarterbacks','Running backs','Receivers','Tight ends','Kicker · punter','Defense',NO_POSITION]);
const GROUP_OF={QB:0,RB:1,WR:2,TE:3,PK:4,PN:4,DL:5,LB:5,DB:5};
const STATUS={ROSTER:'active',INJURED_RESERVE:'ir',TAXI_SQUAD:'taxi'};
const DAY=86400;
export const dayLabel=day=>{const d=new Date(day+'T17:00:00Z');return dateLabel(d)+', '+day.slice(0,4);};
/** The offseason opening turns nothing on by itself, so no page gives a day for a kind of move. The League calendar uses these words too. */
export const EACH_KIND='Each kind of move opens when the commissioner turns it on.';
/** "Fri Jan 8, 8:00 PM ET" */
export const openingWords=off=>off.opens?dateLabel(new Date(off.opens.day+'T17:00:00Z'))+', '+timeLabel(off.opens.at):'Not set';
export const openingNote=off=>(off.open===true?'The '+off.season+' offseason is open. ':off.opens?'The '+off.season+' offseason opens '+openingWords(off)+'. ':'The day the '+off.season+' offseason opens isn’t set. ')+EACH_KIND;
const momentDay=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(at*1000));
/** Unix seconds -> the Eastern date. */
export const easternDay=momentDay;
export const calendarDay=(snapshot,season,key)=>snapshot.calendar?.rows?.find(r=>r.season===season&&r.key===key&&r.start)??null;

/** Seasons in the plan. Room is shown for this season and, as a projection, the next one; later seasons are commitments only. */
const planYears=(snapshot,franchiseId,players)=>commitments(players,snapshot.season,[],3).map((y,k)=>({year:y.year,...capRoom({snapshot,franchiseId,season:y.year}),salary:y.missing?null:y.salary,players:y.count}));
const cache=new WeakMap(),playerWeeks=id=>leagueWide('playerBox',{playerId:id});
/** The record of finished seasons' call-ups this build carries, or null. After contracts roll over it also holds the season just finished, from its last lineups here. */
const savedCallups=(s,said)=>{const last=lastConfirmed(s),saved=s.callupHistory??CALLUP_HISTORY;return !last||saved?.[last.season]||said?.[last.season]?saved:{...saved,[last.season]:finishedCallups(last)};};
const finished=new WeakMap();
/** {playerId: [weeks]} for one finished season: players whose every week is settled, and those already past their last call-up, which no later week can undo. Anyone else
 *  isn't listed, which means "not known". */
function finishedCallups(last){
 if(!finished.has(last))finished.set(last,Object.fromEntries([...new Set((last.rosters?.rows??[]).map(r=>r.franchiseId))].flatMap(id=>{const t=officeTeam(last,id);return t.rows.filter(r=>r.pick&&r.taxi.weeks&&(r.taxi.weeks.length>TAXI.callups||t.completed===SEASON_WEEKS&&!r.taxi.unsure.length&&r.taxi.most!==null&&r.taxi.most===r.taxi.least));})
  .map(r=>[r.id,r.taxi.weeks])));
 return finished.get(last);
}
/** For a review (src/live/actions.js): the players of one team whose two counts differ, or null when there is nothing to compare. priced: whether a cut has a price either way. */
export const countsApart=league=>{const s=league&&contractView(league);return !s||s.season<=TAXI.trackedFrom||!savedCallups(s)?null:fid=>officeTeam(s,fid).rows.filter(r=>r.taxi.reason==='counts_differ').map(r=>({id:r.id,why:r.taxi.detail,priced:r.cut.cost!==null}));};
/** An answer about another season's contracts isn't used: the league may still be answering for the season before. */
const about=(season,d)=>d&&d.season!==undefined&&Number(d.season)!==season?null:d;
export function officeTeam(league,franchiseId){
 const snapshot=contractView(league);   // the season the contracts are for (league_season.js). Points and ranks still come from the season that was played
 // a window can close while the page is open, so the answer is kept for a minute at most
 const read=snapshot.live?.teams??Date.parse(snapshot.sourceCommitUtc),minute=Math.floor(nowOr(read)/60000);
 const said=leagueWide('taxiCallups')?.history??null;   // the league's own count of finished seasons, read since
 const locks=tagAnswer(snapshot.season);   // who is under a tag's limits, as the league has it
 const window_=cutStop();   // whether anyone may cut now
 if(cache.get(snapshot)?.minute!==minute||cache.get(snapshot).said!==said||cache.get(snapshot).locks!==locks||cache.get(snapshot).cuts!==window_)cache.set(snapshot,{minute,said,locks,cuts:window_,teams:new Map()});
 const made=cache.get(snapshot).teams;
 // his weekly statistics settle which NFL team he was on: once they have been read, the count is made again
 const kept=made.get(franchiseId),charged=leagueAnswer(franchiseId,'nextSeason');   // next season's room rests on it
 if(!kept||kept.charged!==charged||kept.open.some(id=>playerWeeks(id)))made.set(franchiseId,((team)=>({team,charged,open:team.rows.filter(r=>r.taxi.unsure.length&&!playerWeeks(r.id)).map(r=>r.id)}))(build(snapshot,franchiseId,said)));
 return made.get(franchiseId).team;
}
function build(s,franchiseId,said){
 const season=s.season,read=s.live?.teams??Date.parse(s.sourceCommitUtc),asOf=nowOr(read)/1000,today=todayOr(s.live?.teams?momentDay(read/1000):s.snapshotDate),index=playerIndex(s.results??s),moves=s.transactions?.rows??null;
 const contracts=new Map((s.contracts?.rows??[]).map(r=>[r.playerId,r])),drafted=new Map((s.draft?.history??[]).map(d=>[String(d.playerId),d]));
 const startWeeks=moves?contractStartWeeks(moves,season):null,completed=weeksFinished(season,today,Number.isInteger(s.rosters?.week)?s.rosters.week-1:null),after=s.postseasonLineups?.rows??[],scored=s.playerScores?Math.max(s.playerScores.throughWeek,...after.map(l=>l.week)):null;
 const active=new Map();
 for(const line of [...(s.playerScores?.lineups??[]),...after])for(const p of line.players){if(!active.has(p.playerId))active.set(p.playerId,new Map());active.get(p.playerId).set(line.week,p.points??null);}   // the scoring weeks he was active in, and his points
 const past=joinHistory(savedCallups(s,said),said),auction=calendarDay(s,season,'freeAgentAuction')?.start??null,chargeSeason=cutChargeSeason(season,today,auction),off=offseasonOf(s,today,asOf),deadline=calendarDay(s,season,'contractDeadline')?.start??null;
 const spots=(s.rosters?.rows??[]).filter(r=>r.franchiseId===franchiseId),squad={active:spots.filter(r=>r.rosterStatus==='ROSTER').length,taxi:spots.filter(r=>r.rosterStatus==='TAXI_SQUAD').length,defenders:spots.filter(r=>r.rosterStatus==='TAXI_SQUAD'&&DEFENSE.includes(index?.byId.get(r.playerId)?.pos??position(r.position))).length};
 const rows=(s.rosters?.rows??[]).filter(r=>r.franchiseId===franchiseId).map(r=>{
  const c=contracts.get(r.playerId)??null,status=STATUS[r.rosterStatus],info=index?.byId.get(r.playerId)??null,pos=info?.pos??position(r.position),ref='p'+r.playerId;
  const own=moves?.filter(m=>m.added.includes(ref)||m.removed.includes(ref))??null;
  const pickup=own?.find(m=>PICKUPS.includes(m.kind)&&m.added.includes(ref))??null;
  const joined=own?.find(m=>(PICKUPS.includes(m.kind)||m.kind==='draft')&&m.franchiseId===franchiseId&&m.added.includes(ref)||m.kind==='trade'&&(m.franchiseId===franchiseId?m.added:m.partnerId===franchiseId?m.removed:[]).includes(ref))??null;
  const pick=drafted.get(r.playerId)??null;
  const years=c?c.salarySchedule.slice(0,c.remainingYears):[];
  const box=playerWeeks(r.playerId)??savedWeeks(season,r.playerId),{weeks:weeksActive,unsure}=countedWeeks(scored===null||completed===null?null:[...(active.get(r.playerId)??[])],(week,points)=>usesWeek({week,points,box,now:info?.team??null,byes:NFL_BYES[season]??s.rosters?.byes??null}));
  const unscoredWeeks=weeksActive&&Math.max(0,completed-scored),sawInjuredReserve=status==='ir'||!own||own.some(m=>m.kind==='ir');
  // earlier seasons' call-ups count too: the league's own count and the record this build carries, whichever there is. When both are here and differ, neither is used
  const earlier=pick?earlierCallups(past.history,r.playerId,{season,year:pick.year}):null,apart=(pick&&past.apart[r.playerId]||[]).filter(x=>x.season>=pick.year&&x.season<season);
  const taxi=c?taxiEligible({earlier,contractStatus:c.contractStatus,onTaxi:status==='taxi',season,draftYear:pick?.year,draftRound:pick?.round,weeksActive:weeksActive&&weeksActive.length,unscoredWeeks,sawInjuredReserve,active2025:activeIn2025(r.playerId)}):null;
  // the taxi squad: whether he may be there, and the call-ups this season's lineups show
  const seat=taxiVerdict({season,earlier,apart,round:pick?.round,year:pick?.year,contractStatus:c?.contractStatus,weeks:weeksActive,unsure,unscored:unscoredWeeks,sawInjuredReserve,active2025:activeIn2025(r.playerId),draftKnown:Boolean(s.draft?.history),
   firstTime:status==='active'&&pick?.year===season&&Boolean(deadline&&today>deadline)&&!own?.some(m=>m.kind==='taxi')});
  // Without this season's moves nobody can say when a contract began, so only a contract from an earlier season can be priced.
  const priced=!c?cutCost(null):!moves&&c.term===c.remainingYears?{cost:null,rule:'unknown',why:'This season’s moves aren’t available here yet, so when his contract began isn’t known.'}
   :cutCost(c,{completedWeeks:completed,startWeek:startWeeks?.get(r.playerId),taxi,tagCutsFree:Boolean(auction&&today<auction)});
  // On the active roster with three call-ups used: he can still go back, and a cut is free, until the next scoring week counts. Both answers are given, never one of them.
  const last=priced.cost===null&&taxi===null&&status==='active'&&seat.eligible===true&&seat.most===TAXI.callups&&completed!==null&&completed<SEASON_WEEKS?cutCost(c,{completedWeeks:completed,startWeek:startWeeks?.get(r.playerId),taxi:false}).cost:null;
  const cut=last?{...priced,either:last,why:'He has used all three call-ups. Cutting him is free until Week '+(completed+1)+' counts. If he is active for it and his NFL team plays, he can’t go back to the taxi squad, and the penalty is '+moneyExact(last)+'.'}:priced;
  const ended=!c&&Boolean(s.contracts?.ended?.includes(r.playerId));   // his contract is over, which is not the same as one nobody can read
  const row={seasonOver:completed===SEASON_WEEKS||(scored!==null&&scored>=SEASON_WEEKS),id:r.playerId,ended,name:playerName({name:r.name,id:r.playerId}),pos,rawPos:r.position,status,group:GROUPS[GROUP_OF[pos]]??NO_POSITION,contract:c,words:ended?'Contract ended with '+(season-1):contractText(c),kind:c?contractType(c.contractStatus).label:null,
   end:c?season+c.remainingYears-1:null,finalYear:c?.remainingYears===1,years,counts:!c?(ended?0:null):status==='taxi'?0:status==='ir'?c.currentSalary/2:c.currentSalary,
   player:info,points:info?.points??null,ppg:info?.ppg??null,rank:info?.pointsRank??null,injury:info?.injury??null,pick,taxi:{...seat,weeks:weeksActive,unsure},pickup,joined,franchiseId,
   // The league's own price and charge season, from the moment they are read: a page that is already open only has to draw again.
   // The league's price rests on its own count, so while the two counts differ it isn't his price either.
   get cut(){return seat.reason==='counts_differ'&&cut.cost===null?{...cut,why:APART_CUT}:leagueCut(cut,about(season,leagueAnswer(franchiseId,'cutPrices'))?.players[r.playerId]);},
   get chargeSeason(){return about(season,leagueAnswer(franchiseId,'cutPrices'))?.chargedTo??chargeSeason;}};
  row.tagLimit=c?tagLimit(r.playerId,c.contractStatus,season,s):null;
  if(row.tagLimit&&!row.tagLimit.tagged&&s.results&&!tagLimit(r.playerId,c.contractStatus,season,s.results))row.tagLimit=null;   // last season's own moves settle it
  // a contract that ended keeps its tag limits (C8): the one he had last season says so, and so does the league's answer
  if(ended){const before=lastConfirmed(s.results??s),had=before?.contracts?.rows?.find(x=>x.playerId===r.playerId);if(had)row.tagLimit=limitNow(tagAnswer(season)??tagAnswer(season-1),r.playerId,had.contractStatus,season-1,before);}
  row.tag=c&&row.finalYear?tagEstimate(tagBoard(s,season+1),{id:r.playerId,position:r.position,kind:row.kind==='Tag'?'tag':/^Rookie/.test(c.contractStatus)?'rookie':'vet',gaps:info?.gaps??null}):null;
  if(row.tag&&row.tagLimit&&!row.tagLimit.tagged)row.tag={ok:false,price:null,side:row.tag.side,why:row.tagLimit.why};
  row.nextYears=years.slice(off.ahead);
  let made=null,from=[];
  Object.defineProperty(row,'actions',{enumerable:true,get(){
   const now=[['cutPrices'],['extensionTerms',{playerId:r.playerId}],['midYear',{playerId:r.playerId}]].map(([name,args])=>leagueAnswer(franchiseId,name,args));
   if(!made||now.some((x,i)=>x!==from[i])){made=actionsFor(row,{s,season,asOf,franchiseId,own,off,squad});from=now;}
   return made;
  }});
  row.todo=todoFor(row,season);
  return row;
 });
 const cap=capRoom({snapshot:s,franchiseId}),count=st=>rows.filter(r=>r.status===st).length;
 return Object.freeze({franchiseId,season,today,asOf,rows,cap,plan:planYears(s,franchiseId,rows),off,loaded:loadedCount(rows,off.ahead),counts:{active:count('active'),ir:count('ir'),taxi:count('taxi'),all:rows.length},chargeSeason,completed,regularThrough:index.regularThrough});
}

/** Loaded contracts that run into the season being planned, injured reserve included. unknown: contracts nobody can tell about. */
export function loadedCount(rows,ahead=0){
 const kinds=rows.filter(r=>r.contract&&r.contract.remainingYears>ahead).map(r=>loadedKind(r.contract));
 return {count:kinds.filter(Boolean).length,unknown:kinds.filter(k=>k===null).length+rows.filter(r=>!r.contract).length,limit:LIMITS.loaded};
}
/** What the league said about extending him in MFL's own season: null until it is read, and for a contract with more than a year left. */
export const leagueExtension=(row,season)=>{const d=row.contract?.remainingYears===1?leagueAnswer(row.franchiseId,'extensionTerms',{playerId:row.id}):null;return d?.season===season?d:null;};
/** Price now, or in the next off-season once the contract has rolled into its last year. The league's own terms replace this site's; `own` keeps this site's yearly salary. */
export function extensionPrice(row,years,season){
 if(row.tagLimit)return {ok:false,reason:noExtension(row.tagLimit)};   // C8: not by any team
 const r=ownExtensionPrice(row,years,season),said=leagueExtension(row,season),t=said?.terms['ext'+years],full=said?.full?.['ext'+years];
 // no spot for it today: the price stays, because a plan can open one first
 if(!t)return full?{...r,full}:r;
 const next=t.years[1],average=t.average??row.contract.currentSalary;
 return {...r,ok:true,reason:undefined,years,next,average,raise:next-average,salary:t.years[0],schedule:t.years.slice(),tcv:t.total,guaranteed:t.guaranteed,from:season+1,league:true,own:r.ok?r.next:null};
}
function ownExtensionPrice(row,years,season){
 const c=row.contract;
 if(!c)return {ok:false,reason:'No contract is recorded for him.'};
 // Extensions are priced from the AAV on record, never from a salary (league_context_v1.md C4, C5.1). A restructure can leave the salary below it, and that is right.
 // An AAV below the salary of a contract nobody loaded is MFL still holding last year's lower amount, and a price from it would be too low.
 if(c.remainingYears===1&&c.term>1&&!/-(FL|BL)$/.test(c.contractStatus)&&c.aavSegments.length===1&&c.aavSegments[0]<c.currentSalary)return {ok:false,reason:'His average annual value on record is below his salary, so the price needs checking.'};
 const now=c.remainingYears===1,r=priceExtension({position:row.rawPos,remainingYears:c.remainingYears===2?1:c.remainingYears,salary:now?c.currentSalary:c.salarySchedule[1],averages:c.aavSegments,priorAverages:now?null:c.aavSegments,tcv:c.tcv,term:c.term,years});
 return r.ok?{...r,from:season+(now?1:2)}:r;
}
/** The same price with the two added years moved apart. */
export function loadedPrice(row,first,season){const r=extensionPrice(row,2,season);return r.ok?loadExtension(r,first):r;}
const priceWords=(row,season)=>{
 const one=extensionPrice(row,1,season),two=extensionPrice(row,2,season),league=[one,two].filter(p=>p.league),off=league.find(p=>p.own!==null&&p.own!==p.next);
 return (league.length?'The league’s price. ':'')+(one.ok&&two.ok?'One year: '+moneyExact(one.next)+' in '+one.from+'. Two years: '+moneyExact(two.next)+' a year in '+two.from+' and '+(two.from+1)+'.':one.ok||two.ok?[one,two].filter(p=>p.ok).map(p=>(p.years===1?'One year: ':'Two years: ')+moneyExact(p.next)+' a year from '+p.from+'.').join(' '):'Price not available. '+(one.reason??two.reason))
  +(off?' This site had worked out '+moneyExact(off.own)+' for '+(off.years===1?'one year':'two years')+'.':'')+[one,two].filter(p=>p.full).map(p=>' Not open now for '+(p.years===1?'one year':'two years')+': '+p.full).join('');
};
/** What an owner may do with one player. state: now | later | closed. Sending is a separate thing: nothing here sends. */
function actionsFor(row,{s,season,asOf,franchiseId,own,off,squad}){
 const c=row.contract,list=[],add=(key,label,state,when,detail,more={})=>list.push({key,label,state,when,detail,...more});
 if(!c)return list;
 const next=season+1,tagDay=calendarDay(s,next,'tagDeadline'),tagBy=tagDay?'by '+dayLabel(tagDay.start):'date not set',tag=row.kind==='Tag',limit=row.tagLimit,waiver=/(^|-)WW($|-)/.test(c.contractStatus),rookie=/^Rookie/.test(c.contractStatus)&&!waiver;
 const closes=off.deadline?'through '+dayLabel(off.deadline):'until the contract deadline, not set yet',opens='when the commissioner turns it on',on=kind=>kindOpen(off,kind)===true;
 const pickedUp=row.joined&&['freeAgent','blindBid'].includes(row.joined.kind)&&weekOf(row.joined.at,season)>0;
 if(c.remainingYears===1&&!limit){
  const start=row.pickup&&['freeAgent','blindBid'].includes(row.pickup.kind)&&weekOf(row.pickup.at,season)>0?row.pickup.at:null;
  if(c.term===1&&start!==null&&asOf<start+RULES.midYearDays*DAY){
   const again=own.some(m=>m.at<start&&m.removed.includes('p'+row.id)&&m.franchiseId===franchiseId&&['freeAgent','blindBid'].includes(m.kind));
   const said=about(season,leagueAnswer(franchiseId,'midYear',{playerId:row.id})),his=said?.player,used=said?.limit;
   if(his&&!his.eligible)add('mym','MYM','closed',null,his.why);
   else add('mym','MYM','now','through '+dayLabel(momentDay(his?.closes??start+RULES.midYearDays*DAY)),'Two or three years at the same '+moneyExact(c.currentSalary)+' a year. '+(used?used.used+' of '+used.max+' used this season.':'A team gets '+RULES.midYearDeals+' of these a season; how many are used isn’t available here yet.')+(again&&!his?' This team dropped him earlier this season, so the wait after a drop may rule this out.':''));
  }
  if(rookie)add('extend','Extend','now',tagDay?'through '+dayLabel(tagDay.start):'deadline not set',priceWords(row,season),{because:'A rookie contract that is ending can be extended until the rookie extension deadline.'});
  else if(off.ahead===0&&on('extension'))add('extend','Extend','now',closes,priceWords(row,season),{because:'A player in his last year can be extended until the contract deadline.'});
  else if(pickedUp&&asOf<row.joined.at+RULES.windowDays*DAY){
   const open=row.joined.at+RULES.midYearDays*DAY;
   add('extend','Extend',asOf>=open?'now':'later',(asOf>=open?'':'from '+dayLabel(momentDay(open))+' ')+'through '+dayLabel(momentDay(row.joined.at+RULES.windowDays*DAY)),priceWords(row,season),{because:'Picked up '+dayLabel(momentDay(row.joined.at))+'. The MYM comes first, then the extension.'});
  }else if(row.joined?.kind==='trade'&&asOf<row.joined.at+RULES.windowDays*DAY)add('extend','Extend','now','through '+dayLabel(momentDay(row.joined.at+RULES.windowDays*DAY)),priceWords(row,season),{because:'Traded for '+dayLabel(momentDay(row.joined.at))+', which opens his window for '+Math.round(RULES.windowDays/7)+' weeks.'});
  // the last year of a contract that has rolled over: the rules give until the contract deadline, once this kind of move is turned on
  else if(off.ahead===0&&c.term>1&&!(off.deadline&&momentDay(asOf)>off.deadline))add('extend','Extend','later',closes,priceWords(row,season),{because:'A player in his last year can be extended until the contract deadline.'});
 }
 // the league has the last word on whether he can be extended today
 const ext=list.find(a=>a.key==='extend'&&a.state==='now'),said=ext&&leagueExtension(row,season);
 if(said&&!said.eligible)Object.assign(ext,{state:'closed',when:null,detail:said.why});
 if(row.status==='taxi')add('callup','Call up from taxi','now',null,'His '+moneyExact(c.currentSalary)+' would count against the cap. '+callupWords(row.taxi));
 if(row.status==='active'&&/^Rookie/.test(c.contractStatus))toTaxi(row,squad,list);
 const hurt=row.status==='active'?row.injury?.status??'':'';
 if(hurt&&!/^(IR|Suspended|Holdout)/.test(hurt))add('toir','Place on injured reserve','closed',null,'MFL lists him as '+hurt+'. Only a player on NFL injured reserve, suspended or holding out can go there.',{say:'Not eligible'});
 else if(hurt&&squad&&squad.active<=RULES.rosterMin)add('toir','Place on injured reserve','closed',null,'The active roster has '+squad.active+' players, and '+RULES.rosterMin+' is the fewest allowed. Injured reserve doesn’t count, so add a player first.',{say:'No room now'});
 else if(hurt)add('toir','Place on injured reserve','now',null,'Half of his salary, '+moneyExact(c.currentSalary/2)+', stops counting against the cap, and so does his roster spot.');
 if(row.status==='ir')add('activate','Take off injured reserve','now',null,'The other half of his salary, '+moneyExact(c.currentSalary/2)+', would count against the cap.');
 const shut=cutStop(row.seasonOver);   // the server's own words in place of any way to cut now
 if(shut)add('cut','Cut','closed',null,shut,{say:/^Cuts are on hold/.test(shut)?'On hold':'Cuts are closed'});
 else add('cut','Cut','now',null,row.cut.cost===null?'Cost not available. '+row.cut.why:row.cut.cost===0?'No penalty. '+row.cut.why:moneyExact(row.cut.cost)+' penalty'+(row.chargeSeason?' on the '+row.chargeSeason+' cap':'; which season it is charged to isn’t known')+'. '+row.cut.why);
 if(tag)add('auction','Auction only','later',null,'Tagged in '+season+', so he can’t be extended or tagged again. He goes to the '+next+' auction.');
 else if(limit&&limit.state==='locked'&&c.remainingYears===1)add('auction',limitWord(limit),'later',null,limit.why+' He goes to the '+next+' auction.');
 else if(limit&&c.remainingYears<=2)add('tagLimit',c.remainingYears===1?'Extend, MYM or tag':'Extend','closed',null,limit.why,{say:limit.state==='locked'?'Not allowed':CHECK});
 else if(c.remainingYears===1&&row.status!=='taxi')add('tag','Tag',off.ahead===1&&on('tag')&&!(tagDay&&momentDay(asOf)>tagDay.start)?'now':'later',tagBy,tagWords(row.tag)+' Optional.'+(row.tag?.side?' Uses the team’s one '+row.tag.side+' tag.':'')+(tagHold(row)?' Awaiting review: '+tagHold(row):''));
 if(!limit&&c.remainingYears===2)add('extendLater','Extend in '+next,off.ahead===1&&on('extension')?'now':'later',rookie?'by the '+(next+1)+' rookie extension deadline':'by the '+next+' contract deadline, not set yet',priceWords(row,season));
 const choice=optionOf(row,s,{season,asOf,off});
 if(choice)add('option','Rookie option',choice.state,choice.when,choice.state==='closed'?'The '+choice.last+' contract deadline has passed.':'Adds '+choice.year+' at '+moneyExact(choice.salary)+': his '+choice.last+' salary plus '+moneyExact(RULES.optionRaise)+'. After that year he can still be extended. Optional.',{option:choice,...(choice.state==='closed'?{say:'Deadline passed'}:{})});
 if(!tag&&!/^Rookie/.test(c.contractStatus)&&row.status!=='taxi'&&canMove(row.nextYears))add('restructure','Restructure in '+off.season,on('restructure')?'now':'later',on('restructure')?closes:opens,'Moves salary between '+off.season+' and '+row.end+'. The total stays the same.');
 return list;
}
/** What a scoring week on the active roster would do to the call-ups he has left. */
function callupWords(t){
 if(t.reason==='legacy_2025'||t.reason==='permanently_promoted')return 'He couldn’t go back to the taxi squad: '+(t.reason==='legacy_2025'?'he was active in 2025.':'he has used his three call-ups.');
 if(t.reason==='counts_differ')return t.detail+' The fourth is permanent.';
 if(t.eligible!==true||t.most!==t.least)return 'How many call-ups he has left can’t be confirmed here. The fourth is permanent.';
 const next=t.least+1;
 return next>TAXI.callups?'A scoring week there would be his fourth, and then he can’t go back to the taxi squad.':'A scoring week there would be his '+nth(next)+' call-up. He can go back after each of the first '+(TAXI.callups===3?'three':TAXI.callups)+'.';
}
/** Sending him to the taxi squad: offered only when he is eligible for certain and there is room. Otherwise the reason. */
function toTaxi(row,squad,list){
 const t=row.taxi,add=(state,detail,more={})=>list.push({key:'totaxi',label:'Send to taxi squad',state,when:null,detail,...more});
 if(t.eligible===false)return add('closed',t.text+'.'+(t.detail?' '+t.detail:''),{say:'Not eligible'});
 if(t.eligible===null)return add('closed',t.text+'. '+t.detail,{say:'Can’t be confirmed'});
 const room=taxiRoom(squad,row.pos),used=usedWords(t,t.weeks);
 if(!room.ok)return add('closed',room.why+(used?' '+used+'.':''),{say:'No room now'});
 const lines=['His '+moneyExact(row.contract.currentSalary)+' stops counting against the cap while he is there.',...(used?[used+'.']:[]),'Taxi squad: '+squad.taxi+' of '+TAXI.max+' now, '+(squad.taxi+1)+' after.','Active roster: '+squad.active+' now, '+(squad.active-1)+' after.',...(room.note?[room.note]:[]),
  t.most>=TAXI.callups?'If his game this week began with him active, that was his fourth call-up. It is permanent, and he can’t go back.':'If his game this week began with him active, this week counts as a call-up too.'];
 add('now',lines.slice(0,used?2:1).concat(room.note?[room.note]:[],t.most>=TAXI.callups?[lines.at(-1)]:[]).join(' '),{lines});
}
/**
 * The fourth-year option on a first-round rookie contract from the 2025 draft on (canon A1, C6, T3.7): his third-year salary plus $5,000, decided by the
 * contract deadline of the third season. It goes with him in a trade. The rules name no opening day, so none is given.
 * -> {last, year, salary, deadline, state: 'now' | 'later' | 'closed', when} or null when he has none.
 */
export function optionOf(row,s,{season,asOf,off}){
 const c=row.contract;
 if(c?.contractStatus!=='Rookie-Draft'||row.pick?.round!==1||row.pick.year<RULES.optionFrom||row.end!==row.pick.year+2)return null;
 const last=row.end,salary=c.salarySchedule[c.remainingYears-1];if(!Number.isFinite(salary))return null;
 const deadline=calendarDay(s,last,'contractDeadline')?.start??null,passed=season===last&&(deadline?momentDay(asOf)>deadline:off.ahead===1);
 return {last,year:last+1,salary:salary+RULES.optionRaise,third:salary,deadline,state:passed?'closed':season===last&&kindOpen(off,'option')?'now':'later',when:passed?null:'by '+(deadline?dayLabel(deadline):'the '+last+' contract deadline, date not set')};
}
const tagWords=t=>!t?'':t.ok?'Estimate: '+(t.atLeast?'at least ':'')+moneyExact(t.price)+'. '+[t.why,...t.notes].join(' '):t.why;
/** Can this team tag him for next season? The one answer every page counts from. A contract that ends, not tagged last time, not on the taxi squad, at a listed position. */
export const canTag=row=>row.actions.some(a=>a.key==='tag')&&Boolean(row.tag?.side);
/** Of those, the ones waiting on a commissioner ruling (tag_holds.js; none now). They are never in a count of who can be tagged: every page counts them apart. */
export const tagInReview=row=>canTag(row)&&Boolean(tagHold(row));
/** The ones nothing stands in the way of. */
export const tagConfirmed=row=>canTag(row)&&!tagHold(row);
const todoFor=(row,season)=>{
 const has=k=>row.actions.some(a=>a.key===k),c=row.contract;
 if(!c)return null;
 if(row.tagLimit&&(row.kind==='Tag'||row.finalYear))return {tone:row.tagLimit.state==='locked'?'warn':'quiet',text:limitWord(row.tagLimit)};
 const ext=row.actions.find(a=>a.key==='extend');
 if(ext?.state==='now')return {tone:'act',text:'Can extend now'};
 if(has('mym'))return {tone:'act',text:'MYM open'};
 if(tagInReview(row))return {tone:'quiet',text:'Tag awaiting review'};
 if(canTag(row))return {tone:'act',text:'Can be tagged'};
 if(row.actions.some(a=>a.key==='option'&&a.state==='now'))return {tone:'act',text:'Rookie option open'};
 if(has('option')&&row.end===season+1)return {tone:'quiet',text:'Option decided in '+row.end};
 if(row.status==='taxi')return {tone:'quiet',text:'Off cap'};
 return null;
};

// ---------- what if ----------
/** The team's cap by season before and after one move. Nothing is saved or sent. move: {kind:'cut'} or {kind:'extend',years}. */
export function whatIf(team,row,move){
 const {season,plan}=team,c=row.contract,notes=[];
 if(!c)return {ok:false,reason:'No contract is recorded for him.'};
 let after,penalty=null,price=null;
 const players=team.rows.map(r=>({id:r.id,status:r.status,years:r.years}));
 if(move.kind==='cut'){
  after=players.filter(p=>p.id!==row.id);
  penalty={amount:row.cut.cost,season:row.chargeSeason,why:row.cut.why};
  if(row.status==='active'&&team.counts.active<=RULES.rosterMin)notes.push('The active roster has '+team.counts.active+' players and the minimum is '+RULES.rosterMin+', so MFL would refuse this cut until you add someone.');
  if(row.cut.cost%1000)notes.push('Penalties are posted as a team total rounded to the nearest thousand.');
 }else{
  if(!row.actions.some(a=>['extend','extendLater'].includes(a.key)))return {ok:false,reason:row.tagLimit?noExtension(row.tagLimit):row.contract.remainingYears>2?'Only a player in his last contract year can be extended. His is '+row.end+'.':'His extension window has closed.'};
  price=extensionPrice(row,move.years,season);
  if(!price.ok)return {ok:false,reason:price.reason};
  after=players.map(p=>p.id===row.id?{...p,years:[...row.years,...Array(price.years).fill(price.next)]}:p);
  if(row.status==='taxi')notes.push('He is on the taxi squad, so his salary counts $0 until he is called up.');
 }
 const span=Math.max(3,...after.map(p=>p.years.length)),before=commitments(players,season,[],span),then=commitments(after,season,[],span);
 const years=before.map((b,k)=>{
  const a=then[k],cap=plan[k]??null,charge=!penalty||penalty.season!==null&&penalty.season!==season+k?0:penalty.season===null?null:penalty.amount;
  const salaryBefore=b.missing?null:b.salary,salaryAfter=a.missing?null:a.salary,roomBefore=cap?.room??null;
  // The move changes the room by what it changes in salary, less any penalty charged to that season.
  const roomAfter=[roomBefore,salaryBefore,salaryAfter,charge].includes(null)?null:roomBefore+salaryBefore-salaryAfter-charge;
  return {year:season+k,salaryBefore,salaryAfter,penalty:charge,roomBefore,roomAfter,projected:k>0};
 });
 return {ok:true,years,penalty,price,notes};
}
/**
 * What a cut today does, in the parts an owner has to tell apart. A penalty is charged to the season it falls in (league_context_v1.md D1), which is not always
 * the season whose salary comes off. -> {penalty, chargedTo, years: [{season, released, penalty, net}]} for this season and the next two, or null without a contract.
 * released: salary that stops counting (injured reserve counts half this season and in full after it, taxi $0). net: released less the penalty; null while either isn't known.
 */
export function cutEffect(row,season){
 if(!row.contract)return null;
 const penalty=row.cut.cost,to=row.chargeSeason,part=(year,released)=>{const charge=penalty===0?0:penalty===null||!to?null:to===year?penalty:0;return {season:year,released,penalty:charge,net:charge===null?null:released-charge};};
 const later=k=>row.status==='taxi'||row.years.length<=k?0:row.years[k];
 return {penalty,chargedTo:to,years:[part(season,row.counts),part(season+1,later(1)),part(season+2,later(2))]};
}
/** The off-season in date order: what is known, and which dates nobody has set yet. */
export function offseason(snapshot,team){
 const {season:next,ahead,opens,open}=team.off,names=rows=>rows.map(r=>r.name),days=day=>Math.round((Date.parse(day)-Date.parse(team.today))/86400000);
 const expiring=ahead?team.rows.filter(r=>r.actions.some(a=>a.key==='tag')&&!tagHold(r)):[],review=ahead?team.rows.filter(tagInReview):[],rookies=ahead?team.rows.filter(r=>r.finalYear&&r.actions.some(a=>a.key==='extend')&&/^Rookie/.test(r.contract.contractStatus)):[];
 const picks=(snapshot.draft?.inventory??[]).filter(p=>p.year===next&&p.holderFranchiseId===team.franchiseId).sort((a,b)=>a.round-b.round);
 const rounds=[...new Set(picks.map(p=>p.round))].map(r=>{const n=picks.filter(p=>p.round===r).length;return 'Round '+r+(n>1?' ('+n+')':'');});
 const later=team.rows.filter(r=>r.actions.some(a=>a.key==='option'&&r.end===next||a.key==='restructure'||a.key===(ahead?'extendLater':'extend')&&!/^Rookie/.test(r.contract.contractStatus)));
 const text={
  tagDeadline:['Tag and rookie extension deadline',(!ahead?'Tags are optional: one for offense and one for defense, kickers and punters.':expiring.length?'Tags are optional: '+expiring.length+' expiring contracts can be tagged.':'No expiring contract can be tagged.')+(review.length?' '+review.length+' more awaiting review: '+names(review).join(', ')+'.':'')+(rookies.length?' Rookie contracts that can be extended until then: '+names(rookies).join(', ')+'.':'')],
  rookieDraft:['Rookie Draft',snapshot.draft?(picks.length?'Picks held: '+rounds.join(', ')+'.':'No '+next+' picks held.'):'The picks aren’t available here yet.'],
  expiredRookieAuction:['Expired Rookie Auction','Rookie contracts that ran out and weren’t extended or tagged go here.'],
  cutDeadline:['Last cuts before the auction','Cuts close 48 hours before the Free Agent Auction opens.'],
  freeAgentAuction:['Free Agent Auction',CAP_BACK+' A cut before it starts is charged to '+next+'; after it starts, to '+(next+1)+'.'],
  contractDeadline:['Contract deadline','Extensions, restructures and rookie options close.'+(later.length?' '+later.length+' players could use one.':'')]};
 const row=(key,title,detail,day,basis,time=null)=>({key,title,detail,day,basis:day?basis:'unset',time,days:day?days(day):null});
 return [opens&&(ahead||!open)?row('opens','The '+next+' offseason opens',EACH_KIND,opens.day,'set',opens.time):null,
  ahead?row('rollForward','MFL opens the '+next+' season','MFL shows '+next+' contracts after that. The rules put the yearly roll-forward between March 1 and March 15.',null):null,
  ...Object.entries(text).map(([key,[title,detail]])=>{const r=snapshot.calendar?.rows?.find(x=>x.season===next&&x.key===key)??null;return row(key,title,detail,r?.start??null,r?.basis,r?.time??null);})].filter(Boolean);
}
export const allTeams=(snapshot,ids)=>ids.map(id=>officeTeam(snapshot,id));
