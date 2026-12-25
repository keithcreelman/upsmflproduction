// The five levels for an illegal lineup, as the rulebook has them, and where a team stands on them. Pure. Rulebook section G3, as confirmed on August 16 and 17, 2026.
// The count starts again each season. A charge, an owed pick and the record don't. One ruling a week at most.
import {moneyExact} from '../format/index.js';
/** What the page says when the league's record hasn't been read: never none, never a zero. */
export const NOT_READ='Not verified',EXAMPLE='Sample',LEVEL_WORDS=Object.freeze(['','First','Second','Third','Fourth','Fifth']);
export const LADDER_FROM='Rulebook section G3, confirmed August 2026';
export const LADDER=Object.freeze([
 {level:1,charge:0,round:null,words:'Warning. No penalty.'},
 {level:2,charge:5000,round:4,words:'The earliest Round 4 pick you own, and '+moneyExact(5000)+' on next season’s cap.'},
 {level:3,charge:5000,round:2,words:'The earliest Round 2 pick you own, and a further '+moneyExact(5000)+' on next season’s cap.'},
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
