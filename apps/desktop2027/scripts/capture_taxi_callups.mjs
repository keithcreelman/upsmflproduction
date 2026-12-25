#!/usr/bin/env node
// Saves one finished season's temporary call-ups to a private file, so the next season's pages can count them (docs/league_context_v1.md, B2). Run by hand.
//   node scripts/capture_taxi_callups.mjs 2026 <private folder> --fetch   asks MFL's public pages for what the folder lacks, one at a time, 1.5 s apart, then writes
//   node scripts/capture_taxi_callups.mjs 2026 <private folder>           from answers already there; no request is made
// It refuses until Week 17 is final: every game over, and the Thursday after it past noon Eastern. For 2026 that is January 7, 2027.
// Which NFL team a player was on in a given week comes from captures/statistics.json, which has to hold that season. Without it nothing is saved.
// Public pages only: no sign-in, no key, no write to the league, no upload. The folder has to be outside any repository.
// Afterward: UPS_CALLUP_HISTORY=<folder>/callups_2026.json for the private build (scripts/build_hosted_snapshot.mjs).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {wanted,finalFrom,historyFrom,checkHistory,weeklyTeams,tooEarly,notYet,WEEKS} from './lib/taxi_callups.mjs';
const LEAGUE='74598',STATISTICS=new URL('../captures/statistics.json',import.meta.url);
export const address=({type,season,week})=>'https://www48.myfantasyleague.com/'+season+'/export?TYPE='+type+(week?'&W='+week:'')+(type==='nflSchedule'?'':'&L='+LEAGUE)+'&JSON=1';
/** The folder, or a refusal when it is inside a repository. */
export function privateFolder(dir){
 if(!dir)throw Error('Give a private folder for the answers.');
 const full=path.resolve(dir);for(let d=full;;d=path.dirname(d)){if(fs.existsSync(path.join(d,'.git')))throw Error('The folder has to be outside the repository.');if(d===path.dirname(d))return full;}
}
/** Asks for each missing answer in turn. Week 17's schedule comes first; while it isn't final nothing more is asked and nothing is kept. */
export async function collect(dir,season,{ask=fetch,wait=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now}={}){
 if(tooEarly(season,now()))notYet();
 let asked=0;
 for(const w of wanted(season)){
  const file=path.join(dir,w.file);if(fs.existsSync(file))continue;
  if(asked++)await wait(1500);
  const r=await ask(address(w),{method:'GET',headers:{Accept:'application/json'}}),name=w.type+(w.week?' Week '+w.week:'');if(!r.ok)throw Error(name+' answered '+r.status);
  const body=await r.text();let json;try{json=JSON.parse(body);}catch{throw Error(name+' couldn’t be read');}
  if(w.type==='nflSchedule'&&w.week===WEEKS&&!(now()>=finalFrom(json,season)))notYet();
  fs.writeFileSync(file,body,{mode:0o600});fs.writeFileSync(file+'.at',new Date(now()).toISOString()+'\n',{mode:0o600});
 }
 return asked;
}
/** Makes the record from the folder's answers, checks it, and writes it. -> its path. */
export function capture(dir,season,{now=Date.now(),book=JSON.parse(fs.readFileSync(STATISTICS,'utf8'))}={}){
 const answers=new Map(wanted(season).filter(w=>fs.existsSync(path.join(dir,w.file))).map(w=>[w.file,{body:JSON.parse(fs.readFileSync(path.join(dir,w.file),'utf8')),readAt:fs.readFileSync(path.join(dir,w.file+'.at'),'utf8').trim()}]));
 const record=historyFrom(answers,{season,now,weekly:weeklyTeams(book,season)});checkHistory(record,{now});
 const out=path.join(dir,'callups_'+season+'.json');fs.writeFileSync(out,JSON.stringify(record,null,1)+'\n',{mode:0o600});return out;
}
async function main([year,folder,flag]){
 const season=Number(year);if(!Number.isInteger(season)||season<2026||(flag&&flag!=='--fetch'))throw Error('Give the season, a private folder, and --fetch to ask for what the folder lacks.');
 const dir=privateFolder(folder);fs.mkdirSync(dir,{recursive:true,mode:0o700});if(flag)console.log('Asked MFL '+await collect(dir,season)+' times.');
 const out=capture(dir,season),r=JSON.parse(fs.readFileSync(out,'utf8')),rows=Object.entries(r.players),used=n=>rows.filter(([,w])=>w?.length===n).length;
 console.log('Saved '+out+'\n'+rows.length+' picks: '+used(0)+' used none, '+used(1)+' one, '+used(2)+' two, '+used(3)+' three, '+rows.filter(([,w])=>w?.length>3).length+' four or more.');
 for(const [id,why] of Object.entries(r.held))if(r.players[id]===null)console.log('Held for review, player '+id+': '+why.join('; '));
 for(const [id,weeks] of Object.entries(r.byes))if(r.players[id]?.length<=3)console.log('Look over: player '+id+' was active in Week '+weeks.join(', ')+', the week off of the NFL team he was on then, so it wasn’t counted.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main(process.argv.slice(2)).catch(e=>{console.error('Nothing saved: '+e.message.split('\n')[0]);process.exitCode=1;});
