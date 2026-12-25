// Standings order for the snapshot: seeds 1-6, then H1-H6, exactly as the league's Standings page orders the current season.
// The rules are NOT restated here. The league's audited seeding code (worker/src) runs on the reconciled Weeks 1-14, and the result must
// reproduce the pairings MFL itself published for the postseason; any disagreement or unresolved tie refuses the snapshot.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {seedCurrentSeason} from '../../../../worker/src/standings_truth.js';
import {playoffLadders,playoffField} from '../../../../worker/src/seeding.js';
import {SIM_FRANCHISES} from '../../src/data/sim_franchises.js';
import {PINS} from './source_pins.mjs';
import {hawktuahOrder} from './hawktuah_order.mjs';
const refuse=why=>{throw Error('Seeds snapshot refused: '+why);};
const pairKey=(a,b)=>[a,b].sort().join('|');
// One side of the bracket: [1..6] in seed order. Round one is 3v6 and 4v5 with 1 and 2 idle; then 1 meets the lowest seed left and 2 the other.
export function expectedPairs(side,firstRound){
 const one=[[side[2],side[5]],[side[3],side[4]]].map(([a,b])=>pairKey(a,b));
 if(!firstRound)return {one,two:null};
 const winners=side.slice(2).filter(id=>firstRound.get(id)==='W'),losers=side.slice(2).filter(id=>firstRound.get(id)==='L');
 if(winners.length!==2||losers.length!==2)refuse('first round results');
 return {one,two:[pairKey(side[0],winners[1]),pairKey(side[1],winners[0]),pairKey(losers[0],losers[1])]};
}
// The league's own seeding code on the reconciled regular season; refuses an unfinished or unsettled order.
function seededField(raw,snapshot){
 const league=raw.league?.league,franchises=league?.franchises?.franchise;
 if(!Array.isArray(franchises)||franchises.length!==12||league.divisions?.count!=='4')refuse('league divisions');
 const names=new Map(SIM_FRANCHISES.map(f=>[f.id,f.name])),divisions=new Map(franchises.map(f=>[f.id,f.division]));
 if([...names.keys()].some(id=>!/^0[0-3]$/.test(divisions.get(id)||''))||['00','01','02','03'].some(d=>[...divisions.values()].filter(x=>x===d).length!==3))refuse('division membership');
 const games=[],weekly=new Map();
 for(const g of snapshot.matchups)for(const [a,b,x,y] of [[g.franchiseA,g.franchiseB,g.pointsA,g.pointsB],[g.franchiseB,g.franchiseA,g.pointsB,g.pointsA]]){
  games.push({week:g.week,franchise_id:a,opponent_franchise_id:b,team_score:x,opponent_score:y,is_reg:1,is_playoff:0,season:snapshot.season});
  weekly.set(g.week+'|'+a,{week:g.week,franchise_id:a,team_score:x,is_playoff:0});
 }
 const field=seedCurrentSeason({franchises:[...names].map(([franchise_id,franchise_name])=>({franchise_id,franchise_name,division:divisions.get(franchise_id)})),
  weeklyScores:[...weekly.values()],games,lastRegularSeasonWeek:snapshot.throughWeek,standingsSort:league.standingsSort,ladder:{playoffLadders,playoffField},history:false});
 if(field.status!=='ok'||!field.complete||field.unresolved.length)refuse('order is not settled: '+(field.problems?.[0]?JSON.stringify(field.problems[0]):field.status));
 const other=hawktuahOrder(field.order.slice(6),weekly,snapshot.throughWeek);
 return {field:{...field,order:[...field.order.slice(0,6),...other.order]},divisions,weekly,steps:other.steps};
}
export function reconcileSeeds(raw,snapshot,pins=PINS){
 const {field,weekly}=seededField(raw,snapshot),order=field.order;
 if(order.length!==12||new Set(order).size!==12)refuse('order coverage');
 // All-Play shown beside each seed: every franchise against the other 11, every regular-season week.
 const wins=new Map(order.map(id=>[id,[0,0,0]]));
 for(let w=1;w<=snapshot.throughWeek;w++)for(const a of order)for(const b of order)if(a!==b){const x=weekly.get(w+'|'+a).team_score,y=weekly.get(w+'|'+b).team_score;wins.get(a)[x>y?0:x<y?1:2]++;}
 // Independent check: MFL's published postseason pairings.
 const {completed,upcoming,currentWeek}=snapshot.postseason;
 const sides=[order.slice(0,6),order.slice(6)],week=n=>[...completed,...upcoming].filter(g=>g.week===n).map(g=>pairKey(g.franchiseA,g.franchiseB)).sort();
 const first=snapshot.throughWeek+1;let checked=0;
 if(currentWeek>=first){
  if(JSON.stringify(week(first))!==JSON.stringify(sides.flatMap(s=>expectedPairs(s).one).sort()))refuse('seeds do not reproduce the first postseason pairings');
  checked=1;
 }
 if(currentWeek>first){
  const results=new Map(completed.filter(g=>g.week===first).flatMap(g=>[[g.franchiseA,g.resultA],[g.franchiseB,g.resultB]]));
  if(JSON.stringify(week(first+1))!==JSON.stringify(sides.flatMap(s=>expectedPairs(s,results).two).sort()))refuse('seeds do not reproduce the second postseason pairings');
  checked=2;
 }
 return {throughWeek:snapshot.throughWeek,pairingWeeksChecked:checked,
  rows:order.map((franchiseId,i)=>{const [w,l,t]=wins.get(franchiseId);return {franchiseId,seed:i<6?String(i+1):'H'+(i-5),order:i+1,allPlayWins:w,allPlayLosses:l,allPlayTies:t};})};
}
// What the seeding code says about each franchise: division (a generic letter), how it entered the field, division record, and the step that
// kept it below the franchise one place above. Carried exactly as computed; the page explains these and decides nothing.
const PLACE={bye:'bye',division_winner:'divisionWinner',wild_card:'wildCard',non_playoff:'outside'};
const STEPS=['all_play','points_for','head_to_head','bye_requires_division_title','division_winner_in_field'];
export function reconcileSeedDetail(raw,snapshot){
 const {field,divisions,steps}=seededField(raw,snapshot);
 const rows=field.order.map((franchiseId,i)=>{
  const t=field.teams[franchiseId],d=t.regular_season.division,below=i>6?steps.get(franchiseId):i===6?'all_play':i?t.seed_reason?.vs_above?.step:null;
  if(!PLACE[t.playoff_status]||![d.w,d.l,d.t].every(Number.isInteger)||(i&&!STEPS.includes(below)))refuse('seed detail');
  return {franchiseId,division:'ABCD'[Number(divisions.get(franchiseId))],divisionRank:t.division_rank,place:PLACE[t.playoff_status],divisionWins:d.w,divisionLosses:d.l,divisionTies:d.t,belowBecause:below};
 });
 const count=p=>rows.filter(r=>r.place===p).length;
 if(count('bye')!==2||count('divisionWinner')!==2||count('wildCard')!==2||rows.filter(r=>r.divisionRank===1).length!==4)refuse('seed detail coverage');
 return {rows};
}
function readLeague(cwd,pins){
 const bytes=execFileSync('git',['show',pins.commit+':'+pins.folder+'/league.json'],{cwd,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
 if(createHash('sha256').update(bytes).digest('hex')!==pins.digests.league)refuse('source digest mismatch');
 return {league:JSON.parse(bytes.toString('utf8'))};
}
export const readTrackedSeeds=(cwd,snapshot,pins=PINS)=>reconcileSeeds(readLeague(cwd,pins),snapshot,pins);
export const readTrackedSeedDetail=(cwd,snapshot,pins=PINS)=>reconcileSeedDetail(readLeague(cwd,pins),snapshot);
