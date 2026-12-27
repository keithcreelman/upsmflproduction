// Next season's tags for one team, in the four parts an owner has to tell apart: who can be tagged, how many tags there are, who is only planned, and what is final.
// Every page that says a number about tags takes it from here. Pure: the Cap Plan's moves and the private choice are handed in, never read here.
import {canTag} from './cap_team.js';
import {plural} from '../format/index.js';
/** One tag for each side (league_context_v1.md C8). */
export const TAG_SIDES=Object.freeze([
 {key:'offense',label:'Offense',covers:'QB, RB, WR and TE'},
 {key:'defense',label:'Defense, kicker or punter',covers:'DL, LB, DB, PK and PN'}]);
export const TAGS_EACH=1;
/**
 * team: officeTeam(). planned: ids with a tag in the Cap Plan. chosen: {offense: row, defense: row}, the owner's private choice, or {}.
 * -> {season, total, sides: [{key, label, covers, allowed, can: [rows], planned: [rows], chosen}], confirmed}
 * confirmed: tags the league has made final. 0 until tags open, because none can be; null once they are open, because this copy doesn't read them.
 */
export function tagStatus(team,{planned=[],chosen={}}={}){
 const rows=team.rows.filter(canTag),want=new Set(planned);
 return {season:team.season+1,total:rows.length,confirmed:team.off.open===false?0:null,
  sides:TAG_SIDES.map(s=>{const can=rows.filter(r=>r.tag.side===s.key);return {...s,allowed:TAGS_EACH,can,planned:can.filter(r=>want.has(r.id)),chosen:can.includes(chosen[s.key])?chosen[s.key]:null};})};
}
/** "18 players can be tagged" */
export const eligibleWords=t=>t.total?plural(t.total,'player')+' can be tagged':'Nobody can be tagged';
/** "At most 2: one on offense, one on defense, kicker or punter" */
export const allowedWords=()=>'At most two: one on offense, one on defense, kicker or punter';
