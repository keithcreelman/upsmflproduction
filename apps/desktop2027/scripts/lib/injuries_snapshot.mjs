// MFL injury listings for players on UPS rosters and UPS free agents. MFL keeps a lapsed Questionable/Doubtful/Out listing after its game, so a listing is
// never presented as a current game status or as lineup eligibility.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {PINS} from './source_pins.mjs';
const refuse=why=>{throw Error('Injury snapshot refused: '+why);};
export const INJURY_STATUSES=Object.freeze(['Questionable','Doubtful','Out','IR','IR-R','IR-PUP','IR-NFI','Suspended','Holdout','COVID-19','RETIRED']);
const text=v=>typeof v==='string'&&v.trim()===v&&v.length<=60&&/^[A-Za-z0-9 ,.'()&+-]*$/.test(v);
export function reconcileInjuries(raw,snapshot,pins=PINS){
 const list=raw.injuries?.injury;
 if(!Array.isArray(list)||list.length<100)refuse('source coverage');
 const roster=new Set([...snapshot.rosters.rows,...(snapshot.market?.rows??[])].map(p=>p.playerId)),seen=new Set(),rows=[];
 for(const p of list){
  if(typeof p.id!=='string'||!/^\d{1,10}$/.test(p.id)||seen.has(p.id))refuse('invalid or duplicate player');
  seen.add(p.id);
  if(!roster.has(p.id))continue;
  if(!INJURY_STATUSES.includes(p.status))refuse('unknown status');
  if(!text(p.details??'')||!text(p.exp_return??''))refuse('invalid text');
  rows.push({playerId:p.id,status:p.status,detail:p.details||null,expectedReturn:p.exp_return||null});
 }
 return {snapshotDate:pins.snapshotDate,sourceCommit:pins.commit,rows:rows.sort((a,b)=>Number(a.playerId)-Number(b.playerId))};
}
export function readTrackedInjuries(cwd,snapshot,pins=PINS){
 const bytes=execFileSync('git',['show',pins.commit+':'+pins.folder+'/injuries.json'],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha256').update(bytes).digest('hex')!==pins.digests.injuries)refuse('source digest mismatch');
 return reconcileInjuries(JSON.parse(bytes.toString('utf8')),snapshot,pins);
}
