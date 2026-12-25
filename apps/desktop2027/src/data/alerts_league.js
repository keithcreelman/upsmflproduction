// What the league's own data says a team has to do now. Pure: no page code, no network, nothing is sent.
// Approved rules: required actions come first and are the only thing counted; updates are listed under them and never counted;
// a check that couldn't run is named and never reads as clear. "Off" (it doesn't apply now) comes only from a recent calendar that reaches today; from an old copy
// every check says that it couldn't check. League rules: docs/league_context_v1.md, B1 (27 to 30 active in season) and B4 (18 starters every week).
import {playerIndex} from './player_index.js';
import {RULES} from './cap_team.js';
import {rosterLimit,AUCTION_LIMIT} from './roster_limit.js';
import {ceilingApplies,nextLimitsApply} from './cap_room.js';
import {lineupToFix,nextWeekGap} from '../components/game_day/lineup_state.js';
import {currentWeek,isFinal,lastWeek} from '../components/league/season_model.js';
import {EVENT_NAMES,calendarGroups,whenLabel} from '../components/standings/calendar_verified.js';
import {calendarGap,deadlineWhen,tooOld,unsetDates} from './league_days.js';
import {easternTime} from '../live_rooms/rules.js';
import {etDay} from '../live/when.js';
import {phaseOf,homeNow,PLAYING} from '../components/home/phase.js';
import {plural,snapshotDateLabel} from '../format/index.js';
export const STARTERS=18;
/** How far ahead a deadline or an event is listed (board f04: "None in the next 72 hours"). */
export const DEADLINE_HOURS=72;
const HOUR=3600000,CONTRACTS=['tagDeadline','cutDeadline','contractDeadline','mymDeadline','extensionDeadline'],EVENTS=['rookieDraft','expiredRookieAuction','freeAgentAuction'];
const OPEN={tradeDeadline:['Open trades','market/trade-war-room'],cutDeadline:['Open roster','front-office/roster-and-contracts']},OPEN_CONTRACTS=['Open Contract Actions','front-office/contract-actions'];
const days=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000),listed=xs=>xs.length>1?xs.slice(0,-1).join(', ')+' and '+xs.at(-1):xs[0];
/** Lineup, at the first spot that needs fixing. */
const FIX='game-day/lineup/fix';
/** Is a week of the season being played by the calendar? A copy that stopped in Week 16 doesn't owe anyone a lineup in March. Without the league's dates it is still in season. */
export const playingNow=snapshot=>!snapshot.calendar||PLAYING.includes(phaseOf(snapshot,homeNow(snapshot)).id);
/** Why this copy can't say what applies today, or null when it can: the league copy is old, or its calendar is old or ends before today. */
export function copyGap(snapshot){
 const today=etDay(homeNow(snapshot)),copied=copyDay(snapshot);
 return tooOld(copied,today)?'This copy of the league is from '+snapshotDateLabel(copied)+', too long ago to check from.':calendarGap(snapshot.calendar,today);
}
const copyDay=s=>Number.isFinite(s.live?.teams)?etDay(s.live.teams):s.snapshotDate;
/** why: two checks with the same one failed for the same reason, whatever their own words: 'team' is one reading of every team, 'unset' is dates nobody has set. dates: which. */
/** Each check is 'ran', 'failed' or 'off' (it doesn't apply now); mark: what to call one that ran when it isn't simply clear. warnings: lineup news worth acting on that no league rule requires, never counted. -> {required, warnings, deadlines, checks, failed, clear} */
/** rosters, games: the live reads' data when the page has them, so Game Day and this list look at the same lineup. */
export function leagueAlerts(snapshot,id,{rosters=null,games=null,now=null}={}){
 const required=[],warnings=[],checks=[],clock=homeNow(snapshot),today=etDay(clock),old=tooOld(copyDay(snapshot),today),gap=copyGap(snapshot),week=currentWeek(snapshot),open=Number.isInteger(week)&&!isFinal(snapshot,week);
 // off: it doesn't apply now, and a calendar that can be trusted says so. blind: nobody can say whether it applies, or the copy is too old to say anything
 const phase=snapshot.calendar?phaseOf(snapshot,clock):null,off=!gap&&phase.id!=='unknown'&&!(open&&playingNow(snapshot)),blind=old||!off&&!open;
 const note=(key,name,state,text,link,mark,more)=>checks.push({key,name,state,text,...(link?{link}:{}),...(mark?{mark}:{}),...more}),noTeams=!snapshot.live?.teams||Boolean((snapshot.notUpdated??{}).teams),index=playerIndex(snapshot),stale=snapshot.notUpdated??{};
 const read=snapshot.liveLineups?.week===week&&!stale.lineups&&snapshot.liveLineups.rows.length>0,lineup=read?snapshot.liveLineups.rows.find(l=>l.franchiseId===id)??null:null;
 if(off)note('lineup','Lineup','off','No week is being played.');
 else if(blind)note('lineup','Lineup','failed',gap??'This copy can’t say which week is being played.',['Open lineup','game-day/lineup']);
 // MFL gave the other teams' lineups and none for this one: that is a lineup nobody has set, not a failed read
 else if(snapshot.live?.teams&&read&&!lineup){required.push({key:'lineup:'+week,title:'No lineup set yet for Week '+week,text:'Every team starts '+STARTERS+' players each week.',link:['Set lineup','game-day/lineup']});note('lineup','Week '+week+' lineup','ran','Needs a change.');}
 else if(!snapshot.live?.teams||!lineup||!index)note('lineup','Week '+week+' lineup','failed','The lineups couldn’t be read. Make sure yours is set.',['Open lineup','game-day/lineup'],null,noTeams?{why:'team'}:null);
 else{
  // empty spots, byes and starters listed out, and doubtful ones apart from them: the same function Game Day asks
  const {empty,bye,out,doubtful}=lineupToFix(snapshot,id,week,{rosters,games,now});
  if(empty)required.push({key:'lineup:'+week,title:plural(empty,'empty lineup spot')+' in Week '+week,text:'Every team starts '+STARTERS+' players each week.',link:['Set lineup',FIX]});
  if(bye.length)required.push({key:'bye:'+week,title:plural(bye.length,'starter')+' on a bye in Week '+week,text:bye.map(p=>p.name).join(', ')+' won’t play.',link:['Set lineup',FIX]});
  if(out.length)required.push({key:'out:'+week,title:plural(out.length,'starter')+' listed '+[...new Set(out.map(p=>p.listed))].join(' or ')+' in Week '+week,text:out.map(p=>p.name+' ('+p.listed+')').join(', ')+'.',link:['Set lineup',FIX]});
  if(doubtful.length)warnings.push({key:'doubtful:'+week,title:plural(doubtful.length,'starter')+' listed doubtful in Week '+week,text:doubtful.map(p=>p.name).join(', ')+'. Starting a doubtful player is allowed. If one doesn’t play, it’s a lineup violation.',players:doubtful.map(p=>p.id),link:['Open lineup',FIX]});
  // next week only, and only a gap that is certain: a distant week, or one that depends on something, stays in Weeks Ahead
  const short=week<lastWeek(snapshot)?nextWeekGap(snapshot,id,week,{rosters,games,now}):null;
  if(short)warnings.push({key:'next:'+(week+1),title:'Week '+(week+1)+' lineup is short '+short.map(s=>s.spots+' '+s.slot).join(', '),text:'Next week, not this one. With the players you have now, you can’t fill every spot.',link:['Open Weeks Ahead','game-day/lineup/ahead']});
  if(!snapshot.injuries?.rows||stale.injuries)note('injuries','Injured starters','failed',snapshot.injuries?.rows?'MFL’s injury list wasn’t read just now, so this uses an earlier one.':'MFL’s injury list isn’t available.',['Open lineup','game-day/lineup']);
  note('lineup','Week '+week+' lineup','ran',empty||bye.length||out.length?'Needs a change.':'All '+STARTERS+' spots filled.');
 }
 const mine=index&&snapshot.rosters?index.players.filter(p=>p.franchiseId===id&&p.rosterStatus==='ROSTER').length:null;
 // the roster limits start with the Free Agent Auction, well before a week is played, and end with the title game's week
 // next season's can say they are on, never that they are off: while this season's own answer isn't settled, that stays unanswered
 const limits=ceilingApplies(snapshot,snapshot.season,today)??(open&&playingNow(snapshot)?true:nextLimitsApply(snapshot,today)||null);
 if(!gap&&limits===false)note('roster','Roster size','off','The limits apply from the Free Agent Auction to the end of the season.');
 else if(old||limits!==true||!snapshot.live?.teams||stale.teams||mine===null)note('roster','Roster size','failed',old||limits!==true?gap??'This copy can’t say whether the roster limits apply now.':'Your roster couldn’t be read.',null,null,!old&&limits===true&&noTeams?{why:'team'}:null);
 else{
  const most=rosterLimit(snapshot),unsure=most.limit===null&&mine>most.hold&&mine<=AUCTION_LIMIT,over=unsure?0:mine-(most.limit??AUCTION_LIMIT),under=phase?.id==='faa'?0:RULES.rosterMin-mine;   // a roster may sit below 27 only while the auction is on (§A2)
  if(over>0)required.push({key:'roster',title:plural(over,'player')+' over the active roster limit',text:'You have '+mine+'. The limit is '+(most.limit??AUCTION_LIMIT)+'.',link:['Open roster','front-office/roster-and-contracts']});
  if(under>0)required.push({key:'roster',title:plural(under,'player')+' short on your active roster',text:'You have '+mine+'. The least allowed is '+RULES.rosterMin+'.',link:['Find players','market']});
  if(unsure)note('roster','Roster size','failed','You have '+mine+' active players. '+most.why);
  else note('roster','Roster size','ran',mine+' active players.');
 }
 // what a live event asks of an owner, when this site can't see it: said as not checked, never as nothing to do
 if(!gap&&phase.id==='faa'&&['open','final'].includes(phase.auction.window?.phase))note('nominations','Today’s nominations','failed','This site can’t see them yet. Two are due by midnight ET until your roster can fill a legal lineup.',['Open auctions','auctions']);
 if(!gap&&['era','faa'].includes(phase.id)&&phase.auction.opened!==false)note('outbid','Outbid notices','failed','This site can’t see open auctions or high bids yet. MFL has them.',['Open auctions','auctions']);
 if(!gap&&phase.id==='draft')note('draft','Rookie Draft','failed','This site can’t see whose pick it is yet.',['Open the Draft Room','rookie-draft']);
 // A date set by the commissioner, or expected by league rule and marked so. Using it is the owner's choice, so it is never counted as required.
 const deadlines=[],ahead=gap?[]:calendarGroups(snapshot.calendar).next,unset=gap?[]:unsetDates(snapshot.calendar,today);
 const near=keys=>ahead.filter(r=>keys.includes(r.key)&&r.start>=today&&easternTime(r.start,r.time??'00:00')-clock<=DEADLINE_HOURS*HOUR),none='None in the next '+DEADLINE_HOURS+' hours.';
 /** One line for a group of dates. A date nobody has set is named; when it could be any day now, the check couldn't run. */
 const dates=(key,name,keys,{soon,quiet=none,noDate='date not set'})=>{
  if(gap)return note(key,name,'failed',gap,['Open the calendar','calendar']);
  const missing=unset.filter(u=>keys.includes(u.key)),due=missing.filter(u=>u.due),say=list=>[...new Set(list.map(u=>u.season))].map(y=>y+' '+listed(list.filter(u=>u.season===y).map(u=>EVENT_NAMES[u.key]))).join(', ')+': '+noDate+'.';
  if(due.length)return note(key,name,'failed',say(due),['Open the calendar','calendar'],null,{why:'unset',dates:due.map(u=>u.season+' '+EVENT_NAMES[u.key])});
  const said=soon(near(keys));note(key,name,'ran',[said?.text??quiet,missing.length?say(missing):null].filter(Boolean).join(' '),null,said?.mark??(missing.length?'Date not set':null));
 };
 const list=rows=>{for(const r of rows)deadlines.push({key:r.key+':'+r.start,title:EVENT_NAMES[r.key],row:r,left:days(today,r.start),expected:r.basis==='rule',when:deadlineWhen(r),link:OPEN[r.key]??OPEN_CONTRACTS});return rows.length?{text:listed(rows.map(r=>EVENT_NAMES[r.key]))+' in the next '+DEADLINE_HOURS+' hours.',mark:'Coming up'}:null;};
 dates('contracts','Contract deadlines',CONTRACTS,{soon:list});
 dates('events','Draft and auctions',EVENTS,{quiet:'No event in the next '+DEADLINE_HOURS+' hours.',soon:rows=>['draft','era','faa'].includes(phase.id)?{text:EVENT_NAMES[phase.row.key]+' is on now.',mark:'On now'}:rows.length?{text:rows.map(r=>EVENT_NAMES[r.key]+', '+whenLabel(r)).join('. ')+'.',mark:'Coming up'}:null});
 // MFL's own trade lock is the deadline; the league calendar has no other
 dates('trades','Trade deadline',['tradeDeadline'],{soon:list,noDate:'not set on MFL yet'});
 const failed=checks.filter(c=>c.state==='failed');
 return {required,warnings,deadlines,checks,failed,clear:!failed.length&&!required.length};
}
/** The count beside Alerts in the header, in the form the header already reads. Nothing is counted for a visitor who isn't signed in. */
export function leagueCount(view){
 if(!view)return {state:'none',n:0,label:'Alerts'};
 const n=view.required.length,said=n?plural(n,'action')+' required':'no actions required';
 if(view.failed.length)return {state:'unchecked',n,label:'Alerts, '+(n?said+', ':'')+plural(view.failed.length,'check')+' couldn’t run'};
 return n?{state:'count',n,show:String(n),label:'Alerts, '+said}:{state:'none',n:0,label:'Alerts, '+said};
}
