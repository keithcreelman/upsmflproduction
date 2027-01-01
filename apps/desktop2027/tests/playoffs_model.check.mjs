// The Playoffs tab's facts. The places a team can still finish on are checked against every combination of results, played out here by hand.
import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {league,playOut,GAMES,WEEK,liveWeek} from './lib/playoffs_league.mjs';
import * as M from '../src/components/game_day/playoffs/model.js';
import {PAYOUTS,payoutsOf,formatOf} from '../src/data/playoffs_rules.js';
import {weekStarts} from '../src/data/playoffs_picks.js';
import {readPlayoffHistory} from '../scripts/lib/playoffs_history_snapshot.mjs';
const H=readPlayoffHistory(APP),at=t=>Date.parse(t)/1000,EARLY=at('2026-12-15T12:00:00Z'),ALL=Array.from({length:128},(_,n)=>[0,1,2,3,4,5,6].map(i=>n>>i&1));
// The league's draft-order table as its rules give it, written out again here.
const TABLE={championship:{final:[12,11],third:[10,9],placement:[7,8]},hawktuah:{final:[1,2],third:[3,4],placement:[5,6]}};
/** Where every seed of a side ends up in one complete playout. */
const ends=(key,bits)=>{const p=playOut(bits),out={};for(const g of ['final','third','placement']){out[p.winners[g]]=TABLE[key][g][0];out[p.losers[g]]=TABLE[key][g][1];}return out;};
const ENDS={championship:ALL.map(b=>ends('championship',b)),hawktuah:ALL.map(b=>ends('hawktuah',b))};
/** The truth: every place each seed reaches in some complete playout that agrees with the results so far. */
const truth=(key,bits,known)=>Array.from({length:6},(_,i)=>[...new Set(ALL.map((b,n)=>known.every(k=>b[k]===bits[k])?ENDS[key][n][i+1]:null).filter(Boolean))].sort((a,b)=>a-b));

test('every possible draft place is attainable and none is missing, at every point of both brackets, against all 128 combinations of results',()=>{
 let states=0;
 for(const [through,known] of [[14,[]],[15,[0,1]],[16,[0,1,2,3,4]],[17,[0,1,2,3,4,5,6]]]){
  const starts=ALL.filter(b=>b.every((x,i)=>known.includes(i)||x===0));
  for(const bits of starts){
   const {s,ids}=league({through,bits:{championship:bits,hawktuah:[...bits]}}),v=M.currentView(s,ids[0],EARLY),got=M.firstRoundPlaces(v);states++;
   for(const [k,base] of [['championship',0],['hawktuah',6]]){const want=truth(k,bits,known);for(let i=0;i<6;i++)assert.deepEqual(got.get(ids[base+i]).places,want[i],`${k} seed ${i+1}, after Week ${through}, ${bits}`);}
   // no place is given twice once everything is final, and all twelve are used
   const every=[...got.values()].flatMap(x=>x.places);assert.deepEqual([...new Set(every)].sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,10,11,12]);if(through===17)assert.equal(every.length,12);
  }
 }
 assert.equal(states,1+4+32+128);
});
test('asking “what if this team wins” gives exactly the places left in the playouts where it does',()=>{
 for(const [through,known,open] of [[14,[],['g1','g2']],[15,[0,1],['g3','g4','placement']],[16,[0,1,2,3,4],['third','final']]])for(const bits of ALL.filter(b=>b.every((x,i)=>known.includes(i)||x===0))){
  const {s,ids}=league({through,bits:{championship:bits,hawktuah:bits}}),v=M.currentView(s,ids[0],EARLY);
  for(const k of M.KEYS)for(const g of open){
   const game=v.sides[k].games[g],base=k==='championship'?0:6;
   for(const slot of game.slots){const seed=ids.indexOf(slot.id)-base+1,i=GAMES.indexOf(g),agree=ALL.filter(b=>known.every(n=>b[n]===bits[n]));
    const places=won=>[...new Set(agree.filter(b=>playOut(b)[won?'winners':'losers'][g]===seed).map(b=>ends(k,b)[seed]))].sort((a,b)=>a-b);
    assert.deepEqual(M.ifResult(v.sides[k],game,slot.id),{win:places(true),lose:places(false)},`${k} ${g} seed ${seed} ${i}`);}
  }
 }
});
test('a lead rules nothing out, and nothing is won until the game is final',()=>{
 const {s,ids}=league({through:14});s.liveWeek=liveWeek(ids,15,Object.fromEntries(ids.map((id,i)=>[id,150-i])));
 const v=M.currentView(s,ids[0],at('2026-12-20T18:00:00Z')),got=M.firstRoundPlaces(v);
 assert.equal(v.sides.championship.games.g1.status,'live');assert.equal(v.sides.championship.games.g1.winner,null);
 assert.deepEqual(got.get(ids[2]).places,[7,8,9,10,11,12]);assert.equal(got.get(ids[2]).state,'open');
 assert.equal(v.sides.championship.games.g4.slots[1].hint,ids[3],'if these scores held, seed 4 is the lowest left');assert.equal(v.sides.championship.games.g4.slots[1].id,undefined);
});
test('pairings match every bracket recorded since 2021, and the places match who earned each pick in the drafts that followed',()=>{
 for(const h of H.seasons.filter(h=>h.season>=2021)){
  const seeds=[...h.sides.championship.seeds,...h.sides.hawktuah.seeds],games=M.KEYS.flatMap(k=>h.sides[k].games);
  const completed=games.map(g=>{const [a,b]=[...g.slots].sort((x,y)=>x.id<y.id?-1:1),r=(x,y)=>x>y?'W':'L';return {week:g.week,franchiseA:a.id,franchiseB:b.id,pointsA:a.points,pointsB:b.points,resultA:r(a.points,b.points),resultB:r(b.points,a.points)};});
  const s={season:h.season,throughWeek:14,snapshotDate:h.season+'-12-30',rows:seeds.map(franchiseId=>({franchiseId})),matchups:[],seeds:{rows:seeds.map(franchiseId=>({franchiseId}))},postseason:{currentWeek:17,finalThrough:17,completed,upcoming:[]}};
  const v=M.currentView(s,seeds[0],0);
  for(const k of M.KEYS){assert.equal(v.sides[k].offRule,false,h.season+' reseeded');for(const g of h.sides[k].games)assert.deepEqual(v.sides[k].games[g.id].slots.map(x=>x.id).sort(),g.slots.map(x=>x.id).sort(),h.season+' '+k+' '+g.id);}
  const places=M.firstRoundPlaces(v);for(const r of h.draft.rows)assert.deepEqual(places.get(r.earnedBy).places,[r.slot],h.season+' pick '+r.slot);
 }
});
test('a tie sends the higher seed through; a tied final or placement game names nobody and settles nothing',()=>{
 const tie=set=>(week,n,won,g)=>set.includes(g)?100:won?120:90;
 const one=league({through:15,scores:tie(['g1'])}),v=M.currentView(one.s,one.ids[0],EARLY);
 assert.equal(v.sides.championship.games.g1.tied,true);assert.equal(v.sides.championship.games.g1.winner,one.ids[2]);
 const two=league({through:17,scores:tie(['final','third','placement'])}),w=M.currentView(two.s,two.ids[0],EARLY),got=M.firstRoundPlaces(w);
 for(const g of ['final','third','placement']){assert.equal(w.sides.championship.games[g].winner,null);assert.equal(w.sides.championship.games[g].tied,true);}
 assert.deepEqual(got.get(two.ids[0]),{places:[11,12],state:'tied'});assert.deepEqual(M.payoutRows(w).map(r=>[r.team,r.tied]),[[null,true],[null,true],[null,true],[null,true]]);
});
test('a finished game is provisional until its scores were read after noon Eastern on the following Thursday, and only then official',()=>{
 for(const [read,want] of [['2026-12-22T15:00:00Z','provisional'],['2026-12-24T14:00:00Z','provisional'],['2026-12-24T17:00:00Z','official'],['2026-12-28T12:00:00Z','official']]){
  const {s,ids}=league({through:15,change:s=>{s.sourceCommitUtc=read;}});
  const v=M.currentView(s,ids[0],at('2027-06-01T00:00:00Z'));assert.equal(v.sides.championship.games.g1.official,want,read+': the date someone looks changes nothing');assert.equal(v.sides.championship.games.g4.official,null);
 }
 const {s,ids}=league({through:17,change:s=>{s.sourceCommitUtc='2027-01-20T12:00:00Z';}});s.resultReads=[{week:17,readAt:Date.parse('2027-01-05T12:00:00Z')}];
 const v=M.currentView(s,ids[0],0),got=M.firstRoundPlaces(v);assert.equal(v.sides.championship.games.final.official,'provisional','a week’s own read counts, not the copy’s');
 assert.equal(got.get(ids[0]).state,'provisional');s.resultReads=[{week:17,readAt:Date.parse('2027-01-08T12:00:00Z')}];assert.equal(M.firstRoundPlaces(M.currentView(s,ids[0],0)).get(ids[0]).state,'settled');
 const none=league({through:15,change:s=>{delete s.sourceCommitUtc;s.snapshotDate='not a date';}});assert.equal(M.currentView(none.s,none.ids[0],0).sides.championship.games.g1.official,'provisional','no read time is never official');
});
test('scores that aren’t here are missing, never 0, and a week only counts as begun once it has',()=>{
 const {s,ids}=league({through:15}),game=now=>M.currentView(s,ids[0],now).sides.championship.games.g4;
 assert.equal(game(weekStarts(2026,16)-3600).status,'set');assert.equal(game(weekStarts(2026,16)+86400).status,'noScores');assert.deepEqual(game(weekStarts(2026,16)+86400).slots.map(x=>x.points),[null,null]);
 s.liveWeek=liveWeek(ids,16,{});assert.equal(game(weekStarts(2026,16)+86400).status,'set','MFL says nobody has started');
 s.liveWeek=liveWeek(ids,16,{[ids[0]]:12});const g=game(weekStarts(2026,16)+86400);assert.equal(g.status,'live');assert.deepEqual(g.slots.map(x=>[x.points,x.started]),[[12,true],[null,false]]);
 const gap=league({through:15,change:(s,ids)=>{s.postseason.completed=s.postseason.completed.filter(g=>![g.franchiseA,g.franchiseB].includes(ids[2]));}}),v=M.currentView(gap.s,gap.ids[0],EARLY);
 assert.equal(v.sides.championship.games.g1.status,'noScores');assert.equal(v.sides.championship.games.g1.winner,null);assert.equal(v.sides.championship.games.g4.status,'wait','the next round isn’t guessed');
});
test('a week’s games haven’t begun until its first kickoff on the NFL schedule, not at a set hour',()=>{
 const {s,ids}=league({through:15}),noon=weekStarts(2026,16)+5*3600,kick=noon+8.25*3600,games={week:16,teams:{PHI:{kickoff:kick},HOU:{kickoff:kick},NEP:{kickoff:kick+3*86400},SEA:{kickoff:0}}},at=(now,g)=>M.currentView(s,ids[0],now,{games:g}).sides.championship.games.g4.status;
 assert.equal(at(noon+3600,games),'set');assert.equal(at(kick-1,games),'set');assert.equal(at(kick,games),'noScores');
 assert.equal(at(noon+3600,{...games,week:17}),'noScores','another week’s schedule says nothing');assert.equal(at(noon-1,null),'set');assert.equal(at(noon,null),'noScores');
});
test('before the seeds are set there is no bracket, no place and no prize, only All-Play',()=>{
 const {s,ids}=league({through:14,change:s=>{delete s.postseason;s.seeds=null;s.seedDetail=null;}}),v=M.currentView(s,ids[0],EARLY);
 assert.equal(v.moment,'seeds');assert.equal(v.sides,null);assert.ok([...M.firstRoundPlaces(v).values()].every(x=>x.places===null&&x.state==='unknown'));assert.equal(M.sideOf(v,ids[0]),null);assert.deepEqual(M.gamesToWatch(v,ids[0]),[]);
 const order=M.allPlayOrder(s);assert.equal(order.length,12);for(let i=1;i<12;i++)assert.ok(order[i-1].allPlayPct>=order[i].allPlayPct);
 assert.equal(M.draftRows(v).length,12);
});
test('the pick a team earns and the team that holds it are kept apart, now and at an earlier moment',()=>{
 const {s,ids}=league({through:15});s.transactions.rows=[{at:at('2026-11-20T12:00:00Z'),kind:'trade',franchiseId:ids[7],partnerId:ids[4],added:['p1'],removed:['f2027-1-'+ids[7]]},{at:at('2026-11-24T12:00:00Z'),kind:'trade',franchiseId:ids[2],partnerId:ids[4],added:['f2027-1-'+ids[7]],removed:['p2']},{at:at('2026-04-01T12:00:00Z'),kind:'freeAgent',franchiseId:ids[2],partnerId:null,added:['p140'],removed:[]}];
 const who=t=>M.currentHolder(s,ids[7],at(t));
 assert.equal(M.currentHolder(s,ids[7]),ids[2]);assert.equal(who('2026-12-01T00:00:00Z'),ids[2]);assert.equal(who('2026-11-22T00:00:00Z'),ids[4]);assert.equal(who('2026-09-01T00:00:00Z'),ids[7]);
 const v=M.currentView(s,ids[2],EARLY),row=M.draftRows(v,at('2026-11-22T00:00:00Z')).find(r=>r.team===ids[7]);assert.equal(row.holder,ids[4]);assert.deepEqual(row.places,M.firstRoundPlaces(v).get(ids[7]).places,'trading the pick doesn’t change where it falls');
 assert.deepEqual(M.moments(v).map(m=>m.id),['now','start','season']);
 // a log that doesn't fit the holders can't be undone, so it says nothing
 s.transactions.rows[1].franchiseId=ids[9];assert.equal(who('2026-11-22T00:00:00Z'),null);
 s.transactions=null;assert.deepEqual(M.moments(M.currentView(s,ids[2],EARLY)).map(m=>m.id),['now'],'without the log, earlier moments aren’t offered');
 s.draft.inventory=[];assert.equal(M.currentHolder(s,ids[7]),null);
});
test('games to watch: only other teams’ unfinished games that move a pick you hold or set your next opponent',()=>{
 const {s,ids}=league({through:15}),watch=M.gamesToWatch(M.currentView(s,ids[2],EARLY),ids[2]);
 assert.deepEqual(watch.map(x=>[x.game.id,x.side.key,x.picks.map(p=>[p.team,p.win,p.lose]),x.opponent]),[['g4','championship',[],true],['g3','hawktuah',[[ids[7],[1,2],[3,4]]],false]].map(x=>x));
 const first=league({through:14}),bye=M.gamesToWatch(M.currentView(first.s,first.ids[0],EARLY),first.ids[0]);assert.deepEqual(bye.map(x=>x.game.id),['g1','g2']);assert.ok(bye.every(x=>x.opponent));
});
test('money follows the season’s own list; a season without a settled list has none, and a disputed amount isn’t chosen',()=>{
 assert.deepEqual(Object.keys(PAYOUTS),['2022','2023','2024','2025','2026']);for(let y=2010;y<2022;y++)assert.equal(payoutsOf(y),null);
 // docs/league_context_v1.md, 2022: champion $900, second $450, third $150; the other bracket's new prize has no amount there
 for(const y of [2022,2023,2024]){const s=H.seasons.find(s=>s.season===y),got=M.payoutRows(M.pastView(s,'0008',H.seasons.find(s=>s.season===y+1).teams));assert.deepEqual(got.map(r=>[r.amount,r.records??null]),[[900,null],[450,null],[150,null],[null,null]]);assert.equal(got[0].team,s.champion.franchiseId);assert.equal(got[1].team,s.runnerUp.franchiseId);assert.match(got[3].why,/don’t give/);}
 const {s,ids}=league({through:14}),v=M.currentView(s,ids[2],EARLY);
 assert.deepEqual(M.prizesFor(v,ids[2]).map(p=>[p.rank,p.amount]),[[1,1080],[2,530],[3,150]]);assert.deepEqual(M.prizesFor(v,ids[8]),[],'nothing this year for the Hawktuah side');
 const out=league({through:15,bits:{championship:[1,0,0,0,0,0,0],hawktuah:[0,0,0,0,0,0,0]}});assert.deepEqual(M.prizesFor(M.currentView(out.s,out.ids[2],EARLY),out.ids[2]),[]);
 const past=M.pastView(H.seasons.at(-1),'0004',H.teams),rows=M.payoutRows(past);assert.deepEqual(rows.map(r=>[r.amount,r.records??null]),[[900,null],[450,null],[150,null],[null,[86.58,90]]]);assert.equal(rows[0].team,'0004');
 assert.equal(M.payoutRows(M.pastView(H.seasons[0],'0008',H.seasons[1].teams)),null);
});
test('the weekly high: a tie is split evenly, and a missing score leaves the week without a winner',()=>{
 const {s,ids}=league({through:15,scores:(w,n,won)=>won?100:90}),v=M.currentView(s,ids[0],EARLY),[one,two]=M.weeklyHighs(v);
 assert.deepEqual([one.teams.length,one.each,one.points,one.official],[4,7.5,100,'provisional']);assert.equal(two.open,true);
 s.postseasonLineups.rows.pop();assert.equal(M.weeklyHighs(v)[0].teams,null);
});
test('a past season is seen as the owner who had a team then; formats follow the season',()=>{
 const y=n=>H.seasons.find(s=>s.season===n),next=n=>H.seasons.find(s=>s.season===n+1)?.teams??H.teams;
 for(const s of H.seasons)for(const [id,t] of Object.entries(H.teams)){const v=M.pastView(s,t.today,next(s.season));assert.equal(v.me,Object.keys(s.teams).find(x=>s.teams[x].today===id)??null);if(v.me)assert.ok(M.sideOf(v,v.me)||s.season<2016,'found in a bracket');}
 assert.deepEqual([2010,2013,2014,2020,2021,2026].map(n=>formatOf(n).firstWeek),[14,14,14,14,15,15]);assert.equal(M.pastView(y(2012),'0001',next(2012)).sides.hawktuah.kind,'list');
 const v=M.pastView(y(2010),'0008',next(2010));assert.equal(M.draftRows(v).length,0);assert.deepEqual(M.moments(v),[]);assert.equal(v.sides.championship.seeds,null);
});
test('a past pick’s holder is read at the chosen moment; when the records can’t say who held it, the team that earned it is still named',()=>{
 const v=M.pastView(H.seasons.at(-1),'0008',H.teams),m=Object.fromEntries(M.moments(v).map(x=>[x.id,x.at])),end=M.draftRows(v,m.end),draft=M.draftRows(v,m.draft),before=M.draftRows(v,m.season);
 assert.ok(draft.every(r=>r.holder===r.usedBy));assert.ok(end.some((r,i)=>r.holder!==draft[i].holder),'picks moved between the playoffs and the draft');assert.ok(before.some((r,i)=>r.holder!==end[i].holder));assert.ok(end.some(r=>r.holder!==r.team));
 const old=M.pastView(H.seasons[1],'0008',H.seasons[2].teams),gaps=M.draftRows(old,0).filter(r=>!r.moves);assert.ok(gaps.length>0);assert.ok(gaps.every(r=>r.holder===null&&r.team!==null));assert.equal(new Set(M.draftRows(old,0).map(r=>r.team)).size,12,'each team earned one');
});
test('Dec 29: Playoffs has one word for a result that can still be corrected, Unofficial',()=>{
 for(const f of ['stakes','playoffs','tables','bracket','words','if_today'])assert.doesNotMatch(readFileSync(new URL('../src/components/game_day/playoffs/'+f+'.js',import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,''),/ · provisional|Provisional/,f);
});
