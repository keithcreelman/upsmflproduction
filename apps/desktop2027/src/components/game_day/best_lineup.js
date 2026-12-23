// The highest projected legal lineup, worked out by the phone app's own rule (planner.optimal): a player whose game has started stays where he is,
// each one-position slot takes the best available player, then the flex slots are filled the best way. It is only a suggestion: nothing is staged until the
// owner picks it, and nothing is sent until the review.
import installFormat from '../../live/phone/format.js';
import installRoster from '../../live/phone/roster.js';
import installPlanner from '../../live/phone/planner.js';
let planner=null;
const phone=()=>{if(!planner){const box={UPS2027:{}};for(const install of [installFormat,installRoster,installPlanner])install(box);planner=box.UPS2027.planner;}return planner;};
const total=(ids,projected)=>{const known=ids.map(projected).filter(Number.isFinite);return known.length?Math.round(known.reduce((n,v)=>n+Math.round(v*10),0))/10:null;};
/**
 * slots: the page's own slots in lineup order. draft: {slot key: player id}. players: the team's active players. projected(id): number or null.
 * → {slots, total, gain, start, sit} (gain null: nobody in the lineup has a projection), or null when it can't be worked out or nothing beats the lineup as it stands.
 */
export function bestLineup({slots,draft,players,games,week,projected,now=Date.now()}){
 const P=phone();
 if(!games||P.SLOTS.length!==slots.length||P.SLOTS.some((s,i)=>s.acc.slice().sort().join()!==slots[i].allowed.slice().sort().join()))return null;
 const team={players:players.map(p=>({id:p.id,pos:p.pos,status:'active',nflTeam:p.nflTeam,bye:p.bye}))},byId=Object.fromEntries(team.players.map(p=>[p.id,p]));
 // at: 1 makes the phone's rule treat every kickoff that has passed as started, as this page does.
 const S={model:{week,byId},intel:{mu:{[week]:{state:'ok',data:{games},at:1}}},nowMs:now};
 const picked=P.optimal(S,team,Object.fromEntries(P.SLOTS.map((s,i)=>[s.id,draft[slots[i].key]??null])),p=>projected(p.id));
 const out=Object.fromEntries(slots.map((s,i)=>[s.key,picked[P.SLOTS[i].id]??null])),was=Object.values(draft).filter(Boolean),ids=Object.values(out).filter(Boolean);
 const best=total(ids,projected),current=total(was,projected),start=ids.filter(id=>!was.includes(id)),sit=was.filter(id=>!ids.includes(id));
 if(best===null||ids.length<was.length||!start.length||(current!==null&&best<=current))return null;
 return {slots:out,total:best,gain:current===null?null:Math.round((best-current)*10)/10,start,sit};
}
