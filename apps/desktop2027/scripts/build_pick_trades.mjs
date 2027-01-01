#!/usr/bin/env node
// Writes scripts/lib/pick_trades.json: every recorded trade that moved a rookie pick, oldest first, and the day of each Rookie Draft.
// Franchise and player IDs and player names only: no owner names, no trade comments.
// The same two saved sources as first_round_trades.json: the archived league database (trades through November 2025) and the pinned 2026 log.
// Reads git objects on this computer; no network. The test rebuilds the file from the same sources and compares.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {ARCHIVE} from './build_first_round_trades.mjs';
import {TRANSACTION_SOURCES} from './lib/transactions_snapshot.mjs';
export const OUTPUT=join(dirname(fileURLToPath(import.meta.url)),'lib/pick_trades.json');
const show=(cwd,commit,path)=>execFileSync('git',['show',commit+':'+path],{cwd,maxBuffer:64*1024*1024,stdio:['ignore','pipe','pipe']});
const refuse=why=>{throw Error('Pick trades refused: '+why);};
const eastern=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}),day=at=>eastern.format(new Date(at*1000));
const TEAM=/^00(0[1-9]|1[0-2])$/;
/** One traded thing in our own shorthand. f2027-1-0008: a future pick by its original franchise. d2026-1-03: pick 1.03 of that year's draft. p123: a player. m5000: traded salary.
 *  MFL's own tokens count rounds and slots from zero: DP_00_02 is pick 1.03. */
export function itemOf(token,year){
 let m=/^FP_(\d{4})_(20\d\d)_([1-6])$/.exec(token);
 if(m){if(!TEAM.test(m[1]))refuse('a franchise in '+token);return 'f'+m[2]+'-'+m[3]+'-'+m[1];}
 m=/^DP_(\d{1,2})_(\d{1,2})$/.exec(token);
 if(m){const round=Number(m[1])+1,slot=Number(m[2])+1;if(round>6||slot>12)refuse('a pick in '+token);return 'd'+year+'-'+round+'-'+String(slot).padStart(2,'0');}
 m=/^BB_(\d+)(?:\.0+)?$/.exec(token);if(m)return 'm'+m[1];
 return /^\d{1,7}$/.test(token)?'p'+token:refuse('an item MFL lists as '+token);
}
/** [at, from, to, [what from gave], [what to gave]], or null when no pick moved. */
export function tradeRow(t){
 const at=Number(t.timestamp);if(!Number.isInteger(at)||!TEAM.test(t.franchise)||!TEAM.test(t.franchise2)||t.franchise===t.franchise2)refuse('a trade row');
 const list=x=>String(x??'').split(',').filter(Boolean).map(i=>itemOf(i,day(at).slice(0,4))),a=list(t.franchise1_gave_up),b=list(t.franchise2_gave_up);
 return [...a,...b].some(x=>/^[fd]/.test(x))?[at,t.franchise,t.franchise2,a,b]:null;
}
export async function readPickTrades(cwd){
 const {DatabaseSync}=await import('node:sqlite'),gz=show(cwd,ARCHIVE.commit,ARCHIVE.path);
 if(createHash('sha1').update('blob '+gz.length+'\0').update(gz).digest('hex')!==ARCHIVE.blob)refuse('archive digest');
 const dir=mkdtempSync(join(tmpdir(),'ups-pick-trades-'));
 try{
  const file=join(dir,'a.db');writeFileSync(file,gunzipSync(gz));
  const db=new DatabaseSync(file,{readOnly:true}),old=db.prepare("select raw_json from transactions_base where type='TRADE'").all().map(r=>JSON.parse(r.raw_json));
  const firsts=['draftresults_legacy','draftresults_mfl'].flatMap(t=>db.prepare('select season,min(unix_timestamp) a,max(unix_timestamp) z from '+t+' group by season').all());
  const pin=TRANSACTION_SOURCES.transactions,bytes=show(cwd,pin.commit,pin.path);
  if(createHash('sha256').update(bytes).digest('hex')!==pin.sha256)refuse('2026 log digest');
  const now=JSON.parse(bytes).transactions.transaction.filter(t=>t.type==='TRADE'),lastOld=Math.max(...old.map(t=>Number(t.timestamp)));
  if(!old.length||!now.length||now.some(t=>Number(t.timestamp)<=lastOld))refuse('the two sources overlap');
  const trades=[...old,...now].map(tradeRow).filter(Boolean).sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1])),need=new Set(trades.flatMap(t=>[...t[3],...t[4]]).filter(x=>x[0]==='p').map(x=>x.slice(1)));
  const players={},name=db.prepare('select name,position from players where player_id=? order by season desc limit 1');
  for(const id of [...need].sort((a,b)=>a-b)){const r=name.get(id)??name.get(id.padStart(4,'0'));if(r?.name)players[id]=[r.name.split(', ').reverse().join(' '),r.position??null];}
  db.close();
  const days={};for(const r of firsts){const [a,z]=[r.a,r.z].map(x=>day(Number(x)));if(a!==z)refuse('a draft over two days in '+r.season);days[r.season]=a;}
  return {through:Math.max(lastOld,...now.map(t=>Number(t.timestamp))),days,players,trades};
 }finally{rmSync(dir,{recursive:true,force:true});}
}
export const pickTradesText=got=>'{"through":'+got.through+',"days":'+JSON.stringify(got.days)+',"players":'+JSON.stringify(got.players)+',"trades":[\n'+got.trades.map(r=>JSON.stringify(r)).join(',\n')+'\n]}\n';
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const got=await readPickTrades(process.cwd());writeFileSync(OUTPUT,pickTradesText(got));
 const need=new Set(got.trades.flatMap(t=>[...t[3],...t[4]]).filter(x=>x[0]==='p').map(x=>x.slice(1)));
 console.log(got.trades.length+' trades with a pick; '+Object.keys(got.players).length+' of '+need.size+' players named; not named: '+[...need].filter(i=>!got.players[i]).join(', '));
}
