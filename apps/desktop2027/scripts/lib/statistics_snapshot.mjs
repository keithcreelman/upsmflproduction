// Football stats, past seasons and league records for the private build only (src/data/statistics_book.js).
// The figures are captures/statistics.json, checked against its pinned digest: scripts/capture_statistics.py made it from files already on this computer.
// Each season's team names and owners come from the league's one ownership register. They are read here, at build or test time, and appear only in the
// result: never in this source or the saved file. A season or franchise the register doesn't have stops the build.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {STATISTICS_PIN} from './statistics_pin.mjs';
import {REGISTER_PIN,ownershipFrom} from './ownership_register.mjs';
export const STATISTICS_PATH='js/data/statistics_book.js';
const refuse=why=>{throw Error('Statistics refused: '+why);},hash=(kind,b)=>createHash(kind).update(b).digest('hex');
const FR=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
/** The saved figures plus `teams`: {season: {franchise: [that season's team name, that season's owner]}}. */
export function withTeams(book,register){
 if(book?.schema!==1||!book.seasons?.[book.season])refuse('format');
 const own=ownershipFrom(register,book.season),rows=new Map(register.rows.map(r=>[r.season+'|'+r.franchise_id,r])),teams={};
 for(let year=book.first;year<=book.season;year++){
  if(!book.seasons[year]?.players?.length)refuse('season '+year);
  teams[year]=Object.fromEntries(FR.map(id=>[id,[own.teamName(year,id),rows.get(year+'|'+id).owner]]));
 }
 return {...book,teams};
}
export function readStatistics(cwd,pin=STATISTICS_PIN){
 const bytes=readFileSync(new URL('../../captures/statistics.json',import.meta.url));
 if(hash('sha256',bytes)!==pin.sha256)refuse('saved figures differ from the pinned ones');
 const register=execFileSync('git',['cat-file','blob',REGISTER_PIN.blob],{cwd,maxBuffer:2*1024*1024,stdio:['ignore','pipe','pipe']});
 if(hash('sha1',Buffer.concat([Buffer.from('blob '+register.length+'\0'),register]))!==REGISTER_PIN.blob)refuse('source digest');
 return withTeams(JSON.parse(bytes.toString('utf8')),JSON.parse(register.toString('utf8')));
}
/** Text, not an object: the browser reads three megabytes only when Statistics is opened, not on every page. */
export const statisticsModule=book=>"export const STATISTICS_TEXT = '"+JSON.stringify(book).replace(/[\\'\u2028\u2029]/g,c=>c==='\\'||c==="'"?'\\'+c:'\\u'+c.charCodeAt(0).toString(16))+"';\n";
