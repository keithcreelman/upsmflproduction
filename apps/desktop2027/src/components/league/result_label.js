// Whether a finished week's results are confirmed, said the same way on Home, Game Day, Playoffs and League. By league rule (G6) a score can still be corrected until the
// Thursday after the week; a result read before then is "Unofficial", whatever today's date is. The rule itself is resultStanding (game_day/playoffs/model.js).
// One rule for every page: "final" is said only of scores read from MFL after corrections closed. The date passing proves nothing about a copy read before it.
import {h} from '../../lib/dom.js';
import {snapshotDateLabel,weekdayDateLabel} from '../../format/index.js';
import {leagueNow} from '../../live/league_clock.js';
import {etDay} from '../../live/when.js';
import {resultStanding} from '../game_day/playoffs/model.js';
import {isFinal,lastFinalWeek} from './season_model.js';
/** 'MFL has since changed 3 Week 16 scores', or null. The page still shows the older ones, because its team totals were added up from them. */
export function changedText(s,week){const n=resultStanding(s,week).changed;return n?'MFL has since changed '+(n===1?'a':n)+' Week '+week+' score'+(n===1?'':'s'):null;}
/** What a week's scores are, for every page. players: every player's scores, which are read apart from the league's results.
 *  {state, words, changed}: 'open' the week isn't over · 'pending' corrections can still come · 'unconfirmed' corrections have closed, and these were read before that or MFL has changed one since ·
 *  'final' read after corrections closed. */
export function scoresStand(s,week,{players=false}={}){
 const name='Week '+week,said=(state,words)=>({state,words:name+': '+words,changed:changedText(s,week)});if(!isFinal(s,week))return said('open','not over yet');
 const r=resultStanding(s,week),own=players&&s.everyone?s.everyone.later?.find(x=>x.week===week)?.readAt??Date.parse(s.everyone.readAt):null,at=own===null?r.readAt:own/1000;
 if(Number.isFinite(at)&&at>=r.closes&&!r.changed)return said('final','final');
 if(leagueNow()/1000<r.closes)return said('pending','corrections pending');
 return said('unconfirmed',(Number.isFinite(at)?'as of '+snapshotDateLabel(etDay((r.changed&&r.readAt!==null?Math.min(at,r.readAt):at)*1000)).replace(/, \d{4}$/,'')+', ':'')+'not confirmed final');
}
/** The newest week up to `through` whose scores aren't confirmed, as scoresStand says it, or null. */
export const openScores=(s,through,opts)=>{for(let w=through;w>0;w--){const r=scoresStand(s,w,opts);if(['pending','unconfirmed'].includes(r.state))return r;}return null;};
/** Finished, and not confirmed. A week that isn't finished is neither. */
export const isUnofficial=(s,week)=>isFinal(s,week)&&resultStanding(s,week).state!=='official';
const day=closes=>weekdayDateLabel(new Date(closes*1000-5*3600000).toISOString().slice(0,10)).replace(/, \d{4}$/,'');
/** When corrections to that week close, in seconds. */
export const closesAt=(s,week)=>resultStanding(s,week).closes;
/** "Corrections close Thu, Dec 31", or that these scores were read before they closed. */
export function closesText(s,week){const r=resultStanding(s,week);return leagueNow()/1000<r.closes?'corrections close '+day(r.closes):r.readAt!==null&&r.readAt>=r.closes?'MFL has changed a score since':'read before corrections closed '+day(r.closes);}
/** The word for a finished week: 'Final' only when it is confirmed. */
export const overWord=(s,week)=>isUnofficial(s,week)?'Unofficial':'Final';
/** The heading over a finished week's lineups. Who started is settled; what they scored is final only when overWord says so. */
export const lineupsTitle=(s,week,teams=1)=>{const many=teams===1?'ineup':'ineups';return isUnofficial(s,week)?'L'+many+' · unofficial scores':'Final l'+many;};
/** A player's NFL game being over says nothing about whether his UPS score is confirmed, so beside a UPS score it never reads "Final". */
export const GAME_OVER='Game over';
/** What a set of scores saved apart from the league's own may be called: {playerId: points} for one week. They are final only when the league's scores for that week are, and every
 *  one of these still matches them. A saved file can't vouch for itself. */
export function savedScoresText(s,{season,week},saved){
 const said=new Map((s.everyone?.rows??[]).map(r=>[String(r.playerId),r.weeks?.[week-1]??null]));if(resultStanding(s,week).changed)for(const c of s.everyone.changed)if(c.week===week)said.set(String(c.playerId),c.now);
 const list=Object.entries(saved),same=season===s.season,moved=same?list.filter(([id,v])=>Number.isFinite(said.get(id))&&said.get(id)!==v).length:0,all=same&&list.length>0&&list.every(([id,v])=>said.get(id)===v),stand=same?scoresStand(s,week,{players:true}).state:'open';
 if(stand==='final'&&all)return 'These scores are final.';
 return 'These scores are unofficial'+(stand==='pending'?': '+closesText(s,week):'')+'.'+(moved?' MFL has since changed '+(moved===1?'one':moved)+' of them.':'');
}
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
