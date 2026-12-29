// Whether a finished week's results are confirmed, said the same way on Home, Game Day, Playoffs and League. By league rule (G6) a score can still be corrected until the
// Thursday after the week; a result read before then is "Unofficial", whatever today's date is. The rule itself is resultStanding (game_day/playoffs/model.js).
import {h} from '../../lib/dom.js';
import {weekdayDateLabel} from '../../format/index.js';
import {leagueNow} from '../../live/league_clock.js';
import {resultStanding} from '../game_day/playoffs/model.js';
import {isFinal,lastFinalWeek} from './season_model.js';
/** Finished, and not confirmed. A week that isn't finished is neither. */
export const isUnofficial=(s,week)=>isFinal(s,week)&&resultStanding(s,week).state!=='official';
const day=closes=>weekdayDateLabel(new Date(closes*1000-5*3600000).toISOString().slice(0,10)).replace(/, \d{4}$/,'');
/** When corrections to that week close, in seconds. */
export const closesAt=(s,week)=>resultStanding(s,week).closes;
/** "Corrections close Thu, Dec 31", or that these scores were read before they closed. */
export function closesText(s,week){const r=resultStanding(s,week);return leagueNow()/1000<r.closes?'corrections close '+day(r.closes):'read before corrections closed '+day(r.closes);}
/** The mark beside a result that can still change. null when it is confirmed, or there is no result yet. */
export const Unofficial=(s,week)=>isUnofficial(s,week)?h('span',{class:'u-unoff',title:'Not official: '+closesText(s,week)},'Unofficial'):null;
/** A playoff game still to be played whose two teams come from results that aren't confirmed. Round 1 comes from the seeds, so it never is one. */
export const matchupOpen=(s,g)=>Boolean(g)&&g.status!=='final'&&!['g1','g2'].includes(g.id)&&isUnofficial(s,g.week-1);
/** Said before the two teams, never after them. null when the matchup is settled. */
export const MatchupOpen=(s,g)=>matchupOpen(s,g)?h('p',{class:'u-if'},h('span',{class:'u-unoff'},'Matchup not official'),' ',h('span',null,'It stands if the Week '+(g.week-1)+' results hold ('+closesText(s,g.week-1)+').')):null;
/** One sentence for the top of a page of results, or null when every result up to this week is confirmed. */
export function unofficialLine(s,through=lastFinalWeek(s)){
 const weeks=Array.from({length:through},(_,i)=>i+1).filter(w=>isUnofficial(s,w));if(!weeks.length)return null;
 return (weeks.length===1?'Week '+weeks[0]+' is':'Weeks '+weeks.join(' and ')+' are')+' unofficial: scores can still be corrected ('+closesText(s,weeks.at(-1))+').';
}
