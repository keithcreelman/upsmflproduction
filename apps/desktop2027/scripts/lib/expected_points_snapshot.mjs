// Expected points for the private build only: the saved weekly figures and each position's validation status. They are kept outside this public repository
// (ffopportunity / nflverse, CC BY-SA 4.0). The check that sets a status runs where the figures are made; this only reads what it wrote.
// Nothing here can make a status better. A position is suspended when there is no status file, when its status is missing or isn't a known one, when the status is for another
// method, or when any figure file isn't exactly the one that was checked. A suspended build still builds, and says why, because the figures are kept for the commissioner.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {quoted} from './contract_history_snapshot.mjs';
export const EXPECTED_POINTS_PATH='js/data/expected_points_book.js';
/** The one approved method (December 30, 2026). Another one needs its own approval. */
export const METHOD='xfp-complete-1';
export const POSITIONS=Object.freeze(['QB','RB','WR','TE']);
const FIELDS=['comparable','expected','source_differs_from_box'],KNOWN=['validated','provisional','suspended'];
const refuse=why=>{throw Error('Expected points refused: '+why);},sha=b=>createHash('sha256').update(b).digest('hex');
const week=w=>Array.isArray(w)&&[1,3,4].includes(w.length)&&Number.isInteger(w[0])&&w[0]>=1&&w[0]<=18&&w.slice(1).every(Number.isFinite)&&(w.length<4||w[3]===1);
function seasonFile(name,bytes){
 let d;try{d=JSON.parse(bytes.toString('utf8'));}catch{refuse(name+' can’t be read');}
 const year=Number(name.match(/\d{4}/)[0]);
 if(d.season!==year||!Number.isInteger(d.through)||JSON.stringify(d.fields)!==JSON.stringify(FIELDS)||!Array.isArray(d.players)||!d.players.length)refuse(name+' isn’t in the known shape');
 const seen=new Set();for(const [id,pos,weeks] of d.players){if(!/^\d+$/.test(String(id))||seen.has(String(id))||!POSITIONS.includes(pos)||!Array.isArray(weeks)||!weeks.every(week)||new Set(weeks.map(w=>w[0])).size!==weeks.length||weeks.some(w=>w[0]>d.through))refuse(name+': player '+id);seen.add(String(id));}
 return d;
}
/** dir: the private folder with expected_<season>.json and validation.json. -> {method, through, checkedOn, season, status: {QB: ...}, why: {QB: reason}, seasons: {2026: {through, players}}} */
export function readExpectedPoints(dir){
 if(!dir)refuse('the private folder is required; use UPS_EXPECTED_POINTS');
 let names;try{names=fs.readdirSync(dir).filter(n=>/^expected_\d{4}\.json$/.test(n)).sort();}catch{refuse('the private folder isn’t there');}
 if(!names.length)refuse('no figures in the private folder');
 const bytes=new Map(names.map(n=>[n,fs.readFileSync(path.join(dir,n))])),files=new Map(names.map(n=>[n,seasonFile(n,bytes.get(n))])),newest=files.get(names.at(-1));
 let v=null;try{v=JSON.parse(fs.readFileSync(path.join(dir,'validation.json'),'utf8'));}catch{v=null;}
 const listed=Object.keys(v?.files??{}).sort(),changed=names.filter(n=>v?.files?.[n]!==sha(bytes.get(n)));
 const all=!v||typeof v!=='object'?'there is no status file':v.method!==METHOD||[...files.values()].some(d=>d.method!==METHOD)?'the method isn’t the approved one':listed.join()!==names.join()||changed.length?'the figures aren’t the ones that were checked'+(changed.length?': '+changed.join(', '):''):v.through!==newest.through||!Array.isArray(v.seasons)||!v.seasons.includes(newest.season)?'the check was for another week':null;
 const status={},why={},waiting=[];for(const pos of POSITIONS){const s=v?.positions?.[pos]?.status;if(all){status[pos]='suspended';why[pos]=all;}else if(!KNOWN.includes(s)){status[pos]='suspended';why[pos]='no known status';}else if(s!=='suspended'&&!(Array.isArray(v.positions[pos].missed)&&!v.positions[pos].missed.length)){status[pos]='suspended';why[pos]='its status and its test results disagree';}else{status[pos]=s;if(s==='suspended'){const held=v.positions[pos].waiting_for_keith===true&&Array.isArray(v.positions[pos].missed)&&!v.positions[pos].missed.length;if(held)waiting.push(pos);why[pos]=held?'it passed its last check and waits for approval':'it failed its last check';}}}
 return {method:newest.method,season:newest.season,through:newest.through,checkedOn:/^\d{4}-\d\d-\d\dT/.test(v?.run??'')?v.run.slice(0,10):null,status,why,waiting,seasons:Object.fromEntries([...files.values()].map(d=>[d.season,{through:d.through,players:d.players}]))};
}
export const expectedPointsModule=book=>'export const EXPECTED_POINTS_TEXT = '+quoted(JSON.stringify(book))+';\n';
/** One line for whoever makes the build: "QB provisional, RB validated, …". */
export const statusLine=book=>POSITIONS.map(p=>p+' '+book.status[p]+(book.why[p]?' ('+book.why[p]+')':'')).join(', ');
