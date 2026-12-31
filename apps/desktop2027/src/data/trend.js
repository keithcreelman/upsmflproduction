// The one way a page says a player's form has changed (M-4, approved December 31, 2026): the last four completed weeks of the report's period against every earlier week of that season,
// so no week is in both. It describes what changed. It isn't a forecast, and it never replaces the waiver rule, the Market lists or the projections, which have windows of their own.
// A bye, a game he missed or a week whose statistics are missing leaves its side. It is never a zero; a real 0.0 stays. Pure: no page code, no reads.
import {halfUp} from './half_up.js';
import {scoresOf} from './games.js';
/** Games he needs with the figure: [the last four weeks, the weeks before]. */
export const TREND_LEAST=Object.freeze([2,3]);
/** A small sample: only two games in the last four weeks, or fewer than seven before them. */
export const TREND_SMALL=Object.freeze({recent:2,before:7});
/** The smallest earlier figure a percentage is shown for. Under it a small change reads as a huge one. */
export const PERCENT_LEAST=Object.freeze({points:5,QB:15,RB:7,WR:3.5,TE:2.5});
/** The two stretches: {recent: [from, to], before: [1, to]}, or null when no week comes before the last four. last: the last week the report covers. */
export function trendWeeks(index,last=index.to??index.regularThrough){const from=Math.max(index.from??1,last-3);return last<1||from<2?null:{recent:[from,last],before:[1,from-1]};}
/**
 * One player's change: {now, before, games: [recent, before], by, percent, small}, or null when either stretch has too few games.
 * by: from the two figures as they are shown, so a row adds up. exact: the unrounded change, for putting players in order. percent: whole, from the exact figures; null when the earlier figure is too small or nobody has set a line for it.
 */
export function trendOf({now,before,games,percentFrom=null}){
 if(!Number.isFinite(now)||!Number.isFinite(before)||!(games[0]>=TREND_LEAST[0])||!(games[1]>=TREND_LEAST[1]))return null;
 return Object.freeze({now,before,games:Object.freeze([...games]),by:halfUp(halfUp(now)-halfUp(before)),exact:now-before,percent:percentFrom!==null&&before>0&&before>=percentFrom?halfUp((now-before)/before*100,0):null,small:games[0]<=TREND_SMALL.recent||games[1]<TREND_SMALL.before});
}
const scored=(p,[from,to])=>scoresOf(p).slice(from-1,to).filter(v=>typeof v==='number'),mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
/** The change in his points a game over those stretches. */
export function pointsTrend(p,weeks){if(!weeks)return null;const a=scored(p,weeks.recent),b=scored(p,weeks.before);return trendOf({now:mean(a),before:mean(b),games:[a.length,b.length],percentFrom:PERCENT_LEAST.points});}
/** "3 vs. 10 games", with the small sample said. */
export const trendGames=t=>t.games[0]+' vs. '+t.games[1]+' games'+(t.small?', small sample':'');
/** "Wks 11–14 vs. 1–10". */
export const trendSpan=w=>{const s=([a,b])=>a===b?String(a):a+'–'+b;return 'Wks '+s(w.recent)+' vs. '+s(w.before);};
/** "+10%", "−41%". null when no percentage is shown. */
export const percentText=t=>t?.percent==null?null:(t.percent>0?'+':t.percent<0?'−':'')+Math.abs(t.percent)+'%';
