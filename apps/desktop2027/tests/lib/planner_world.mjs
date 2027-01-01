// Made-up teams for the planner's wider tests (planner_golden, planner_combos, planner_properties, planner_stale). No real player, owner or amount.
// Two ways in: world() hands the planner contracts directly; league() goes through the same league data the page reads, so prices are worked out too.
import {make} from '../../src/data/planner.js';
import {plannerInputs} from '../../src/data/planner_inputs.js';

export const at=text=>Date.parse(text),MINE='0001',OTHER='0002';
/** Week 15 of the 2026 season: fourteen weeks are finished. The off-season opens January 8, 2027. */
export const NOW=at('2026-12-15T12:00:00-05:00'),OPENS=at('2027-01-08T20:00:00-05:00');
const POSITIONS=['QB','RB','WR','TE','PK','PN','DL','LB','DB'];

/** One contract as the planner reads it. y: salary by season from this one. */
export const deal=(y,o={})=>({y,ld:0,rk:0,term:y.length,cut:0,end:0,cs:'Vet-FAA',...o});
export const ROOKIE={rk:1,term:3,cs:'Rookie-Draft'};
/** filler active players at $2,000 for this season only (so 2027 starts empty), then extras: [id, contract, {fid, st, pos, win}]. */
export function world(extra=[],o={}){
 const players=[],x={},put=(id,contract,p={})=>{x[id]=contract;players.push({id,n:'Player '+id,pos:'WR',st:'ROSTER',fid:MINE,win:[],...p});};
 for(let i=1;i<=(o.filler??28);i++)put(String(900+i),deal([2000]),{pos:POSITIONS[i%9]});
 // the taxi squad needs a defender, so there is one unless a test names its own taxi players or says taxi: 0
 if(o.taxi!==0&&!extra.some(([,,p])=>p?.st==='TAXI_SQUAD'&&(p.fid??MINE)===MINE))put('990',deal([2000,2000],ROOKIE),{pos:'LB',st:'TAXI_SQUAD'});
 extra.forEach(e=>put(...e));
 return {season:2026,plan:2027,fid:MINE,now:NOW,asOf:NOW,players,x,booked:{[MINE]:0,[OTHER]:0},picks:[],used:{mym:{[MINE]:0,[OTHER]:0},rsNext:{[MINE]:0,[OTHER]:0}},
  cal:{tagDeadline:'2027-05-20',contractDeadline:'2027-09-01',freeAgentAuction:'2027-07-20'},opens:{at:OPENS},names:{[MINE]:'Home Team',[OTHER]:'Away Team'},room:{[MINE]:200000,[OTHER]:200000},...o.D};
}
export const run=(extra,moves,o={})=>make(world(extra,o)).evaluate({moves,...o.plan},{now:o.now??NOW,f:o.f??MINE});

/**
 * A made-up league as the page's own data has it. people: [{id, pos, type, left:[salary from this season], paid?:[earlier years], average?, st?, fid?,
 * got?:{kind, on}, draft?:{year, round}}]. o: {teams: more teams than the two, filler, charges, waiting, used, picks, now, dates, adjust, scores: weekly lineups are on record}.
 */
export function league(people,o={}){
 const rows=[],contracts=[],moves=[],history=[],teams=[MINE,OTHER,...o.teams??[]],spent=Object.fromEntries(teams.map(id=>[id,id===MINE?o.adjust??0:0]));
 const all=[...Array.from({length:o.filler??28},(_,i)=>({id:String(901+i),pos:POSITIONS[(i+1)%9],type:'Vet-FAA',left:[2000]})),...(o.taxi===0||people.some(p=>p.st==='TAXI_SQUAD'&&!p.fid)?[]:[{id:'990',pos:'LB',type:'Rookie-Draft',left:[2000,2000],paid:[2000],st:'TAXI_SQUAD',draft:{year:2025,round:3}}]),...people];
 for(const p of all){
  const fid=p.fid??MINE,st=p.st??'ROSTER',paid=p.paid??[],every=[...paid,...p.left],tcv=every.reduce((a,b)=>a+b,0);
  rows.push({franchiseId:fid,playerId:p.id,name:'Player '+p.id,position:p.pos,nflTeam:null,rosterStatus:st});
  contracts.push({playerId:p.id,franchiseId:fid,rosterStatus:st,contractStatus:p.type,currentSalary:p.left[0],remainingYears:p.left.length,term:every.length,tcv,aavSegments:[p.average??p.left[0]],salarySchedule:p.left,endSeason:2025+p.left.length});
  spent[fid]+=st==='TAXI_SQUAD'?0:st==='INJURED_RESERVE'?p.left[0]/2:p.left[0];
  for(const g of [].concat(p.got??[]))moves.push({at:at(g.on)/1000,kind:g.kind,franchiseId:fid,partnerId:g.kind==='trade'?fid===MINE?OTHER:MINE:null,added:['p'+p.id],removed:[],amount:p.left[0]});
  if(p.draft)history.push({slot:1,franchiseId:fid,playerId:p.id,...p.draft});
 }
 return {season:2026,snapshotDate:'2026-12-15',sourceCommitUtc:'2026-12-15T17:00:00Z',throughWeek:14,rosters:{week:15,rows},
  contracts:{rows:contracts,summaries:teams.map(id=>({franchiseId:id,reportedSalary:spent[id],capSetting:300000}))},
  draft:{inventory:(o.picks??[]).map(([round,holder=MINE,from=holder])=>({year:2027,round,originalFranchiseId:from,holderFranchiseId:holder})),history},
  calendar:{rows:Object.entries({freeAgentAuction:'2026-07-20',contractDeadline:'2026-09-06'}).map(([key,start])=>({season:2026,key,start}))
   .concat(Object.entries({tagDeadline:'2027-05-20',freeAgentAuction:'2027-07-20',contractDeadline:'2027-09-05',...o.dates}).map(([key,start])=>({season:2027,key,start})))},
  transactions:{rows:moves.sort((a,b)=>b.at-a.at)},...(o.scores?{playerScores:{throughWeek:14,rows:[],lineups:[]}}:{})};
}
/** What the planner says about a plan on that league's data. f: which team. */
export function office(people,o={}){
 const D=plannerInputs(league(people,o),{franchiseId:MINE,now:o.now??NOW,charges:o.charges===null?null:{season:2027,teams:[MINE,OTHER].map(id=>({id,total:id===MINE?o.charges??0:0,complete:!(id===MINE&&o.waiting),waiting:id===MINE?o.waiting??0:0}))},answers:{midYear:{limit:{used:o.used??0}}}});
 Object.assign(D,o.D);
 return {D,plan:make(D)};
}

/** The same numbers for the same seed, every time and on every machine. */
export function dice(seed){
 let s=seed>>>0;
 const next=()=>{s=s+0x6D2B79F5>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
 const int=(a,b)=>a+Math.floor(next()*(b-a+1)),pick=list=>list[int(0,list.length-1)];
 return {next,int,pick,chance:p=>next()<p,shuffle:list=>{const a=[...list];for(let i=a.length-1;i>0;i--){const j=int(0,i);[a[i],a[j]]=[a[j],a[i]];}return a;}};
}
