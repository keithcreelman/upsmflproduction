// A4-T1-07: frozen free-agent export, named from the committed MFL player directory, then rookie records.
// No owner data, contract text, bid data, prices, or eligibility assertions.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SOURCE} from './standings_snapshot.mjs';
import {PINS} from './source_pins.mjs';
export const MARKET_SOURCES=Object.freeze({
 free:{commit:SOURCE.commit,path:SOURCE.folder+'/freeAgents.json',sha256:PINS.digests.freeAgents},
 directory:{commit:SOURCE.commit,path:PINS.directory.path,sha256:PINS.directory.sha256},
 prospects:{commit:SOURCE.commit,path:PINS.prospects.path,blob:PINS.prospects.blob},
 history:{commit:SOURCE.commit,path:PINS.history.path,blob:PINS.history.blob}
});
const refuse=why=>{throw Error('Market snapshot refused: '+why);};
const validId=id=>typeof id==='string'&&/^\d{1,10}$/.test(id);
const validName=name=>typeof name==='string'&&name.trim()===name&&name.length>0&&name.length<=120&&!/[\x00-\x1f\x7f]/.test(name);
const validPos=pos=>typeof pos==='string'&&/^[A-Z]{1,5}$/.test(pos);
// MFL writes "Last, First"; every other view shows "First Last".
const displayName=n=>{const i=n.indexOf(', ');return i<1?n:n.slice(i+2)+' '+n.slice(0,i);};
export function reconcileMarket(raw,snapshot,pins=PINS){
 const free=raw.free?.freeAgents?.leagueUnit,prospects=raw.prospects?.prospects,history=raw.history?.picks,directory=raw.directory?.players?.player;
 const roster=snapshot.rosters?.rows,lines=snapshot.playerScores?.lineups;
 if(free?.unit!=='LEAGUE'||!Array.isArray(free.player)||free.player.length!==pins.totals.free||!Array.isArray(roster)||roster.length!==pins.totals.rostered||
 !Array.isArray(prospects)||!Array.isArray(history)||!Array.isArray(directory)||!Array.isArray(lines)||lines.length!==168)refuse('source coverage');
 const rosterIds=new Set(roster.map(p=>p.playerId));
 if(rosterIds.size!==pins.totals.rostered)refuse('duplicate roster player');
 const seen=new Set(),freeIds=new Set(free.player.map(p=>p.id)),names=new Map();
 // Only roster-independent historical player name/position, no owner or draft pick metadata.
 function add(p,name,pos,source){
   if(!freeIds.has(p.player_id)||!validName(name)||!validPos(pos))return;
   const record={name:displayName(name),position:pos,source};
   const items=names.get(p.player_id)||[];
   items.push(record);names.set(p.player_id,items);
 }
 for(const p of prospects)add(p,p.name,p.position,'2026 rookie prospects');
 for(const p of history)add(p,p.player_name,p.position,'Historical rookie draft');
 // MFL's own player directory is authoritative for its IDs. It must agree with every rostered position it covers.
 const official=new Map();
 for(const p of directory){
   if(!validId(p.id)||official.has(p.id))refuse('invalid or duplicate directory player');
   official.set(p.id,p);
 }
 if(roster.some(p=>p.position&&official.has(p.playerId)&&official.get(p.playerId).position!==p.position))refuse('directory disagrees with roster positions');
 const byPlayer=new Map();
 for(const line of lines)for(const p of line.players){
   if(!freeIds.has(p.playerId))continue;
   if(!Number.isInteger(line.week)||line.week<1||line.week>snapshot.throughWeek||!(p.points===null||Number.isFinite(p.points)))refuse('invalid recorded week');
   const scores=byPlayer.get(p.playerId)||new Map();
   if(scores.has(line.week)&&scores.get(line.week)!==p.points)refuse('conflicting recorded player score');
   scores.set(line.week,p.points);byPlayer.set(p.playerId,scores);
 }
 const stats=id=>{
   const weeks=byPlayer.get(id)||new Map(),scored=[...weeks.entries()].filter(([,v])=>v!==null);
   const recent=scored.filter(([week])=>week>snapshot.throughWeek-4);
   const average=a=>a.length?a.reduce((sum,[,v])=>sum+Math.round(v*10),0)/10/a.length:null;
   return {scoredWeeks:scored.length,ppg:average(scored),recentWeeks:recent.length,recentPPG:average(recent)};
 };
 const rows=free.player.map(p=>{
   if(!validId(p.id)||seen.has(p.id)||rosterIds.has(p.id))refuse('invalid, duplicate or rostered free agent');
   if(p.status!==undefined&&p.status!=='locked')refuse('unknown free-agent status');
   seen.add(p.id);
   const labels=names.get(p.id)||[],distinct=new Set(labels.map(v=>v.name.toLowerCase()));
   // Prefer a more recent rookie-prospect label only when names agree. Conflicts remain unidentified.
   const known=official.get(p.id);
   const label=known&&validName(known.name)&&validPos(known.position)?{name:displayName(known.name),position:known.position,source:'MFL player directory'}:distinct.size===1?labels[0]:null;
   return {playerId:p.id,name:label?.name??null,position:label?.position??null,nameSource:label?.source??null,locked:p.status==='locked',...stats(p.id)};
 });
 if(rows.filter(p=>p.locked).length!==pins.totals.locked)refuse('locked count');
 return {snapshotDate:SOURCE.snapshotDate,sourceCommit:SOURCE.commit,throughWeek:snapshot.throughWeek,directoryAsOf:pins.directory.asOf,rows,identified:rows.filter(p=>p.name!==null).length};
}
export function checkedMarket(read,snapshot){
 const raw=Object.fromEntries(Object.entries(MARKET_SOURCES).map(([key,p])=>{
   const bytes=read(p);
   const digest=p.sha256?createHash('sha256').update(bytes).digest('hex'):createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
   if(digest!==(p.sha256??p.blob))refuse('source digest mismatch: '+key);
   return [key,JSON.parse(bytes.toString('utf8'))];
 }));
 return reconcileMarket(raw,snapshot);
}
export function readTrackedMarket(cwd,snapshot){
 return checkedMarket(p=>execFileSync('git',['show',p.commit+':'+p.path],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']}),snapshot);
}
