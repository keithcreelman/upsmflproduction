// Whose move it was: the owner of that franchise in that season, from the league's ownership register (src/data/past_seasons.js, or the named history).
// Today's owner is never given a move from a season someone else ran the team. Without names, an owner is said as the franchise and the years they have had it.
import {franchiseById} from '../../data/sim_franchises.js';
import {franchiseOwners,ownerOf,seasonOf} from './history_model.js';
/** The owners who held a franchise in one season: [{id, franchiseId, label}], by team. A season nobody is credited with yet says so. */
export function ownersIn(history,season){
 const now=season===history.season,held=now?history.owners.filter(o=>o.now).map(o=>[o.now,o.id,null]):seasonOf(history,season).rows.map(r=>[r.id,r.owner,r.team]),runs=new Map(franchiseOwners(history).map(f=>[f.id,f.runs]));
 return held.map(([franchiseId,id,then])=>{
  const owner=ownerOf(history,id),own=runs.get(franchiseId)??[],run=now?(own.at(-1)?.owner===id?own.at(-1):null):own.find(r=>r.owner===id&&r.from<=season&&r.to>=season);
  const team=now?franchiseById(franchiseId).name:then??'Former name under review',from=run?.from??season,goesOn=now||run.to===history.through&&owner.now===franchiseId;
  return {id,franchiseId,label:owner.unsettled?team+' · owner not settled':owner.name?owner.name+' · '+team:team+' · owner '+(goesOn?'since '+from:from===run.to?'in '+from:from+'–'+run.to)};
 }).sort((a,b)=>a.label.localeCompare(b.label));
}
