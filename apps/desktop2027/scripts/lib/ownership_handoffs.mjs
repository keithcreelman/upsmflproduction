// The day a team changed hands. The ownership register is by season and credits a season to one owner; a trade belongs to whoever had the team that day
// (ruling DR-OWNERATTRIB-01). These are the commissioner's settled moments. after: the first season the register gives the new owner.
// A change of owner with no settled day is never guessed: a trade from January 1 to that season's Rookie Draft can't be put down to either owner.
// By that draft the team is the season's owner's, by the register's own rule. One more settled day, 2019 for 0002, changes nothing here, because the
// register gives 2018 and 2019 to the same owner. No owner names in this file.
export const HANDOFFS=Object.freeze([
 {id:'0002',at:Date.parse('2017-10-31T04:00:00Z')/1000,after:2018},   // DR-OWNERDATE-2017-01
 {id:'0005',at:Date.parse('2019-02-20T02:21:43Z')/1000,after:2019},   // DR-OWNERDATE-2019-01
 {id:'0002',at:Date.parse('2022-08-18T11:31:19Z')/1000,after:2023},   // DR-OWNERMAP-2022-01
 {id:'0005',at:Date.parse('2022-08-18T11:31:19Z')/1000,after:2023},   // DR-OWNERMAP-2022-01
 {id:'0006',at:Date.parse('2023-03-25T23:48:36Z')/1000,after:2023},   // DR-OWNERDATE-2023-01
 {id:'0006',at:Date.parse('2024-08-31T11:29:43Z')/1000,after:2025}    // DR-OWNERDATE-2024-01
].map(Object.freeze));
const refuse=why=>{throw Error('Changes of owner refused: '+why);};
/** -> {franchise: [[first season of the new owner, moment | null, the day it is certain by | null]]}, oldest first. days: each season's Rookie Draft day. */
export function changesFrom(register,days,season,list=HANDOFFS){
 const alias=register.owner_aliases??{},rows=new Map(register.rows.map(r=>[r.season+'|'+r.franchise_id,r])),used=new Set(),out={};
 const row=(year,id)=>rows.get(year+'|'+id)??refuse('no owner on record for '+year+' '+id),owner=r=>Object.hasOwn(alias,r.owner)?alias[r.owner]:r.owner;
 for(const id of [...new Set(register.rows.map(r=>r.franchise_id))].sort())for(let year=2011;year<=season;year++){
  const before=row(year-1,id),known=list.filter(x=>x.id===id&&x.after===year);
  if(owner(before)===owner(row(year,id))){if(before.takeover)refuse('a takeover with no new owner, '+(year-1)+' '+id);continue;}
  if(known.length>1)refuse('two days for one change');
  const at=known[0]?.at??null,when=at===null?null:new Date(at*1000).getUTCFullYear();
  if(at===null&&before.takeover)refuse('no day for the '+(year-1)+' takeover of '+id);
  if(at!==null&&when!==(before.takeover?year-1:year))refuse('a day that doesn’t fit the change of '+id+' in '+year);
  if(known[0])used.add(known[0]);
  // The league's first rookie draft was in 2012. In 2011 the season itself, from September 1, is the bound; no recorded trade is earlier.
  (out[id]??=[]).push([year,at,at===null?days[year]??year+'-09-01':null]);
 }
 if(used.size!==list.length)refuse('a day with no change of owner in the register');
 return out;
}
