// Next season's tags for one team, in the four parts an owner has to tell apart: who can be tagged, how many tags there are, who is only planned, and what is final.
// Every page that says a number about tags takes it from here. Pure: the Cap Plan's moves and the private choice are handed in, never read here.
import {tagConfirmed,tagInReview} from './cap_team.js';
import {plural} from '../format/index.js';
/** One tag for each side (league_context_v1.md C8). */
export const TAG_SIDES=Object.freeze([
 {key:'offense',label:'Offense',covers:'QB, RB, WR and TE'},
 {key:'defense',label:'Defense, kicker or punter',covers:'DL, LB, DB, PK and PN'}]);
export const TAGS_EACH=1;
/**
 * team: officeTeam(). planned: ids with a tag in the Cap Plan. chosen: {offense: row, defense: row}, the owner's private choice, or {}.
 * -> {season, total, review, sides: [{key, label, covers, allowed, can: [rows], review: [rows], planned: [rows], chosen}], confirmed}
 * can and total: the players nothing stands in the way of. review: the ones a commissioner ruling is still needed for, never in total.
 * confirmed: tags the league has made final. 0 until tags open, because none can be; null once they are open, because this copy doesn't read them.
 */
export function tagStatus(team,{planned=[],chosen={}}={}){
 const rows=team.rows.filter(tagConfirmed),wait=team.rows.filter(tagInReview),want=new Set(planned);
 return {season:team.season+1,total:rows.length,review:wait.length,confirmed:team.off.open===false?0:null,
  sides:TAG_SIDES.map(s=>{const mine=l=>l.filter(r=>r.tag.side===s.key),can=mine(rows),review=mine(wait),both=[...can,...review];return {...s,allowed:TAGS_EACH,can,review,planned:both.filter(r=>want.has(r.id)),chosen:both.includes(chosen[s.key])?chosen[s.key]:null};})};
}
/** "11 players can be tagged, and 1 is awaiting review" */
export const eligibleWords=t=>(t.total?plural(t.total,'player')+' can be tagged':'Nobody can be tagged')+reviewWords(t.review);
export const reviewWords=n=>n?', and '+n+(n===1?' is':' are')+' awaiting review':'';
/** "At most 2: one on offense, one on defense, kicker or punter" */
export const allowedWords=()=>'At most two: one on offense, one on defense, kicker or punter';
