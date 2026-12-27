// The five levels for an illegal lineup, as the rulebook has them, and where a team stands on them. Pure. Rulebook section G3, as confirmed on August 16 and 17, 2026.
// The count starts again each season. A charge, an owed pick and the record don't. One ruling a week at most.
import {moneyExact} from '../format/index.js';
/** What the page says when the league's record hasn't been read: never none, never a zero. */
export const NOT_READ='Not verified',EXAMPLE='Sample',LEVEL_WORDS=Object.freeze(['','First','Second','Third','Fourth','Fifth']);
export const LADDER_FROM='Rulebook section G3, confirmed August 2026';
export const LADDER=Object.freeze([
 {level:1,charge:0,round:null,words:'Warning. No penalty.'},
 {level:2,charge:5000,round:4,words:'The earliest Round 4 pick the team owns, and '+moneyExact(5000)+' on next season’s cap.'},
 {level:3,charge:5000,round:2,words:'The earliest Round 2 pick the team owns, and a further '+moneyExact(5000)+' on next season’s cap.'},
 {level:4,charge:null,round:null,words:'The league votes on whether the owner stays. If so, a further '+moneyExact(10000)+' on next season’s cap.'},
 {level:5,charge:null,round:null,words:'Expulsion.'}].map(Object.freeze));
export const levelOf=n=>LADDER.find(l=>l.level===n)??null;
/**
 * Where a team stands, from the league's own answer for this team and season, or null when there is none to read. data: {franchiseId, season, rulings, picks}.
 * -> {count, next}   count null: the rulings don't agree with their own numbering, so no count is shown. next: the level the next one would be, or null.
 */
export function standing(data,franchiseId,season){
 if(!data||data.franchiseId!==franchiseId||data.season!==season||!Array.isArray(data.rulings))return null;
 const upheld=data.rulings.filter(r=>r.upheld),said=upheld.map(r=>r.offense).filter(Number.isInteger).sort((a,b)=>a-b),fits=said.length===upheld.length&&said.every((n,i)=>n===i+1);
 return fits?{count:upheld.length,next:levelOf(Math.min(upheld.length+1,LADDER.length))}:{count:null,next:null};
}
const PICK={reserved:'Reserved',obligation:'Owed',needs_selection:'Owed',traded_away:'Owed',secured:'Forfeited',released:'Released'};
/** What each ruling led to, one stage for each consequence. "Applied" only when the league's record says MFL shows it. */
export function consequences(ruling,picks,season){
 if(!ruling.upheld)return [];
 const level=levelOf(ruling.offense),mine=(picks??[]).filter(p=>p.week===ruling.week);
 if(!level)return [{what:'Penalty',value:'Its place on the ladder isn’t recorded',stage:null}];
 return [level.charge?{what:'Cap charge',value:moneyExact(level.charge)+' on the '+(season+1)+' cap',stage:ruling.applied?'Applied':'Assessed'}:level.charge===0?{what:'Penalty',value:level.words,stage:null}:{what:'Consequence',value:level.words,stage:ruling.applied?'Applied':null},
  ...(level.round?mine.length?mine.map(p=>({what:'Pick',value:(p.year?p.year+' ':'')+'Round '+(p.round??level.round)+' pick',stage:PICK[p.state]??null,pick:p})):[{what:'Pick',value:'The earliest Round '+level.round+' pick you own',stage:NOT_READ}]:[])];
}
/** Picks still owed or held: a pick already given up or released is not outstanding. */
export const openPicks=picks=>(picks??[]).filter(p=>['reserved','obligation','needs_selection','traded_away'].includes(p.state));
const CHANGES={excused:'Excused. No penalty.',corrected:'Corrected.',overturned:'Overturned. No penalty.'};
/**
 * What happened to a posted ruling, oldest first: [{day, words}]. What was posted first always stays the first line. {posted, offense, firstOffense?, changes?}
 * changes: [{day, kind, offense?, reason?}] from the league's record. null when the league's answer doesn't carry them, which is not the same as none.
 */
export function rulingHistory(r){
 if(!Array.isArray(r.changes))return null;
 const nth=n=>LEVEL_WORDS[n]?LEVEL_WORDS[n].toLowerCase()+' this season':'its number isn’t recorded';
 return [{day:r.day??null,words:'Posted as a lineup violation, '+nth(r.firstOffense??r.offense)+'.'},...r.changes.map(c=>({day:c.day??null,words:(CHANGES[c.kind]??'Changed.')+(c.offense?' Now counted as the '+nth(c.offense)+'.':'')+(c.reason?' Reason: '+c.reason:'')}))];
}
/** Every team's posted rulings. all: {season, teams: [an answer like one team's]}, or null while nobody but the owner can be read. own: the reader's own answer. */
export function leagueStandings(all,own,ids,season){
 const said=new Map((all?.season===season?all.teams:[]).map(t=>[t.franchiseId,t]));if(own&&own.season===season)said.set(own.franchiseId,own);
 return ids.map(id=>{const t=said.get(id)??null,s=standing(t,id,season);if(!s||s.count===null)return {id,count:null};
  const upheld=t.rulings.filter(r=>r.upheld),charges=upheld.flatMap(r=>consequences(r,t.picks,season)).filter(c=>c.what==='Cap charge');
  return {id,count:s.count,charges:charges.map(c=>c.value+', '+c.stage.toLowerCase()),picks:openPicks(t.picks).map(p=>(p.year?p.year+' ':'')+(p.round?'Round '+p.round:'Round not recorded')),excused:t.rulings.length-upheld.length};});
}
