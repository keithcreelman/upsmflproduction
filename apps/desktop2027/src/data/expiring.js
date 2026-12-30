// A contract in its last year is expiring. That doesn't say its player goes back to the auction: what his team can still do comes first, and only a rule, a closed window or a release settles it.
// One place for the words, so every page says the same. row: a row of officeTeam() (cap_team.js), whose actions already carry the rules and the league's own answers. Pure.
import {officeTeam} from './cap_team.js';

const NAMES={extend:'an extension',mym:'an MYM',tag:'a franchise tag',option:'the rookie option'};
const either=list=>list.length<2?list[0]??'':list.slice(0,-1).join(', ')+' or '+list.at(-1);
/**
 * { state, open, short, why } for a contract in its last year, or one that has ended and is still held by a tag's limits. null for any other.
 *   open       something can still keep him. open: what, in words. When it opens or closes is on the action itself
 *   required   the league's rule sends him to the auction: he was tagged
 *   check      the commissioner has to settle whether the rule holds him
 *   none       every way to keep him on this roster has closed
 */
export function expiring(row,season=null){
 const over=Boolean(row?.ended);if(!over&&(!row?.contract||!row.finalYear))return null;
 const year=season??row.end,limit=row.tagLimit;
 if(limit?.state==='locked')return {state:'required',open:[],short:'Auction required',why:limit.why};
 if(limit)return {state:'check',open:[],short:'Commissioner to settle',why:limit.why};
 if(over)return null;   // it has ended with nothing decided
 const open=[...new Set(row.actions.filter(a=>NAMES[a.key]&&a.state!=='closed').map(a=>NAMES[a.key]))];
 if(open.length)return {state:'open',open,short:'Expiring',why:'Expiring after '+year+'. '+either(open)[0].toUpperCase()+either(open).slice(1)+' could still keep him.'};
 return {state:'none',open,short:'Expiring, no option left',why:'Expiring after '+year+'. No extension, MYM or tag is open to this team for him.'};
}
/** "an extension or a franchise tag" */
export const waysToKeep=e=>either(e?.open??[]);
/** The same for a player of the index (player_index.js): his team's row is looked up. null for a free agent, or when contracts aren't here. */
export const leftFor=(snapshot,p)=>p?.franchiseId&&snapshot?.contracts?expiring(officeTeam(snapshot,p.franchiseId).rows.find(r=>r.id===p.id)):null;
