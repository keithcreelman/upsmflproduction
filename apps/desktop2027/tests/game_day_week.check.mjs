// One week of Game Day as every view reads it. The league and every number in it are made up (tests/browser/game_day_week.mjs); each expected answer is
// worked out here from those numbers, never copied from the page's own code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {gameDayWeek} from './browser/game_day_week.mjs';
import {overlay} from '../src/live/overlay.js';
import {weekModel,finishTotal,leftOutText,allPlay,against,sums,projectedPlace,stillToPlay,byUnit,placed} from '../src/components/game_day/week_model.js';
import {contextOf} from '../src/components/game_day/draft.js';
import {gameOf} from '../src/components/game_day/lineup_live.js';
import {playerLock} from '../src/live/lineup_rules.js';
import {gameNotes} from '../src/data/player_stats.js';
import {coverText} from '../src/components/game_day/weeks_ahead.js';
import {LiveLine} from '../src/components/game_day/live_line.js';
// each of 18 players is kept to a hundredth, then the total to a tenth: they can differ from the exact sum by 18 × .005 + .05
const ready=(data,readAt)=>({state:'ready',data,readAt}),near=(a,b,why)=>assert.ok(a!==null&&Math.abs(a-b)<.141,`${why}: ${a} is not ${b}`),cents=list=>Math.round(list.reduce((n,v)=>n+v*100,0))/100;
/** The page's own overlay over the made-up week, with the injury list read. */
function played(spec,change=null){
 const w=gameDayWeek(spec);change?.(w);
 const players=Object.fromEntries(Array.from({length:120},(_,i)=>['x'+i,{}]));for(const r of w.injuries.rows)players[r.playerId]={mfl:{status:r.status}};
 const memory={week:[w.liveRead]},snapshot=overlay(w.s,{liveScores:w.missed?{state:'failed',data:null}:w.liveRead,games:ready(w.reads.games,w.now),injuries:ready({players},w.now)},w.missed?{memory}:undefined);
 return {w,snapshot,model:weekModel({snapshot,week:w.week,rosters:w.reads.rosters,games:w.reads.games,now:w.now})};
}
const injury=(w,id)=>w.injuries.rows.find(r=>r.playerId===id)?.status??null,SHARE={Out:0,IR:0};   // MFL's projection counts in full for everyone else, whatever his listing (ruled Dec 24, 2026)
/** Every team's players, with MFL's projection for each (null: it has none). */
const everyone=w=>{const proj=new Map(w.s.projections.rows.map(r=>[r.playerId,r.points]));return w.reads.rosters.teams.flatMap(t=>t.players.map(p=>({...p,team:t.id,starter:t.starters.includes(p.id),projected:proj.get(p.id)??null})));};
/** MFL's raw answer for each player, by id. */
const raw=w=>new Map(w.liveRead.data.games.flat().flatMap(t=>t.players.map(p=>[p.id,p])));

test('live: the score is MFL’s, and the projected finish is points so far plus what the clock leaves of each projection',()=>{
 const {w,model}=played({stage:'live',opponents:3}),line=raw(w);assert.equal(model.state,'live');assert.equal(model.scores.state,'fresh');
 for(const id of w.ids){
  const team=model.team(id),starters=everyone(w).filter(p=>p.team===id&&p.starter),said=w.liveRead.data.games.flat().find(x=>x.id===id);assert.equal(team.points,said.score,id);
  const part=starters.map(p=>{const {points,secondsLeft}=line.get(p.id),share=SHARE[injury(w,p.id)]??1;return secondsLeft===0?points??0:(points??0)+p.projected*share*secondsLeft/3600;});
  near(team.finish.total,cents(part),id+' projected finish');near(team.secondsLeft/60,starters.reduce((n,p)=>n+line.get(p.id).secondsLeft,0)/60,id+' minutes');
 }
 assert.deepEqual(model.team(w.me).finish.out,[w.out.id],'the starter listed out is named, not counted as 0');assert.match(leftOutText(model.team(w.me).finish),/^1 starter listed out$/);
});
test('before kickoff nobody has a score, and after a failed read nobody has a 0',()=>{
 const early=played({stage:'before'}).model;assert.equal(early.state,'before');assert.equal(early.scores.state,'fresh');for(const t of early.teams){assert.equal(t.points,null);assert.ok(t.finish.total>100);}
 const {w,model}=played({feed:'down'}),me=model.team(w.me);assert.equal(model.scores.state,'none');assert.equal(me.points,null);assert.equal(me.finish.total,null,'no finish without a score to add to');
 const begun=w.starters.filter(p=>w.reads.games.teams[p.nflTeam].kickoff*1000<=w.now).map(p=>p.id);assert.ok(begun.length>5);assert.deepEqual(me.finish.unknown.toSorted(),begun.toSorted());
 for(const id of begun){assert.equal(me.lines.get(id).points,null);assert.equal(me.lines.get(id).finish,null);}
 for(const u of byUnit(me))if(placed(me).slots.some(s=>s.group===u.group&&begun.includes(s.line?.id)))assert.deepEqual([u.points,u.finish],[null,null],u.group+' never shows part of a score');
});
test('a missed update keeps the last scores and says they are old; so does a long silence while games are on',()=>{
 const {model,w}=played({feed:'stale'});assert.equal(model.scores.state,'old');assert.equal(model.scores.readAt,w.liveRead.readAt);assert.equal(model.team(w.me).points,w.liveRead.data.games.flat().find(t=>t.id===w.me).score);
 const quiet=played({});assert.equal(weekModel({...quiet.model,rosters:quiet.w.reads.rosters,games:quiet.w.reads.games,snapshot:quiet.snapshot,week:quiet.w.week,now:quiet.w.now+4*60000}).scores.state,'old');
});
test('a starter without a projection is counted as not known; when nobody left has one there is no projected finish',()=>{
 const {w,model}=played({stage:'live'},w=>{w.s.projections.rows=w.s.projections.rows.filter(r=>r.playerId!==w.maybe.id);}),me=model.team(w.me);
 assert.deepEqual(me.finish.unprojected,[w.maybe.id]);assert.equal(me.finish.without,1);assert.match(leftOutText(me.finish),/^1 starter has no projection/);
 const line=(id,over)=>[id,{id,state:'notStarted',points:null,left:null,proj:null,...over}],team={started:true,points:41.5,lines:new Map([line('a'),line('b')])};
 assert.equal(finishTotal(team,['a','b']).total,null,'the score so far isn’t a projected finish');assert.equal(finishTotal({...team,lines:new Map([line('a',{state:'final',points:41.5})])},['a']).total,41.5,'everyone done: the score is the finish');
 assert.equal(finishTotal({started:false,points:null,lines:team.lines},['a','b']).total,null);assert.equal(finishTotal(team,null),null);
 assert.deepEqual(sums([{points:5,finish:9,left:4,state:'playing'},null,{points:null,finish:7,left:7,state:'notStarted'}]),{points:5,finish:16,left:11});
});
test('All-Play and the record against this week’s opponents match a count by hand, ties included',()=>{
 const teams=[['a',10],['b',12],['c',10],['d',null],['e',3]].map(([id,points])=>({id,points,finish:null})),all=allPlay(teams);
 assert.deepEqual(['a','b','c','e'].map(id=>{const x=all.get(id);return [x.w,x.l,x.t,x.rank,x.of];}),[[1,1,1,2,4],[3,0,0,1,4],[1,1,1,2,4],[0,3,0,4,4]]);assert.equal(all.get('d'),null,'no number, no record');
 const {w,model}=played({opponents:3}),score=new Map(w.liveRead.data.games.flat().map(t=>[t.id,t.score])),foes=w.liveRead.data.games.filter(g=>g.some(t=>t.id===w.me)).map(g=>g.find(t=>t.id!==w.me).id);assert.equal(foes.length,3);
 assert.deepEqual(against(model,w.me),{w:foes.filter(o=>score.get(w.me)>score.get(o)).length,l:foes.filter(o=>score.get(w.me)<score.get(o)).length,t:foes.filter(o=>score.get(w.me)===score.get(o)).length});
});
test('still to play, and the place of a projection at its position, match a count by hand',()=>{
 const {w,model}=played({stage:'live'}),line=raw(w),left=w.starters.filter(p=>line.get(p.id).secondsLeft===3600);
 assert.deepEqual(stillToPlay([model.team(w.me)]).flatMap(k=>k.teams[0].players.map(p=>p.id)).toSorted(),left.map(p=>p.id).toSorted());
 const group={DE:'DL',DT:'DL',CB:'DB',S:'DB'},pos=p=>group[p.position]??p.position,me=model.team(w.me);
 const all=everyone(w);for(const p of all.filter(x=>x.team===w.me&&x.status==='active'))assert.equal(projectedPlace(model,me.lines.get(p.id)),p.projected===null?null:1+all.filter(x=>pos(x)===pos(p)&&x.projected!==null&&x.projected>p.projected).length,p.name);
});
test('a kickoff time that isn’t set can’t be confirmed: the player is never treated as open',()=>{
 for(const kickoff of [0,null,undefined,NaN]){const g=gameOf({nflTeam:'AAA',bye:9},{AAA:{opp:'BBB',isHome:true,kickoff,status:'scheduled'}},16);assert.equal(g.open,false,String(kickoff));assert.match(g.text,/time not set/);}
 const {w,model}=played({stage:'before'},w=>{w.reads.games.teams[w.starters[3].nflTeam].kickoff=0;}),ctx=contextOf(model,w.me),lock=playerLock(ctx.players.find(p=>p.id===w.starters[3].id),ctx);assert.equal(lock.state,'unknown');assert.equal(model.team(w.me).lines.get(w.starters[3].id).kickoff,null);
});
test('the rules get the whole roster, MFL’s own starters and the current week',()=>{
 const {w,model}=played({}),ctx=contextOf(model,w.me);assert.equal(ctx.players.length,29);assert.deepEqual([...new Set(ctx.players.map(p=>p.status))].toSorted(),['active','ir','taxi']);
 assert.deepEqual(ctx.submitted.toSorted(),w.starters.map(p=>p.id).toSorted());assert.equal(ctx.currentWeek,w.week);assert.equal(contextOf(weekModel({snapshot:w.s,week:w.week,rosters:null,games:null,now:w.now}),w.me),null,'no roster read, nothing to edit');
});
test('betting lines and weather: his own team’s side, another week is refused, and what is missing stays missing',()=>{
 const answer={week:11,matchups:{KCC:{spread:-3.5,total:47},DEN:{spread:3.5,total:47},SEA:{spread:null,total:''},SFO:{spread:0,total:40}},weather:{KCC:{tempF:31,summary:'Snow',windMph:9},DEN:{dome:true},SEA:{neutral:true},SFO:{}}};
 const n=gameNotes(answer,11).teams;assert.deepEqual([n.KC.spread,n.KC.total,n.KC.sky],[-3.5,47,'31°F, Snow, wind 9 mph']);assert.deepEqual([n.DEN.spread,n.DEN.sky],[3.5,'Indoors']);assert.deepEqual({...n.SEA},{spread:null,total:null,sky:null});assert.deepEqual([n.SF.spread,n.SF.sky],[0,null]);
 assert.equal(gameNotes(answer,12),null);assert.equal(gameNotes(null,11),null);assert.equal(gameNotes({week:11},11),null);
});
test('bench players have their own live line, and never add to the team’s score',()=>{
 const {w,snapshot}=played({}),t=snapshot.liveWeek.teams.find(t=>t.franchiseId===w.me),line=raw(w),bench=w.all.filter(p=>p.t===2&&p.status==='active'&&p.i>=18);
 assert.deepEqual(t.bench.map(p=>p.playerId).toSorted(),bench.map(p=>p.id).toSorted());assert.equal(t.players.length,18);
 for(const p of t.bench)if(p.state==='playing')assert.equal(p.points,line.get(p.playerId).points);
 assert.equal(LiveLine(snapshot,'nobody'),null);assert.equal(LiveLine({},w.starters[0].id),null,'no live week, no line');
});
test('Weeks Ahead says what is certain and never calls an open question a shortage',()=>{
 const short=[{slot:'PK',spots:1},{slot:'DL',spots:2}];assert.equal(coverText({state:'short',short,certainlyShort:short}),'Short 1 PK, 2 DL');
 assert.equal(coverText({state:'covered'}),'Covered');assert.equal(coverText({state:'short',short,certainlyShort:[short[0]]}),'Short 1 PK');assert.equal(coverText({state:'uncertain',short,certainlyShort:[]}),'Not certain');
});

test('All-Play for the season: finished weeks apart from the same with this week, counted here from the scores themselves',async()=>{
 const {seasonAllPlay,highScore,movement}=await import('../src/components/game_day/season_all_play.js'),{model,snapshot}=played({stage:'live',opponents:2}),got=seasonAllPlay(model),ids=model.teams.map(t=>t.id);
 const score=(id,w)=>{const g=snapshot.matchups.find(g=>g.week===w&&[g.franchiseA,g.franchiseB].includes(id));return g.franchiseA===id?g.pointsA:g.pointsB;};
 assert.equal(got.through,model.week-1);
 for(const id of ids){const r={w:0,l:0,t:0};for(let w=1;w<model.week;w++)for(const o of ids)if(o!==id){const a=score(id,w),b=score(o,w);r[a>b?'w':a<b?'l':'t']++;}assert.deepEqual(got.teams.get(id).done,r,id);
  const mine=model.team(id).points;for(const o of ids)if(o!==id){const b=model.team(o).points;r[mine>b?'w':mine<b?'l':'t']++;}assert.deepEqual(got.teams.get(id).now,r,id+' with this week');}
 const race=highScore(model),top=Math.max(...model.teams.map(t=>t.points));assert.equal(race[0].points,top);for(const r of race)assert.ok(Math.abs(r.behind-(top-r.points))<.051);
 // before any game the season stands alone, and nothing is counted for this week
 const early=played({stage:'before',opponents:2});assert.ok([...seasonAllPlay(early.model).teams.values()].every(t=>t.now===null&&t.done!==null));
 // what moved: nothing on the first read, then only what changed since the read before
 const other=played({stage:'live',opponents:2},w=>{const all=w.liveRead.data.games.flat(),who=all[0].id;for(const t of new Set(all.filter(t=>t.id===who))){t.score+=300;t.players.find(p=>p.starter&&p.points!==null).points+=300;}w.liveRead.readAt+=10000;});
 assert.equal(movement(model),null);const m=movement(other.model),id=other.w.liveRead.data.games[0][0].id;assert.equal(m.teams.get(id).points,300);assert.equal(m.teams.get(id).places,race.find(r=>r.id===id).rank-1);assert.equal([...m.teams.values()].filter(x=>x.points).length,1);
 assert.equal(movement(weekModel({snapshot,week:model.week-1,now:other.w.now})),null,'a finished week doesn’t move');
});

test('on a Thursday every team keeps a place in season All-Play: one that hasn’t started stands on the record it has',async()=>{
 const {seasonPlaces,placesOf}=await import('../src/components/game_day/season_all_play.js'),keep=new Set();
 const {model}=played({stage:'live',opponents:1},w=>{const all=w.liveRead.data.games.flat();for(const t of all.slice(0,4))keep.add(t.id);for(const t of all)if(!keep.has(t.id)){for(const p of t.players)Object.assign(p,{points:null,secondsLeft:3600});Object.assign(t,{started:false,score:null});}});
 const year=seasonPlaces(model),began=model.teams.filter(t=>t.points!==null).map(t=>t.id);assert.ok(began.length&&began.length<12);
 for(const t of model.teams){const y=year.get(t.id);assert.ok(y.place>=1&&y.place<=12);if(!began.includes(t.id))assert.deepEqual(y.now,y.done);else assert.equal(y.now.w+y.now.l+y.now.t,y.done.w+y.done.l+y.done.t+began.length-1);assert.equal(y.moved,y.was-y.place);}
 const want=placesOf(new Map([...year].map(([id,y])=>[id,y.now])));for(const [id,y] of year)assert.equal(y.place,want.get(id));
 // a few games among a season of them can't move a team half the table
 assert.ok(Math.max(...[...year.values()].map(y=>Math.abs(y.moved)))<=3);
});
