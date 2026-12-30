// A contract in full: the years already paid, the years still to come, and when the guarantee is earned. From MFL's record and the league's own cut rule
// (cap_cut.js). Pure arithmetic. A year that can't be worked out is null and said to be unknown.
import {contractStartWeeks,SEASON_WEEKS} from './cap_cut.js';
import {CONTRACT_LOG} from './contract_log_2026.js';
import {unpackRow} from './contract_log.js';

const add=list=>list.reduce((a,b)=>a+b,0);
let kept=null;const log=()=>kept??=CONTRACT_LOG.rows.map(unpackRow);
/** Everyone the log has as tagged this season: his id, once. */
export const taggedThisSeason=()=>[...new Set(log().filter(r=>r.kind==='tag'&&!r.void).map(r=>r.player))];
/** What the log kept with this build says was changed about his contract, newest first. Entries that were undone are left out. */
export const changesThisSeason=(playerId,rows=log())=>rows.filter(r=>r.player===String(playerId)&&!r.void);
/** The season that log is for, and the same for one season: nothing when it is another one, so last season's changes are never called this season's. */
export const LOG_SEASON=CONTRACT_LOG.season;
export const changesIn=(season,playerId)=>season===LOG_SEASON?changesThisSeason(playerId):[];
/**
 * {years: [{season, salary, paid}], paidTogether}. The whole contract, paid years first. MFL keeps the total and the years left, so one paid year is the
 * total less what is left; two or more are known only together (paidTogether), and their own salaries are null.
 */
export function wholeContract(c,season){
 const left=c.salarySchedule.slice(0,c.remainingYears);if(!left.length||left.some(v=>v===null||v===undefined))return null;
 const gone=Math.max(0,c.term-c.remainingYears),paid=c.tcv-add(left),fits=gone>0?paid>0:paid===0;
 const before=Array.from({length:gone},(_,i)=>({season:season-gone+i,salary:gone===1&&fits?paid:null,paid:true}));
 return {years:[...before,...left.map((salary,i)=>({season:season+i,salary,paid:false}))],paidTogether:gone>1&&fits?paid:null,fits};
}
/**
 * The guarantee, year by year, for a contract whose cut cost comes from it. cut: Front Office's {guaranteed, earned, rule}.
 * -> {weekly, rows: [{season, salary, earned, left}], earnedBy: {season, week}|null, done}. earned: by the end of that season. left: guaranteed money still unearned then.
 */
export function guaranteeYears(c,cut,season,moves){
 if(cut?.rule!=='guarantee'||cut.guaranteed==null)return null;
 const whole=wholeContract(c,season);if(!whole)return null;
 const left=whole.years.filter(y=>!y.paid),prior=c.tcv-add(left.map(y=>y.salary)),start=contractStartWeeks(moves??[],season).get(c.playerId)??1,G=cut.guaranteed;
 let sum=prior,earnedBy=null;const rows=prior>0?[{season:null,salary:prior,earned:prior,left:Math.max(0,G-prior)}]:[];
 for(const [i,y] of left.entries()){
  const from=i?1:start,weeks=SEASON_WEEKS-from+1;
  if(!earnedBy&&sum<G&&sum+y.salary>=G)for(let w=1;w<=weeks;w++)if(sum+Math.round(w/weeks*y.salary)>=G){earnedBy={season:y.season,week:from+w-1};break;}
  sum+=y.salary;rows.push({season:y.season,salary:y.salary,earned:sum,left:Math.max(0,G-sum)});
 }
 return {weekly:Math.round(left[0].salary/(SEASON_WEEKS-start+1)),rows,earnedBy,done:cut.earned!=null&&cut.earned>=G};
}
