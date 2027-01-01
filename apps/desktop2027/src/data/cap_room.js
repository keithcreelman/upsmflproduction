// THE cap answer. Every page calls capRoom() and draws it with CapLine from the shared kit; no page adds salaries itself.
//
//   room = limit - (active salaries + half of injured-reserve salaries + adjustments).  Taxi counts $0.
//
// MFL's own salary total for a team already holds all three parts, so `used` is that total and the adjustments are what is left after the salaries.
// A part that isn't known stays null and is named in `missing`. It is never $0, and one missing part means there is no room to show.
//
// capRoom({snapshot, franchiseId, season}) ->
//   {season, limit, active, ir, adjustments, used, room, ceilingApplies, projected, missing[]}      ir is the half that counts
//   This season is MFL's cap room: the full answer. Next season is the effective cap room, marked projected: this season's limit less signed salaries (injured
//   reserve in full) less the penalties the league already has on record for that season. It also gives the parts:
//     beforePenalties  the limit less signed salaries        penalties  what is already charged to that season, or null when nobody here can know
//     atMost           true while a penalty may still be missing, so the room can only be lower. Also on this season's, when MFL shows no charge yet for cuts that may have
//                      cost something.        New rookies and new contracts are never in it.
//   "This season" is the one the contracts are for (league_season.js): from the day the league's contracts are proven rolled over, that is the new season.
//   Later seasons: commitments only, so room is null. `assumed` {limit, room} is the same sum if the league's limit stays what it is, less signed salaries. The
//   $300,000 limit stands until it is changed (league_context_v1.md A.1) and nothing has been announced for a later season, so a page always says it is an if.
import {commitments} from './cap_adjustments.js';
import {todayOr} from './today.js';
import {capAt} from './trade_season.js';
import {chargesFor,chargesSettled} from './league_answers.js';
import {moneyExact,moneyAbout} from '../format/index.js';
import {contractSeason,contractView} from './league_season.js';
export const NEXT_SEASON_LEAVES_OUT='Rookies and new contracts aren’t included.';
/** "at most $161,684", "$161,684", "$2,000 over" or "at least $2,000 over", for next season's room; null when it can't be worked out. */
export const nextRoomText=cap=>!cap||cap.missing.length||!Number.isFinite(cap.room)?null:cap.room<0?(cap.atMost?'at least ':'')+moneyExact(-cap.room)+' over':(cap.atMost?'at most ':'')+moneyExact(cap.room);
/** The same for a summary, to the nearest thousand: "about $162,000", "at most about $97,000". */
export const nextRoomAbout=cap=>nextRoomText(cap)===null?null:cap.room<0?(cap.atMost?'at least ':'')+moneyAbout(-cap.room)+' over':(cap.atMost?'at most ':'')+moneyAbout(cap.room);
/** What next season's room does and doesn't hold, in one or two sentences: the same words on every page. `cap` is capRoom()'s answer for next season. */
export function nextRoomNote(cap){
 if(!cap?.projected||cap.missing.length)return NEXT_SEASON_LEAVES_OUT;
 const {penalties:p,season,atMost}=cap,known=p===null?'':p<0?'Includes '+moneyExact(-p)+' in known '+season+' credits. ':p?'After '+moneyExact(p)+' in known '+season+' penalties. ':atMost?'':'No '+season+' penalties so far. ';
 return known+(p===null?season+' penalties aren’t known here, so '+(cap.room<0?'it could be further over':'this is the most it can be')+'. ':atMost?'Some penalties aren’t priced yet, so '+(cap.room<0?'it could be further over':'this is the most it can be')+'. ':'')+NEXT_SEASON_LEAVES_OUT;
}
/** How firm a season's room is, in the same words on every page. ahead: seasons after this one. limit: the cap limit counted for it. atMost: a charge may still be missing. */
export const roomBasis=(ahead,limit,atMost=false)=>ahead<=0?atMost?'some charges may be missing':'confirmed':ahead===1?'projected, before rookies':'only if the limit stays '+moneyExact(limit);
/** The same for the coming season once contracts have rolled over to it. */
export const rolledBasis=atMost=>roomBasis(0,null,atMost)+', before rookies';
const num=v=>Number.isFinite(v)?v:null;
const STATUS={ROSTER:'active',INJURED_RESERVE:'ir',TAXI_SQUAD:'taxi'};
// Whether a limit binds on a day is answered in one place, trade_season.js. Here only the day is known, so it is judged as the day ends. While the Free Agent
// Auction is on, whether the limits are back isn't settled: that is null here, "not confirmed", never "no limit".
const bindsOn=(snapshot,season,day)=>{const v=capAt(snapshot,season,day?day+' 23:59':null);return v==='may'?null:v;};
/** Do the coming season's cap and roster limits bind yet? Not before its auction, which is never before June; null while that isn't settled or a date isn't set. */
export const nextLimitsApply=(snapshot,day)=>bindsOn(snapshot,contractSeason(snapshot)+1,day);
/** True from the end of the Free Agent Auction to the end of the title game's week. Whether the limit is already back during the auction isn't settled, so that is
 *  null, "not confirmed", and never a ruling either way. Also null when the dates aren't known, and once
 *  the next season's auction has opened or may have: this season's data can't say then. */
export const ceilingApplies=(snapshot,season,day=todayOr(snapshot.snapshotDate))=>bindsOn(snapshot,season,day);
/** Contracts in the shape the yearly totals need. */
export const contractYears=rows=>rows.map(r=>({id:r.playerId,status:STATUS[r.rosterStatus],years:Array.isArray(r.salarySchedule)?r.salarySchedule.slice(0,r.remainingYears):[]}));
/** Why a team's room isn't shown after the league year turned: MFL differs from what was last confirmed for it, and the commissioner has the list. */
const HELD='records on MFL that match the last ones confirmed for this team';
export function capRoom({snapshot:league,franchiseId,season=contractSeason(league)??undefined,day}){
 const snapshot=contractView(league);
 const c=snapshot?.contracts,ahead=season-(snapshot?.season??season),rows=c?.rows?.filter(r=>r.franchiseId===franchiseId)??[],sum=c?.summaries?.find(s=>s.franchiseId===franchiseId);
 // A player whose contract MFL hasn't filled in yet: his salary is inside MFL's total, but nobody can say how the total splits, or what he costs next year.
 const year=league?.leagueYear,held=year?.held?.includes(franchiseId)??false,blank=(c?.unread?.some(u=>u.franchiseId===franchiseId&&u.rosterStatus!=='TAXI_SQUAD')||year?.unsettled?.includes(franchiseId))??false;
 // Contracts here have moved on from that season, and nothing here kept what it came to: not known, never $0.
 if(ahead<0)return {season,limit:null,active:null,ir:null,adjustments:null,used:null,room:null,ceilingApplies:null,projected:false,missing:['that season']};
 const players=contractYears(rows),part=status=>{
  const list=players.filter(p=>p.status===status);
  if(!rows.length||blank)return null;
  const y=commitments(list,snapshot.season,[],ahead+1)[ahead];
  return y.missing?null:y.salary;
 };
 const limit=num(sum?.capSetting),active=part('active'),ir=part('ir'),missing=[],projected=ahead>0;
 const charges=projected&&ahead===1?chargesFor(franchiseId,season):null,penalties=num(charges?.total);
 const out=(adjustments,used)=>({season,limit,active,ir,adjustments,used,...(!projected&&league?.leagueYear?.unsure?.includes(franchiseId)?{atMost:true}:{}),...(projected?{penalties,atMost:!chargesSettled(charges),beforePenalties:missing.length||limit===null||used===null?null:limit-used}:{}),room:missing.length||limit===null||used===null?null:penalties===null?limit-used:limit-used-penalties,ceilingApplies:snapshot?ceilingApplies(snapshot,season,day):null,projected,missing});
 if(limit===null)missing.push('the cap limit');
 if(blank&&ahead)missing.push(held?HELD:'a contract MFL hasn’t filled in');
 else if(!blank&&(active===null||ir===null))missing.push('salaries');
 const salaries=active===null||ir===null?null:active+ir;
 if(ahead>=2){missing.push('the '+season+' limit');return {...out(null,salaries),assumed:limit===null||salaries===null?null:{limit,room:limit-salaries}};}
 if(projected)return out(null,salaries);
 const total=num(sum?.reportedSalary);
 let adjustments=total===null||salaries===null?null:total-salaries;
 // The itemized list, when the build has one, must add up to the same amount.
 const listed=snapshot?.adjustments?.teams?.find(t=>t.franchiseId===franchiseId);
 if(listed&&adjustments!==null&&listed.total!==adjustments)adjustments=null;
 if(total===null)missing.push(held?HELD:'MFL’s salary total');
 else if(adjustments===null&&salaries!==null)missing.push('adjustments that match MFL’s total');
 return out(adjustments,total);
}
