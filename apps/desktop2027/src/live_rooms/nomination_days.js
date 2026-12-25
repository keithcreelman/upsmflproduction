// The Free Agent Auction's nomination days in three groups, for the commissioner: verified, potential and unresolved. A count is never a verdict, and nothing before
// a day's midnight deadline is called a miss. It says what the record shows and why someone has to decide; it never books, prices or excuses anything.
import {auctionEvent,recordsUntil} from './replay.js';
import {auctionAt} from './auction_model.js';
import {AUCTION_RULES,easternTime,nextDay} from './rules.js';
import {etDay} from '../live/when.js';
import {plural} from '../format/index.js';
export const DAY_GROUPS=Object.freeze(['verified','potential','unresolved']);
/** From the saved record: whether each team could field a legal lineup when a day closed. true, false, or null when its roster or a position isn't known. */
export function lineupsAtClose(replay,who){
 const kept=new Map();
 return (team,day)=>{if(!kept.has(day))kept.set(day,new Map(auctionAt({replay,id:'faa',team,now:easternTime(nextDay(day))-1,who}).teams.map(t=>[t.team,!t.stand||t.stand.unknown?null:t.stand.now.total===0])));return kept.get(day).get(team)??null;};
}
/** Nominations that stand. One that was taken back stays in MFL's log and the same player is nominated again later, so only his last one counts (2026: Tony Pollard, July 26).
 *  The room's own limit still counts both, which is the stricter reading. */
const standing=records=>{const last=new Map();for(const r of records)if(r[1]==='N'&&!(last.get(r[3])?.[0]>r[0]))last.set(r[3],r);return [...last.values()];};
/**
 * Every team's days from the opening to now, each in one group.
 *  verified    the two were made; or the day is closed, the roster could field a lineup and the team hasn't bid or nominated since; or the commissioner excused it
 *  potential   closed, and it needs the commissioner's decision: short with a lineup still to fill, short and then back in, or more than the day allows
 *  unresolved  the day isn't over yet, or the record can't say whether the lineup could be filled
 * records: [[seconds, 'N'|'B'|'W', team, player, price, by]]. legal(team, day) → true|false|null. excused: Map('team:day' → reason).
 * → {verified, potential, unresolved}, each [{team, day, made, needed, closed, code, why}], oldest first. null for an auction where nominating is optional.
 */
export function sortNominationDays({event,records,teams,now,legal,excused=new Map()}){
 if(event.id!=='faa')return null;
 const out={verified:[],potential:[],unresolved:[]},least=AUCTION_RULES.faa.nominations,put=(group,row,code,why)=>out[group].push({...row,code,why}),noms=standing(records),end=[etDay(now),event.lastNominationDay].filter(Boolean).sort()[0];
 if(now<event.opensAt)return out;
 for(let day=etDay(event.opensAt);day<=end;day=nextDay(day)){
  const closes=easternTime(nextDay(day)),closed=now>=closes,last=day===event.lastNominationDay;
  for(const team of teams){
   const made=noms.filter(r=>r[2]===team&&etDay(r[0]*1000)===day).length,row={team,day,made,needed:least,closed},key=team+':'+day,count=made+' of '+least+' made';
   if(excused.has(key))put('verified',row,'excused','Excused by the commissioner'+(excused.get(key)?': '+excused.get(key):''));
   else if(made>least&&!last)put('potential',row,'extra',made+' made. The most is '+least+' on this day.');
   else if(made>=least)put('verified',row,'made',count+(last&&made>least?', and the last day has no most':''));
   else if(!closed)put('unresolved',row,'open',plural(least-made,'nomination')+' not yet made. The deadline is midnight ET.');
   else{
    const could=legal(team,day),back=records.filter(r=>r[2]===team&&(r[1]==='N'||r[1]==='B')&&r[0]*1000>=closes&&r[0]*1000<=now);
    if(could===null)put('unresolved',row,'lineup_unknown',count+'. The record can’t say whether the lineup could be filled when the day closed.');
    else if(!could)put('potential',row,'short',count+', with lineup spots still to fill when the day closed.');
    else if(back.length)put('potential',row,'back_in',count+'. The lineup could be filled, so nominating was optional, but the team bid or nominated again after the day closed. That can end the waiver.');
    else put('verified',row,'optional',count+'. The lineup could be filled, so nominating was optional.');
   }
  }
 }
 return out;
}
/** The same for one moment of the saved 2026 auction. */
export const replayNominationDays=(replay,{now,who,teams,excused})=>sortNominationDays({event:auctionEvent(replay,'faa'),records:recordsUntil(replay,'faa',now),teams,now,legal:lineupsAtClose(replay,who),excused});
