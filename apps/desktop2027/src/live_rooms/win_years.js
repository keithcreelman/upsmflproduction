// Years on an auction win. By default he has a one-year contract. Until the September contract deadline his team can make it two or three years at the same
// average, flat or loaded. Rules: league_context_v1 sections A2, A3 and C2. Pure arithmetic; nothing is sent.
import {LIMITS,firstYearLeast} from '../data/restructure.js';
import {moneyExact} from '../format/index.js';
export const THREE_YEAR_MOST=6;
/** The same salary every year. */
export const flat=(price,years)=>Array(years).fill(price);
/** held: {loaded, three}: contracts this team already has, or null when that can't be told here.
 *  → {ok, why, total, least, schedule, kind: 'flat'|'front'|'back', unchecked: what couldn't be counted} */
export function yearsOnWin({price,schedule,held=null,taxi=false}){
 const years=schedule.length,total=price*years,least=years>1?firstYearLeast(total):price,no=why=>({ok:false,why,total,least});
 if(!Number.isInteger(price)||price<LIMITS.step)return no('His winning bid isn’t known.');
 if(years<1||years>3)return no('Choose one, two or three years.');
 if(schedule.some(v=>!Number.isInteger(v)||v%LIMITS.step||v<LIMITS.step))return no('Use whole thousands, at least '+moneyExact(LIMITS.step)+' a year.');
 const sum=schedule.reduce((a,b)=>a+b,0);if(sum!==total)return no('The years have to add up to '+moneyExact(total)+'. They add up to '+moneyExact(sum)+'.');
 if(schedule[0]<least)return no('The first year has to be at least '+moneyExact(least)+', 20% of the total.');
 const loaded=schedule.some(v=>v!==price),kind=!loaded?'flat':schedule[0]>price?'front':schedule[0]<price?'back':null;
 if(kind===null)return no('A loaded contract pays more or less than the average in its first year.');
 if(loaded&&taxi)return no('A player on the taxi squad can’t have a loaded contract.');
 if(held&&loaded&&held.loaded>=LIMITS.loaded)return no('You already have '+LIMITS.loaded+' loaded contracts.');
 if(held&&years===3&&held.three>=THREE_YEAR_MOST)return no('You already have '+THREE_YEAR_MOST+' three-year contracts.');
 return {ok:true,why:null,total,least,schedule:schedule.slice(),kind,unchecked:held?[]:[loaded?'loaded contracts':null,years===3?'three-year contracts':null].filter(Boolean)};
}
