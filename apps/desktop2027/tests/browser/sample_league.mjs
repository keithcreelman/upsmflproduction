// A made-up league, whole enough for every page: a finished regular season, Round 1 played, Week 16 open. No real player, score or contract.
import {seasonReplay} from '../../src/data/sim_league.js';
const day='2026-12-20',commit='f'.repeat(40);
const POSITIONS=['QB','QB','RB','RB','RB','WR','WR','WR','TE','PK','PN','DT','DE','LB','LB','CB','S','CB','WR'];
/** A finished regular season, Round 1 played, Week 16 paired and open. Seeds follow the replay's order. */
export function season(){
 const replay=seasonReplay(),ids=replay.rows.map(r=>r.id),res=(x,y)=>x>y?'W':x<y?'L':'T',game=(week,a,b,x,y)=>({week,franchiseA:a,franchiseB:b,pointsA:x,pointsB:y,resultA:res(x,y),resultB:res(y,x)});
 const s={season:2026,throughWeek:14,snapshotDate:day,sourceCommit:commit,sourceCommitUtc:day+'T15:11:12Z',rows:replay.rows.map(r=>({franchiseId:r.id,wins:r.w,losses:r.l,ties:r.t,pointsFor:r.pf,pointsAgainst:r.avgOpp})),matchups:replay.games.map(g=>game(g.week,g.a,g.b,g.x,g.y))};
 const own=ids.map((franchiseId,i)=>POSITIONS.map((position,j)=>({franchiseId,playerId:String(100+i*20+j),name:'Sample '+position+' '+i+' '+j,position,nflTeam:'NEP',rosterStatus:j===18?'TAXI_SQUAD':'ROSTER'})));
 const lineup=(week,i,points)=>({week,franchiseId:ids[i],points,players:own[i].map((p,j)=>({playerId:p.playerId,points:j===0?points:j===18?null:0,status:j===18?'nonstarter':'starter'}))});
 const score=(week,id)=>{const g=s.matchups.find(g=>g.week===week&&[g.franchiseA,g.franchiseB].includes(id));return g.franchiseA===id?g.pointsA:g.pointsB;};
 s.rosters={season:2026,week:16,snapshotDate:day,rosterCommit:commit,assetsCommit:commit,assetsAt:day+'T15:26:28Z',rows:own.flat()};
 s.playerScores={season:2026,throughWeek:14,snapshotDate:day,sourceCommit:commit,uniquePlayerWeeks:1,teamWeeks:168,rows:s.rosters.rows.map(p=>({playerId:p.playerId,weeks:Array(14).fill(1),scoredWeeks:14,points:14,ppg:1})),lineups:Array.from({length:14},(_,w)=>ids.map((id,i)=>lineup(w+1,i,score(w+1,id)))).flat()};
 s.contracts={season:2026,snapshotDate:day,sourceCommit:commit,irPercent:50,rows:s.rosters.rows.map(p=>({playerId:p.playerId,franchiseId:p.franchiseId,rosterStatus:p.rosterStatus,currentSalary:5000,remainingYears:1,term:1,contractStatus:'Vet-WW',tcv:5000,aavSegments:[5000],recordedGuarantee:null,guaranteeAmbiguous:false,explicitSchedule:false,salarySchedule:[5000,null,null],endSeason:2026})),
  summaries:ids.map(franchiseId=>({franchiseId,capSetting:300000,reportedSalary:90000,reportedDifference:210000,operativeRoom:null,gross:[95000,0,0],subtotals:['ROSTER','INJURED_RESERVE','TAXI_SQUAD'].map((status,i)=>({status,amounts:[[90000,0,5000][i],0,0]}))}))};
 s.market={snapshotDate:day,sourceCommit:commit,throughWeek:14,identified:0,rows:[]};
 s.draft={snapshotDate:day,assetsCommit:commit,sourceCommit:commit,inventoryAt:day+'T15:26:28Z',olderAt:day+'T15:26:28Z',historyAt:day+'T15:26:28Z',verifiedSelections:72,olderMismatches:0,history:[],inventory:ids.flatMap(id=>Array.from({length:5},(_,i)=>({year:2027,round:i+1,originalFranchiseId:id,holderFranchiseId:id===ids[7]&&i===0?ids[2]:id,olderRecordDiffers:false})))};
 s.seeds={throughWeek:14,pairingWeeksChecked:2,rows:ids.map((franchiseId,i)=>({franchiseId,seed:i<6?String(i+1):'H'+(i-5),order:i+1,allPlayWins:0,allPlayLosses:0,allPlayTies:0}))};
 s.seedDetail={rows:ids.map((franchiseId,i)=>({franchiseId,division:'ABCD'[i%4],divisionRank:Math.floor(i/4)+1,place:i<2?'bye':i<4?'divisionWinner':i<6?'wildCard':'outside',divisionWins:5,divisionLosses:5,divisionTies:0,belowBecause:i?'all_play':null}))};
 const pair=(week,a,b)=>({week,franchiseA:ids[a],franchiseB:ids[b]}),won=(a,b)=>game(15,ids[a],ids[b],100,90);
 s.postseason={currentWeek:16,completed:[won(2,5),won(3,4),won(8,11),won(9,10)],upcoming:[pair(16,0,3),pair(16,1,2),pair(16,4,5),pair(16,6,9),pair(16,7,8),pair(16,10,11)]};
 const post=i=>[2,3,8,9].includes(i)?100:90;s.postseasonLineups={rows:ids.map((_,i)=>lineup(15,i,post(i)))};
 s.injuries={snapshotDate:day,sourceCommit:commit,rows:[]};
 const row=(season,key,basis,start=null,end=null,time=null)=>({season,key,basis,start,end,time});
 s.calendar={snapshotDate:day,rows:[row(2026,'tradeDeadline','set','2026-11-25',null,'20:00'),row(2026,'playoffs2','set','2026-12-24'),row(2027,'rookieDraft','rule','2027-05-30'),row(2027,'freeAgentAuction','unset')]};
 s.center={snapshotDate:day,issues:[]};
 s.transactions={snapshotDate:day,sourceCommit:commit,bidsNotListed:0,otherAuctionWins:0,otherAuctionFrom:day,otherAuctionTo:day,players:[{playerId:'140',name:'Sample QB 2 0',position:'QB'}],rows:[{at:1797775200,kind:'freeAgent',franchiseId:ids[2],partnerId:null,added:['p140'],removed:[],amount:null,byCommissioner:false}]};
 s.champions={rows:Array.from({length:16},(_,i)=>({year:2025-i,franchiseId:ids[i%12],teamName:'Sample Team '+i%5,sources:1}))};
 return {s,ids};
}
