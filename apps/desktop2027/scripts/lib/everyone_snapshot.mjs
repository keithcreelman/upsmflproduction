// Every player's UPS score by week, each free agent's NFL team, and the current week's projections. All three come from MFL's own public
// league exports (playerScores, players, projectedScores), captured by scripts/capture_player_exports.mjs into one reviewed file and pinned by hash.
// The daily snapshot's weekly results list only players on a UPS active roster. They stay the record: every score they hold must be the same here,
// or the build is refused. The one exception is a score MFL corrected after the league copy was taken: the file keeps MFL's answer as it came and names each one under
// "later" ([week, player, the league copy's score, MFL's now]). The pages show the league copy's, because its team totals were added up from it, and
// say how many MFL has changed since (`changed`). Missing stays missing, never zero.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {CAPTURE_PIN} from './capture_pin.mjs';
const refuse=why=>{throw Error('Player exports refused: '+why);};
const need=(ok,why)=>{if(!ok)refuse(why);};
export const CAPTURE_PATH='captures/player_exports.json';
export const sha=b=>createHash('sha256').update(b).digest('hex');
const LEAGUE='74598',ID=/^\d{1,7}$/,AT=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/;
const displayName=n=>{const i=n.indexOf(', ');return i<1?n:n.slice(i+2)+' '+n.slice(0,i);};   // MFL writes "Last, First"
const one=v=>typeof v==='string'&&/^-?\d+(?:\.\d)?$/.test(v)?Math.round(Number(v)*10)/10:refuse('a number');
const rowsOf=v=>v===undefined?[]:Array.isArray(v)?v:[v];
/** The scores in one weekly export: {id: points}. A blank is left out. An answer for another week, or far too short to be everyone, is refused. */
function weekly(raw,root,week){
 const body=raw?.[root],out={};need(body&&Number(body.week)===week,root+' week '+week);
 for(const p of rowsOf(body.playerScore)){
  const id=String(p.id??''),v=p.score;
  if(v===undefined||v===''){continue;}
  need(ID.test(id)&&!Object.hasOwn(out,id),root+' player');need(p.week===undefined||Number(p.week)===week,root+' row week');out[id]=one(v);
 }
 need(Object.keys(out).length>=500,root+' week '+week+' coverage');
 return out;
}
/** Raw answers → the one capture file. answers: [{type, week?, readAt, bytes}]. Only what the site needs is kept; each raw answer's own hash is recorded.
 *  unnamed: the free agents the older player directory can't name. Only theirs are taken from this one. */
export function makeCapture(answers,{season,unnamed=new Set()}){
 const read=a=>JSON.parse(a.bytes.toString('utf8')),of=type=>answers.filter(a=>a.type===type);
 const scores=of('playerScores').sort((a,b)=>a.week-b.week),projected=of('projectedScores'),directory=of('players');
 need(scores.length&&scores.every((a,i)=>a.week===i+1),'every finished week, in order');need(projected.length===1&&projected[0].week===scores.length+1,'projections for the week after');need(directory.length===1,'one player directory');
 need(answers.every(a=>AT.test(a.readAt)),'read times');
 const weeks=scores.map(a=>weekly(read(a),'playerScores',a.week)),ids=[...new Set(weeks.flatMap(w=>Object.keys(w)))].sort((a,b)=>a-b);
 const people=read(directory[0]).players?.player;need(Array.isArray(people)&&people.length>=1500,'directory coverage');
 const listed=people.filter(p=>!/^(?:TM..|Def|ST|Off|Coach)$/.test(p.position)).sort((a,b)=>a.id-b.id);
 need(new Set(listed.map(p=>p.id)).size===listed.length&&listed.every(p=>ID.test(p.id)&&/^[A-Z]{1,5}$/.test(p.position)&&/^[A-Z]{2,3}$/.test(p.team)),'directory rows');
 return {league:LEAGUE,season,sources:answers.slice().sort((a,b)=>a.type.localeCompare(b.type)||(a.week??0)-(b.week??0)).map(a=>({type:a.type,week:a.week??null,readAt:a.readAt,sha256:sha(a.bytes)})),
  scores:Object.fromEntries(ids.map(id=>[id,weeks.map(w=>w[id]??null)])),teams:Object.fromEntries(listed.map(p=>[p.id,unnamed.has(p.id)?[p.position,p.team,displayName(p.name)]:[p.position,p.team]])),projected:weekly(read(projected[0]),'projectedScores',projected[0].week)};
}
const recorded=(snapshot,through)=>[...[...snapshot.playerScores.lineups,...(snapshot.postseasonLineups?.rows??[])].filter(l=>l.week<=through).flatMap(l=>l.players.map(p=>[l.week,p.playerId,p.points])),
 ...snapshot.playerScores.rows.flatMap(r=>r.weeks.flatMap((v,i)=>v===null||i>=through?[]:[[i+1,r.playerId,v]]))];
/** Every score the league copy holds that MFL's own answer no longer agrees with. */
export function laterScores(c,snapshot){
 const seen=new Set(),out=[];for(const [week,id,was] of recorded(snapshot,c.sources.filter(s=>s.type==='playerScores').length)){const now=c.scores[id]?.[week-1]??null,k=week+' '+id;if(now===was||seen.has(k))continue;seen.add(k);out.push([week,id,was,now]);}
 return out.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
}
/** One player a line, so a change reads as a change. */
export function captureText(c){
 const block=o=>'{\n'+Object.entries(o).map(([k,v])=>' '+JSON.stringify(k)+':'+JSON.stringify(v)).join(',\n')+'\n}';
 return '{"league":'+JSON.stringify(c.league)+',"season":'+c.season+',\n"sources":[\n'+c.sources.map(s=>' '+JSON.stringify(s)).join(',\n')+'\n],\n'+(c.later?'"later":'+JSON.stringify(c.later)+',\n':'')+'"scores":'+block(c.scores)+',\n"teams":'+block(c.teams)+',\n"projected":'+block(c.projected)+'}\n';
}
const oldest=list=>list.map(s=>s.readAt).sort()[0];
/** Puts the capture beside the pinned snapshot. Returns {everyone, projections, market}: market is the same free-agent list with each player's NFL team. */
export function reconcileEveryone(c,snapshot){
 need(c.league===LEAGUE&&c.season===snapshot.season,'league or season');
 const captured=c.sources.filter(s=>s.type==='playerScores').length,finished=snapshot.postseason?snapshot.postseason.currentWeek-1:snapshot.throughWeek,through=Math.min(captured,finished);
 need(through>=snapshot.throughWeek,'finished weeks');
 const later=c.later??[],named=new Map(later.map(([w,id,was])=>[w+' '+id,was])),differ=laterScores(c,snapshot);need(later.length<=25&&JSON.stringify(differ.filter(([w,id])=>named.has(w+' '+id)))===JSON.stringify(later.filter(([w])=>w<=through)),'the list of later scores');
 const score=(id,week)=>named.has(week+' '+id)?named.get(week+' '+id):c.scores[id]?.[week-1]??null;
 const lines=[...snapshot.playerScores.lineups,...(snapshot.postseasonLineups?.rows??[])];let same=0;
 // Every score the weekly results recorded, and every one they recorded as missing, must read the same in the export that covers everyone.
 for(const line of lines)if(line.week<=through)for(const p of line.players){need(score(p.playerId,line.week)===p.points,'Week '+line.week+' score of player '+p.playerId+' differs from the weekly results');if(!named.has(line.week+' '+p.playerId))same++;}
 const byRoster=snapshot.playerScores.rows;
 for(const r of byRoster)r.weeks.forEach((v,i)=>need(v===null||score(r.playerId,i+1)===v,'roster score of player '+r.playerId));
 for(const r of snapshot.rosters.rows)need(!c.teams[r.playerId]||!r.position||c.teams[r.playerId][0]===r.position,'position of player '+r.playerId);
 const wanted=[...snapshot.rosters.rows,...snapshot.market.rows].map(r=>r.playerId),known=new Set(wanted),readAt=type=>oldest(c.sources.filter(s=>s.type===type));
 const everyone={readAt:readAt('playerScores'),throughWeek:through,checkedScores:same,changed:later.filter(([w])=>w<=through).map(([week,playerId,was,now])=>({week,playerId,was,now})),rows:wanted.filter(id=>c.scores[id]?.slice(0,through).some(v=>v!==null)).sort((a,b)=>a-b).map(id=>({playerId:id,weeks:c.scores[id].slice(0,through).map((v,i)=>score(id,i+1))}))};
 const week=c.sources.find(s=>s.type==='projectedScores').week;
 const projections={week,readAt:readAt('projectedScores'),rows:Object.entries(c.projected).filter(([id])=>known.has(id)).map(([playerId,points])=>({playerId,points}))};
 const market={...snapshot.market,teamsAt:readAt('players'),rows:snapshot.market.rows.map(r=>{
  const [position=null,nflTeam=null,name=null]=c.teams[r.playerId]??[],found=r.name===null&&name!==null&&/^[^\x00-\x1f\x7f<>@]{1,120}$/.test(name);
  need(!r.position||!position||r.position===position,'position of player '+r.playerId);
  return {...r,name:found?name:r.name,position:r.position??position,nameSource:found?'MFL player directory':r.nameSource,nflTeam};
 })};
 market.identified=market.rows.filter(r=>r.name!==null).length;
 return {everyone,projections,market};
}
export function checkedCapture(bytes,pin=CAPTURE_PIN){
 need(sha(bytes)===pin.sha256,'the capture file is not the pinned one');
 return JSON.parse(bytes.toString('utf8'));
}
export const readPinnedEveryone=(root,snapshot)=>reconcileEveryone(checkedCapture(fs.readFileSync(path.join(root,CAPTURE_PATH))),snapshot);
