#!/usr/bin/env node
// Writes scripts/lib/first_round_trades.json: every recorded trade that moved a first-round rookie pick, oldest first. Franchise IDs only.
// Two saved sources, both in this repository's history: the archived league database (trades through November 2025) and the pinned 2026 log.
// Reads git objects on this computer; no network. The test rebuilds the list from the same sources and compares.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {TRANSACTION_SOURCES} from './lib/transactions_snapshot.mjs';
export const ARCHIVE=Object.freeze({commit:'16fdf0ae56c000bfa93d836a3ac44fc6b808cecf',path:'data/db-archives/mfl_database_2026-06-05.db.gz',blob:'e397a5a8e16a7d5948dd257625263908979d311e'});
export const OUTPUT=join(dirname(fileURLToPath(import.meta.url)),'lib/first_round_trades.json');
const show=(cwd,commit,path)=>execFileSync('git',['show',commit+':'+path],{cwd,maxBuffer:64*1024*1024,stdio:['ignore','pipe','pipe']});
const refuse=why=>{throw Error('First-round trades refused: '+why);};
const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric'});
/** One trade's first-round picks: [[at, ref, from, to]]. f2027-0008 = a future first, by its original franchise. d2026-3 = pick 1.03 of that year's draft. */
export function firstsIn(t){
 const at=Number(t.timestamp),year=eastern.format(new Date(at*1000)),out=[];
 for(const [from,to,list] of [[t.franchise,t.franchise2,t.franchise1_gave_up],[t.franchise2,t.franchise,t.franchise2_gave_up]])for(const x of String(list??'').split(',')){
  const f=/^FP_(00\d\d)_(20\d\d)_1$/.exec(x),d=/^DP_0?0_(\d{1,2})$/.exec(x);
  if(f)out.push([at,'f'+f[2]+'-'+f[1],from,to]);
  else if(d&&Number(d[1])<12)out.push([at,'d'+year+'-'+(Number(d[1])+1),from,to]);
 }
 return out;
}
export async function readTrades(cwd){
 const {DatabaseSync}=await import('node:sqlite'),gz=show(cwd,ARCHIVE.commit,ARCHIVE.path);
 if(createHash('sha1').update('blob '+gz.length+'\0').update(gz).digest('hex')!==ARCHIVE.blob)refuse('archive digest');
 const dir=mkdtempSync(join(tmpdir(),'ups-trades-'));
 try{
  const file=join(dir,'a.db');writeFileSync(file,gunzipSync(gz));
  const db=new DatabaseSync(file,{readOnly:true}),old=db.prepare("select raw_json from transactions_base where type='TRADE'").all().map(r=>JSON.parse(r.raw_json));db.close();
  const pin=TRANSACTION_SOURCES.transactions,bytes=show(cwd,pin.commit,pin.path);
  if(createHash('sha256').update(bytes).digest('hex')!==pin.sha256)refuse('2026 log digest');
  const now=JSON.parse(bytes).transactions.transaction.filter(t=>t.type==='TRADE'),lastOld=Math.max(...old.map(t=>Number(t.timestamp)));
  if(!old.length||!now.length||now.some(t=>Number(t.timestamp)<=lastOld))refuse('the two sources overlap');
  const rows=[...old,...now].flatMap(firstsIn);
  if(rows.some(r=>!Number.isInteger(r[0])||![r[2],r[3]].every(x=>/^00(0[1-9]|1[0-2])$/.test(x))))refuse('a trade row');
  rows.sort((a,b)=>a[0]-b[0]);
  return {through:Math.max(lastOld,...now.map(t=>Number(t.timestamp))),trades:rows};
 }finally{rmSync(dir,{recursive:true,force:true});}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const got=await readTrades(process.cwd());
 writeFileSync(OUTPUT,'{"through":'+got.through+',"trades":[\n'+got.trades.map(r=>JSON.stringify(r)).join(',\n')+'\n]}\n');
 console.log(got.trades.length+' first-round pick moves');
}
