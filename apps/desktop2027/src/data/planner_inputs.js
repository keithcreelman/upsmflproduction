// What the cap planner works from, built from the league data this page already has. Pure data, no page code; nothing here can send anything.
//
//   plannerInputs(snapshot, {franchiseId, now, charges, answers}) -> D for make(D) in planner.js
//
// Every price, window and count comes from the Front Office's own answer for each team (cap_team.js), so the planner can't disagree with the page.
// What can't be known here stays null, never $0, and D.missing says so in a sentence an owner can read.
//
//   charges   what is already on next season's cap: the league's answer {season, teams:[{id, total, complete, waiting}]}, or one team's {total, complete}.
//   answers   {midYear:{limit:{used}}}: how many MYMs the team has used.
//   Left out, both come from what the league has already told the signed-in owner. That is only ever the owner's own team.
import {officeTeam,extensionPrice,RULES} from './cap_team.js';
import {contractStartWeeks,cutCost,SEASON_WEEKS,weekOf} from './cap_cut.js';
import {OPENINGS} from './cap_season.js';
import {leagueAnswer,chargesFor,chargesSettled} from './league_answers.js';
import {playerIndex} from './player_index.js';
import {loadedKind} from './restructure.js';
import {franchiseById} from './sim_franchises.js';
import {nowOr} from './today.js';
import {rosterLimit} from './roster_limit.js';
import {SEASON,when} from './planner.js';
import {firstEndings} from '../components/draft/order_model.js';
const NEXT=SEASON+1,DAY=864e5,ADDED=['freeAgent','blindBid'];
const DATES={tagDeadline:'the tag deadline',freeAgentAuction:'the Free Agent Auction',contractDeadline:'the contract deadline'};
const orNull=v=>Number.isFinite(v)?v:null;
/** The shared price notes say "he". This page says "the player". */
const neutral=text=>String(text??'').replace(/\bHis\b/g,'The player’s').replace(/\bhis\b/g,'the player’s').replace(/\bHe\b/g,'The player').replace(/\b(he|him)\b/g,'the player');
const listed=words=>words.length<2?words.join(''):words.slice(0,-1).join(', ')+' and '+words.at(-1);
const action=(row,key)=>row.actions.find(a=>a.key===key)??null;
/** A pickup made during the season. One made before Week 1 has no mid-year or extension window. */
const inSeason=move=>!!move&&ADDED.includes(move.kind)&&weekOf(move.at,SEASON)>0;

/**
 * What a cut costs once contracts have rolled over: {cost, rolls}. Every week is earned by then. A taxi player who can go now for nothing still can then.
 * A total under $5,000 is priced by the years left (league_context_v1.md §1.D1), and rolling over takes one off, so two years left become the free last year.
 * rolls: what the same cut would cost while both years are still left, when that is different.
 */
function cutAfterSeason(row,startWeeks){
 if(row.cut.cost===null||!startWeeks)return {cost:null,rolls:null};
 const c=cutCost(row.contract,{completedWeeks:SEASON_WEEKS,startWeek:startWeeks.get(row.id),taxi:row.cut.cost===0&&row.status==='taxi'});
 return c.rule==='flat'&&row.contract.remainingYears===2?{cost:0,rolls:c.cost}:{cost:orNull(c.cost),rolls:null};
}
/** One contract as the planner reads it. */
function contractRecord(row,startWeeks){
 const c=row.contract,kind=loadedKind(c),extend=action(row,'extend')??action(row,'extendLater'),refused=extend?.state==='closed',tag=row.tag;
 const price=years=>{const p=extensionPrice(row,years,SEASON);return p.ok&&!refused?p.next:null;};
 // A cut charged to any other season isn't this planner's to price.
 const cut=row.chargeSeason===NEXT?orNull(row.cut.cost):null,after=cutAfterSeason(row,startWeeks);
 const x={y:row.years.slice(),ld:kind===null?null:kind?1:0,rk:/^Rookie/.test(c.contractStatus)&&!/WW/.test(c.contractStatus)?1:0,term:c.term,cut,end:after.cost,cs:c.contractStatus};
 if(after.rolls!==null)x.rolls=after.rolls;
 if(row.tagLimit&&!row.tagLimit.tagged)x.tl=neutral(row.tagLimit.why);   // under a tag's limits, though the contract doesn't say "Tag"
 if(extend)Object.assign(x,{e1:price(1),e2:price(2),es:extend.key==='extendLater'?'later':extend.state,ew:extend.when});
 if(action(row,'tag'))x.tg=tag?.ok?{p:tag.price,al:tag.atLeast?1:0,s:tag.side,w:neutral([tag.why,...tag.notes].join(' '))}:{p:null,s:tag?.side??null,w:neutral(tag?.why)};
 if(action(row,'mym')?.state==='now')x.mym=1;
 if(action(row,'option'))x.op=c.salarySchedule[c.remainingYears-1]+RULES.optionRaise;
 if(action(row,'restructure'))x.rs=1;
 return x;
}
/**
 * The windows a player has, open or already closed: [kind, closes, opens in words while it hasn't opened yet].
 * A pickup gives 14 days for an MYM, then 14 more for an extension. A trade gives 28 days for an extension.
 */
function windowsOf(row,now){
 const c=row.contract,out=[],joined=row.joined;
 if(c?.remainingYears!==1||row.tagLimit)return out;
 const said=leagueAnswer(row.franchiseId,'midYear',{playerId:row.id})?.player,rookie=/^Rookie/.test(c.contractStatus)&&!/WW/.test(c.contractStatus);
 if(c.term===1&&inSeason(row.pickup)&&said?.eligible!==false)out.push(['mym',said?.closes?said.closes*1000:row.pickup.at*1000+RULES.midYearDays*DAY,null]);
 // A drafted rookie has until the tag deadline, whatever the last move was. The league may also have said no.
 if(rookie||action(row,'extend')?.state==='closed')return out;
 if(inSeason(joined)){
  const opens=joined.at*1000+RULES.midYearDays*DAY;
  out.push(['extend',joined.at*1000+RULES.windowDays*DAY,now<opens?when(opens).replace(/ ET$/,''):null]);
 } else if(joined?.kind==='trade')out.push(['extend',joined.at*1000+RULES.windowDays*DAY,null]);
 return out;
}

/** Charges already on next season's cap: a number, [at least, null] while some aren't priced, or null when nobody has said. */
const amountOf=c=>!Number.isFinite(c?.total)?null:chargesSettled(c)?c.total:[c.total,null];
function chargesOf(charges,franchiseId,ids){
 const said=charges===undefined?leagueAnswer(franchiseId,'nextSeason'):charges,right=said?.season===undefined||said.season===NEXT;
 return Object.fromEntries(ids.map(id=>[id,!said||!right?null:amountOf(said.teams?said.teams.find(t=>t.id===id):id===franchiseId?said:null)]));
}
/** How many a team has used, for the teams somebody has counted. */
function usedOf(answers,franchiseId,ids,opens,now){
 const said=answers===undefined?{midYear:leagueAnswer(franchiseId,'midYear')}:answers,mym=said?.midYear?.limit?.used;
 // Next season's restructures can't have started before the off-season opens. After that nobody here can count them.
 const none=opens?now<opens.at:false;
 return {mym:Number.isInteger(mym)?{[franchiseId]:mym}:{},rsNext:none?Object.fromEntries(ids.map(id=>[id,0])):{}};
}

/** Everything the planner can't know from this data, for one team, in plain sentences. */
function missingFor(D,team,snapshot){
 const out=[],mine=team.rows.filter(r=>r.contract&&D.x[r.id]),names=test=>mine.filter(r=>test(D.x[r.id])).map(r=>r.name);
 const say=(who,one)=>{if(who.length)out.push((one+' '+listed(who)).replace(/\.$/,'')+'.');};
 const booked=D.booked[D.fid],unset=Object.keys(DATES).filter(k=>!D.cal[k]),charged=mine[0]?.chargeSeason??null;
 if(D.room[D.fid]===null)out.push(SEASON+' cap room isn’t known.');
 if(D.most===null)out.push('Today’s active roster limit, 35 before the contract deadline and 30 after it, can’t be confirmed, so this season is held to 30.');
 if(booked===null)out.push('Penalties already charged to '+NEXT+' aren’t known, so '+NEXT+' room is the most it could be.');
 else if(Array.isArray(booked))out.push('Not every penalty headed to '+NEXT+' has been priced, so '+NEXT+' room could be lower.');
 if(D.used.mym[D.fid]===undefined)out.push('How many MYMs this team has used this season isn’t known.');
 if(D.used.rsNext[D.fid]===undefined)out.push('How many '+NEXT+' restructures this team has used isn’t known.');
 if(!D.picks)out.push('Who holds each '+NEXT+' pick isn’t known, so the cost of rookies has no upper limit here.');
 if(!snapshot.transactions)out.push('This season’s moves aren’t available, so mid-year and extension windows aren’t known.');
 if(unset.length)out.push(NEXT+' dates not set yet: '+listed(unset.map(k=>DATES[k]))+'. Nothing is treated as closed because of them.');
 if(mine.length&&charged!==NEXT)out.push(charged===null?'Which season a cut is charged to isn’t known, so cutting a player now has no price here.':'A cut now is charged to '+charged+', not '+NEXT+', so cutting a player now has no price here.');
 else say(names(x=>x.cut===null),'The penalty for a cut now isn’t known for');
 say(names(x=>x.end===null&&x.y.length>1),'The penalty for a cut after the season isn’t known for');
 say(names(x=>x.e1===null||x.e2===null),'An extension price isn’t known for');
 say(names(x=>x.tg&&x.tg.p===null),'The tag price isn’t known for');
 say(names(x=>x.tg?.al),'The tag price could be higher than shown for');
 say(names(x=>x.ld===null),'Whether the contract counts as loaded can’t be told for');
 say(team.rows.filter(r=>!r.contract).map(r=>r.name),'No contract is recorded for');
 for(const r of mine){const a=action(r,'extend');if(a?.state==='closed')out.push(r.name+' can’t be extended. The league says: '+neutral(a.detail));}
 return out;
}

/**
 * now: milliseconds; left out, the clock on a connected page and the data's own time on a saved copy.
 * firsts: every first round that can still happen (order_model.js), or null before the playoff teams are set.
 * -> {season, fid, now, asOf, players, x, booked, picks, firsts, used, cal, opens, names, room, missing}
 */
export function plannerInputs(snapshot,{franchiseId,now,charges,answers}={}){
 const read=snapshot.live?.teams??Date.parse(snapshot.sourceCommitUtc),clock=now??nowOr(read);
 const ids=[...new Set((snapshot.rosters?.rows??[]).map(r=>r.franchiseId))].filter(Boolean).sort(),opens=OPENINGS[NEXT]??null;
 const D={season:snapshot.season,fid:franchiseId,now:clock,asOf:orNull(read),players:[],x:{},booked:chargesOf(charges,franchiseId,ids),
  picks:snapshot.draft?.inventory?.map(p=>({y:p.year,r:p.round,o:p.originalFranchiseId,h:p.holderFranchiseId}))??null,firsts:snapshot.season===SEASON?firstEndings(snapshot,clock/1000):null,used:usedOf(answers,franchiseId,ids,opens,clock),
  cal:Object.fromEntries((snapshot.calendar?.rows??[]).filter(r=>r.season===NEXT).map(r=>[r.key,r.start??null])),opens,
  finals:snapshot.calendar?.rows?.find(r=>r.season===SEASON&&r.key==='finals')?.start??null,auctionEnds:snapshot.calendar?.rows?.find(r=>r.season===NEXT&&r.key==='freeAgentAuction')?.end??null,
  names:Object.fromEntries(ids.map(id=>[id,franchiseById(id)?.name]).filter(n=>n[1])),room:Object.fromEntries(ids.map(id=>[id,null])),most:rosterLimit(snapshot,now===undefined?{}:{at:now}).limit,missing:[]};   // most: active players allowed today, or null
 // Every season in the planner is counted from this one. Another season's contracts would land in the wrong years, so none are read.
 if(snapshot.season!==SEASON){D.missing.push('The league data is for '+snapshot.season+' and this planner is for '+SEASON+' and '+NEXT+', so no contract is shown.');return D;}
 const teams=new Map(ids.map(id=>[id,officeTeam(snapshot,id)])),startWeeks=snapshot.transactions?contractStartWeeks(snapshot.transactions.rows,SEASON):null,rows=new Map();
 for(const [id,team] of teams){
  D.room[id]=orNull(team.plan[0]?.room);
  for(const row of team.rows){rows.set(row.id,row);if(row.contract)D.x[row.id]=contractRecord(row,startWeeks);}
 }
 D.players=playerIndex(snapshot).players.map(p=>({id:p.id,n:rows.get(p.id)?.name??p.name??'Player not named',pos:p.pos,st:p.rosterStatus,fid:p.franchiseId,win:rows.has(p.id)?windowsOf(rows.get(p.id),clock):[]}));
 if(teams.has(franchiseId))D.missing=missingFor(D,teams.get(franchiseId),snapshot);
 else D.missing.push('This team isn’t in the league data.');
 return D;
}
