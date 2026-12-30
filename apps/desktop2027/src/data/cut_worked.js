// How one cut penalty on MFL's list was worked out, by the rule in force on the day of the cut. Pure: it explains a charge that is already there and never makes one.
// MFL's amount always counts. When the rule, with what is on record, doesn't come to MFL's amount, that is said and nothing is bent to fit.
//   from 2026-05-08   75% of the whole contract is guaranteed, less the salary already earned, earned week by week
//   2019 season to 2026-05-07   the same 75%, but a season's salary was earned in steps: none before October, then 25%, 50% and 75% for October, November and December.
//                     A waiver pickup of $5,000 or more cost a flat 35% of his salary
//   before the 2019 season   20% of the salary left. Contracts carried over from then could keep that rule until they were changed
//   both later rules  a contract under $5,000 in all costs a flat $1,000 with two or more years left, and nothing in its last year
// Rules: docs/league_context_v1.md, "2019 — Cap-penalty system overhaul" and section D1.
import {weekOf,SEASON_WEEKS} from './cap_cut.js';
export const WEEKLY_FROM='2026-05-08',GUARANTEED=0.75,PICKUP_SHARE=0.35,SMALL=4000,FLAT=1000;
const known=v=>Number.isFinite(v),near=(a,b)=>Math.abs(a-b)<1;
/** The contract year a cut fell in: January and February still belong to the season before. */
const yearOf=day=>Number(day.slice(0,4))-(Number(day.slice(5,7))<3?1:0);
const STEP={9:0,10:.25,11:.5,12:.75,1:.75,2:.75};
/** The words for the rule that applied to a season's older entries, whose contracts aren't on record here. */
export function ruleFor(season){
 return season<2019?'Then: 20% of the salary left on the contract. A contract under $5,000 cost nothing.':season===2019?'The rule changed for the 2019 season, from 20% of the salary left to 75% of the contract less what was earned. Which one applied isn’t on record here.'
  :'Then: 75% of the contract, less what was already earned. A waiver pickup of $5,000 or more cost 35% of his salary. A contract carried over from 2018 could still follow the older 20% rule.';
}
/** Salary paid in the years before the one he was cut in, or null when a loaded contract leaves it open. */
function paidBefore({salary,length,left,total}){
 if(left===length)return 0;
 if(total===salary*length)return salary*(length-left);
 return left===1?total-salary:null;   // his last year: all that is left is this salary
}
/**
 * r: {amount, cutDate, was: {type, salary, length, left, total} or null}
 * -> {rule, steps: [{what, note, value}], comes, agrees, missing, note}   comes: what the rule comes to, or null when something it needs isn't on record (missing says what)
 */
export function cutWorked(r){
 const none=(missing,rule=null)=>({rule,steps:[],comes:null,agrees:null,missing,note:null});
 if(!r.cutDate)return none('The day he was cut isn’t on record here, so neither is the rule that applied.');
 const today=r.cutDate>=WEEKLY_FROM,c=r.was;
 const rule=today?'75% guaranteed, salary earned week by week. In force since May 8, 2026.':'75% guaranteed, salary earned in steps by month. In force until May 7, 2026.';
 if(!c||![c.salary,c.length,c.left,c.total].every(known))return none('His contract on that day isn’t on record here, so the penalty can’t be worked out again.',rule);
 const done=(x,comes)=>({missing:null,note:null,...x,comes,agrees:near(comes,r.amount)});
 if(c.total<=SMALL)return done({rule:'A contract under $5,000 in all: a flat $1,000 with two or more years left, nothing in the last year.',steps:[{what:'Years left',note:null,value:String(c.left)}]},c.left>=2?FLAT:0);
 const pickup=()=>done({rule:'A waiver pickup of $5,000 or more cost a flat 35% of his salary. In force until May 7, 2026.',steps:[{what:'Share charged',note:'Of his salary that season',value:'35%'}]},c.salary*PICKUP_SHARE);
 const month=Number(r.cutDate.slice(5,7)),before=paidBefore(c),under=!today&&month in STEP;
 if(!today&&/^WW$/i.test(c.type??'')&&under&&c.salary>SMALL)return pickup();
 if(before===null)return none('The salary of each year of this loaded contract isn’t on record here, so the penalty can’t be worked out again.',rule);
 const guaranteed=Math.floor(c.total*GUARANTEED),steps=[{what:'Guaranteed',note:'75% of the whole contract',value:guaranteed}],years=c.length-c.left,year=yearOf(r.cutDate);
 if(before)steps.push({what:'Earned in earlier years',note:years===1?String(year-1):`${year-years} to ${year-1}`,value:-before});
 let share=0;
 if(under){share=STEP[month];steps.push({what:'Earned that season',note:share?`${share*100}% of $${c.salary.toLocaleString('en-US')}, for a cut in ${new Date(r.cutDate+'T12:00:00Z').toLocaleString('en-US',{month:'long',timeZone:'UTC'})}`:'None before October',value:-c.salary*share});}
 else if(today){
  const week=weekOf(Date.parse(r.cutDate+'T17:00:00Z')/1000,year);
  if(week){   // in the season: finished weeks out of 17, or out of those left when a pickup's contract began, which isn't on record here
   if(/WW/i.test(c.type??''))return none('The week his contract began isn’t on record here, so the penalty can’t be worked out again.',rule);
   share=(week-1)/SEASON_WEEKS;const earned=Math.round(share*c.salary);
   steps.push({what:'Earned that season',note:`${week-1} of ${SEASON_WEEKS} weeks`,value:-earned});return done({rule,steps},Math.max(0,guaranteed-before-earned));
  }
  if(Number(r.cutDate.slice(5,7))<3){share=1;steps.push({what:'Earned that season',note:'The season was over, so all of it',value:-c.salary});}   // after Week 17 and before March: every week had been played
 }
 const mine=done({rule,steps},Math.max(0,guaranteed-before-Math.round(c.salary*share)));
 // recorded as another kind of contract, but charged what the waiver rule gives: said, and nothing on the record is changed
 if(!mine.agrees&&under&&c.length===1&&c.salary>SMALL&&near(c.salary*PICKUP_SHARE,r.amount))return {...pickup(),note:'His contract isn’t recorded as a waiver pickup, but MFL’s charge is exactly what the waiver rule gives, so that is the rule shown.'};
 return mine;
}
/** What rounding the season's cut penalties comes to: their exact sum, the nearest $1,000, and whether the entry is the difference. cuts: amounts. */
export function roundingWorked(cuts,amount){const sum=cuts.reduce((a,b)=>a+b,0),to=Math.floor((sum+500)/1000)*1000;return {sum,to,agrees:near(to-sum,amount)};}

/** The same rules in words, for the page. */
export const ROUNDS_TO=1000;
export const NOMINATION_RULE='Missed nominations cost more each time: $3,000, $7,000, then $15,000.';
export const ROUNDING_WORDS='Cut penalties to the nearest $1,000';
