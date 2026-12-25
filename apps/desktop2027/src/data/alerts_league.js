// What the league's own data says a team has to do now. Pure: no page code, no network, nothing is sent.
// Approved rules: required actions come first and are the only thing counted; updates are listed under them and never counted;
// a check that couldn't run is named and never reads as clear. League rules: docs/league_context_v1.md, B1 (27 to 30 active in season) and B4 (18 starters every week).
import {playerIndex} from './player_index.js';
import {RULES} from './cap_team.js';
import {rosterLimit,AUCTION_LIMIT} from './roster_limit.js';
import {lineupToFix} from '../components/game_day/lineup_state.js';
import {currentWeek,isFinal} from '../components/league/season_model.js';
import {EVENT_NAMES,calendarGroups} from '../components/standings/calendar_verified.js';
import {todayOr} from './today.js';
import {phaseOf,homeNow,PLAYING} from '../components/home/phase.js';
import {plural} from '../format/index.js';
export const STARTERS=18;
export const DEADLINE_DAYS=7;
const DEADLINES=['tagDeadline','contractDeadline','mymDeadline','extensionDeadline','tradeDeadline'];
const days=(from,to)=>Math.round((Date.parse(to)-Date.parse(from))/86400000);
/** Is a week of the season being played by the calendar? A copy that stopped in Week 16 doesn't owe anyone a lineup in March. Without the league's dates it is still in season. */
export const playingNow=snapshot=>!snapshot.calendar||PLAYING.includes(phaseOf(snapshot,homeNow(snapshot)).id);
/** Each check is 'ran', 'failed' or 'off' (it doesn't apply now). -> {required, deadlines, checks, failed, clear} */
/** rosters, games: the live reads' data when the page has them, so Game Day and this list look at the same lineup. */
export function leagueAlerts(snapshot,id,{rosters=null,games=null,now=null}={}){
 const required=[],checks=[],week=currentWeek(snapshot),inSeason=Number.isInteger(week)&&!isFinal(snapshot,week)&&playingNow(snapshot);
 const note=(key,name,state,text,link)=>checks.push({key,name,state,text,...(link?{link}:{})}),index=playerIndex(snapshot),stale=snapshot.notUpdated??{};
 const lineup=snapshot.liveLineups?.week===week&&!stale.lineups?snapshot.liveLineups.rows.find(l=>l.franchiseId===id)??null:null;
 if(!inSeason)note('lineup','Lineup','off','No week is being played.');
 else if(!snapshot.live?.teams||!lineup||!index)note('lineup','Week '+week+' lineup','failed','MFL shows no lineup for your team, or it couldn’t be read. Make sure yours is set.',['Open lineup','game-day/lineup']);
 else{
  // empty spots, byes and starters listed out or doubtful: the same function Game Day asks
  const {empty,bye,out}=lineupToFix(snapshot,id,week,{rosters,games,now});
  if(empty)required.push({key:'lineup:'+week,title:plural(empty,'empty lineup spot')+' in Week '+week,text:'Every team starts '+STARTERS+' players each week.',link:['Set lineup','game-day/lineup']});
  if(bye.length)required.push({key:'bye:'+week,title:plural(bye.length,'starter')+' on a bye in Week '+week,text:bye.map(p=>p.name).join(', ')+' won’t play.',link:['Set lineup','game-day/lineup']});
  if(out.length)required.push({key:'out:'+week,title:plural(out.length,'starter')+' listed '+[...new Set(out.map(p=>p.listed))].join(' or ')+' in Week '+week,text:out.map(p=>p.name+' ('+p.listed+')').join(', ')+'.',link:['Set lineup','game-day/lineup']});
  if(!snapshot.injuries?.rows||stale.injuries)note('injuries','Injured starters','failed',snapshot.injuries?.rows?'MFL’s injury list wasn’t read just now, so this uses an earlier one.':'MFL’s injury list isn’t available.',['Open lineup','game-day/lineup']);
  note('lineup','Week '+week+' lineup','ran',empty||bye.length||out.length?'Needs a change.':'All '+STARTERS+' spots filled.');
 }
 const mine=index&&snapshot.rosters?index.players.filter(p=>p.franchiseId===id&&p.rosterStatus==='ROSTER').length:null;
 if(!inSeason)note('roster','Roster size','off','The '+RULES.rosterMin+' to '+RULES.rosterMax+' limit applies during the season.');
 else if(!snapshot.live?.teams||stale.teams||mine===null)note('roster','Roster size','failed','Your roster couldn’t be read.');
 else{
  const most=rosterLimit(snapshot),unsure=most.limit===null&&mine>most.hold&&mine<=AUCTION_LIMIT,over=unsure?0:mine-(most.limit??AUCTION_LIMIT),under=RULES.rosterMin-mine;
  if(over>0)required.push({key:'roster',title:plural(over,'player')+' over the active roster limit',text:'You have '+mine+'. The limit is '+(most.limit??AUCTION_LIMIT)+'.',link:['Open roster','front-office/roster-and-contracts']});
  if(under>0)required.push({key:'roster',title:plural(under,'player')+' short on your active roster',text:'You have '+mine+'. The least allowed is '+RULES.rosterMin+'.',link:['Find players','market']});
  if(unsure)note('roster','Roster size','failed','You have '+mine+' active players. '+most.why);
  else note('roster','Roster size','ran',mine+' active players.');
 }
 // what a live event asks of an owner, when this site can't see it: said as not checked, never as nothing to do
 const phase=snapshot.calendar?phaseOf(snapshot,homeNow(snapshot)):null;
 if(phase?.id==='faa'&&['open','final'].includes(phase.auction.window?.phase))note('nominations','Today’s nominations','failed','This site can’t see them yet. Two are due by midnight ET until your roster can fill a legal lineup.',['Open auctions','auctions']);
 if(phase?.id==='draft')note('draft','Rookie Draft','failed','This site can’t see whose pick it is yet.',['Open the Draft Room','rookie-draft']);
 // A date set by the commissioner, or expected by league rule and marked so. Using it is the owner's choice, so it is never counted as required.
 const deadlines=[];
 if(!snapshot.calendar)note('deadlines','Deadlines','failed','The league calendar isn’t available.');
 else{
  const today=todayOr(snapshot.calendar.snapshotDate);
  for(const r of calendarGroups(snapshot.calendar).next)if(DEADLINES.includes(r.key)){const left=days(today,r.start);if(left<=DEADLINE_DAYS)deadlines.push({key:r.key+':'+r.start,title:EVENT_NAMES[r.key],row:r,left,expected:r.basis==='rule',link:r.key==='tradeDeadline'?['Open trades','market/trade-war-room']:['Open Contract Actions','front-office/contract-actions']});}
  note('deadlines','Deadlines','ran',deadlines.length?plural(deadlines.length,'deadline')+' in the next '+DEADLINE_DAYS+' days.':'None in the next '+DEADLINE_DAYS+' days.');
 }
 const failed=checks.filter(c=>c.state==='failed');
 return {required,deadlines,checks,failed,clear:!failed.length&&!required.length};
}
/** The count beside Alerts in the header, in the form the header already reads. Nothing is counted for a visitor who isn't signed in. */
export function leagueCount(view){
 if(!view)return {state:'none',n:0,label:'Alerts'};
 const n=view.required.length,said=n?plural(n,'action')+' required':'no actions required';
 if(view.failed.length)return {state:'unchecked',n,label:'Alerts, '+(n?said+', ':'')+plural(view.failed.length,'check')+' couldn’t run'};
 return n?{state:'count',n,show:String(n),label:'Alerts, '+said}:{state:'none',n:0,label:'Alerts, '+said};
}
