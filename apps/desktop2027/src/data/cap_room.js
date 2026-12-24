// THE cap answer. Every page calls capRoom() and draws it with CapLine from the shared kit; no page adds salaries itself.
//
//   room = limit - (active salaries + half of injured-reserve salaries + adjustments).  Taxi counts $0.
//
// MFL's own salary total for a team already holds all three parts, so `used` is that total and the adjustments are what is left after the salaries.
// A part that isn't known stays null and is named in `missing`. It is never $0, and one missing part means there is no room to show.
//
// capRoom({snapshot, franchiseId, season}) ->
//   {season, limit, active, ir, adjustments, used, room, ceilingApplies, projected, missing[]}      ir is the half that counts
//   This season: the full answer. Next season: signed salaries only, at this season's limit, marked projected (injured reserve counts in full; new
//   rookies, new contracts and penalties aren't in it: see NEXT_SEASON_LEAVES_OUT). Later seasons: commitments only, so room is null.
import {commitments} from './cap_adjustments.js';
import {todayOr} from './today.js';
export const NEXT_SEASON_LEAVES_OUT='Rookies, new contracts and cut penalties aren’t included.';
const num=v=>Number.isFinite(v)?v:null;
const DAY=86400000,STATUS={ROSTER:'active',INJURED_RESERVE:'ir',TAXI_SQUAD:'taxi'};
/** Do the coming season's cap and roster limits bind yet? Only from the first day of its auction (league_context_v1.md §G4). The auction is never before
 *  June, so until then the answer is no; after that a date nobody has set gives null. */
export function nextLimitsApply(snapshot,day){
 const opens=snapshot.calendar?.rows?.find(r=>r.season===snapshot.season+1&&r.key==='freeAgentAuction')?.start;
 return !day?null:opens?day>=opens:day<=(snapshot.season+1)+'-05-31'?false:null;
}
/** The limit binds from the first day of the Free Agent Auction to the end of the title game's week. null when those dates aren't known, and once the next
 *  season's auction has opened or may have: this season's data can't say then. null is "not confirmed", never "no limit". */
export function ceilingApplies(snapshot,season,day=todayOr(snapshot.snapshotDate)){
 const start=key=>snapshot.calendar?.rows?.find(r=>r.season===season&&r.key===key)?.start??null;
 if(season>snapshot.season)return season===snapshot.season+1?nextLimitsApply(snapshot,day):false;
 const opens=start('freeAgentAuction'),finals=start('finals');
 if(!day||!opens||!finals)return null;
 if(day<opens)return false;
 return Date.parse(day)<=Date.parse(finals)+4*DAY?true:nextLimitsApply(snapshot,day)===false?false:null;
}
/** Contracts in the shape the yearly totals need. */
export const contractYears=rows=>rows.map(r=>({id:r.playerId,status:STATUS[r.rosterStatus],years:Array.isArray(r.salarySchedule)?r.salarySchedule.slice(0,r.remainingYears):[]}));
export function capRoom({snapshot,franchiseId,season=snapshot?.season,day}){
 const c=snapshot?.contracts,ahead=season-(snapshot?.season??season),rows=c?.rows?.filter(r=>r.franchiseId===franchiseId)??[],sum=c?.summaries?.find(s=>s.franchiseId===franchiseId);
 // A player whose contract MFL hasn't filled in yet: his salary is inside MFL's total, but nobody can say how the total splits, or what he costs next year.
 const blank=c?.unread?.some(u=>u.franchiseId===franchiseId&&u.rosterStatus!=='TAXI_SQUAD')??false;
 const players=contractYears(rows),part=status=>{
  const list=players.filter(p=>p.status===status);
  if(!rows.length||blank)return null;
  const y=commitments(list,snapshot.season,[],ahead+1)[ahead];
  return y.missing?null:y.salary;
 };
 const limit=num(sum?.capSetting),active=part('active'),ir=part('ir'),missing=[],projected=ahead>0;
 const out=(adjustments,used)=>({season,limit,active,ir,adjustments,used,room:missing.length||limit===null||used===null?null:limit-used,ceilingApplies:snapshot?ceilingApplies(snapshot,season,day):null,projected,missing});
 if(limit===null)missing.push('the cap limit');
 if(blank&&ahead)missing.push('a contract MFL hasn’t filled in');
 else if(!blank&&(active===null||ir===null))missing.push('salaries');
 if(ahead<0){missing.push('that season');return out(null,null);}
 const salaries=active===null||ir===null?null:active+ir;
 if(ahead>=2){missing.push('the '+season+' limit');return out(null,salaries);}
 if(projected)return out(null,salaries);
 const total=num(sum?.reportedSalary);
 let adjustments=total===null||salaries===null?null:total-salaries;
 // The itemized list, when the build has one, must add up to the same amount.
 const listed=snapshot?.adjustments?.teams?.find(t=>t.franchiseId===franchiseId);
 if(listed&&adjustments!==null&&listed.total!==adjustments)adjustments=null;
 if(total===null)missing.push('MFL’s salary total');
 else if(adjustments===null&&salaries!==null)missing.push('adjustments that match MFL’s total');
 return out(adjustments,total);
}
