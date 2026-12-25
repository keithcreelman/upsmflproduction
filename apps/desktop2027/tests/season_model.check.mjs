// The one season model behind League, Game Day and Home, and the data readers that feed it. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXTURE_PINS} from './lib/pins_fixture.mjs';
import {reconcilePostseasonLineups,reconcileChampions} from '../scripts/lib/postseason_snapshot.mjs';
import {reconcileSeedDetail} from '../scripts/lib/seeds_snapshot.mjs';
import {seasonRows,rankLabel,bothSides,bracketGames,bracketGame,pathOf,picksDecided,stakes,arrangeStarters,weekName,currentWeek,isFinal,meetings,liveTeam,weekState} from '../src/components/league/season_model.js';
import {gameOf,teamPlayers,slotsOf,choicesFor,SLOTS} from '../src/components/game_day/lineup_live.js';
import {champions,titleCounts,ERAS} from '../src/components/league/history_model.js';
import {monthGrid} from '../src/components/standings/calendar_verified.js';
import {sectionFrom,sectionHref} from '../src/components/kit/kit.js';
const P={...FIXTURE_PINS,rosterWeek:16},ids=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0'));
const game=(week,a,x,b,y)=>({week,franchiseA:a,franchiseB:b,pointsA:x,pointsB:y,resultA:x>y?'W':x<y?'L':'T',resultB:y>x?'W':y<x?'L':'T'}),open=(week,a,b)=>({week,franchiseA:a,franchiseB:b});
/** Lower ID always outscores higher, two weeks; 0011 and 0012 are level throughout. */
function season(){
 const pts=i=>i===11?190:200-i,matchups=[1,2].flatMap(week=>Array.from({length:6},(_,i)=>game(week,ids[i],pts(i),ids[i+6],pts(i+6))));
 const rows=ids.map((franchiseId,i)=>({franchiseId,wins:i<6?2:0,losses:i<6?0:2,ties:0,pointsFor:2*pts(i)}));
 return {season:2026,snapshotDate:'2026-12-22',throughWeek:2,rows,matchups,seeds:{rows:ids.map((franchiseId,i)=>({franchiseId,order:i+1,seed:i<6?String(i+1):'H'+(i-5)}))},
  postseason:{currentWeek:4,completed:[game(3,'0003',90,'0006',80),game(3,'0004',70,'0005',75),game(3,'0009',60,'0012',50),game(3,'0010',40,'0011',30)],
   upcoming:[open(4,'0001','0005'),open(4,'0002','0003'),open(4,'0004','0006'),open(4,'0007','0010'),open(4,'0008','0009'),open(4,'0011','0012')]},
  draft:{inventory:[{year:2027,round:1,originalFranchiseId:'0001',holderFranchiseId:'0004'}]}};
}
test('record rank and All-Play rank are separate; level teams share a rank and no tie is broken',()=>{
 const rows=seasonRows(season()),r=id=>rows.find(x=>x.franchiseId===id);
 assert.deepEqual([r('0001').recordRank,r('0006').recordRank,r('0012').recordRank],[1,1,7]);
 assert.deepEqual([r('0001').allPlayRank,r('0011').allPlayRank,r('0012').allPlayRank],[1,11,11]);
 assert.equal(rankLabel(rows,'recordRank',r('0002')),'T-1');assert.equal(rankLabel(rows,'allPlayRank',r('0001')),'1');
 assert.deepEqual([r('0001').allPlayWins,r('0001').allPlayLosses],[22,0]);assert.equal(r('0011').allPlayTies,2);
 const {seeds,...none}=season();assert.ok(seasonRows(none).every(x=>x.seed===null&&x.detail===null));
});
test('brackets use the recorded pairings; a game that is not set names what feeds it and never a team',()=>{
 const s=season(),[champ,hawk]=bothSides(s),g=id=>bracketGames(champ).find(x=>x.id===id);
 assert.deepEqual(champ.seeds,ids.slice(0,6));assert.deepEqual(hawk.seeds,ids.slice(6));
 assert.deepEqual(g('g4').slots.map(x=>x.franchiseId),['0005','0001']);assert.equal(g('g4').status,'open');assert.ok(g('g4').slots.every(x=>x.points===null&&x.result===null));
 assert.deepEqual(g('final').slots,[{pending:'Winner of game 3'},{pending:'Winner of game 4'}]);assert.equal(g('final').recorded,false);
 assert.equal(bracketGame(s,4,'0004','0006').name,'5th-place game');assert.equal(bracketGame(s,4,'0001','0002'),null);assert.equal(bracketGame(s,1,'0001','0007'),null);
 assert.deepEqual(pathOf(s,'0005').games.map(x=>x.id),['g2','g4']);assert.equal(pathOf(s,'0012').side.name,'Hawktuah Bowl');
 const {seeds,...none}=s;assert.deepEqual(bothSides(none),[]);assert.equal(pathOf(none,'0001'),null);
});
test('what is at stake follows the draft-order rule: 1.01 to 1.06 from one bracket, 1.07 to 1.12 from the other, each once',()=>{
 const s=season(),picks=bothSides(s).flatMap(side=>bracketGames(side).map(g=>picksDecided(side,g)).filter(Boolean)).flatMap(p=>[p.winner,p.loser]);
 assert.deepEqual(picks.sort(),Array.from({length:12},(_,i)=>'1.'+String(i+1).padStart(2,'0')));
 assert.match(stakes(bracketGame(s,4,'0004','0006')),/winner’s first-round pick becomes 1\.07 and the loser’s becomes 1\.08/);
 assert.doesNotMatch(stakes(bracketGame(s,4,'0001','0005')),/1\.\d\d/);
});
test('the current week is the open one; the week before it is final',()=>{
 const s=season();assert.equal(currentWeek(s),4);assert.equal(isFinal(s,3),true);assert.equal(isFinal(s,4),false);
 assert.deepEqual([1,3,4,5].map(w=>weekName(s,w)),['Regular season','Round 1','Semifinals and 5th-place games','Finals and 3rd-place games']);
 assert.equal(meetings(s,'0004','0005').length,1);
});
test('eighteen starters fill eighteen slots; the points are untouched and a player who fits nowhere is still listed',()=>{
 const make=list=>list.map((pos,i)=>({playerId:String(i+1),pos,points:i+.5}));
 const full=make(['QB','QB','RB','RB','RB','WR','WR','WR','TE','PK','PN','DL','DL','LB','LB','DB','DB','DB']),a=arrangeStarters(full);
 assert.equal(a.slots.length,18);assert.ok(a.slots.every(s=>s.player&&s.allowed.includes(s.player.pos)));assert.equal(a.others.length,0);
 assert.equal(a.slots.reduce((t,s)=>t+s.player.points,0),full.reduce((t,p)=>t+p.points,0));
 assert.equal(a.slots.find(s=>s.slot==='Superflex').player.pos,'QB');
 const odd=arrangeStarters(make(['QB','QB','QB']));assert.equal(odd.others.length,1);assert.equal(odd.slots.filter(s=>s.player).length,2);
});
test('champions: eras split at the first dynasty season; titles are counted by owner, never by team name',()=>{
 const season=(year,first,second)=>({season:year,weeks:1,divisions:null,pairings:[],playoffs:[],rows:[first,second].map((r,i)=>({id:'000'+(i+1),team:r[0],owner:r[1],record:[1-i,i,0],division:0,finish:i+1,seed:null,scores:[2-i]}))}),history={through:2012,season:2013,owners:['a','b'].map(id=>({id,name:null,now:null})),seasons:[season(2010,['A','a'],['B','b']),season(2011,['B','b'],['A','a']),season(2012,['A','b'],['C','a'])]};
 assert.deepEqual(champions(history,ERAS[0]).map(r=>r.season),[2012,2011,2010]);assert.deepEqual(champions(history,ERAS[1]).map(r=>r.season),[2012,2011]);
 assert.deepEqual(titleCounts(champions(history)).map(t=>[t.owner.id,t.years]),[['b',[2011,2012]],['a',[2010]]],'the name A won twice, under two owners');
});
test('the calendar month puts an event on each of its days and marks days outside the month',()=>{
 const start=['2027','05','28'].join('-'),end=['2027','06','01'].join('-'),weeks=monthGrid([{key:'x',start,end}],2027,4),days=weeks.flat();
 assert.ok(weeks.every(w=>w.length===7));assert.equal(days.filter(d=>d.inside).length,31);assert.equal(days.filter(d=>d.events.length).length,5);
 assert.equal(days.filter(d=>d.events.length&&!d.inside).length,1);
});
test('sections have addresses, and a view after the section does not change which section opens',()=>{
 const s=['My Matchups','Playoffs'];assert.equal(sectionHref('game-day','Playoffs'),'#/game-day/playoffs');
 assert.equal(sectionFrom(s,'#/game-day/playoffs'),'Playoffs');assert.equal(sectionFrom(s,'#/game-day'),'My Matchups');assert.equal(sectionFrom(['Standings','History'],'#/league/standings/divisions'),'Standings');
});

test('playoff lineups: starters must add up to the recorded score and match the published result',()=>{
 const teams=ids.map((id,i)=>({id,score:String(10+i)+'.0',player:[{id:'9',score:String(10+i)+'.0',status:'starter'},{id:'8',score:'3.0',status:'nonstarter'},{id:'7',score:'',status:'nonstarter'}]}));
 const raw=()=>structuredClone({weeklyResults:{allWeeklyResults:{weeklyResults:[{week:'15',matchup:[0,1,2,3].map(i=>({franchise:[teams[i*2],teams[i*2+1]]})),franchise:teams.slice(8)}]}}});
 const post={completed:[0,1,2,3].map(i=>({week:15,franchiseA:ids[i*2],franchiseB:ids[i*2+1],pointsA:10+i*2,pointsB:11+i*2}))},out=reconcilePostseasonLineups(raw(),post,P);
 assert.equal(out.rows.length,12);assert.deepEqual(out.rows[0],{week:15,franchiseId:'0001',points:10,players:[{playerId:'9',points:10,status:'starter'},{playerId:'8',points:3,status:'nonstarter'},{playerId:'7',points:null,status:'nonstarter'}]});
 const first=r=>r.weeklyResults.allWeeklyResults.weeklyResults[0];
 for(const mutate of [r=>first(r).matchup[0].franchise[0].player[0].score='9.0',r=>first(r).franchise.pop(),r=>first(r).matchup[0].franchise[0].player[1].id='9',r=>first(r).matchup[0].franchise[0].player[1].status='bench',
  r=>{const f=first(r).matchup[0].franchise[0];f.score='12.0';f.player[0].score='12.0';}]){const r=raw();mutate(r);assert.throws(()=>reconcilePostseasonLineups(r,post,P),/refused/);}
});
test('champions: every season has one, and two records that disagree refuse',()=>{
 const raw=()=>({finishes:{finishes:{2024:{'0001':1,'0002':2},2025:{'0002':1,'0001':2}}},seasons:{seasons:{2024:{franchises:{'0001':{team:'One'}}},2025:{franchises:{'0002':{team:'Two'}}}}},brackets:{brackets:{2025:{seeds:[{final_finish:1,franchise_id:'0002',franchise_name:'Two'}]}}}});
 const held=(over={})=>({champion:y=>({...{2025:{franchiseId:'0002',teamName:'Two'},2024:{franchiseId:'0001',teamName:'One'}}[y],...over})});
 assert.throws(()=>reconcileChampions(raw(),2026),/no ownership register/);
 assert.throws(()=>reconcileChampions(raw(),2026,held({franchiseId:'0003'})),/ownership register disagrees/);
 assert.throws(()=>reconcileChampions(raw(),2026,held({teamName:'Today'})),/ownership register disagrees/);
 assert.deepEqual(reconcileChampions(raw(),2026,held()).rows,[{year:2025,franchiseId:'0002',teamName:'Two',sources:2},{year:2024,franchiseId:'0001',teamName:'One',sources:1}]);
 for(const mutate of [r=>r.finishes.finishes[2024]['0002']=1,r=>r.brackets.brackets[2025].seeds[0].franchise_id='0001',r=>{delete r.finishes.finishes[2025];},r=>{delete r.seasons.seasons[2024];}]){const r=raw();mutate(r);assert.throws(()=>reconcileChampions(r,2026,held()),/refused/);}
});

test('live scores: only for the open week they belong to, and a team that has not started has no score',()=>{
 const s={postseason:{currentWeek:16,completed:[],upcoming:[]},throughWeek:14,liveWeek:{week:16,readAt:1,teams:[{franchiseId:'0001',started:true,points:12.5,playing:2,toPlay:3},{franchiseId:'0002',started:false,points:null,playing:0,toPlay:18}]}};
 assert.equal(liveTeam(s,16,'0001').points,12.5);assert.equal(liveTeam(s,16,'0002').points,null);assert.equal(liveTeam(s,17,'0001'),null);assert.equal(liveTeam(s,3,'0001'),null);assert.equal(liveTeam({...s,liveWeek:undefined},16,'0001'),null);
 assert.equal(weekState(s,16),'on');assert.equal(weekState(s,17),'open');assert.equal(weekState(s,3),'final');
});
test('lineup choices: a player moves only when his game is known and has not started; IR, taxi and current starters are never offered',()=>{
 const now=1e12,games={AAA:{opp:'BBB',isHome:true,kickoff:now/1000+60,status:'scheduled'},BBB:{opp:'AAA',isHome:false,kickoff:now/1000-60,status:'scheduled'},CCC:{opp:'DDD',isHome:true,kickoff:null,status:'final'}};
 const p=(id,position,nflTeam,status='active',bye=null)=>({id,name:id,position,nflTeam,status,bye});
 assert.equal(gameOf(p('a','RB','AAA'),games,16,now).open,true);for(const team of ['BBB','CCC','ZZZ',null])assert.equal(gameOf(p('a','RB',team),games,16,now).open,false);assert.equal(gameOf(p('a','RB','ZZZ','active',16),games,16,now).open,true);assert.equal(gameOf(p('a','RB','AAA'),null,16,now).open,false);
 const shape=['QB','RB','RB','WR','WR','TE','RB','WR','QB','PK','PN','DE','DT','LB','LB','CB','S','DB'],starters=shape.map((x,i)=>p('s'+i,x,'AAA'));
 const team={id:'0001',starters:starters.map(x=>x.id),players:[...starters,p('bench','RB','AAA'),p('started','RB','BBB'),p('ir','RB','AAA','ir'),p('taxi','RB','AAA','taxi')]};
 const players=teamPlayers({teams:[team]},'0001'),draft=slotsOf(players);assert.equal(Object.values(draft).filter(Boolean).length,18);
 const rb=SLOTS.find(x=>x.allowed.length===1&&x.allowed[0]==='RB'),k=SLOTS.find(x=>x.allowed.includes('PK'));
 assert.deepEqual(choicesFor(rb,draft,players,games,16,now).map(x=>x.id),['bench']);assert.deepEqual(choicesFor(k,draft,players,games,16,now),[]);
 assert.equal(teamPlayers({teams:[{...team,starters:null}]},'0001'),null);assert.equal(teamPlayers({teams:[{...team,starters:['s0','ir']}]},'0001'),null);
});
