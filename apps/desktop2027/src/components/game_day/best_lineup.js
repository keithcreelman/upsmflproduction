// The highest projected legal lineup, worked out by the phone app's own rule (planner.optimal): a player whose game has started stays where he is,
// each one-position slot takes the best available player, then the flex slots are filled the best way. It is only a suggestion: nothing is staged until the
// owner picks it, and nothing is sent until the review.
// A starter listed Out, or listed Doubtful who then doesn't play, is a lineup violation (docs/league_context_v1.md, G3), and so is an empty spot. So the
// order of preference is: every spot filled, then the fewest such players, then the most projected points.
import installFormat from '../../live/phone/format.js';
import installRoster from '../../live/phone/roster.js';
import installPlanner from '../../live/phone/planner.js';
let planner=null;
const phone=()=>{if(!planner){const box={UPS2027:{}};for(const install of [installFormat,installRoster,installPlanner])install(box);planner=box.UPS2027.planner;}return planner;};
const total=(ids,projected)=>{const known=ids.map(projected).filter(Number.isFinite);return known.length?Math.round(known.reduce((n,v)=>n+Math.round(v*10),0))/10:null;};
/** MFL says he is out, or doubtful to play. Questionable is not: most of those players do play. */
export const unlikelyToPlay=status=>/^(out|doubtful|ir\b|pup|nfi|suspended|holdout|retired|covid)/i.test(status??'');
/**
 * slots: the page's own slots in lineup order. draft: {slot key: player id}. players: the team's active players. projected(id): number or null. injury(id): his MFL listing or null.
 * → {slots, total, gain, start, sit, fills, safer}, or null when it can't be worked out or nothing beats the lineup as it stands. gain is null when nobody in the lineup has
 * a projection; it can be 0 or less when the suggestion fills an empty spot (fills) or replaces someone who is out, doubtful or on a bye (safer).
 */
export function bestLineup({slots,draft,players,games,week,projected,injury=()=>null,now=Date.now()}){
 const P=phone();
 if(!games||P.SLOTS.length!==slots.length||P.SLOTS.some((s,i)=>s.acc.slice().sort().join()!==slots[i].allowed.slice().sort().join()))return null;
 const isOut=id=>unlikelyToPlay(injury(id)),was=Object.values(draft).filter(Boolean);
 // Someone out or doubtful who isn't already starting is never proposed; one who is starting stays only when nobody else can take the spot (-1000).
 const team={players:players.filter(p=>was.includes(p.id)||!isOut(p.id)).map(p=>({id:p.id,pos:p.pos,status:'active',nflTeam:p.nflTeam,bye:p.bye}))},byId=Object.fromEntries(team.players.map(p=>[p.id,p]));
 // at: 1 makes the phone's rule treat every kickoff that has passed as started, as this page does.
 const S={model:{week,byId},intel:{mu:{[week]:{state:'ok',data:{games},at:1}}},nowMs:now};
 const value=id=>{const v=projected(id);return !isOut(id)?v:Number.isFinite(v)?v-1000:-1001;};     // no projection ranks below any projection
 const picked=P.optimal(S,team,Object.fromEntries(P.SLOTS.map((s,i)=>[s.id,draft[slots[i].key]??null])),p=>value(p.id));
 const out=Object.fromEntries(slots.map((s,i)=>[s.key,picked[P.SLOTS[i].id]??null])),ids=Object.values(out).filter(Boolean);
 const best=total(ids,projected),current=total(was,projected),start=ids.filter(id=>!was.includes(id)),sit=was.filter(id=>!ids.includes(id));
 const risk=list=>list.filter(id=>isOut(id)||byId[id]?.bye===week).length,fills=ids.length-was.length,safer=risk(was)-risk(ids);
 if(best===null||fills<0||!start.length||!(fills>0||safer>0||(safer===0&&(current===null||best>current))))return null;
 return {slots:out,total:best,gain:current===null?null:Math.round((best-current)*10)/10,start,sit,fills,safer};
}
