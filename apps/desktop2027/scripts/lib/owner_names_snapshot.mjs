// Owners' names for League history, for a signed-in league member only. The names come from the one ownership register, read here at build or test time, and go
// into the site's own server file, like the commissioner's review. No file a page can load holds them, and none is written in this source.
import {createHash} from 'node:crypto';
import {readLeagueHistorySources,leagueHistoryFrom} from './league_history_snapshot.mjs';
import {JOINT} from './joint_owners.mjs';
import {NICKNAMES} from './owner_names.mjs';
import {quoted} from './contract_history_snapshot.mjs';
import {decoded} from './held_names.mjs';
import {PINS} from './source_pins.mjs';
const refuse=why=>{throw Error('Owner names refused: '+why);};
const hash=name=>createHash('sha256').update(name.toLowerCase()).digest('hex');
/**
 * What the server answers: {version, through, season, owners: [{id, name, search, seasons}]}. The ids are the ones past_seasons.js uses, and seasons is every
 * [year, franchise] that person held, so the page can check it is putting a name on the right seasons before it shows any. search: every recorded name of theirs.
 */
export function ownerNamesFrom(register,history){
 const alias=register.owner_aliases??{},person=n=>Object.hasOwn(alias,n)?alias[n]:n,rowAt=(y,id)=>register.rows.find(r=>r.season===y&&r.franchise_id===id)??refuse('no owner on record for '+y+' '+id);
 const recorded=name=>[name,...Object.keys(alias).filter(k=>alias[k]===name)],by=new Map(history.owners.map(o=>[o.id,[]]));
 for(const s of history.seasons)for(const r of s.rows)(by.get(r.owner)??refuse('an owner who isn’t listed')).push([s.season,r.id]);
 const owners=history.owners.map(o=>{
  const seasons=by.get(o.id),pair=o.joint?JOINT.find(j=>'j'+j.franchiseId+'-'+j.season===o.id)??refuse('a joint season with no ruling'):null;if(!o.name||!seasons.length)refuse('an owner with no name or no season');
  const legal=[...new Set((pair?pair.alone:[seasons[0]]).map(([y,id])=>person(rowAt(y,id).owner)))];
  if(!pair&&seasons.some(([y,id])=>person(rowAt(y,id).owner)!==legal[0]))refuse('the history and the register disagree');
  return {id:o.id,name:o.name,search:legal.flatMap(recorded),seasons};
 });
 // each approved nickname is one real person of that franchise, and no two people are called the same
 for(const n of NICKNAMES)if(new Set(register.rows.filter(r=>r.franchise_id===n.franchiseId&&hash(person(r.owner))===n.owner).map(r=>person(r.owner))).size!==1)refuse('a nickname’s owner isn’t in the register for '+n.franchiseId);
 if(new Set(owners.map(o=>o.name.toLowerCase())).size!==owners.length)refuse('two owners with one name');
 return {version:1,through:history.through,season:history.season,owners};
}
export function readOwnerNames(cwd,season=PINS.season){const raw=readLeagueHistorySources(cwd);return {names:ownerNamesFrom(raw.register,leagueHistoryFrom(raw,season)),marks:ownerMarks(raw.register)};}
const EMPTY='const OWNER_NAMES = null;\n';
/** The server file with the names in it. */
export function withOwnerNames(server,{names}){if(server.split(EMPTY).length!==2)refuse('the server file has no place for the names');return server.replace(EMPTY,()=>'const OWNER_NAMES = '+quoted(JSON.stringify(names))+';\n');}
/** Every owner's full recorded name, in plain letters: what no file a page can load may hold. */
export function ownerMarks(register){
 const all=[...register.rows.map(r=>r.owner),...register.rows.flatMap(r=>r.joint_owners??[]),...Object.entries(register.owner_aliases??{}).flat()].flatMap(n=>n.split(/,| & /)).map(n=>plain(n)).filter(n=>n.includes(' '));
 if(!all.length)refuse('no names to look for');return [...new Set(all)];
}
const plain=t=>decoded(t,false).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
/** files: [[path, bytes]] -> the paths that hold an owner's full name. The names themselves are never printed. */
export const filesNaming=(files,marks)=>files.filter(([,b])=>{const t=' '+plain(b.toString('utf8'))+' ';return marks.some(m=>t.includes(' '+m+' '));}).map(([p])=>p);
