// Which season the contracts on screen are for, which one an owner is planning, and the proof that the league has moved on. Pure: nothing is asked, sent or changed.
//
// The league year turns in two steps, months apart:
//   playing  a season is confirmed and past its contract deadline, so the next one is planned
//   opened   MFL has opened that next season, but the league as a whole, or half of its teams, can't be proven rolled forward, so nothing here moves
//   rolled   the contracts are proven: the new season is confirmed, and it is still the one being planned. A team with a difference of its own is held: what is in
//            question shows as not known for that team only, and every other team is checked, and moves on, by itself
//   next     the confirmed season's own contract deadline has passed: the season after it is planned
// A date alone never confirms a season, and the league is always in one season: a held team is in the new one too, with a gap where the difference is.
//
// Two clocks. snapshot.season is the season the RESULTS are for: standings, scores, brackets, the champion. snapshot.contracts.season is the season the CONTRACTS
// are for. They are the same until the first turn. contractView() is the data as the contracts' season sees it; every cap and contract page works from that.
import {parseContract} from './contract_text.js';
import {franchiseById} from './sim_franchises.js';
import {moneyExact} from '../format/index.js';
export const STAGES=Object.freeze(['playing','opened','rolled','next']);
/** The season in the league server's own answer, or null when it couldn't prove one. */
export const activeSeasonOf=body=>body?.ok===true&&/^20\d\d$/.test(String(body.season))?Number(body.season):null;
const dateOf=(snapshot,season,key)=>snapshot?.calendar?.rows?.find(r=>r.season===season&&r.key===key&&r.start)?.start??null;
/** The season the contracts in this data are for. */
export const contractSeason=snapshot=>snapshot?.contracts?.season??snapshot?.season??null;
/**
 * today: Eastern date. -> {confirmed, planning, stage, notice, exceptions, review, held}
 * snapshot.leagueYear is what the live update found out (src/live/overlay.js): {active, exceptions, held?, unsettled?, disputed?, before?, transactions?}. Without it the contracts' own season is all there is.
 */
export function seasonState(league,today){
 const snapshot=league.results??league,results=snapshot.season,confirmed=contractSeason(snapshot),found=snapshot.leagueYear??null,deadline=dateOf(snapshot,confirmed,'contractDeadline');
 // a finished week always comes after the deadline (league_context_v1.md §C2), so it proves the deadline has passed even with no date set
 const passed=confirmed===results&&snapshot.throughWeek>=1||deadline!==null&&!!today&&today>deadline;
 const planning=passed?confirmed+1:confirmed,opened=passed&&found?.active>confirmed,exceptions=found?.exceptions??[];
 const stage=!passed?'rolled':opened?'opened':confirmed>results?'next':'playing';
 const notice=opened?'MFL has opened its '+found.active+' season. Contracts here stay on '+confirmed+' until its '+found.active+' contracts can be checked.':null;
 return Object.freeze({confirmed,planning,stage,notice,exceptions:Object.freeze([...exceptions]),review:Object.freeze([...found?.review??[]]),held:Object.freeze([...found?.held??[]])});
}
const views=new WeakMap();
/**
 * The data as the contracts' season sees it. The same object while the two seasons agree. After the first turn it holds the new season's rosters, contracts and
 * moves with none of last season's scores: no week of the new season has been played. `results` leads back to the whole copy, for points and ranks.
 */
export function contractView(snapshot){
 const season=contractSeason(snapshot);if(!snapshot||season===snapshot.season)return snapshot;
 if(!views.has(snapshot))views.set(snapshot,Object.freeze({...snapshot,season,results:snapshot,throughWeek:0,transactions:snapshot.leagueYear?.transactions,rosters:snapshot.rosters&&{...snapshot.rosters,week:null},
  playerScores:{throughWeek:0,rows:[],lineups:[]},everyone:undefined,postseason:undefined,postseasonLineups:undefined,projections:undefined,liveLineups:undefined,liveWeek:undefined}));
 return views.get(snapshot);
}
/** Last season's whole copy, as it stood when the new one was confirmed, or null. */
export const lastConfirmed=snapshot=>snapshot?.leagueYear?.before??null;
/** Every move on record, newest first: this season's, and last season's after a turn. */
export const movesOf=snapshot=>{const now=contractView(snapshot)?.transactions?.rows??null;return snapshot===contractView(snapshot)?now:now||snapshot.transactions?.rows?[...now??[],...snapshot.transactions?.rows??[]]:null;};

// ---------- the proof ----------
const PLACE={ROSTER:'the active roster',INJURED_RESERVE:'injured reserve',TAXI_SQUAD:'the taxi squad'};
const team=id=>franchiseById(id)?.name??'team '+id;
/** "$20,000 in 2027, $25,000 in 2028" */
const yearsOf=(list,season)=>list.map((v,i)=>moneyExact(v)+' in '+(season+i)).join(', ');
const left=c=>c.salarySchedule.slice(0,c.remainingYears),sameYears=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
/** MFL's line for one player: a contract that reads as it should, one that has ended (no years left, or every field blank), or one that can't be read. */
function lineOf(p,season){
 const blank=v=>v===null||v===undefined||v==='';
 if(p.years===0)return {kind:'ended'};
 if(blank(p.years)&&blank(p.type)&&blank(p.salary)&&blank(p.terms))return {kind:'blank'};
 try{return {kind:'signed',c:parseContract({salary:p.salary,contractYear:p.years,contractStatus:p.type,contractInfo:p.terms??''},season)};}catch{return {kind:'unread'};}
}
const shown=(line,season)=>line.kind==='signed'?yearsOf(left(line.c),season):line.kind==='ended'?'No years left':line.kind==='blank'?'A blank contract':'A contract that can’t be read';
/**
 * Whether MFL's line is a new contract made after the roll rather than last season's one rolled wrongly. was: last season's contract. rest: its years still to come.
 * Its own numbers have to say so; MFL's word for the kind of contract is never enough by itself. A line that didn't move at all is never one.
 */
function newDeal(was,line,rest){
 if(line.kind!=='signed')return false;const c=line.c,now=left(c),total=l=>l.reduce((a,b)=>a+b,0);
 const tagged=!rest.length&&c.contractStatus==='Tag'&&was.contractStatus!=='Tag';   // a tag can cost exactly what the ended contract did, so only its kind tells them apart
 if(!tagged&&sameYears(now,left(was))&&c.tcv===was.tcv)return false;
 const least=was.aavSegments?.at(-1);   // a tag never costs less than the last average and 10% more (league_context_v1.md §C8), except for someone picked up after the contract deadline
 if(!rest.length)return tagged&&c.term===1&&(least===undefined||/-WW$/.test(was.contractStatus)||now[0]>=Math.round(least*1.1))||/-Ext[12]/.test(c.contractStatus)&&c.contractStatus!==was.contractStatus&&now.length===Number(/-Ext([12])/.exec(c.contractStatus)[1]);
 const longer=now.length>rest.length&&sameYears(now.slice(0,rest.length),rest)&&/-Ext[12]/.test(c.contractStatus)&&now.length-rest.length===Number(/-Ext([12])/.exec(c.contractStatus)[1]);
 // a restructure moves salary between the years left, keeps their total and starts the contract's total again from there (league_context_v1.md C5.1)
 const moved=now.length===rest.length&&now.length>1&&!sameYears(now,rest)&&total(now)===total(rest)&&c.term===now.length&&c.tcv===total(now);
 return longer||moved;
}
/** Where the logged moves leave everyone, starting from last season's final rosters: id -> {f: team, s: status or null, fresh: signed anew}. Traded picks are left alone. */
function follow(rows,moves){
 const at=new Map(rows.map(r=>[r.playerId,{f:r.franchiseId,s:r.rosterStatus,fresh:false}])),ids=refs=>refs.filter(x=>x[0]==='p').map(x=>x.slice(1));
 const order=moves.map((m,i)=>[m,i]).sort((a,b)=>a[0].at-b[0].at||b[1]-a[1]).map(([m])=>m);   // MFL lists the newest first
 for(const m of order){
  if(m.kind==='trade'){for(const [refs,to] of [[m.removed,m.partnerId],[m.added,m.franchiseId]])for(const id of ids(refs))at.set(id,{f:to,s:null,fresh:at.get(id)?.fresh??false});}
  else if(m.kind==='ir'||m.kind==='taxi')for(const [refs,s] of [[m.added,m.kind==='ir'?'INJURED_RESERVE':'TAXI_SQUAD'],[m.removed,'ROSTER']])for(const id of ids(refs)){const was=at.get(id);if(was)at.set(id,{...was,s});}
  else{
   for(const id of ids(m.removed))at.delete(id);
   // putting a player where they already are signs nobody, so it explains no change in the contract
   for(const id of ids(m.added))if(at.get(id)?.f!==m.franchiseId)at.set(id,{f:m.franchiseId,s:null,fresh:true});
  }
 }
 return at;
}
/**
 * Has the league rolled forward? Every contract MFL shows for the new season is compared with the one last confirmed.
 *   before   last season's whole copy (rosters, contracts)          books  the new season as MFL shows it: {season, salaryCap, teams:[{id, adjustments:{total, items}|null,
 *            players:[{id, name, status, salary, years, type, terms}]}]}
 *   moves    MFL's own list of the new season's moves, or null       log    the league's contract record (contract_log.js rows), or null when it can't be read here
 *   uncharged  {franchiseId: {cut, sure: [player ids]}} (chargesDue in cap_season.js): how many players each team cut after last season's auction began, whose charges fall on
 *            the new season, and which of those surely cost something. Only a cut penalty answers for them; a fine or a traded salary doesn't. With cuts and no cut penalty in
 *            MFL for anyone, or none for a team that surely owes one, the league hasn't carried its penalties over yet. A team without one whose cuts may all have been free,
 *            or missing one for a player who surely cost something or whom the league's record shows signed past last season, is in `unsure`: its room is the most it can be, never a settled number
 *   charges  {franchiseId: [{amount, playerId, label}]}: what the league had already charged to the new season, for the teams it told us about
 * -> {ok, exceptions:[{franchiseId, playerId, player, expected, shows}], review:[the same], ended:[player ids], unsure:[franchise ids], turns, held, unsettled, disputed}
 * review: a new contract, not a roll that went wrong: a tag, an extension or a restructure whose own numbers fit last season's contract, made since and not on a record this
 * page can read. MFL's contract is used, nobody waits for it, and the commissioner still sees it listed.
 * Moved by a logged move, or changed by a contract on the league's record: explained. Anything else is an exception, and it holds the teams it is about (item.teams) and
 * nobody else. Only what no team can be checked without holds everyone (whole): the season, the cap limit, MFL's list of moves, a roster that can't be read, one player on
 * two teams, penalties nobody has been charged yet, or differences on half of the teams. Nothing is corrected here, and nothing missing is counted as zero.
 *   turns      the league can move on        held       teams with a difference of their own       unsettled  those whose salaries are in question, not only a charge
 *   disputed   the players whose MFL contract isn't used until it is settled
 */
export function checkRollover({before,books,moves,log=null,charges={},uncharged={}}){
 const last=before.season,season=books?.season??last+1,out=[],review=[],unsure=[],ended=[],named=new Map(before.rosters.rows.map(r=>[r.playerId,r.name]));
 const item=(franchiseId,p,expected,shows,more={})=>Object.freeze({franchiseId,playerId:p?.id??null,player:named.get(p?.id)??p?.name??null,expected,shows,...more}),put=(...a)=>out.push(item(...a)),note=(...a)=>review.push(item(...a)),charge={charge:true},whole={whole:true};
 const ids=[...new Set(before.rosters.rows.map(r=>r.franchiseId))].sort(),cap=before.contracts.summaries?.[0]?.capSetting??null;
 if(season!==last+1)put(null,null,'The '+(last+1)+' season','The '+season+' season');
 if(!Number.isFinite(books?.salaryCap))put(null,null,'A '+season+' cap limit','No cap limit that can be read');
 else if(cap!==null&&books.salaryCap!==cap)put(null,null,'A cap limit of '+moneyExact(cap),'A cap limit of '+moneyExact(books.salaryCap));
 if(!Array.isArray(moves))put(null,null,'MFL’s list of '+season+' moves','A list that can’t be read');
 // cut with a contract on the league's record that ran past last season
 const longer=(id,when={})=>Object.keys(when).filter(p=>(log??[]).some(r=>r.player===p&&r.team===id&&!r.void&&r.now.years.length>1&&r.at<=when[p]));
 const cuts=Object.values(uncharged).reduce((n,u)=>n+u.cut,0),nobody=cuts>0&&Array.isArray(books?.teams)&&books.teams.every(t=>t.adjustments&&!t.adjustments.items?.some(i=>i.cut));
 if(nobody)put(null,null,season+' cut penalties for the '+cuts+' player'+(cuts===1?'':'s')+' cut since last season’s auction began','No '+season+' cut penalty for any team');
 const where=follow(before.rosters.rows,moves??[]),was=new Map(before.contracts.rows.map(c=>[c.playerId,c])),person=new Map(before.rosters.rows.map(r=>[r.playerId,r])),seen=new Map(),missing=new Set();
 for(const id of ids){
  const t=books?.teams?.find(x=>x.id===id);
  if(!Array.isArray(t?.players)||!t.players.length){missing.add(id);put(id,null,'A '+season+' roster','A roster that can’t be read',whole);continue;}
  const a=t.adjustments;
  if(!Number.isFinite(a?.total))put(id,null,season+' cap penalties and credits','Penalties and credits that can’t be read',charge);
  else{const had=(a.items??[]).map(i=>({...i}));for(const c of charges[id]??[]){const k=had.findIndex(i=>i.amount===c.amount&&(!c.playerId||!i.playerId||i.playerId===c.playerId));if(k<0)put(id,c.playerId?{id:c.playerId,name:person.get(c.playerId)?.name??c.label??null}:null,moneyExact(c.amount)+' charged to '+season+(c.label?' for '+c.label:''),'No charge for that amount',charge);else had.splice(k,1);}
   const u=uncharged[id];const paid=(a.items??[]).filter(i=>i.cut);
   if(!nobody&&u?.cut&&!paid.length){if(u.sure.length)put(id,null,season+' cut penalties for the players cut since last season’s auction began','No '+season+' cut penalty',charge);else unsure.push(id);}
   else if(!nobody&&u){const owed=paid.some(i=>!i.playerId)?[]:[...new Set([...u.sure,...longer(id,u.when)])].filter(p=>!paid.some(i=>i.playerId===p));for(const p of owed)note(id,{id:p,name:person.get(p)?.name??null},'A '+season+' cut penalty','No cut penalty for this player');if(owed.length)unsure.push(id);}}
  for(const p of t.players){
   if(seen.has(p.id)){put(id,p,'On one team','Also on '+team(seen.get(p.id)),whole);continue;}
   seen.set(p.id,id);
   const spot=where.get(p.id),c=was.get(p.id),line=lineOf(p,season),now=shown(line,season);
   if(!spot){put(id,p,person.has(p.id)?'Not on a team, by MFL’s list of moves':'Not on a team at the end of '+last+', and no '+season+' move adds the player','On '+team(id));continue;}
   if(spot.f!==id){put(id,p,'On '+team(spot.f),'On '+team(id),{teams:[id,spot.f]});continue;}
   if(spot.fresh)continue;   // signed this season by a logged move: a new contract, which MFL can still be filling in
   if(spot.s!==null&&spot.s!==p.status)put(id,p,'On '+(PLACE[spot.s]??spot.s),'On '+(PLACE[p.status]??p.status));
   if(!c){put(id,p,'A '+last+' contract to compare with','None that could be read. MFL shows: '+now);continue;}
   const rest=left(c).slice(1),logged=(log??[]).filter(r=>r.player===p.id&&!r.void).some(r=>line.kind==='signed'&&[r.now.years,r.now.years.slice(1)].some(y=>sameYears(y,left(line.c))));
   if(!rest.length){if(line.kind==='ended'||line.kind==='blank')ended.push(p.id);else if(!logged){if(newDeal(c,line,rest))note(id,p,'No contract: it ended with '+last,line.c.contractStatus+', '+now);else put(id,p,'No contract: it ended with '+last,now);}continue;}
   if(logged)continue;
   if(newDeal(c,line,rest)){note(id,p,yearsOf(rest,season),line.c.contractStatus+', '+now);continue;}
   if(line.kind!=='signed'||!sameYears(rest,left(line.c)))put(id,p,yearsOf(rest,season),now);
   else if(line.c.tcv!==c.tcv||line.c.term!==c.term)put(id,p,'A contract worth '+moneyExact(c.tcv)+' over '+c.term+' years','One worth '+moneyExact(line.c.tcv)+' over '+line.c.term);
  }
 }
 // someone who should still be under contract and isn't anywhere
 for(const [id,spot] of where){
  if(seen.has(id)||missing.has(spot.f))continue;const c=was.get(id),p={id,name:person.get(id)?.name??null};
  if(!spot.fresh&&c&&c.remainingYears===1)continue;   // ended, and no longer listed
  put(spot.f,p,spot.fresh?'On '+team(spot.f)+', by MFL’s list of moves':c?yearsOf(left(c).slice(1),season):'A '+last+' contract to compare with','Not on any team');
 }
 const held=[...new Set(out.flatMap(e=>e.teams??[e.franchiseId]))].filter(Boolean).sort(),turns=!out.some(e=>e.whole||!e.franchiseId)&&held.length*2<ids.length;
 return Object.freeze({ok:!out.length,turns,held:Object.freeze(held),unsettled:Object.freeze(held.filter(id=>out.some(e=>!e.charge&&(e.teams??[e.franchiseId]).includes(id)))),disputed:Object.freeze([...new Set(out.filter(e=>!e.charge&&e.playerId).map(e=>e.playerId))]),exceptions:Object.freeze(out),review:Object.freeze(review),ended:Object.freeze(ended),unsure:Object.freeze(unsure)});
}
