// Rookie Draft numbers from recorded picks and recorded selections. No official slot is ever worked out here: the order is the commissioner's to set.
import {ROOKIE_SCHEDULE,rookieSalaryRange,rookieContract,position} from '../../format/index.js';
/** Round 6 is for these positions only, and a Round 6 pick can't be traded. */
export const ROUND_SIX_POSITIONS=Object.freeze(['DL','LB','DB','PK','PN']);
export const slotLabel=p=>p.round+'.'+String(p.slot).padStart(2,'0');
/** One phrase everywhere for how many picks a team holds. Every team also has its own Round 6 pick, which can't be traded. */
export const picksHeld=n=>n?n+(n===1?' tradeable pick':' tradeable picks')+', plus own Round '+ROOKIE_SCHEDULE.rounds:'Own Round '+ROOKIE_SCHEDULE.rounds+' only';
const byRound=(a,b)=>a.round-b.round||a.originalFranchiseId.localeCompare(b.originalFranchiseId);
/** The picks one team holds, its own picks that others hold, and what the held picks would cost. */
export function teamPicks(draft,franchiseId){
 const year=draft.inventory[0]?.year??null,held=draft.inventory.filter(p=>p.holderFranchiseId===franchiseId).sort(byRound).map(p=>({...p,own:p.originalFranchiseId===franchiseId,range:rookieSalaryRange(p.round),tradeable:true}));
 const last=ROOKIE_SCHEDULE.rounds,rows=[...held,{year,round:last,originalFranchiseId:franchiseId,holderFranchiseId:franchiseId,own:true,range:rookieSalaryRange(last),tradeable:false}];
 const traded=draft.inventory.filter(p=>p.originalFranchiseId===franchiseId&&p.holderFranchiseId!==franchiseId).sort(byRound);
 return {year,rows,traded,min:rows.reduce((n,p)=>n+p.range.min,0),max:rows.reduce((n,p)=>n+p.range.max,0)};
}
/** One row per original team, one entry per round, and how many picks another team holds. */
export function ownership(draft,teams){
 const holder=new Map(draft.inventory.map(p=>[p.originalFranchiseId+':'+p.round,p.holderFranchiseId])),rounds=[...new Set(draft.inventory.map(p=>p.round))].sort((a,b)=>a-b);
 return {year:draft.inventory[0]?.year??null,rounds,rows:teams.map(id=>({franchiseId:id,cells:rounds.map(round=>({round,holder:holder.get(id+':'+round)??null}))})),total:draft.inventory.length,away:draft.inventory.filter(p=>p.holderFranchiseId!==p.originalFranchiseId).length};
}
const GROUPS=[['offense',['QB','RB','WR','TE']],['defense',['DL','LB','DB']],['kicking',['PK','PN']]];
/** A recorded position, including older lists that wrote two at once (DT+DE). null when none was recorded. */
export const draftPosition=raw=>{const all=[...new Set(String(raw??'').split('+').map(position).filter(Boolean))];return all.length===1?all[0]:null;};
const groupOf=raw=>GROUPS.find(([,list])=>list.includes(draftPosition(raw)))?.[0]??'unknown';
/** One line per season: how many picks were recorded, which are missing, and what was taken. */
export function seasonLines(history){
 return [...new Set(history.map(p=>p.year))].sort((a,b)=>b-a).map(year=>{
  const picks=history.filter(p=>p.year===year),rounds=Math.max(...picks.map(p=>p.round)),have=new Set(picks.map(slotLabel)),missing=[];
  for(let round=1;round<=rounds;round++)for(let slot=1;slot<=ROOKIE_SCHEDULE.picksPerRound;slot++)if(!have.has(slotLabel({round,slot})))missing.push(slotLabel({round,slot}));
  const count=g=>picks.filter(p=>groupOf(p.position)===g).length;
  return {year,rounds,picks:picks.length,missing,offense:count('offense'),defense:count('defense'),kicking:count('kicking'),unknown:count('unknown'),unmatched:picks.filter(p=>!p.franchiseId).length,first:picks.find(p=>p.round===1&&p.slot===1)??null};
 });
}
/** Past picks belong to the owner who made them, never to whoever has the franchise today. who: 'all', a franchise id (its current owner's picks) or FORMER. */
export const FORMER='former';
export const madeBy=(p,who)=>who==='all'||(who===FORMER?Boolean(p.franchiseId)&&!p.todaysTeamId:p.todaysTeamId===who);
/** The latest draft, each pick with the trade it came through (when the season's log has one), its rookie deal and where the player is now. */
export function latestResults(draft,index,traded=[]){
 const year=Math.max(...draft.history.map(p=>p.year)),via=new Map(traded.filter(p=>p.ref[0]==='d'&&p.year===year).map(p=>[p.ref.slice(6),p.moves.length>1?p.moves.at(-2).to:p.start]));
 return {year,rows:draft.history.filter(p=>p.year===year).sort((a,b)=>a.round-b.round||a.slot-b.slot).map(p=>{
  const player=index?.byId.get(p.playerId)??null;
  return {...p,label:slotLabel(p),pos:draftPosition(p.position),from:via.get(p.round+'-'+String(p.slot).padStart(2,'0'))??null,deal:rookieContract(slotLabel(p)),player};
 })};
}
