// The 2026 auctions and rookie draft for the replay in the live rooms, from MFL's own saved log (src/data/live_rooms_replay.js, private build only).
// Every record is read strictly; one that doesn't fit stops the build. Comment text is not kept: owners type messages there. The only fact
// taken from it is which team's bid pushed a price up, kept as that team's number. The rooms show that number to nobody but the team itself.
// Only public MFL facts are here. MFL never publishes a team's private maximum, so none is here and none is worked out.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {PINS} from './source_pins.mjs';
import {MARKET_SOURCES} from './market_snapshot.mjs';
import {TRANSACTION_SOURCES} from './transactions_snapshot.mjs';
import {REPLAY_COMMIT,REPLAY_FILES,REPLAY_DAYS,REPLAY_SAVED,REPLAY_CONTRACTS,REPLAY_REPAIR} from './live_rooms_pins.mjs';
import {CONTRACT_LOG} from '../../src/data/contract_log_2026.js';
import {tradeAsset} from '../../src/data/transaction_rows.js';
import {etDay} from '../../src/live/when.js';
export const ROOMS_PATH='js/data/live_rooms_replay.js';
const refuse=why=>{throw Error('Live rooms replay refused: '+why);};
const list=v=>v===undefined||v===''?[]:Array.isArray(v)?v:[v];
// Team names in the log can carry symbols MFL saved differently from day to day, so names are matched on their plain letters.
const letters=n=>String(n).replace(/[^\x21-\x7e]/g,'').toLowerCase();
const DAY=86400,TEAM=/^00(?:0[1-9]|1[0-2])$/,ID=/^\d{1,10}$/;
const team=f=>TEAM.test(f)?f:refuse('franchise'),player=p=>ID.test(p)?p:refuse('player'),time=t=>/^\d{10}$/.test(t)?Number(t):refuse('time');
const dollars=v=>/^\d+(\.0+)?$/.test(v)&&Number(v)>0?Number(v):refuse('amount');
const plainName=n=>{const i=n.indexOf(', ');return i<1?n:n.slice(i+2)+' '+n.slice(0,i);};
const safe=n=>typeof n==='string'&&n.trim()===n&&n.length>0&&n.length<=80&&!/[@<>\\/\x00-\x1f\x7f]/.test(n);
/** The two league auctions, by the days the commissioner set. MFL's log also holds two rounds of practice bids (May and July); they are outside these days. */
export const EVENTS=Object.freeze({
 era:Object.freeze({from:'2026-05-25',to:'2026-05-29',opens:'2026-05-25T10:00:00Z',windows:6}),
 faa:Object.freeze({from:'2026-07-25',to:'2026-08-05',opens:'2026-07-25T16:00:00Z',lastNominationDay:'2026-08-03'})});
const KIND=Object.freeze({AUCTION_INIT:'N',AUCTION_BID:'B',AUCTION_WON:'W'});
export function rostersOf(raw){
 const out=new Map();
 for(const f of list(raw?.rosters?.franchise)){team(f.id);
  for(const p of list(f.player)){if(out.has(player(p.id)))refuse('a player on two rosters');out.set(p.id,{franchiseId:f.id,status:p.status,salary:p.salary===''||p.salary===undefined?null:Number(p.salary),years:/^\d+$/.test(p.contractYear??'')?Number(p.contractYear):null,type:p.contractStatus??''});}}
 if(out.size<200)refuse('roster coverage');return out;
}
const counts=p=>p.status==='TAXI_SQUAD'?0:(p.salary??0)*(p.status==='INJURED_RESERVE'?.5:1);
/** What MFL adds to a team's salaries: its own total less the salaries. */
export function adjustmentsOf(standings,rosters){
 const sums=new Map();for(const p of rosters.values())sums.set(p.franchiseId,(sums.get(p.franchiseId)??0)+counts(p));
 return Object.fromEntries(list(standings?.leagueStandings?.franchise).map(f=>[team(f.id),Number(String(f.salary).replace(/[$,]/g,''))-(sums.get(f.id)??0)]).sort());
}
const seconds=iso=>{const t=Date.parse(iso)/1000;return Number.isFinite(t)?t:refuse('a contract time');};
/** Every contract the league recorded, from its two lists: {player: [[at, team, this season's salary]]}, oldest first. They repeat each other; where both have one, the times are the same. */
export function contractTimes(activity,log=CONTRACT_LOG.rows){
 const out=new Map(),put=(at,team,id,pay)=>{if(!out.has(id))out.set(id,[]);out.get(id).push([at,team,pay]);};
 for(const a of list(activity?.activities))if(a.activity_scope==='contract_mutation'&&!a.test_flag)put(seconds(a.submitted_at_utc),team(a.franchise_id),player(a.player_id),Number(a.salary));
 for(const [at,f,id,,undone,,after] of log)if(!undone&&after)put(at,team(f),player(id),after[1][0]);
 for(const l of out.values())l.sort((a,b)=>a[0]-b[0]);return out;
}
/**
 * One change between two morning reads: at its own time when the league recorded a contract with exactly that salary for that team in between, otherwise only known to
 * lie between the two. → {at} or {from, to}. The higher figure is used all through an uncertain stretch, so nothing built on it alone can promise too much.
 */
export function whenChanged({from,to,team:f,id,pay},times){
 const hit=(times.get(id)??[]).filter(([at,t,p])=>at>from&&at<=to&&t===f&&p===pay).at(-1);return hit?{at:Math.floor(hit[0])}:{from,to};
}
export function roomsFrom(raw,season=PINS.season){
 const log=list(raw.transactions?.transactions?.transaction);if(!log.length)refuse('no log');
 const names=new Map(list(raw.league?.league?.franchises?.franchise).map(f=>[letters(f.name),team(f.id)]));if(names.size!==12)refuse('franchise names');
 // MFL lists the newest first; the order inside one second is kept by reading it backward.
 const rows=log.slice().reverse().map((t,i)=>({t,i,at:time(t.timestamp)})).sort((a,b)=>a.at-b.at||a.i-b.i),used=new Set();
 const auction=e=>rows.filter(({t,at})=>KIND[t.type]&&etDay(at*1000)>=e.from&&etDay(at*1000)<=e.to).map(({t,at})=>{
  const [p,amount,comment='']=t.transaction.split('|');used.add(player(p));
  const pushed=/(?:^|\n)([^\n]+) forced bid increase\.?$/.exec(comment.trim());
  return [at,KIND[t.type],team(t.franchise),p,dollars(amount),pushed?names.get(letters(pushed[1]))??refuse('an unknown team pushed a price up'):null];
 });
 const events=Object.fromEntries(Object.entries(EVENTS).map(([k,e])=>[k,{opensAt:Date.parse(e.opens)/1000,lastNominationDay:e.lastNominationDay??null,windows:e.windows??null,rows:auction(e)}]));
 // ---------- free agent auction: rosters and money on the morning it opened, and what changed while it ran ----------
 const reads=raw.days.map(d=>({day:d.day,rosters:rostersOf(d.rosters),standings:d.standings})),first=reads[0],wins=new Map(events.faa.rows.filter(r=>r[1]==='W').map(r=>[r[3],r]));
 const opening=[...first.rosters].map(([id,p])=>{used.add(id);return [p.franchiseId,id,p.status,p.salary,p.years];});
 const moves=rows.filter(({t,at})=>['FREE_AGENT','LOAD_ROSTERS'].includes(t.type)&&at>events.faa.opensAt&&at<=events.faa.rows.at(-1)[0]).map(({t,at})=>{
  const [added,dropped]=t.transaction.split('|').map(s=>s.split(',').filter(Boolean).map(player));[...added,...dropped].forEach(p=>used.add(p));return [at,team(t.franchise),added,dropped];});
 const statuses=rows.filter(({t,at})=>['TAXI','IR'].includes(t.type)&&at>events.faa.opensAt&&at<=events.faa.rows.at(-1)[0]).flatMap(({t,at})=>{
  const go=(text,to)=>String(text??'').split(',').filter(Boolean).map(p=>[at,player(p),to]);return t.type==='TAXI'?[...go(t.demoted,'TAXI_SQUAD'),...go(t.promoted,'ROSTER')]:[...go(t.deactivated,'INJURED_RESERVE'),...go(t.activated,'ROSTER')];});
 // Salaries were read once a morning. Each change goes at the time its contract was recorded; one with no recorded time is a stretch: [from, to, player or team, lowest, highest].
 const salaries=[],adjustments=[],unsure={salaries:[],adjustments:[]},times=contractTimes(raw.contracts);let before=new Map([...first.rosters].map(([id,p])=>[id,p.salary])),added=adjustmentsOf(first.standings,first.rosters);const openingAdjustments=added;
 for(const r of reads.slice(1)){
  const from=seconds(REPLAY_SAVED[reads[reads.indexOf(r)-1].day]),to=seconds(REPLAY_SAVED[r.day]),now=adjustmentsOf(r.standings,r.rosters);
  const put=(into,open,when,key,was,is)=>{if(when.at)into.push([when.at,key,is]);else{into.push([is>was?when.from:when.to,key,is]);open.push([when.from,when.to,key,Math.min(was,is),Math.max(was,is)]);}};
  for(const [id,p] of r.rosters){
   const was=before.get(id)??wins.get(id)?.[4];before.set(id,p.salary);if(was===undefined||was===null||p.salary===was)continue;
   const repaired=r.day===REPLAY_REPAIR.seen&&REPLAY_REPAIR.players.includes(id);put(salaries,unsure.salaries,whenChanged({from:Math.max(from,wins.get(id)?.[0]??0),to:repaired?seconds(REPLAY_REPAIR.by):to,team:p.franchiseId,id,pay:p.salary},times),id,was,p.salary);
  }
  for(const f of Object.keys(now))if(now[f]!==added[f])put(adjustments,unsure.adjustments,{from,to},f,added[f],now[f]);
  added=now;
 }
 const free=list(raw.freeAgents?.freeAgents?.leagueUnit?.player).map(p=>player(p.id)),spring=rostersOf(raw.spring);
 // Who cut whom this offseason, and whether MFL had him under contract when the log starts. A player on nobody's roster then wasn't.
 // null: he was on a taxi squad with no contract on record, so nobody can say.
 const cuts=rows.filter(({t,at})=>t.type==='FREE_AGENT'&&at<events.faa.opensAt).flatMap(({t,at})=>t.transaction.split('|')[1].split(',').filter(Boolean).map(p=>{
  const c=spring.get(player(p));used.add(p);return [at,team(t.franchise),p,!c?false:c.years===null&&!c.type?null:/tag/i.test(c.type)?false:c.years>0];}));
 // ---------- expired rookie auction: the players the commissioner released when the extension deadline passed ----------
 const pool=rows.filter(({t,at})=>t.type==='LOAD_ROSTERS'&&etDay(at*1000)==='2026-05-22').flatMap(({t})=>t.transaction.split('|')[1].split(',').filter(Boolean).map(p=>{used.add(player(p));return [p,team(t.franchise)];}));
 if(events.era.rows.some(r=>!pool.some(([p])=>p===r[3])))refuse('an auctioned rookie outside the pool');
 // ---------- draft ----------
 const slots=r=>list(r?.draftResults?.draftUnit).flatMap(u=>list(u.draftPick)),start=slots(raw.draftStart),done=slots(raw.draftDone);
 if(start.length!==72||done.length!==72||start.some(p=>p.player))refuse('draft coverage');
 const picks=done.map(p=>{used.add(player(p.player));return [Number(p.round),Number(p.pick),team(p.franchise),p.player,time(p.timestamp),/Pick made by Commissioner/.test(p.comments)];});
 const from=Math.min(...picks.map(p=>p[4]))-DAY/2,to=Math.max(...picks.map(p=>p[4]));
 const trades=rows.filter(({t,at})=>t.type==='TRADE'&&at>from&&at<to).map(({t,at})=>{const side=s=>s===','?[]:s.split(',').filter(Boolean).map(x=>tradeAsset(x,season));const a=side(t.franchise1_gave_up),b=side(t.franchise2_gave_up);[...a,...b].forEach(x=>x[0]==='p'&&used.add(x.slice(1)));return [at,team(t.franchise),team(t.franchise2),a,b];});
 const prospects=list(raw.prospects?.prospects).map(p=>player(p.player_id)),rosters=rostersOf(raw.draftRosters);
 // ---------- names ----------
 const directory=new Map(list(raw.directory?.players?.player).map(p=>[p.id,p])),known=id=>{const d=directory.get(id);return d&&safe(d.name)&&/^[A-Z]{1,5}$/.test(d.position)&&d.position!=='XX';};
 const everyone=new Set([...used,...free.filter(known),...prospects.filter(known)]);
 const players=[...everyone].sort((a,b)=>a-b).map(id=>{const d=directory.get(id);return known(id)?[id,plainName(d.name),d.position,/^[A-Z]{2,3}$/.test(d.team??'')&&d.team!=='FA'?d.team:null]:[id,null,null,null];});
 return {season,events,faa:{opening,openingAdjustments,moves,statuses,salaries,adjustments,unsure,free:free.filter(known),cuts},era:{pool},
  draft:{order:start.map(p=>[Number(p.round),Number(p.pick),team(p.franchise)]),picks,trades,prospects:prospects.filter(known),onRosters:[...rosters.keys()].filter(id=>prospects.includes(id))},players};
}
function reader(cwd){
 return (commit,path,sha)=>{const bytes=execFileSync('git',['show',commit+':'+path],{cwd,maxBuffer:16*1024*1024,stdio:['ignore','pipe','pipe']});
  if(createHash('sha256').update(bytes).digest('hex')!==sha)refuse('source digest mismatch: '+path);return JSON.parse(bytes.toString('utf8'));};
}
export function readRoomsSources(cwd){
 const read=reader(cwd),old=f=>read(REPLAY_COMMIT,'data/mfl-snapshots/'+f+'.json',REPLAY_FILES[f]),T=TRANSACTION_SOURCES,blob=execFileSync('git',['cat-file','blob',PINS.prospects.blob],{cwd,maxBuffer:16*1024*1024,stdio:['ignore','pipe','pipe']});
 return {transactions:read(T.transactions.commit,T.transactions.path,T.transactions.sha256),draftDone:read(T.results.commit,T.results.path,T.results.sha256),directory:read(MARKET_SOURCES.directory.commit,MARKET_SOURCES.directory.path,MARKET_SOURCES.directory.sha256),
  league:read(PINS.commit,PINS.folder+'/league.json',PINS.digests.league),spring:old('2026-04-21/rosters'),draftStart:old('2026-05-24/draftResults'),draftRosters:old('2026-05-24/rosters'),freeAgents:old('2026-07-25/freeAgents'),prospects:JSON.parse(blob.toString('utf8')),
  contracts:read(REPLAY_COMMIT,REPLAY_CONTRACTS.path,REPLAY_CONTRACTS.sha256),
  days:REPLAY_DAYS.map(([day,rosters,standings])=>({day,rosters:read(REPLAY_COMMIT,'data/mfl-snapshots/'+day+'/rosters.json',rosters),standings:read(REPLAY_COMMIT,'data/mfl-snapshots/'+day+'/leagueStandings.json',standings)}))};
}
export const readRooms=cwd=>roomsFrom(readRoomsSources(cwd));
export const roomsModule=rooms=>'export const ROOMS_REPLAY = '+JSON.stringify(rooms)+';\n';
