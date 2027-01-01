// What changed for a player between two stretches of the season: chances and points for each week with an MFL score. Pure: no page code, no reads.
// It says what changed, never why. A stretch with too few scored weeks gives nothing, not a zero.
import {opportunities,boxTotals} from './statistics_model.js';
import {aGame} from './games.js';
import {PERCENT_LEAST,trendOf} from './trend.js';
/** The waiver rule's own least: weeks with an MFL score a player needs in each stretch: [recent, compared with]. A stretch of four weeks or fewer needs three. The descriptive reports use trend.js. */
export const least=(recent,before)=>[Math.min(3,recent),before>=5?4:Math.min(3,before)];
/** The approved floor for each position: chances a week, in one stretch or the other, before a change in them is worth a row. */
export const FLOORS=Object.freeze({QB:15,RB:6,WR:3,TE:3,PK:2,PN:2});
/** Waiver candidates: chances up by at least this share, to at least this many a week. The rule covers these positions; defenders would need snaps, and the rest have no rule. */
export const RISING=Object.freeze({share:0.25,least:3,positions:Object.freeze(['RB','WR','TE'])});
const mean=list=>list.reduce((a,b)=>a+b,0)/list.length;
/** What a chance is, by position, in words. Defenders' chances are snaps, whose source is still being checked, so they have none here. */
export const CHANCES=Object.freeze({QB:'pass + rush attempts',RB:'rush attempts + targets',WR:'targets + rush attempts',TE:'targets + rush attempts',PK:'kicks tried',PN:'punts'});
/** The two stretches: {recent: [from, to], before: [from, to]}, or null when there aren't three weeks to compare with. last: the last week counted. size: weeks in the recent stretch. against: 'season' (every week before it) or 'same' (as many weeks just before it). */
export function windows(last,size=4,against='season'){
 const from=last-size+1,start=against==='same'?Math.max(1,from-size):1;
 return from-start<3?null:{recent:[from,last],before:[start,from-1]};
}
/** Each player's line for both stretches: {p, before: {weeks, use, ppg}, recent: {...}, use, ppg, driver, trend: {ppg, use}}. enough: both stretches have the weeks the waiver rule needs. trend: the standard change (trend.js), null when it can't be given. */
export function changeLines({index,book,players,windows:{recent,before}}){
 const span=([a,b])=>Array.from({length:b-a+1},(_,i)=>a+i),through=book?.seasons[book.season].through,readable=book&&book.season===index.season&&through>=recent[1];
 const boxes=new Map(readable?[before,recent].map(w=>[w,boxTotals(book,index,w[0],w[1])]):[]),[needRecent,needBefore]=least(recent[1]-recent[0]+1,before[1]-before[0]+1);
 const part=(p,weeks)=>{const got=span(weeks).filter(w=>p.allWeeks[w-1]!=null);if(!got.length)return {weeks:0,use:null,games:null,ppg:null};const box=boxes.get(weeks)?.byId.get(p.id);
  return {weeks:got.length,games:box?.games??null,use:CHANCES[p.pos]?aGame(box,t=>opportunities(p.pos,t)):null,ppg:mean(got.map(w=>p.allWeeks[w-1]))};};
 return players.map(p=>{
  const a=part(p,before),b=part(p,recent),enough=a.weeks>=needBefore&&b.weeks>=needRecent,gap=k=>a[k]===null||b[k]===null?null:b[k]-a[k],use=gap('use'),ppg=gap('ppg');
  return {p,before:a,recent:b,enough,use,ppg,driver:driverOf(a,b,use,ppg),trend:{ppg:trendOf({now:b.ppg,before:a.ppg,games:[b.weeks,a.weeks],percentFrom:PERCENT_LEAST.points}),use:trendOf({now:b.use,before:a.use,games:[b.games,a.games],percentFrom:PERCENT_LEAST[p.pos]??null})}};});
}
/** Where a change in points came from: more chances at the old points for each, or more points for each chance. Named only when the average moved by a point or more. */
function driverOf(a,b,use,ppg){
 if(ppg===null||use===null)return null;
 if(Math.abs(ppg)<1)return 'small';
 if(!a.use)return null;
 const usage=use*(a.ppg/a.use);return Math.abs(usage)>=Math.abs(ppg-usage)?'usage':'efficiency';
}
/** Free agents whose chances rose enough to look at. */
export const rising=list=>list.filter(r=>!r.p.franchiseId&&RISING.positions.includes(r.p.pos)&&r.use!==null&&r.recent.use>=RISING.least&&(r.before.use?r.recent.use>=r.before.use*(1+RISING.share):r.recent.use>0));
/** The smallest salary a percentage change is shown for: below it a small change reads as a huge one. */
export const PERCENT_FROM=5000;
/** What each contract does next season: 'up', 'down', 'flat' or 'end', and by how much. Null without a readable contract. */
export function nextSalary(c){
 if(!c)return null;
 if(c.remainingYears===1)return {kind:'end',now:c.currentSalary,next:null,change:null};
 const next=c.salarySchedule?.[1]??null;if(next===null||!Number.isFinite(c.currentSalary))return null;
 const change=next-c.currentSalary;return {kind:change>0?'up':change<0?'down':'flat',now:c.currentSalary,next,change};
}
