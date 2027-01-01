// The highest projected legal lineup for the lineup editor. The rules are in src/live/lineup_rules.js, which finds the best lineup there is; this gives it to the page in slot order.
// It is only a suggestion: nothing is staged until the owner picks it, and nothing is sent until the review.
// A starter listed Out is a lineup violation whatever happens (docs/league_context_v1.md, G3), and so is an empty spot. So the order of preference is: every
// spot filled, then the fewest listed out, then the most points by MFL's projections as published. Doubtful or questionable never lowers a projection; the page shows it. MFL turns down a lineup with a bye-week
// starter, so one who can't be replaced leaves his spot empty and the rest is still improved.
import {lockTime} from '../../live/league_clock.js';
import {CURRENT_RULES,optimalLineup,suggestionChanges,unlikelyToPlay} from '../../live/lineup_rules.js';
export {unlikelyToPlay};
const same=(a,b)=>[...a].sort().join()===[...b].sort().join();
/**
 * slots: the page's own slots in lineup order. draft: {slot key: player id}. players: the team's players; anyone whose status isn't active is never put in. projected(id): number or null.
 * injury(id): his MFL listing or null. submitted: the starters MFL has now, when the draft already differs from them, so a player added before his kickoff isn't taken as locked in.
 * → {slots, total, gain, start, sit, fills, safer, changes, check, unfixed, needsMove}, or null when it can't be worked out or nothing beats the lineup as it stands. gain is null when
 * anyone who comes in or goes out has no projection; it can be 0 or less when the suggestion fills an empty spot (fills) or replaces someone who is out or on a bye (safer).
 */
export function bestLineup({slots,draft,players,games,week,projected,injury=()=>null,now=lockTime(),submitted=null,currentWeek=null,rules=CURRENT_RULES,injuriesKnown=true}){
 if(rules.slots.length!==slots.length||rules.slots.some((s,i)=>!same(s.allowed,slots[i].allowed)))return null;
 const own=Object.fromEntries(rules.slots.map((s,i)=>[s.key,draft[slots[i].key]??null])),ctx={players,games,week,currentWeek,now,projected,injury,injuriesKnown,rules,submitted:submitted??Object.values(own).filter(Boolean)};
 const best=optimalLineup(own,ctx);if(!best?.better)return null;
 const {total,gain,start,sit,fills,safer,check,unfixed,needsMove}=best,page=o=>Object.fromEntries(slots.map((s,i)=>[s.key,o[rules.slots[i].key]]));
 return {slots:page(best.slots),total,gain,start,sit,fills,safer,changes:suggestionChanges(own,best.slots,ctx),check,unfixed,needsMove};
}
