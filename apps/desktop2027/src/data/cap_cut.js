// What cutting a player costs. Pure arithmetic: no page code, nothing is sent anywhere.
//
// Copied from the league's own calculator at commit 6180ab9d: _parseContractData and _computeDropPenaltyRaw in worker/src/index.js, the small-contract
// rules in worker/src/fcfs_contract.js, the taxi rule in worker/src/taxi_rule.js, and _nflWeekForUnix / _acquisitionWeekMapFromTxs for the week a
// contract began. tests/front_office_real.check.mjs runs the original beside this copy for every contract on every roster.
// The recorded contract arrives already read (scripts/lib/contracts_snapshot.mjs), so this copy starts from its fields instead of its text.
export const SEASON_WEEKS=17;
const DAY=86400,WEEK1=Object.freeze({2026:'2026-09-09'});
/** The day Week 1 starts: the league's recorded date, otherwise the Thursday after Labor Day. */
export function weekOneDay(season){
 if(WEEK1[season])return WEEK1[season];
 const first=new Date(Date.UTC(season,8,1));
 return new Date(Date.UTC(season,8,1+((8-first.getUTCDay())%7)+3)).toISOString().slice(0,10);
}
/** NFL week of a moment (Unix seconds); 0 outside Weeks 1 to 17. */
export function weekOf(at,season){
 const start=Date.parse(weekOneDay(season)+'T00:00:00Z')/1000;
 if(!at||at<start)return 0;
 const week=Math.floor((at-start)/(7*DAY))+1;
 return week<=SEASON_WEEKS?week:0;
}
export const PICKUPS=Object.freeze(['freeAgent','blindBid','freeAgentAuction','expiredRookieAuction']);
/** playerId -> the week his contract began, only for contracts that began after Week 1. A trade never starts a contract. */
export function contractStartWeeks(moves,season){
 const latest=new Map();
 for(const m of moves){
  if(!PICKUPS.includes(m.kind))continue;
  const week=weekOf(m.at,season);
  if(week<=1)continue;
  for(const ref of m.added)if(ref[0]==='p'&&!(latest.get(ref.slice(1))?.at>=m.at))latest.set(ref.slice(1),{at:m.at,week});
 }
 return new Map([...latest].map(([id,v])=>[id,v.week]));
}
const ENTRY=/^rookie(-draft)?$/i;
/** May this player still go back to the taxi squad? true / false, or null when it can't be known. A cut is free while he can. */
export function taxiEligible({contractStatus,onTaxi,season,draftYear,draftRound,weeksActive,unscoredWeeks=0,sawInjuredReserve,active2025=null}){
 if(!ENTRY.test(contractStatus))return false;
 if(!draftYear||!draftRound)return null;
 if(draftRound===1||season-draftYear>=3)return false;
 if(weeksActive>=4)return false;                         // a fourth active week ends it for good
 // This season's picks have no earlier season to check. A finished week that isn't scored here yet is counted against him.
 if(draftYear===season&&onTaxi&&!sawInjuredReserve&&weeksActive!==null&&weeksActive+unscoredWeeks<=3)return true;
 if(draftYear<=2025&&active2025===true)return false;       // active or on injured reserve in 2025 is permanent
 // On the active roster with three weeks used, the week under way could already be the fourth, so only two leave no doubt.
 if((draftYear===season||active2025===false)&&!sawInjuredReserve&&weeksActive!==null&&weeksActive+unscoredWeeks<=(onTaxi?3:2))return true;
 return null;
}
const known=v=>Number.isFinite(v);
/**
 * c: {contractStatus, currentSalary, tcv, term, remainingYears, salarySchedule}
 * o: {completedWeeks, startWeek?, taxi: true|false|null, tagCutsFree?}
 * -> {cost, guaranteed, earned, rule, why}. cost null means it can't be priced here; it is never shown as $0.
 */
export function cutCost(c,o={}){
 const unknown=why=>({cost:null,guaranteed:null,earned:null,rule:'unknown',why});
 const free=(rule,why,extra={})=>({cost:0,guaranteed:null,earned:null,...extra,rule,why});
 if(!c||!known(c.currentSalary)||!known(c.tcv)||!(c.currentSalary>0)||!(c.remainingYears>=1)||!(c.term>=1))return unknown('No contract is recorded for him.');
 if(ENTRY.test(c.contractStatus)&&o.taxi===true)return free('taxi','He can still go to the taxi squad, so cutting him is free.');
 if(!known(o.completedWeeks))return unknown('The number of finished weeks isn’t known.');
 const later=c.salarySchedule.filter(known).reduce((a,b)=>a+b,0),prior=c.tcv-later;
 const start=o.startWeek>=1?o.startWeek:1,window=Math.max(1,SEASON_WEEKS-start+1),done=Math.max(0,Math.min(window,o.completedWeeks-(start-1)));
 const earned=prior+Math.round(done/window*c.currentSalary);
 let r;
 if(/tag/i.test(c.contractStatus)&&o.tagCutsFree)r=free('tag','A tagged player is free to cut until the auction.');
 else if(/(^|-)WW($|-)/i.test(c.contractStatus)&&c.currentSalary<=4000&&c.remainingYears<=1)r=free('small','A waiver pickup under $5,000 in his last year is free to cut.');
 else if(c.term===1&&c.tcv<=4000)r=free('small','A one-year contract under $5,000 is free to cut.');
 else if(c.tcv<=4000)r=c.remainingYears>1?{cost:1000,guaranteed:1000,earned:null,rule:'flat',why:'A contract under $5,000 with more than one year left costs a flat $1,000.'}
  :free('small','A contract under $5,000 is free to cut in its last year.');
 else{
  const guaranteed=Math.floor(c.tcv*0.75),cost=Math.max(0,guaranteed-earned);
  r={cost,guaranteed,earned,rule:'guarantee',why:cost?'75% of the contract is guaranteed, less what he has already earned.':'He has already earned the guaranteed 75%.'};
 }
 // Whether he can still go to the taxi squad isn't known: free if he can, so only a price that is free either way can be shown.
 if(ENTRY.test(c.contractStatus)&&o.taxi!==false&&r.cost!==0)return unknown('It depends on whether he can still go to the taxi squad, and that record isn’t available here yet.');
 return r;
}
/** The season a cut is charged to: from the first day of the Free Agent Auction it is next season. null when the auction date isn't known. */
export const cutChargeSeason=(season,day,auctionDay)=>season&&day&&auctionDay?(day>=auctionDay?season+1:season):null;
