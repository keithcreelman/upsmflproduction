// Who held each franchise in each season, from the league's one ownership register. Rules (data/history/README.md on that commit):
// credit that season's owner, use that season's team name, and never fall back to today's owner. A season the register doesn't have stops the build.
// Owner names are read here to connect a season to today's teams and to check the champions. They never leave this file.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {HELD_TEAM} from '../../src/components/league/history_model.js';
// The register is not a daily snapshot, so it has its own pin. Move it when a corrected or merged register is approved.
export const REGISTER_PIN=Object.freeze({commit:'1c501896ca0f0d590e41b715bc7eb4e6c02432fa',path:'data/history/franchise_ownership_register.json',blob:'8ef056a007b7fc5e38b27d3554cbef8fc3359c98'});
const refuse=why=>{throw Error('Ownership register refused: '+why);};
export const plainTeamName=v=>String(v??'').replace(/[^\x20-\x7e\u00c0-\u024f]/g,'').replace(/\s+/g,' ').trim();
/** Two old team names wait for the commissioner's word before they are shown (ruling of 2026-12-19). Their seasons and numbers stay; only the name is held.
 *  Every builder gets its names from teamName below, so a held name never reaches a built file. Kept as hashes, so the names aren't in this source either. */
export const HELD_NAMES=Object.freeze(['6ef7464253e8f381d9fab21db56265f3c06b0091ce6e7a81e6a30047a054c6d3','598d7c444276ff433fe8dda13772f3f28abd25243ca5e54c130b57a045dd7127']);
export const isHeld=name=>HELD_NAMES.includes(createHash('sha256').update(name.toLowerCase()).digest('hex'));
/** A team name as it may be shown: the neutral words in place of a held one. */
export const shownTeamName=v=>{const name=plainTeamName(v);return isHeld(name)?HELD_TEAM:name;};
/** season: the current one. -> teamName(year,id), franchiseNamed(year,name): the one franchise with that team name that season, or null; todaysTeam(year,id): the franchise that season's owner holds now, or null; champion(year): {franchiseId, teamName}. */
export function ownershipFrom(raw,season){
 if(raw?.schema!==1||!Array.isArray(raw.rows)||!Array.isArray(raw.finals))refuse('format');
 const alias=raw.owner_aliases??{},owner=r=>Object.hasOwn(alias,r.owner)?alias[r.owner]:r.owner,rows=new Map(),now=new Map();
 for(const r of raw.rows){
  const k=r.season+'|'+r.franchise_id;
  if(!Number.isInteger(r.season)||!/^00(0[1-9]|1[0-2])$/.test(r.franchise_id??'')||!r.owner||!plainTeamName(r.team_name))refuse('invalid row');
  if(rows.has(k))refuse('two owners for '+k);
  rows.set(k,r);
  if(r.season===season){if(now.has(owner(r)))refuse('one owner with two teams in '+season);now.set(owner(r),r.franchise_id);}
 }
 if(now.size!==12)refuse('owners of '+season);
 const row=(year,id)=>rows.get(year+'|'+id)??refuse('no owner on record for '+year+' '+id);
 return Object.freeze({
  teamName:(year,id)=>shownTeamName(row(year,id).team_name),
  franchiseNamed(year,name){const same=raw.rows.filter(r=>r.season===year&&plainTeamName(r.team_name)===plainTeamName(name));return same.length===1?same[0].franchise_id:null;},
  todaysTeam:(year,id)=>now.get(owner(row(year,id)))??null,
  champion(year){
   const found=raw.finals.filter(f=>f.season===year);if(found.length!==1)refuse('champion of '+year);
   const f=found[0],r=row(year,f.champion_franchise_id);
   if(owner({owner:f.champion})!==owner(r)||plainTeamName(f.champion_team)!==plainTeamName(r.team_name))refuse('champion and owner disagree in '+year);
   return {franchiseId:f.champion_franchise_id,teamName:shownTeamName(f.champion_team)};
  }});
}
export function readOwnership(cwd,season,pin=REGISTER_PIN){
 const bytes=execFileSync('git',['show',pin.commit+':'+pin.path],{cwd,maxBuffer:2*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!==pin.blob)refuse('source digest mismatch');
 return ownershipFrom(JSON.parse(bytes.toString('utf8')),season);
}
