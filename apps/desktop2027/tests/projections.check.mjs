// Free agents' full weeks beside the published ranks, MFL's projections, the highest projected lineup, and both of them read live.
// Made-up league. No request leaves this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildIndex,playerIndex,indexForWeeks} from '../src/data/player_index.js';
import {projectedTotal,totalText,projectedText,projectedNote,freeAgentScores} from '../src/components/player/parts.js';
import {coverageLine,injuryLine} from '../src/components/player/profile.js';
import {sortPlayers} from '../src/components/player/browse.js';
import {statLine} from '../src/screens/statistics.js';
import {bestLineup} from '../src/components/game_day/best_lineup.js';
import {projectedFor} from '../src/components/game_day/matchup.js';
import {SLOTS} from '../src/components/game_day/lineup_live.js';
import {overlay} from '../src/live/overlay.js';
import {createFinished} from '../src/live/refresh.js';
const AT='2026-12-23T16:00:00Z',W=14,blank=()=>Array(W).fill(null),wk=set=>{const a=blank();for(const [k,v] of Object.entries(set))a[k-1]=v;return a;},all=v=>Array(W+1).fill(v);
const lineup=(week,players)=>({week,franchiseId:'0001',points:1,players:players.map(([playerId,points])=>({playerId,points,status:'starter'}))});
/** Players 1 to 3 rostered, 3 on the taxi squad; 8 a free agent once in a UPS lineup, 9 a better free agent who never was, 10 one with no NFL team. */
function league({extra=true}={}){
 const roster=(playerId,franchiseId,rosterStatus='ROSTER',nflTeam='SEA')=>({playerId,franchiseId,rosterStatus,nflTeam,name:'Player '+playerId,position:'RB'});
 const s={season:2026,throughWeek:W,snapshotDate:'2026-12-22',rows:[{franchiseId:'0001'}],postseason:{currentWeek:16,completed:[],upcoming:[]},postseasonLineups:{rows:[lineup(15,[['1',11],['2',9]])]},
  rosters:{rows:[roster('1','0001'),roster('2','0002'),roster('3','0001','TAXI_SQUAD')]},
  playerScores:{throughWeek:W,rows:[{playerId:'1',weeks:wk({1:20,2:10})},{playerId:'2',weeks:wk({1:15})},{playerId:'3',weeks:blank()}],lineups:[lineup(1,[['1',20],['2',15],['8',17]]),lineup(2,[['1',10]])]},
  market:{rows:['8','9','10'].map(playerId=>({playerId,name:'Free '+playerId,position:'RB',locked:true,...(extra?{nflTeam:playerId==='10'?'FA':'BUF'}:{})}))},contracts:{rows:[]},injuries:{rows:[]},transactions:{players:[],rows:[]}};
 return extra?{...s,everyone:{readAt:AT,throughWeek:15,checkedScores:6,rows:[{playerId:'1',weeks:[20,10,...Array(12).fill(null),11]},{playerId:'2',weeks:[15,8,...Array(12).fill(null),9]},{playerId:'3',weeks:all(30)},{playerId:'8',weeks:[17,...Array(13).fill(6),0]},{playerId:'9',weeks:all(25)}]},
  projections:{week:16,readAt:AT,rows:[{playerId:'1',points:12.34},{playerId:'8',points:0},{playerId:'9',points:9.5}]}}:s;
}
const strip=p=>{const {projected,...rest}=p;return rest;};

test('ranks, totals and finishes count every player MFL scored; a copy without those scores ranks only what it has and says so',()=>{
 const before=playerIndex(league({extra:false})),after=playerIndex(league());assert.deepEqual([before.basis,after.basis],['rosters','everyone']);
 assert.deepEqual([before.byId.get('1').pointsRank.rank,after.byId.get('1').pointsRank.rank],[1,4],'players who scored more, on a UPS team or not, are ahead of him');
 assert.deepEqual([before.byId.get('3').points,after.byId.get('3').points,after.byId.get('3').pointsRank.rank],[null,420,1],'weeks on the taxi squad count too');assert.equal(after.byId.get('2').points,23);
 for(const p of after.players)assert.equal(p.lineups.filter(Boolean).length,before.byId.get(p.id).lineups.filter(Boolean).length,'who had him in a lineup never changes');
 const forced=buildIndex(league(),'rosters');for(const id of ['1','2','3'])assert.deepEqual(strip(forced.byId.get(id)),strip(before.byId.get(id)),'the older rule is still reproducible');
 for(const [from,to] of [[1,1],[1,15],[3,9]]){const part=indexForWeeks(after,from,to);for(const pos of ['RB']){const list=part.players.filter(p=>p.pos===pos&&p.points!==null).sort((a,b)=>b.points-a.points);assert.ok(list.every((p,k)=>p.pointsRank.of===list.length&&(k===0||p.pointsRank.rank>=list[k-1].pointsRank.rank)));}}
});
test('a free agent has every week MFL scored, a real zero included, and ranks from those same points',()=>{
 const index=playerIndex(league()),p=index.byId.get('9'),q=index.byId.get('8');
 assert.deepEqual([p.games,p.points,p.ppg,p.weeks.length],[14,350,25,15]);assert.equal(p.pointsRank.rank,2);assert.ok(p.finishes[0].place>=1);
 assert.deepEqual([q.games,q.points,q.weeks[14],q.recentGames],[14,95,0,4]);assert.ok(q.pointsRank.rank>p.pointsRank.rank);
 assert.deepEqual([p.team,p.bye!==null,p.noTeam],['BUF',true,false]);const none=index.byId.get('10');assert.deepEqual([none.team,none.bye,none.noTeam,none.points,none.pointsRank],[null,null,true,null,null]);
 const range=indexForWeeks(index,15,15);assert.deepEqual([range.byId.get('9').games,range.byId.get('9').points],[1,25]);
 const line=statLine(p);assert.deepEqual([line.games,line.high,line.median],[14,25,2],'the middle weekly finish');assert.ok(line.top24>=1);
 assert.match(freeAgentScores(index),/^Scores cover every NFL player through Week 15, .* read Dec 23, 2026\.$/);assert.equal(freeAgentScores(playerIndex(league({extra:false}))),null);
 assert.equal(coverageLine(p,14),null);assert.match(coverageLine(none,14),/^No /);assert.match(injuryLine(p,'2026-12-22'),/^Not on MFL’s injury list/);
});
test('projections: only for the week being played, blank stays a dash, a real zero stays zero, and unknown sorts last',()=>{
 const index=playerIndex(league()),of=id=>index.byId.get(id).projected;assert.deepEqual([of('1'),of('2'),of('8')],[12.34,null,0]);
 assert.equal(projectedText(of('2')),'–');assert.equal(projectedText(0),'0.0');assert.match(projectedNote(index),/^Projected points are MFL’s estimates for Week 16, read .* ET\. They are not scores\. A dash means MFL has none\.$/);
 assert.deepEqual(projectedTotal([index.byId.get('1'),index.byId.get('2'),null]),{total:12.3,without:2});assert.equal(totalText({total:12.3,without:2}),'12.3 (2 without)');assert.deepEqual(projectedTotal([index.byId.get('2')]),{total:null,without:1});assert.equal(totalText({total:null,without:1}),'–');
 for(const dir of ['asc','desc'])assert.equal(sortPlayers(index.players,{key:'projected',dir}).at(-1).projected,null);
 const old=league();old.projections.week=15;assert.equal(playerIndex(old).projections,null);assert.equal(playerIndex(old).byId.get('1').projected,null);
 const done=league();done.postseason.finalThrough=16;assert.equal(playerIndex(done).projections,null,'never beside a finished week’s real points');
 const bye=league();bye.projections.week=11;bye.postseason.currentWeek=11;bye.rosters.rows[0].nflTeam='SEA';const b=playerIndex(bye);for(const p of b.players)if(p.bye===11)assert.equal(p.projected,null);
});
test('a matchup’s projected total comes only from the starters MFL has for that week',()=>{
 const s=league();assert.equal(projectedFor(s,16,'0001'),null,'no lineup read');
 const live={...league(),liveLineups:{week:16,rows:[{franchiseId:'0001',starters:['1','2']}]}};assert.deepEqual(projectedFor(live,16,'0001'),{total:12.3,without:1});
 assert.equal(projectedFor(live,16,'0002'),null);assert.equal(projectedFor(live,17,'0001'),null);assert.equal(projectedFor({...live,postseason:{...live.postseason,finalThrough:16}},16,'0001'),null);
});
// ---------- the highest projected lineup ----------
const POS=[['QB',2],['RB',4],['WR',4],['TE',2],['PK',1],['PN',1],['DL',4],['LB',4],['DB',4]];
const squad=()=>{let n=100;return POS.flatMap(([pos,count])=>Array.from({length:count},()=>({id:String(++n),pos,position:pos,nflTeam:n%2?'SEA':'BUF',bye:5,status:'active'})));};
const NOW=Date.parse('2026-12-27T17:00:00Z'),games=()=>({SEA:{opp:'BUF',isHome:true,status:'scheduled',kickoff:NOW/1000+3600},BUF:{opp:'SEA',isHome:false,status:'scheduled',kickoff:NOW/1000+3600}});
function start(players){const used=new Set(),draft={};for(const s of SLOTS){const p=players.find(p=>!used.has(p.id)&&s.allowed.includes(p.pos));draft[s.key]=p?.id??null;if(p)used.add(p.id);}return draft;}
test('highest projected lineup: legal, better, keeps a started player where he is, and says nothing when nothing beats it',()=>{
 const players=squad(),draft=start(players),was=Object.values(draft),sit=players.filter(p=>!was.includes(p.id)),star=sit.find(p=>p.pos==='DB'),points=new Map(players.map((p,i)=>[p.id,p===star?30:5+i/100]));
 const args={slots:SLOTS,draft,players,games:games(),week:16,projected:id=>points.get(id)??null,now:NOW},best=bestLineup(args);
 assert.ok(best.start.includes(star.id));assert.equal(best.start.length,best.sit.length);assert.ok(best.gain>0);
 const byId=new Map(players.map(p=>[p.id,p]));for(const s of SLOTS)assert.ok(s.allowed.includes(byId.get(best.slots[s.key]).pos),s.key);assert.equal(new Set(Object.values(best.slots)).size,SLOTS.length);
 assert.equal(bestLineup({...args,draft:best.slots}),null);
 const started=games();for(const g of Object.values(started))g.kickoff=NOW/1000-60;assert.equal(bestLineup({...args,games:started}),null);
 const one=games();one[star.nflTeam].kickoff=NOW/1000-60;const kept=bestLineup({...args,games:one});assert.ok(!kept?.start.includes(star.id));
 // MFL locks a player, not a slot (B4): everyone who has started stays a starter, in a spot he fits, and is shown in another one only when that lets a better player in.
 const lockedIn=Object.entries(draft).filter(([,id])=>byId.get(id).nflTeam===star.nflTeam);assert.ok(kept&&lockedIn.length>5);for(const [,id] of lockedIn){const at=Object.keys(kept.slots).find(k=>kept.slots[k]===id);assert.ok(at&&SLOTS.find(s=>s.key===at).allowed.includes(byId.get(id).pos),id);assert.ok(!kept.sit.includes(id));}
 assert.deepEqual(lockedIn.filter(([k,id])=>kept.slots[k]!==id).map(([k])=>SLOTS.find(s=>s.key===k).slot),['Def flex'],'one started lineman is shown at DL instead of Def flex, so a better defensive back can start');
 assert.equal(bestLineup({...args,games:null}),null);assert.equal(bestLineup({...args,projected:()=>null}),null,'no projections, no suggestion');
});
test('highest projected lineup: fills an empty spot and replaces a starter who is out, even for fewer points; never starts someone listed out, and a doubtful player counts in full',()=>{
 const players=squad(),draft=start(players),was=Object.values(draft),byId=new Map(players.map(p=>[p.id,p])),bench=players.filter(p=>!was.includes(p.id)),args=(over={})=>({slots:SLOTS,draft,players,games:games(),week:16,projected:id=>was.includes(id)?9:1,now:NOW,...over});
 assert.equal(bestLineup(args()),null);
 const db=was.find(id=>byId.get(id).pos==='DB'),swap=bestLineup(args({injury:id=>id===db?'Out':null}));
 assert.ok(swap.sit.includes(db));assert.equal(swap.safer,1);assert.ok(swap.gain<0,'fewer points, but legal');
 const others=bench.filter(p=>['DL','LB','DB'].includes(p.pos)).map(p=>p.id),stuck=bestLineup(args({injury:id=>id===db?'Out':others.includes(id)?'Out':null}));
 assert.ok(!stuck?.start.some(id=>others.includes(id)),'nobody else to replace him: no one listed out is proposed');
 const risk=bestLineup(args({injury:id=>id===db?'Out':others.includes(id)?'Doubtful':null}));assert.ok(risk.sit.includes(db)&&risk.start.some(id=>others.includes(id)),'a doubtful player may play, so he replaces one who is listed out');
 const key=SLOTS.find(s=>s.allowed.join()==='LB').key,short={...draft,[key]:null},gone=draft[key],full=bestLineup(args({draft:short,projected:id=>id===gone||was.includes(id)?9:null,injury:id=>id===gone?'IR-R':null}));
 assert.equal(full.fills,1);assert.ok(!full.start.includes(gone));assert.equal(Object.values(full.slots).filter(Boolean).length,SLOTS.length);
 assert.ok(bestLineup(args({projected:id=>id===bench[0].id?30:was.includes(id)?9:1,injury:()=>'Questionable'})).start.includes(bench[0].id),'questionable players still count');
});
// ---------- live ----------
const ready=data=>({state:'ready',data,readAt:Date.parse('2026-12-29T15:00:00Z')});
const many=(over={})=>({...Object.fromEntries(Array.from({length:900},(_,i)=>[String(5000+i),i%30])),...over});
test('live projections replace the saved ones only for the week being played; a bad or failed read changes nothing and never blames the update',()=>{
 const s=league(),good=overlay(s,{projections:ready({week:16,players:many({1:20.1})})});assert.equal(good.projections.rows.find(r=>r.playerId==='1').points,20.1);assert.equal(good.projections.readAt,ready().readAt);assert.equal(playerIndex(good).byId.get('1').projected,20.1);assert.equal(good.notUpdated.projections,undefined);
 for(const r of [ready({week:17,players:many()}),ready({week:16,players:{1:5}}),ready({week:16,players:many({1:'5'})}),{state:'failed',data:null}]){const x=overlay(s,{projections:r});assert.deepEqual(x.projections,s.projections);assert.equal(x.notUpdated.projections,undefined);}
});
test('the page asks for these two reads only when the site offers them',async()=>{
 const built=league(),asked=[],load=async(name,args)=>{asked.push(name+(args?.week?':'+args.week:''));return name==='games'?ready({week:16,teams:{},lastCompleteWeek:16}):{state:'failed',data:null};};
 const go=async offered=>{asked.length=0;return createFinished({built,load,offered}).read(true);};
 let r=await go([]);assert.ok(!asked.some(a=>/allScores|projections/.test(a)));assert.equal(r.allScores,undefined);
 r=await go(['allScores','projections']);assert.ok(asked.includes('allScores:16'));assert.ok(asked.includes('projections:17'));assert.ok(r.allScores[16]);
});
