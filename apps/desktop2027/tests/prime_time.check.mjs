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
import {featured,weigh,SIGNIFICANT} from '../src/plays/moments.js';
import {playProblem,provider} from '../src/plays/provider.js';
import {byKind} from '../src/plays/words.js';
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
