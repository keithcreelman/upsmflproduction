// The markers beside the header's destinations, from league data (shell board; R01 N9). A marker is a fact that holds now: a game of this owner's being played,
// an auction that is open, a deadline later today (gone once it passes). It is never counted. What this site can't see is not marked: whose pick it is in the Rookie Draft, for one.
import {allGames,has,otherTeam,currentWeek} from '../league/season_model.js';
import {phaseOf,homeNow} from '../home/phase.js';
import {calendarGroups} from '../standings/calendar_verified.js';
import {copyGap} from '../../data/alerts_league.js';
import {todayOr,nowOr} from '../../data/today.js';
const SCORES_MS=10*60000,OFFICE=['tagDeadline','cutDeadline','contractDeadline','mymDeadline','extensionDeadline'];
/** Is a player in one of this team's games playing by the newest scores? Scores older than ten minutes say nothing about now. */
export function gameOn(snapshot,id){
 const live=snapshot.liveWeek,week=currentWeek(snapshot);
 if(!live||live.week!==week||!Number.isFinite(live.readAt)||nowOr(live.readAt)-live.readAt>SCORES_MS)return false;
 const games=allGames(snapshot).filter(g=>g.week===week&&has(g,id));if(!games.length)return false;
 const teams=new Set([id,...games.map(g=>otherTeam(g,id))]);return live.teams.some(t=>teams.has(t.franchiseId)&&t.playing>0);
}
/** {destination: [marker]} for the signed-in owner's own team; {} for anyone else, and when the copy can't say what applies today. */
export function leagueMarkers(snapshot,id){
 const out={},add=(where,kind)=>(out[where]??=[]).push(kind);if(!snapshot||!id)return out;
 if(gameOn(snapshot,id))add('Game Day','live');
 if(!snapshot.calendar||copyGap(snapshot))return out;
 const phase=phaseOf(snapshot,homeNow(snapshot)),today=todayOr(snapshot.calendar.snapshotDate),due=new Set(calendarGroups(snapshot.calendar).next.filter(r=>r.start===today).map(r=>r.key));
 if(['era','faa'].includes(phase.id)&&phase.auction.opened===true&&['open','final'].includes(phase.auction.window.phase))add('Auctions','open');
 if(due.has('tradeDeadline'))add('Market','dl');
 // an expired rookie can be traded until rookie extensions close: the same calendar event as Front Office's, and worded apart from the trade deadline (NV1-M)
 else if(due.has('tagDeadline'))add('Market',{kind:'dl',note:'for trading expired rookies'});
 if(OFFICE.some(k=>due.has(k)))add('Front Office','dl');
 return out;
}
