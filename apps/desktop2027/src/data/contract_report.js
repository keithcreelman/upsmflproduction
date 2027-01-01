// What Contracts & Cuts, Value and Next Season show about one contract (R-11, R-12, C-1, approved December 31, 2026). Every amount is the app's own: cutEffect() and the row's release penalty (cap_team.js),
// the penalty after the season (planner_inputs.js) and the AAV on record. Nothing here is a second calculation, and what isn't known stays null, never $0. Pure data.
import {cutEffect} from './cap_team.js';
import {contractStartWeeks,SEASON_WEEKS} from './cap_cut.js';

/** The rules' own words and amounts for a cut, and what the savings filter offers. Kept here so no page holds a dollar amount. */
export const CUT_RULES=Object.freeze({ guarantee: '75% of the contract is guaranteed. What he has already earned comes off that.', flat: 'A contract under $5,000 in all costs a flat $1,000 to cut while two or more years are left.', small: 'A contract under $5,000 in all is free to cut in its last year.', taxi: 'He can still go to the taxi squad, so cutting him is free.', tag: 'A tagged player is free to cut until the auction.' });
export const CUT_WORDS=Object.freeze({small:'Under $5,000 rule',between:'Not settled in the rules: $1,000 or free',rounding:'Your team’s total is rounded to the nearest $1,000 at the cut deadline.',thousands:'In thousands of dollars: 12 is $12,000.'});
export const SAVES=Object.freeze([[0, 'Any saving'], [500, 'Saves $500 or more'], [1000, 'Saves $1,000 or more'], [2500, 'Saves $2,500 or more'], [5000, 'Saves $5,000 or more']]);
/** The next date a cut costs less. How much less matters is the owner's own choice, so any saving counts. */
export const WAITS=Object.freeze({ends:'Contract ends',now:'Today',week17:'After rollover',rollover:'After rollover',flat:'No cheaper date',unknown:'Not known'});
/**
 * row: one of officeTeam()'s. terms: the planner's record of the same contract.
 * {today, end, unsettled, rollover, chargedTo, years: [{released, penalty, net}], wait, saves, rule, guaranteed, earned}
 *   end        the penalty once every week of this season is earned. A contract that ends has none to wait for: null
 *   unsettled  the penalty between Week 17 and the March rollover isn't settled in the rules ($1,000 or free). Then `end` is what it is after the rollover, and no amount is given before it
 *   rollover   the penalty after contracts roll over, the first day a cut can be made after the season (DR-OFFSEASON-CUTS-01)
 *   wait       which of WAITS comes next; saves: how much less it costs then, null when it isn't known
 */
export function cutFacts(row,terms,season){
 if(!row?.contract)return null;
 const today=row.cut.cost??null,ends=row.years.length<2,effect=cutEffect(row,season),unsettled=!ends&&terms?.rolls!=null,end=ends?null:terms?.end??null;
 let wait='unknown',saves=null;
 if(today!==null&&(ends||end!==null)){
  if(ends&&today===0)wait='ends',saves=0;else if(ends)wait='ends',saves=today;
  else if(today===0)wait='now',saves=0;
  else if(unsettled)wait='rollover',saves=today-end;
  else if(end<today)wait='week17',saves=today-end;
  else wait='flat',saves=0;
 }
 return Object.freeze({today,end,unsettled,rollover:end,ends,flat:unsettled?terms.rolls:null,chargedTo:effect?.chargedTo??row.chargeSeason??null,years:effect?.years??[],wait,saves,rule:row.cut.rule??null,guaranteed:row.cut.guaranteed??null,earned:row.cut.earned??null});
}
/** The steps behind a guaranteed contract's penalty, or null when they don't come to the amount shown: {guarantee, prior, season, done, of, earned, penalty}. They explain the app's amount; they never replace it. */
export function cutSteps(row,moves,completed,season){
 const c=row?.contract,cut=row?.cut;if(!c||cut?.rule!=='guarantee'||!Number.isFinite(c.tcv)||!moves)return null;
 const later=c.salarySchedule.filter(Number.isFinite).reduce((a,b)=>a+b,0),from=contractStartWeeks(moves,season).get(row.id),start=from>=1?from:1,of=SEASON_WEEKS-start+1,done=Math.max(0,Math.min(of,completed-(start-1))),prior=c.tcv-later,now=Math.round(done/of*c.currentSalary),guarantee=Math.floor(c.tcv*0.75),earned=prior+now,penalty=Math.max(0,guarantee-earned);
 return guarantee===cut.guaranteed&&earned===cut.earned&&penalty===cut.cost?Object.freeze({guarantee,prior,now,done,of,start,earned,penalty}):null;
}

// ---------- salary and AAV ----------
const ranked=new WeakMap();
/** AAV on record at a position, highest first, over the players pay rank counts: everyone there on a UPS roster with a salary. */
function aavOrder(index,pos){if(!ranked.has(index))ranked.set(index,new Map());const kept=ranked.get(index);if(!kept.has(pos))kept.set(pos,index.players.filter(p=>p.pos===pos&&p.franchiseId&&p.contract?.currentSalary>0).map(p=>p.contract.aavSegments?.[0]??null).filter(v=>v!==null));return kept.get(pos);}
/** { now, next, rank, of }: the AAV on record this season and next, and its place at his position. now: null when it isn't on record, which is never read as the salary. next: another amount only when one is on record. */
export function aavFacts(index,player,contract=player?.contract){
 const list=contract?.aavSegments??null,now=list?.[0]??null,all=player?.pos&&now!==null&&player.franchiseId&&player.contract?.currentSalary>0?aavOrder(index,player.pos):null;
 return Object.freeze({now,next:list?.length>1?list[1]:now,rank:all?1+all.filter(v=>v>now).length:null,of:all?.length??null});
}
/**
 * What stands under a salary (C-1). Amounts and places are compared apart:
 *   {kind:'missing'}                    the AAV isn't on record
 *   {kind:'differs', way, aav, rank}    another amount; rank only when the place differs too
 *   {kind:'same', from, rank}           the same amount: `from`, an AAV that changes next season; `rank`, a place that differs. Both null: nothing is said
 */
export function aavLine(salary,aav,{next=null,rank=null,payRank=null}={}){
 if(salary==null)return null;if(aav==null)return {kind:'missing'};
 const place=rank!==null&&rank!==payRank?rank:null;
 return aav!==salary?{kind:'differs',way:aav>salary?1:-1,aav,rank:place}:{kind:'same',from:next!==null&&next!==aav?next:null,rank:place};
}
