// A4-T1-07: frozen free-agent export with limited historical name directory.
// No owner data, contract text, bid data, prices, or eligibility assertions.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {SOURCE} from './standings_snapshot.mjs';
export const MARKET_SOURCES=Object.freeze({
 free:{commit:SOURCE.commit,path:SOURCE.folder+'/freeAgents.json',sha256:'9a471b0a0531e375341122d45a7dee8e0355f2431b6a8bbf4695227a1841af7a'},
 prospects:{commit:SOURCE.commit,path:'site/rookies/rookie_prospects_2026.json',blob:'8bbd62681a085cbb7c9994df1163a95046c33eec'},
 history:{commit:SOURCE.commit,path:'site/rookies/rookie_draft_history.json',blob:'4197288ff70df8a4fe540319ef595da323f617ab'}
});
const refuse=why=>{throw Error('Market snapshot refused: '+why);};
const validId=id=>typeof id==='string'&&/^\d{1,10}$/.test(id);
const validName=name=>typeof name==='string'&&name.trim()===name&&name.length>0&&name.length<=120&&!/[\x00-\x1f\x7f]/.test(name);
const validPos=pos=>typeof pos==='string'&&/^[A-Z]{1,5}$/.test(pos);
export function reconcileMarket(raw,snapshot){
 const free=raw.free?.freeAgents?.leagueUnit,prospects=raw.prospects?.prospects,history=raw.history?.picks;
 const roster=snapshot.rosters?.rows,lines=snapshot.playerScores?.lineups;
 if(free?.unit!=='LEAGUE'||!Array.isArray(free.player)||free.player.length!==1839||!Array.isArray(roster)||roster.length!==482||
 !Array.isArray(prospects)||!Array.isArray(history)||!Array.isArray(lines)||lines.length!==168)refuse('source coverage');
 const rosterIds=new Set(roster.map(p=>p.playerId));
 if(rosterIds.size!==482)refuse('duplicate roster player');
 const seen=new Set(),freeIds=new Set(free.player.map(p=>p.id)),names=new Map();
 // Only roster-independent historical player name/position, no owner or draft pick metadata.
 function add(p,name,pos,source){
   if(!freeIds.has(p.player_id)||!validName(name)||!validPos(pos))return;
   const record={name,position:pos,source};
   const items=names.get(p.player_id)||[];
   items.push(record);names.set(p.player_id,items);
 }
 for(const p of prospects)add(p,p.name,p.position,'2026 rookie prospects');
 for(const p of history)add(p,p.player_name,p.position,'Historical rookie draft');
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
   const label=distinct.size===1?labels[0]:null;
   return {playerId:p.id,name:label?.name??null,position:label?.position??null,nameSource:label?.source??null,locked:p.status==='locked',...stats(p.id)};
 });
 if(rows.filter(p=>p.locked).length!==10)refuse('locked count');
 return {snapshotDate:SOURCE.snapshotDate,sourceCommit:SOURCE.commit,throughWeek:snapshot.throughWeek,rows,identified:rows.filter(p=>p.name!==null).length};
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
