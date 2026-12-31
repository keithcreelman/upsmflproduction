// The league calendar page: the offseason opening, the NFL week ends, and blind bids kept quieter than league dates.
import test from 'node:test';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
import {openings,weekEnds,bidRuns,dateSource} from '../src/components/league/calendar.js';
import {bracketGames,bothSides} from '../src/components/league/season_model.js';
import {placementNote,LeagueCalendar} from '../src/components/league/calendar.js';
import {onPage,read} from './lib/planner_page.mjs';
import {recentMoves} from '../src/components/league/franchise.js';
import {OPENINGS} from '../src/data/cap_season.js';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
const S=readPinnedProjection(fileURLToPath(new URL('..',import.meta.url)));
test('the 2027 offseason opens on the day the league set, and no kind of move is said to be open',()=>{
 const [row]=openings(S.calendar);
 assert.deepEqual([row.season,row.start,row.time,row.basis],[2027,OPENINGS[2027].day,OPENINGS[2027].time,'set']);
 assert.equal(dateSource(row,S.calendar.rows),'Each kind of move opens when the commissioner turns it on');
 assert.deepEqual(openings({rows:S.calendar.rows.filter(r=>r.season===2026)}),[],'a season the calendar doesn’t cover adds nothing');
 assert.ok(S.calendar.rows.every(r=>r.key!=='offseasonOpens'),'the shared calendar data is left as it is');
});
test('each playoff week ends with MFL’s last NFL kickoff, and only Week 17 finishes the season',()=>{
 assert.deepEqual(weekEnds(2026).map(w=>[w.week,w.start,w.time,w.final]),[[15,'2026-12-21','20:15',false],[16,'2026-12-28','20:15',false],[17,'2027-01-04','20:15',true]]);
 assert.deepEqual(weekEnds(2031),[],'a season with no recorded schedule shows no week ends');
 const starts=Object.fromEntries(S.calendar.rows.filter(r=>r.season===2026).map(r=>[r.key,r.start]));
 assert.ok(starts.playoffs2>weekEnds(2026)[0].start&&starts.finals>weekEnds(2026)[1].start,'a round starts after the week before it ends');
});
test('blind-bid runs come from recorded wins only, one a day and time, marked apart from league dates',()=>{
 const runs=bidRuns(S),times=new Set(S.transactions.rows.filter(r=>r.kind==='blindBid').map(r=>r.at));
 assert.equal(runs.length,times.size);assert.ok(runs.every(r=>r.kind==='ran'));
});
test('a franchise’s recent moves keep its last three trades, newest first, without repeats',()=>{
 const m=(at,kind)=>({at,kind}),all=[m(9,'ir'),m(8,'blindBid'),m(7,'blindBid'),m(6,'trade'),m(5,'ir'),m(4,'trade'),m(3,'trade'),m(2,'trade')];
 assert.deepEqual(recentMoves(all).map(x=>x.at),[9,8,6,4,3]);assert.deepEqual(recentMoves(all.slice(0,3)).map(x=>x.at),[9,8,7]);assert.deepEqual(recentMoves([]),[]);
});
test('a playoff week names the placement games MFL has really paired, in both brackets, with their picks',()=>{
 const row=key=>S.calendar.rows.find(r=>r.key===key&&r.season===S.season),paired=bothSides(S).flatMap(bracketGames).filter(g=>g.id==='placement'&&g.recorded),note=placementNote(S,row('playoffs2'));
 assert.equal(paired.filter(g=>g.week===16).length,2,'each bracket has one in Week 16');
 assert.match(note,/UPS Championship 5th-place game: .+ v .+, for picks 1\.07 and 1\.08\. Hawktuah Bowl 5th-place game: .+ v .+, for picks 1\.05 and 1\.06\./);
 assert.equal(placementNote(S,row('finals')),'UPS Championship 3rd-place game: Blake Bombers v C-Town Chivalry, for picks 1.09 and 1.10. Hawktuah Bowl 3rd-place game: Gride v Cleon Ca$h, for picks 1.03 and 1.04.','the four teams that lost in Week 16; picks from A1');
 const eve={...S,postseason:{currentWeek:16,completed:S.postseason.completed.filter(g=>g.week<16),upcoming:S.postseason.completed.filter(g=>g.week===16).map(({week,franchiseA,franchiseB})=>({week,franchiseA,franchiseB}))}};assert.equal(placementNote(eve,row('finals')),null,'a game MFL hasn’t paired is never named');assert.equal(placementNote(S,row('playoffs1')),null);assert.equal(placementNote({...S,postseason:null},row('playoffs2')),null);
});
test('the month grid names Week 16 the way every other page does',()=>{
 const text=onPage(()=>read(LeagueCalendar({snapshot:S,me:'0008',view:'League Calendar'})));
 assert.match(text,/Semifinals and 5th-place games · Week 16 kicks off/);assert.doesNotMatch(text,/Semifinals · Week 16/);
});
