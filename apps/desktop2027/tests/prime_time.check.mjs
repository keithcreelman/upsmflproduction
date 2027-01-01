// Prime Time's engine: points for each play, our count beside MFL's, what a play did to the league, the drawings, and this week from MFL's scores alone.
// The replay is a real finished week; what it should add up to comes from MFL's final scores in the same file, never from the engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readPrimeReplay,primeReplayModule} from '../scripts/lib/prime_replay_snapshot.mjs';
import {PRIME_REPLAY_PIN} from '../scripts/lib/prime_replay_pin.mjs';
import {createReplay,arrivals,savedPlays,setReplayBook} from '../src/plays/replay.js';
import {createLedger,CONFIRM_BY,HOLD} from '../src/plays/ledger.js';
import {createWorld} from '../src/plays/world.js';
import {drawingOf,drawingWords} from '../src/plays/drawing.js';
import {featured,weigh,SIGNIFICANT,milestones,alertOf,ALL_PLAY_FROM} from '../src/plays/moments.js';
import {playProblem,provider} from '../src/plays/provider.js';
import {byKind} from '../src/plays/words.js';
import {card} from '../src/plays/accuracy.js';
import {gameDayWeek} from './browser/game_day_week.mjs';
import {overlay} from '../src/live/overlay.js';
import {weekModel} from '../src/components/game_day/week_model.js';
import {liveWorld,forgetLive} from '../src/components/game_day/prime/live.js';
const book=readPrimeReplay(),close=(a,b)=>Math.abs(a-b)<.051,end=()=>{const r=createReplay(book);return r.go(r.to);};
// a tackle is worth 1.3 and an assisted one 0.8 to a linebacker here
const RULES=[{pos:['LB'],ev:'TK',lo:0,hi:99,pts:'*1.3',th:0},{pos:['LB'],ev:'AS',lo:0,hi:99,pts:'*0.8',th:0},{pos:['RB'],ev:'RY',lo:-99,hi:999,pts:'*0.1',th:0},{pos:['RB'],ev:'RS',lo:0,hi:99,pts:'6',th:0},{pos:['RB'],ev:'FL',lo:0,hi:99,pts:'*-2',th:0}];
const ledger=()=>createLedger({rules:RULES,positionOf:id=>id==='1'?'LB':'RB'});

test('the week played back ends on MFL’s own final scores for all twelve teams, with nothing left unexplained',()=>{
 const w=end(),finals=Object.assign({},...Object.values(book.games).map(g=>g.finals)),sums={};for(const [id,[, , ,team,starts]] of Object.entries(book.people))if(starts&&finals[id]!==undefined)sums[team]=(sums[team]??0)+Math.round(finals[id]*10);
 const table=w.table();assert.equal(table.length,12);for(const t of table)assert.ok(close(t.points,sums[t.id]/10),t.id+' '+t.points+' is not '+sums[t.id]/10);
 assert.deepEqual(w.exceptions(),[]);assert.ok(table.every((t,i)=>i===0||table[i-1].points>=t.points));
 // our own count, before MFL's final number is used, is the same for every player
 for(const id of Object.keys(book.people)){const ours=w.counted(id),theirs=finals[id];if(ours!==null&&theirs!==undefined)assert.ok(close(ours,theirs),book.people[id][0]);}
});
test('every play in the saved week has the shape a provider must give, and none carries a feed’s own sentence',()=>{
 const plays=arrivals(book).filter(e=>e[1]==='play').map(e=>e[2]);assert.ok(plays.length>1500);for(const p of plays)assert.equal(playProblem(p),null,p.id);
 assert.ok(!/"desc"|\. \(|yards? \(/.test(JSON.stringify(book)));assert.equal(provider(),null);
 assert.match(playProblem({...plays[0],kind:'flea flicker'}),/kind/);assert.match(playProblem({...plays[0],yl:120}),/field/);assert.match(playProblem({...plays[0],credits:[['x','TK',1]]}),/credit/);assert.match(playProblem({...plays[0],at:null}),/time/);
});
test('a play counts the moment it is read, and MFL catching up is silent',()=>{
 const L=ledger();L.official('1',0,0);L.play('1','a',1,[['TK',1]],100);assert.equal(L.points('1'),1.3);L.play('1','b',2,[['AS',1]],130);assert.equal(L.points('1'),2.1);
 L.official('1',1.3,280);assert.equal(L.points('1'),2.1);L.tick(400);assert.deepEqual(L.exceptions(),[]);
 L.official('1',2.1,420);assert.equal(L.points('1'),2.1);L.tick(5000);assert.deepEqual(L.exceptions(),[]);
});
test('several plays in one MFL update, and MFL ahead of the plays, are never counted twice',()=>{
 const L=ledger();L.official('1',0,0);for(const [i,t] of [[1,10],[2,20],[3,30]])L.play('1','p'+i,i,[['TK',1]],t);L.official('1',3.9,200);assert.equal(L.points('1'),3.9);assert.deepEqual(L.exceptions(),[]);
 const M=ledger();M.official('1',0,0);M.official('1',1.3,50);assert.equal(M.points('1'),1.3);M.play('1','a',1,[['TK',1]],80);assert.equal(M.points('1'),1.3);M.tick(4000);assert.deepEqual(M.exceptions(),[]);
});
test('points MFL hasn’t shown after ten minutes are flagged, and the flag clears by itself',()=>{
 const L=ledger();L.official('1',0,0);L.play('1','a',1,[['TK',1]],100);L.tick(100+CONFIRM_BY-1);assert.deepEqual(L.exceptions(),[]);L.tick(100+CONFIRM_BY);assert.deepEqual(L.exceptions().map(e=>[e.kind,e.by]),[['late',-1.3]]);assert.equal(L.points('1'),1.3);
 L.official('1',1.3,900);L.tick(901);assert.deepEqual(L.exceptions(),[]);
});
test('a different number from MFL waits, then is used and flagged; the next play adds to it once',()=>{
 const L=ledger();L.official('1',0,0);L.play('1','a',1,[['TK',1]],100);L.official('1',.8,200);L.tick(200+HOLD-1);assert.deepEqual(L.exceptions(),[]);L.tick(200+HOLD);
 assert.deepEqual(L.exceptions().map(e=>[e.kind,e.ours,e.official,e.by]),[['different',1.3,.8,-.5]]);assert.equal(L.points('1'),.8);L.play('1','b',2,[['AS',1]],400);assert.equal(L.points('1'),1.6);L.official('1',1.6,500);assert.equal(L.points('1'),1.6);
 assert.equal(L.exceptions()[0].kind,'different');L.play('1','a',1,[['AS',1]],600);L.official('1',1.6,601);assert.deepEqual(L.exceptions(),[],'our play was corrected and the two agree');
});
test('once a game is final MFL’s number is the one shown, and a difference goes to the commissioner’s list',()=>{
 const L=ledger();L.official('1',0,0);L.play('1','a',1,[['TK',1]],100);L.official('1',.8,5000);L.finish('1',5000);assert.equal(L.points('1'),.8);assert.deepEqual(L.exceptions().map(e=>[e.kind,e.ours,e.official]),[['review',1.3,.8]]);
 const M=ledger();M.official('1',2.6,0);M.finish('1',1);assert.equal(M.exceptions()[0].kind,'review','points with no play behind them');assert.equal(M.points('1'),2.6);
 assert.equal(ledger().points('9'),null,'nobody asked about is unknown, not zero');
});
test('a play changed on review keeps its first score, and the correction says first, now and the difference',()=>{
 const r=createReplay(book),w=r.go(r.to),fix=w.items().filter(i=>i.kind==='correction');assert.equal(fix.length,1);const [x]=fix[0].what;assert.deepEqual([w.people[x.id].name,x.was,x.now,x.change,fix[0].why],['Jahmyr Gibbs',.7,-1.5,-2.2,'review']);assert.equal(fix[0].what.length,1,'nobody else’s points changed');
 const first=w.item(fix[0].of);assert.equal(first.credits.find(c=>c.id===x.id).points,.7);assert.equal(first.changed,fix[0].at);
 const lead=fix[0].impact.teams.find(t=>t.id===w.people[x.id].franchise);assert.ok(close(lead.now-lead.was,-2.2));
});
test('going back in time and forward again gives the same week',()=>{const r=createReplay(book);const a=JSON.stringify(r.go(r.from+90000).table());r.go(r.to);assert.equal(JSON.stringify(r.go(r.from+90000).table()),a);});
test('only plays with a known start, finish and side are drawn; the rest say what is missing',()=>{
 const p={kind:'punt',away:'LAC',home:'MIA',off:'LAC',yl:71,kick:53,fair:true};const d=drawingOf(p);assert.deepEqual([d.los,d.steps[0].b,d.land,d.within],[29,82,'The 18',20]);assert.equal(drawingWords(d,p),'Punt from the LAC 29 to the MIA 18, a fair catch.');
 assert.deepEqual([1,5,6,10,11,20,21].map(n=>drawingOf({...p,kick:71-n}).within),[5,5,10,10,20,20,null]);assert.equal(drawingOf({...p,touchback:true}).land,'Touchback');
 const why=(x,re)=>assert.match(drawingOf({...p,...x}).why,re);why({kick:null},/distance/);why({yl:null},/started/);why({blocked:true},/blocked/);why({wiped:true},/penalty/);why({kind:'interception',air:null},/intercepted/);why({kind:'incomplete',air:12,side:null},/thrown/);why({kind:'run',yards:null},/yards/);why({kind:'sack',yards:null},/yards lost/);why({kind:'run',yards:90},/don’t agree/);why({kind:'extra point'},/Tries/);
 const pass={kind:'pass',away:'A',home:'B',off:'B',yl:20,yards:9,air:5,side:'left',down:1,dist:10};const q=drawingOf(pass);assert.deepEqual([q.los,q.first,q.steps.map(s=>[s.k,s.a,s.b])],[20,10,[['pass',20,15],['run',15,11]]]);
 const plain=drawingOf({...pass,side:null});assert.match(plain.note,/side/);assert.equal(plain.steps.length,2);
 const back=drawingOf({kind:'run',away:'A',home:'B',off:'B',yl:50,yards:0,side:'middle',td:true,lost:true});assert.equal(back.td,undefined);assert.match(drawingWords(back,{away:'A',home:'B',kind:'run'}),/returned for a touchdown.*doesn’t give the path/);
});
test('a routine tackle that changes who leads a semifinal late outranks a touchdown in a game nobody can lose',()=>{
 const people={1:{name:'Tackler',pos:'LB',team:'KC',franchise:'0001',starter:true},2:{name:'Runner',pos:'RB',team:'SF',franchise:'0003',starter:true},3:{name:'Late',pos:'RB',team:'KC',franchise:'0002',starter:true},4:{name:'Far',pos:'RB',team:'SF',franchise:'0004',starter:true}};
 const w=createWorld({week:16,teams:['0001','0002','0003','0004'],pairs:[{a:'0001',b:'0002',label:'Semifinal',playoff:true},{a:'0003',b:'0004',label:null,playoff:false}],people,games:[{id:'SF-KC',away:'SF',home:'KC',kickoff:0}],rules:RULES,base:{'0001':150,'0002':151,'0003':200,'0004':100}});
 const at=(id,seq,extra)=>({id,game:'SF-KC',seq,at:10,q:4,clock:'2:00',kind:'run',off:'SF',away:'SF',home:'KC',...extra});
 const tackle=w.play(at('t',1,{credits:[['1','TK',1]]}),50),score=w.play(at('s',2,{td:true,credits:[['2','RS',5],['2','RY',5]]}),60);
 assert.equal(tackle.impact.pairs[0].taken,'0001');assert.ok(tackle.weight>score.weight,tackle.weight+' against '+score.weight);assert.equal(featured(w.items(),61),tackle);
 const plain=w.play(at('u',3,{credits:[['1','AS',1]]}),70);assert.ok(plain.weight<SIGNIFICANT,'a routine play is never the big one');assert.equal(plain.weight,weigh(plain));
});
test('a player’s points by kind add up to his total, and every kind to its own plays',()=>{
 const w=end();for(const id of Object.keys(book.people)){const plays=w.playsOf(id);if(!plays.length)continue;const kinds=byKind(plays);assert.ok(Math.abs(kinds.reduce((n,k)=>n+k.points,0)-w.counted(id))<.051,book.people[id][0]);for(const k of kinds)assert.ok(Math.abs(k.plays.reduce((n,x)=>n+x.points,0)-k.points)<.051);}
});
test('saved plays answer for the saved week only',async()=>{
 setReplayBook(book);const id=Object.keys(book.people).find(x=>book.people[x][0]==='Jahmyr Gibbs'),s=await savedPlays({playerId:id,season:2026,week:16});assert.ok(close(s.ours,s.official));assert.ok(s.plays.length>10);
 assert.equal(await savedPlays({playerId:id,season:2026,week:15}),null);assert.equal(await savedPlays({playerId:id,season:2025,week:16}),null);assert.equal(await savedPlays({playerId:'1',season:2026,week:16}),null);
});
test('the source has no saved week, and a changed capture is refused',()=>{
 assert.match(readFileSync(new URL('../src/data/prime_replay.js',import.meta.url),'utf8'),/PRIME_REPLAY_TEXT = null;/);assert.throws(()=>readPrimeReplay({...PRIME_REPLAY_PIN,sha256:'0'.repeat(64)}),/refused/);assert.match(primeReplayModule({a:"it's"}),/^export const PRIME_REPLAY_TEXT = '\{"a":"it\\'s"\}';\n$/);
});
test('live with no play feed: a change in MFL’s score is shown as exactly that, and no play is named',()=>{
 forgetLive();const ready=(data,readAt)=>({state:'ready',data,readAt}),at=change=>{const w=gameDayWeek({stage:'live',opponents:1});change?.(w);const snapshot=overlay(w.s,{liveScores:w.liveRead,games:ready(w.reads.games,w.now),injuries:ready({players:Object.fromEntries(Array.from({length:120},(_,i)=>['x'+i,{}]))},w.now)});return {w,model:weekModel({snapshot,week:w.week,rosters:w.reads.rosters,games:w.reads.games,now:w.now})};};
 const one=at(),world=liveWorld(one.model,null);assert.equal(world.items().length,0,'the first read is where we start, not news');for(const t of one.model.teams)assert.ok(close(world.table().find(x=>x.id===t.id).points,t.points??0),t.id);
 let who;const two=at(w=>{const t=w.liveRead.data.games.flat()[0],p=t.players.find(p=>p.starter&&p.points!==null);who=p.id;p.points=Math.round((p.points+3.1)*10)/10;t.score=Math.round((t.score+3.1)*10)/10;w.liveRead.readAt+=30000;}),same=liveWorld(two.model,null);assert.equal(same,world);
 const [item]=world.items();assert.equal(world.items().length,1);assert.equal(item.kind,'change');assert.equal(item.play,undefined);assert.equal(item.credits[0].id,who);assert.ok(close(item.credits[0].points,3.1));assert.match(item.credits[0].say,/^Up to /);assert.ok(close(item.impact.teams[0].now-item.impact.teams[0].was,3.1));
 liveWorld(two.model,null);assert.equal(world.items().length,1,'the same read twice is one change');assert.deepEqual(world.exceptions(),[]);
});

// ---------- found by the independent review of December 30, 2026 ----------
const BONUS=[...RULES,{pos:['RB'],ev:'RY',lo:100,hi:999,pts:'3',th:0}],FOUR={1:{name:'Tackler',pos:'LB',team:'KC',franchise:'0001',starter:true},2:{name:'Runner',pos:'RB',team:'SF',franchise:'0003',starter:true},3:{name:'Late',pos:'RB',team:'KC',franchise:'0002',starter:true},4:{name:'Far',pos:'RB',team:'SF',franchise:'0004',starter:true},5:{name:'Bench',pos:'LB',team:'KC',franchise:'0001',starter:false}};
const four=(base={},rules=BONUS)=>createWorld({week:16,teams:['0001','0002','0003','0004'],pairs:[{a:'0001',b:'0002',label:null,playoff:false},{a:'0003',b:'0004',label:null,playoff:false}],people:FOUR,games:[{id:'SF-KC',away:'SF',home:'KC',kickoff:0}],rules,base});
const made=(id,seq,credits,extra={})=>({id,game:'SF-KC',seq,at:10,q:4,clock:'2:00',kind:'run',off:'SF',away:'SF',home:'KC',credits,...extra}),teamOf=(w,id)=>w.table().find(t=>t.id===id);
test('MFL ahead of the plays: the score never drops and never counts a play twice, however long the plays take',()=>{
 for(const wait of [10,HOLD+80]){const L=ledger();L.official('1',0,0);L.official('1',3.9,50);L.tick(50+wait);const seen=[L.points('1')];for(const i of [1,2,3]){L.play('1','p'+i,i,[['TK',1]],50+wait+i,10*i);seen.push(L.points('1'));}assert.deepEqual(seen,[3.9,3.9,3.9,3.9]);assert.deepEqual(L.exceptions(),[]);}
 const M=ledger();M.official('1',0,0);M.official('1',3.9,50);M.tick(300);M.play('1','p1',1,[['TK',1]],310,20);M.tick(5000);assert.equal(M.points('1'),3.9,'the rest never came');assert.equal(M.exceptions()[0].kind,'different');
 M.play('1','p9',9,[['AS',1]],5100,5090);assert.equal(M.points('1'),4.7,'a play from after MFL’s number is new');M.official('1',4.7,5200);assert.equal(M.points('1'),4.7);
});
test('an interruption with MFL moving on: the plays that come back are already in its number',()=>{
 const L=ledger();L.official('1',0,0);L.official('1',1.3,50);L.tick(200);L.official('1',2.6,300);L.tick(301);const seen=[L.points('1')];L.play('1','a',1,[['TK',1]],400,20);seen.push(L.points('1'));L.play('1','b',2,[['TK',1]],401,250);seen.push(L.points('1'));assert.deepEqual(seen,[2.6,2.6,2.6]);L.play('1','c',3,[['AS',1]],500,480);assert.equal(L.points('1'),3.4);
});
test('a correction counts at once even when MFL still has the first version, and is late only after ten minutes',()=>{
 const L=ledger();L.official('1',0,0);L.play('1','a',1,[['TK',1]],100);L.official('1',1.3,200);L.play('1','a',1,[['AS',1]],300,100);assert.equal(L.points('1'),.8);L.play('1','b',2,[['TK',1]],330,320);assert.equal(L.points('1'),2.1);L.tick(300+CONFIRM_BY-1);assert.deepEqual(L.exceptions(),[]);L.tick(300+CONFIRM_BY);assert.equal(L.exceptions()[0].kind,'late');L.official('1',2.1,1000);L.tick(1001);assert.deepEqual(L.exceptions(),[]);
});
test('the commissioner’s list: no number from MFL at the final is listed, and a difference MFL has since fixed is not',()=>{
 const w=four();w.play(made('a',1,[['1','TK',1]]),50);w.finish('SF-KC',{},900);assert.deepEqual(w.exceptions().map(e=>[e.id,e.kind,e.official,e.ours]),[['1','review',null,1.3]]);assert.equal(w.points('1'),1.3);
 const L=ledger();L.play('1','a',1,[['TK',1]],10);L.official('1',.8,50);L.finish('1',60);assert.equal(L.exceptions().length,1);L.official('1',1.3,900);assert.deepEqual(L.exceptions(),[]);assert.equal(L.points('1'),1.3);
});
test('with a play feed, MFL being behind never takes a play back from a team',()=>{const w=four();w.play(made('a',1,[['1','TK',1]]),50);w.scores({1:0},60,{'0001':0,'0002':0,'0003':0,'0004':0});assert.equal(w.points('1'),1.3);assert.equal(teamOf(w,'0001').points,1.3);});
test('the weekly high: drawing level is said as level, and the pass after it is still news',()=>{
 const w=four({'0001':98.7,'0002':100,'0003':50,'0004':40}),level=w.play(made('a',1,[['1','TK',1]]),50),past=w.play(made('b',2,[['1','AS',1]]),60);assert.deepEqual([level.impact.high.id,level.impact.high.over,level.impact.high.level],['0001','0002',true]);assert.deepEqual([past.impact.high.id,past.impact.high.over,past.impact.high.level,past.impact.high.points],['0001','0002',false,100.8]);
});
test('a team caught level that scores again has not taken the lead from anybody; the other team would have',()=>{
 const start=()=>{const w=four({'0001':101.3,'0002':100,'0003':150,'0004':40});assert.equal(w.play(made('a',1,[['3','RY',13]]),50).impact.pairs[0].tied,true);return w;};
 assert.equal(start().play(made('b',2,[['1','AS',1]]),60).impact.pairs[0].taken,null);assert.equal(start().play(made('b',2,[['3','RY',1]]),60).impact.pairs[0].taken,'0002');
});
test('a correction says every number: first, then, now, and a yardage bonus it moved on a later play',()=>{
 const w=four();w.play(made('a',1,[['2','RY',7]]),50);w.play(made('a',1,[['2','RY',7],['2','FL',1]],{review:true}),60);w.play(made('a',1,[['2','RY',7]],{review:true}),70);const [x]=w.items().at(-1).what;assert.deepEqual([x.first,x.was,x.now,x.change,x.total],[.7,-1.3,.7,2,2]);
 const b=four();b.play(made('a',1,[['2','RY',98]]),50);b.play(made('b',2,[['2','RY',4]]),60);const before=teamOf(b,'0003').points;b.play(made('a',1,[['2','RY',95]],{review:true}),70);const fix=b.items().at(-1);assert.deepEqual([fix.what[0].change,fix.what[0].total],[-.3,-3.3]);assert.ok(close(teamOf(b,'0003').points-before,fix.what[0].total));assert.equal(b.item('b').changed,70,'the later play is marked too');
});
test('an overturned touchdown leaves the big spot to its correction, and a change to the bench alone never takes it',()=>{
 const w=four({'0001':50,'0002':60,'0003':70,'0004':40});w.play(made('td',1,[['2','RS',5],['2','RY',5]],{td:true}),50);w.play(made('td',1,[],{wiped:true,review:true}),95);assert.equal(featured(w.items(),100).kind,'correction');
 const b=four();b.play(made('td',1,[['2','RS',5],['5','AS',1]],{td:true}),50);b.play(made('td',1,[['2','RS',5],['5','TK',1]],{td:true,review:true}),70);const fix=b.items().at(-1);assert.equal(fix.kind,'correction');assert.equal(fix.significant,false);
});
test('an older play that arrives late never turns the NFL game back, and one after the final adds no time',()=>{
 const w=four();w.play(made('n',5,[['1','TK',1]],{awayScore:20,homeScore:17}),50);w.play(made('o',2,[['1','TK',1]],{q:2,clock:'9:00',awayScore:7,homeScore:0}),60);const g=w.games()[0];assert.deepEqual([g.q,g.clock,g.awayScore,g.homeScore],[4,'2:00',20,17]);assert.equal(w.points('1'),2.6);w.finish('SF-KC',{1:2.6},70);w.play(made('z',6,[['1','TK',1]]),80);assert.equal(w.games()[0].left,0);
});
test('a score nobody has read is unknown, never 0, and nobody beats it; a player who leaves keeps his name',()=>{
 const w=four({'0001':null,'0002':10,'0003':20,'0004':5},null),t=teamOf(w,'0001');assert.deepEqual([t.points,t.rank,t.allPlay],[null,null,null]);assert.deepEqual(teamOf(w,'0003').allPlay,{w:2,l:0,t:0});assert.equal(w.table().at(-1).id,'0001');
 const gone={...FOUR};delete gone[1];w.lineup(gone);assert.equal(w.people[1].name,'Tackler');assert.deepEqual(w.startersOf('0001'),[]);
});
test('punts: into the end zone and run out is no great punt, and what happened on the return is said',()=>{
 const p={kind:'punt',away:'LAC',home:'MIA',off:'LAC',yl:52,kick:55,ret:20},d=drawingOf(p);assert.deepEqual([d.land,d.within],['End zone',null]);assert.equal(drawingWords(d,p),'Punt from the LAC 48 to the MIA end zone. Returned to the MIA 17.');
 const say=x=>{const q={...p,kick:40,...x};return drawingWords(drawingOf(q),q);};assert.match(say({lost:true}),/lost on the return\.$/);assert.match(say({td:true,ret:88}),/Touchdown\.$/);assert.match(say({lost:true,td:true}),/lost on the return, and the play ended in a touchdown/);
});
test('a team with no opponent has its live score like everyone else',()=>{
 forgetLive();const w=gameDayWeek({stage:'live',opponents:1}),d=w.liveRead.data,g=d.games.find(g=>g.some(t=>t.id===w.me)),mine=g.find(t=>t.id===w.me);d.games=d.games.filter(x=>x!==g);d.withoutOpponent=[...g];w.s.postseason.upcoming=w.s.postseason.upcoming.filter(x=>![x.franchiseA,x.franchiseB].includes(w.me));
 const ready=data=>({state:'ready',data,readAt:w.now}),snapshot=overlay(w.s,{liveScores:w.liveRead,games:ready(w.reads.games)}),model=weekModel({snapshot,week:w.week,rosters:w.reads.rosters,games:w.reads.games,now:w.now});assert.equal(snapshot.liveWeek.teams.length,12);assert.equal(model.team(w.me).points,mine.score);assert.equal(liveWorld(model,null).table().find(t=>t.id===w.me).points,mine.score);
});
test('a score that moves because of MFL and not a play is listed as only that, once, and the list always adds up to the score',()=>{
 const sum=(w,id)=>Math.round(w.items().reduce((n,i)=>n+(i.kind==='change'?i.credits:i.kind==='correction'?i.what.map(x=>({...x,points:x.total})):i.credits).filter(c=>c.id===id).reduce((m,c)=>m+c.points,0),0)*10)/10;
 const w=four();w.play(made('a',1,[['1','TK',1]]),50);w.play(made('b',2,[['1','TK',1]]),60);w.scores({1:2.1},100);w.tick(150);assert.equal(w.items().length,2,'it may still catch up');w.tick(100+HOLD);assert.equal(w.points('1'),2.1);let i=w.items().at(-1);assert.deepEqual([i.kind,i.credits[0].points,i.play],['change',-.5,undefined]);w.tick(400);assert.equal(w.items().length,3);
 w.scores({1:2.6},500);i=w.items().at(-1);assert.deepEqual([i.kind,i.credits[0].points,w.points('1')],['change',.5,2.6]);assert.equal(sum(w,'1'),2.6);
 const v=four();v.scores({1:1.3},50);v.play(made('a',1,[['1','TK',1]]),70);v.tick(900);assert.deepEqual(v.items().map(i=>i.kind),['play'],'the play explained it');assert.equal(sum(v,'1'),1.3);
 const f=four();f.play(made('a',1,[['1','TK',1]]),50);f.finish('SF-KC',{1:.8},90);assert.deepEqual([f.items().at(-1).kind,f.items().at(-1).credits[0].points,f.points('1')],['change',-.5,.8]);assert.equal(teamOf(f,'0001').points,.8);
});

// ---------- found by the second independent review of December 30, 2026 ----------
/** Adds up what the list says for a player; a change a play has since explained counts only for what is left of it. */
const listSum=(w,id)=>Math.round(w.items().reduce((n,i)=>n+(i.kind==='correction'?i.what.map(x=>({id:x.id,points:x.total})):i.credits.map(c=>({id:c.id,points:c.left??c.points}))).filter(c=>c.id===id).reduce((m,c)=>m+c.points,0),0)*10)/10,SACKS=[...BONUS,{pos:['LB'],ev:'SK',lo:0,hi:99,pts:'*4',th:0}],week4=(base={})=>four(base,SACKS),at=(id,seq,when,credits,x={})=>({...made(id,seq,credits,x),at:when});
test('MFL two plays ahead of the feed: the late play takes the place of points already shown, at once',()=>{
 const w=week4(),seen=[];w.scores({1:0},0);w.scores({1:4},210);w.scores({1:6.6},330);w.tick(335);seen.push(w.points('1'));w.play(at('s',1,205,[['1','SK',1]]),425);seen.push(w.points('1'),teamOf(w,'0001').points);w.tick(460);w.play(at('t',2,300,[['1','TK',1]]),572);seen.push(w.points('1'));w.play(at('u',3,310,[['1','TK',1]]),573);seen.push(w.points('1'));assert.deepEqual(seen,[6.6,6.6,6.6,6.6,6.6]);assert.equal(listSum(w,'1'),6.6);
 const v=week4(),got=[];v.scores({1:0},0);for(const [t,k,x] of [[240,'s',4],[300,'s',5.3],[310,'p',at('a',1,235,[['1','SK',1]])],[360,'s',6.1],[363,'p',at('b',2,290,[['1','TK',1]])],[406,'p',at('c',3,340,[['1','AS',1]])]]){v.tick(t);if(k==='s')v.scores({1:x},t);else v.play(x,t);got.push(v.points('1'));}assert.deepEqual(got,[4,5.3,5.3,6.1,6.1,6.1]);
});
test('two thousand made-up games with MFL ahead or behind: never too high, never dropping, and the list adds up',()=>{
 const V={TK:1.3,AS:.8,SK:4},r1=n=>Math.round(n*10)/10;let seed;const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
 for(const [feed,mfl] of [[[5,40],[60,300]],[[60,110],[5,60]],[[5,110],[5,110]]])for(let g=1;g<=667;g++){
  seed=g*7919+17;for(let i=0;i<5;i++)rnd();const w=week4(),plays=[],n=3+Math.floor(rnd()*7);let t=100,last=0,vis=0;for(let i=0;i<n;i++){t+=30+Math.floor(rnd()*120);const ev=['TK','AS','SK','TK'][Math.floor(rnd()*4)];last=Math.max(last,t+feed[0]+Math.floor(rnd()*(feed[1]-feed[0])));vis=Math.max(vis,t+mfl[0]+Math.floor(rnd()*(mfl[1]-mfl[0])));plays.push({i,t,ev,v:V[ev],here:last,vis});}
  const ev=[[50,0,0]];for(const p of plays)ev.push([p.here,1,p]);let was=0;for(let k=60;k<t+800;k+=30){const c=r1(plays.filter(p=>p.vis<=k).reduce((a,p)=>a+p.v,0));if(c!==was){ev.push([k,0,c]);was=c;}}ev.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);let shown=0;
  for(const [k,kind,x] of ev){w.tick(k);if(kind)w.play(at('p'+x.i,x.i,x.t,[['1',x.ev,1]]),k);else w.scores({1:x},k);const p=w.points('1'),truth=r1(plays.filter(q=>q.t<=k).reduce((a,q)=>a+q.v,0));assert.ok(p<=truth+.05&&p>=shown-.05,'game '+g+' at '+k+': '+p+' after '+shown+', truly '+truth);shown=p;}
  for(let k=t;k<t+1500;k+=60)w.tick(k);const all=r1(plays.reduce((a,p)=>a+p.v,0));assert.equal(w.points('1'),all);assert.equal(listSum(w,'1'),all);assert.deepEqual(w.exceptions(),[]);
 }
});
test('taking away a player’s only play takes its points away, whatever MFL has by then',()=>{
 const td={td:true},gone={wiped:true,review:true},run=(before,after)=>{const w=week4({'0003':70});before(w);w.play(at('td',1,45,[['2','RS',5]],td),50);after(w);return w;};
 const none=run(()=>{},w=>w.play(at('td',1,45,[],gone),95));assert.deepEqual([none.points('2'),teamOf(none,'0003').points],[0,70],'MFL has said nothing');
 const had=run(w=>w.scores({2:0},0),w=>{w.scores({2:6},80);w.play(at('td',1,45,[],gone),95);w.tick(400);});assert.equal(had.points('2'),0,'MFL still has it');had.scores({2:0},420);had.tick(900);assert.equal(had.items().length,2,'MFL catching up is not a second change');
 const late=run(w=>w.scores({2:0},0),w=>{w.play(at('td',1,45,[],gone),95);w.scores({2:6},120);w.tick(200);});assert.equal(late.points('2'),0,'MFL counts it after we know it is gone');
 const other=run(()=>{},w=>w.play(at('td',1,45,[['4','RS',5]],{...td,review:true}),95));assert.deepEqual(['0003','0004'].map(t=>teamOf(other,t).points),[70,6],'and it is only one team’s');
});
test('a change is listed once: the play or correction behind it marks it explained, and what we started from is never news',()=>{
 const w=week4();w.scores({1:0},0);w.scores({1:4},100);w.tick(225);assert.equal(w.items()[0].why,'matched');w.play(at('s',1,90,[['1','SK',1]]),230);assert.deepEqual(w.items()[0].explained.map(x=>[x.by,x.points]),[['s',4]]);assert.equal(listSum(w,'1'),4);
 const b=week4();b.scores({1:9.3},1000);b.tick(1300);assert.deepEqual(b.items(),[],'where we came in');for(const [i,e] of [[1,'SK'],[2,'SK'],[3,'TK']])b.play(at('p'+i,i,i*100,[['1',e,1]]),1300+i);b.tick(2000);assert.deepEqual([b.items().length,b.points('1')],[3,9.3]);
 const c=week4();c.play(at('a',1,80,[['1','SK',1]]),90);c.scores({1:4},200);c.finish('SF-KC',{1:4},300);c.play(at('a',1,80,[],{wiped:true,review:true}),400);assert.equal(c.points('1'),4,'final: MFL’s number');c.scores({1:0},500);assert.deepEqual([c.items().length,c.points('1')],[2,0]);
 const y=week4();y.scores({2:0},0);y.play(at('a',1,80,[['2','RY',98]]),90);y.play(at('b',2,140,[['2','RY',4]]),150);y.scores({2:13.2},300);y.play(at('a',1,80,[['2','RY',95]],{review:true}),360);assert.equal(y.points('2'),9.9,'a bonus on a later play goes too');y.scores({2:9.9},500);y.tick(900);assert.equal(y.items().length,3);
});
test('a team that hasn’t started is not ranked and beats nobody, as on the Scoreboard; one left alone at the top is said to be',()=>{
 const w=createWorld({week:16,teams:['0001','0002','0003','0004'],pairs:[],people:{1:FOUR[1],3:{...FOUR[3],team:'DEN'}},games:[{id:'SF-KC',away:'SF',home:'KC',kickoff:0},{id:'LV-DEN',away:'LV',home:'DEN',kickoff:9e9}],base:{'0001':150,'0002':0,'0003':null,'0004':150}});assert.deepEqual(['0001','0002','0003','0004'].map(t=>[teamOf(w,t).rank,teamOf(w,t).allPlay]),[[1,{w:0,l:0,t:1}],[null,null],[null,null],[1,{w:0,l:0,t:1}]]);
 const h=week4({'0001':96,'0002':100,'0003':50,'0004':40});h.play(at('a',1,5,[['1','SK',1]]),10);const fix=h.play(at('a',1,5,[['1','TK',1]],{review:true}),60);assert.deepEqual([fix.impact.high.id,fix.impact.high.kept],['0002',true]);
});

test('when a game ends our own count is put away before MFL’s last number is used, and the saved week’s counts all match',()=>{
 const w=end(),rows=w.record.rows('live'),c=card(rows);assert.ok(rows.length>300);assert.deepEqual([c.all.n,c.all.exact,c.noCount],[rows.length,rows.length,0]);
 const people={2:{name:'Runner',pos:'RB',team:'SF',franchise:'0003',starter:true}},x=createWorld({week:16,teams:['0003'],people,games:[{id:'SF-KC',away:'SF',home:'KC',kickoff:0}],rules:RULES});
 x.play({id:'a',game:'SF-KC',seq:1,at:10,kind:'run',off:'SF',away:'SF',home:'KC',credits:[['2','RY',40]]},50);x.finish('SF-KC',{2:9.4},9000);assert.equal(x.points('2'),9.4,'MFL’s is shown');assert.deepEqual(x.record.rows('live').map(r=>[r.ours,r.official]),[[4,9.4]],'and ours is still 4.0');
});

// one game, four starters on four teams, for the cases below
const small=(base={},people={1:{name:'Tackler',pos:'LB',team:'KC',franchise:'0001',starter:true},2:{name:'Runner',pos:'RB',team:'SF',franchise:'0003',starter:true}})=>createWorld({week:16,teams:['0001','0002','0003','0004'],people,games:[{id:'SF-KC',away:'SF',home:'KC',kickoff:0}],rules:RULES,base}),
 one=(id,seq,at,credits,x={})=>({id,game:'SF-KC',seq,at,q:2,clock:'2:00',kind:'run',off:'SF',away:'SF',home:'KC',credits,...x});
test('a corrected play that is delivered again stays as it was first listed, and the correction isn’t listed twice',()=>{
 for(const [after,change] of [[[['1','AS',1]],-.5],[[],-1.3]]){const w=small(),fixed=one('a',1,80,after,{review:true});w.play(one('a',1,80,[['1','TK',1]]),90);w.play(fixed,200);w.play({...fixed},230);w.play({...fixed},260);
  const [first,fix,...more]=w.items();assert.equal(more.length,0);assert.deepEqual(first.credits.map(c=>[c.id,c.points]),[['1',1.3]]);assert.deepEqual([fix.what[0].was,fix.what[0].change],[1.3,change]);assert.ok(close(first.credits[0].points+fix.what[0].change,w.points('1')));}
});
test('a milestone is said once, for the player who reached it, whoever gets him there: MFL, the play or an older play that came late',()=>{
 const run=n=>[['2','RY',n]],said=w=>w.items().flatMap(i=>milestones(i));
 const ahead=small();ahead.scores({2:0},0);ahead.play(one('a',1,50,run(280)),60);ahead.scores({2:32},200);ahead.tick(330);ahead.play(one('b',2,195,run(40)),400);assert.deepEqual(said(ahead),[{player:'2',points:30}]);
 const late=small();late.play(one('b',2,80,run(260)),60);late.play(one('a',1,50,run(50)),90);assert.deepEqual(said(late),[{player:'2',points:30}]);
 const back=small();back.play(one('a',1,50,run(310)),60);back.play(one('a',1,50,run(290),{review:true}),90);back.play(one('b',2,95,run(20)),100);assert.deepEqual(said(back),[{player:'2',points:30}]);
 const there=small();there.scores({2:35},0);there.play(one('b',2,95,run(10)),100);assert.deepEqual(said(there),[],'he was already past 30 when the page opened');
 const w=end(),all=said(w).map(m=>(m.player??m.team)+':'+m.points);assert.ok(all.length>5);assert.equal(new Set(all).size,all.length);
});
test('All-Play interrupts nobody while the week has hardly begun',()=>{const w=end();for(const id of [null,...w.teams])for(const i of w.items())if(alertOf(i,id)==='all-play')assert.ok(i.impact.progress>=ALL_PLAY_FROM);});
test('a game no play came from has no count of ours, never 0, and a correction MFL makes after the game is recorded',()=>{
 const w=small();w.scores({1:0,2:12.5},0);w.finish('SF-KC',{1:0,2:12.5},900);assert.deepEqual(w.record.rows('live').map(r=>r.ours),[null,null]);const c=card(w.record.rows('live'));assert.deepEqual([c.all.exact,c.noCount],[0,2]);
 w.scores({2:14.5},5000);assert.equal(w.record.rows('live').find(r=>r.id==='2').official,14.5);
 const fed=small();fed.play(one('a',1,50,[['2','RY',40]]),60);fed.finish('SF-KC',{1:0,2:4},900);assert.deepEqual(fed.record.rows('live').map(r=>[r.id,r.ours]).sort(),[['1',0],['2',4]],'his game was read, and he did nothing in it');
});
test('a team counts as started when MFL has started it, whatever the NFL clock says',()=>{
 const w=small();w.game('SF-KC',{away:'SF',home:'KC',state:'on'});w.scores({},10,{'0001':0,'0002':0,'0003':0,'0004':0},['0003']);assert.deepEqual(w.table().filter(r=>r.begun).map(r=>r.id),['0003']);
});
