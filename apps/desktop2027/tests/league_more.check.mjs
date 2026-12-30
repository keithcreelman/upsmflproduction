// League: the starter scoring report, bench burns, records by scoring era, past names in search, stories about a trade, links to Game Day and what is never listed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import fs from 'node:fs';
import {onPage,read,drawn} from './lib/planner_page.mjs';
import {ReportsLibrary} from '../src/components/league/reports_library.js';
import {CORRECTIONS} from '../src/components/league/parts.js';
import {readPinnedProjection,readPinnedArticles} from '../scripts/lib/hosted_snapshot.mjs';
import {playerIndex} from '../src/data/player_index.js';
import {franchiseById} from '../src/data/sim_franchises.js';
import {starterScoring,weeksOf,rankText,reportRows,POSITIONS,StarterScoring} from '../src/components/league/starter_scoring.js';
import {benchBurns} from '../src/components/league/bench_burns.js';
import {highsByEra,SCORING_ERAS,HELD_TEAM,seasonOf} from '../src/components/league/history_model.js';
import {searchPastNames} from '../src/components/league/past_names.js';
import {LeagueTrackers} from '../src/components/league/history.js';
import {ownersIn} from '../src/components/league/move_owners.js';
import {VerifiedMoves,unknownContracts,moveTitle} from '../src/components/standings/transactions_verified.js';
import {VerifiedStandings,STANDINGS_VIEWS} from '../src/components/standings/standings_verified.js';
import {matchupHref} from '../src/components/standings/scores_verified.js';
import {playerStories,tradeStories,spoken} from '../src/components/standings/center_mentions.js';
import {seasonRows,allGames,pointsOf} from '../src/components/league/season_model.js';
import {PAST_SEASONS} from '../src/data/past_seasons.js';
import {ownerNow,ownerSince} from '../src/components/league/preview.js';
import {FranchiseProfile} from '../src/components/league/franchise.js';
import {LEAGUE_TRACKERS} from '../src/data/reports.js';
const S=readPinnedProjection(APP),index=playerIndex(S),WEEKS=weeksOf(S).regular;
const draw=fn=>onPage(()=>{document.documentElement={classList:{contains:n=>n==='ups-theme-dark'},dataset:{}};return read(fn());});
test('starter scoring gives the approved board’s figures',()=>{
 const now=starterScoring(S,WEEKS),late=starterScoring(S,WEEKS.slice(-4)),cell=(p,from=now)=>from.cells.get('0008|'+p);
 // [starts, points, per start, rank, league average, Weeks 11–14 per start, its rank], as drawn
 const board={QB:[28,'551.3','19.7','8','21.2','17.4','9'],RB:[33,'338.9','10.3','11','14.8','14.1','6'],WR:[47,'843.1','17.9','2','14.1','15.4','4'],TE:[18,'182.2','10.1','9','12.3','7.5','9'],PK:[14,'157.7','11.3','3','9.6','10.0','T-6'],PN:[14,'96.0','6.9','9','7.1','7.8','4'],DL:[29,'276.0','9.5','1','7.0','11.2','1'],LB:[33,'266.5','8.1','8','8.1','7.0','8'],DB:[36,'297.8','8.3','5','8.3','5.8','12']};
 assert.deepEqual(Object.keys(board),[...POSITIONS]);
 for(const p of POSITIONS){const c=cell(p),l=cell(p,late);assert.deepEqual([c.starts,c.points.toFixed(1),c.perStart.toFixed(1),rankText(c),now.average[p].toFixed(1),l.perStart.toFixed(1),rankText(l)],board[p],p);}
 assert.deepEqual(now.unplaced,[]);
});
test('starter scoring counts every starter once a week, keeps the playoffs apart and a start with no score is still a start',()=>{
 const now=starterScoring(S,WEEKS),started=S.playerScores.lineups.flatMap(l=>l.players.filter(p=>p.status==='starter')),all=[...now.cells.values()];
 assert.equal(all.reduce((n,c)=>n+c.starts,0),started.length);assert.equal(now.unscored,started.filter(p=>p.points===null).length);
 for(const r of S.rows){const got=all.filter(c=>c.franchiseId===r.franchiseId).reduce((n,c)=>n+c.points,0);assert.ok(Math.abs(got-seasonRows(S).find(x=>x.franchiseId===r.franchiseId).pointsFor)<.51,r.franchiseId);}
 const part=starterScoring(S,[3]);assert.equal([...part.cells.values()].reduce((n,c)=>n+c.starts,0),S.playerScores.lineups.filter(l=>l.week===3).flatMap(l=>l.players.filter(p=>p.status==='starter')).length);
 assert.ok(weeksOf(S).playoffs.every(w=>w>S.throughWeek)&&WEEKS.every(w=>w<=S.throughWeek));
 const none=starterScoring(S,[]);assert.equal(none.cells.get('0008|QB').perStart,null);assert.equal(rankText(none.cells.get('0008|QB')),null);assert.equal(none.average.QB,null);
 const rows=reportRows(S,now,'Weeks 1–14');assert.equal(rows.length,1+12*9);assert.ok(rows.every(r=>r.length===9));
 const text=draw(()=>StarterScoring(S,'0008'));assert.doesNotMatch(text,/\bNaN\b|undefined/);assert.match(text,/It isn’t wins added/);assert.match(text,/8\.2/);
});
test('the average opponent counts every opponent of a week once per matchup',()=>{
 const rows=seasonRows(S);let several=0;
 for(const r of rows){const faced=[];for(const g of allGames(S)){if(g.week>S.throughWeek)continue;const other=g.franchiseA===r.franchiseId?g.franchiseB:g.franchiseB===r.franchiseId?g.franchiseA:null;if(other)faced.push([g.week,S.playerScores.lineups.find(l=>l.week===g.week&&l.franchiseId===other).players.filter(p=>p.status==='starter').reduce((n,p)=>n+(p.points===null?0:p.points),0)]);}
  several+=new Set(faced.map(f=>f[0])).size<faced.length?1:0;assert.equal(faced.length,r.wins+r.losses+r.ties);
  assert.ok(Math.abs(faced.reduce((n,f)=>n+f[1],0)/faced.length-r.pointsAgainst)<.06,r.franchiseId);}
 assert.equal(several,12,'every team had weeks with more than one opponent');
});
test('bench burns: same position, both scores known, 15 or more, one a week for each team',()=>{
 const all=benchBurns(S),pos=id=>index.byId.get(id).pos;assert.ok(all.length);assert.equal(new Set(all.map(b=>b.franchiseId+b.week)).size,all.length);
 for(const b of all){assert.ok(b.by>=15-1e-9);assert.equal(pos(b.bench.playerId),pos(b.starter.playerId));const l=S.playerScores.lineups.find(x=>x.week===b.week&&x.franchiseId===b.franchiseId),of=s=>l.players.filter(p=>p.status===s&&p.points!==null);
  const widest=Math.max(...of('nonstarter').flatMap(x=>of('starter').filter(y=>pos(y.playerId)===pos(x.playerId)).map(y=>x.points-y.points)));assert.ok(Math.abs(widest-b.by)<1e-9);}
});
test('weekly scores are ranked only inside their own scoring era',()=>{
 const list=highsByEra(PAST_SEASONS);assert.ok(list.length>=12);
 for(const e of SCORING_ERAS){const own=list.filter(w=>w.scoring===e.name),every=PAST_SEASONS.seasons.filter(s=>s.season>=e.from&&s.season<=e.to).flatMap(s=>s.rows.flatMap(r=>r.scores));if(!every.length)continue;assert.equal(own[0].score,Math.max(...every),e.name);assert.ok(own.every(w=>w.season>=e.from&&w.season<=e.to));}
 for(const s of PAST_SEASONS.seasons)assert.equal(SCORING_ERAS.filter(e=>s.season>=e.from&&s.season<=e.to).length,1,String(s.season));
});
test('a past team name leads to its owner’s career, and a name under review is never matched',()=>{
 const found=searchPastNames('bad newz');assert.equal(found.length,1);assert.match(found[0].href,/^#\/league\/history\/owner-careers\/o\d+$/);assert.match(found[0].detail,/today$|former owner$/);
 assert.deepEqual(searchPastNames(''),[]);assert.deepEqual(searchPastNames('x'),[]);assert.deepEqual(searchPastNames(HELD_TEAM),[]);
 const shown=new Set(PAST_SEASONS.seasons.flatMap(s=>s.rows.map(r=>r.team)).filter(Boolean));for(const letters of ['th','er','an','on'])for(const x of searchPastNames(letters,PAST_SEASONS,99))assert.ok(shown.has(x.label));
 assert.equal(seasonOf(PAST_SEASONS,2018).rows.length,12);
});
test('a matchup opens in Game Day: your own with that opponent, others on the scoreboard',()=>{
 const g=allGames(S).find(x=>x.week===5&&x.franchiseA==='0008'||x.week===5&&x.franchiseB==='0008'),other=g.franchiseA==='0008'?g.franchiseB:g.franchiseA;
 assert.equal(matchupHref(g,'0008'),'#/game-day/my-matchups/week-5/vs-'+other);
 const away=S.rows.map(r=>r.franchiseId).find(id=>id!==g.franchiseA&&id!==g.franchiseB);assert.equal(matchupHref(g,away),'#/game-day/scoreboard/week-5/game-'+g.franchiseA+'-'+g.franchiseB,'the address names the game');
});
test('every season view of the standings says All-Play and points are regular season only',()=>{
 for(const view of STANDINGS_VIEWS.filter(v=>!['Playoff picture','Brackets'].includes(v)))assert.match(draw(()=>VerifiedStandings(S,'0008',{view})),/All-Play and points on this page are regular season only/,view);
});
test('a signed player with no contract on record says so, and nothing is worked out for him',()=>{
 const row=S.transactions.rows.find(r=>r.kind==='blindBid'&&index.byId.get(r.added[0].slice(1))?.franchiseId===r.franchiseId),id=row.added[0].slice(1),p=index.byId.get(id);
 assert.deepEqual(unknownContracts(row,index.byId),[]);assert.deepEqual(unknownContracts(row,new Map([[id,{...p,contract:null}]])).map(x=>x.id),[p.id]);
 assert.deepEqual(unknownContracts(row,new Map([[id,{...p,contract:null,franchiseId:null}]])),[],'he has moved on');
 assert.deepEqual(unknownContracts({...row,kind:'ir'},new Map([[id,{...p,contract:null}]])),[]);
 const copy=structuredClone(S);copy.contracts.rows=copy.contracts.rows.filter(c=>c.playerId!==id);copy.transactions.rows=[row];
 assert.match(draw(()=>VerifiedMoves(copy,'0008')),/Contract details unavailable/);assert.doesNotMatch(draw(()=>VerifiedMoves({...S,transactions:{...S.transactions,rows:[row]}},'0008')),/Contract details unavailable/);
});
test('a player nobody has a name for is said to have none, and a trade with nothing on one side says so',()=>{
 const T=S.transactions,trade=T.rows.find(r=>r.kind==='trade'),odd={...trade,added:['p9999999'],removed:[]},page=draw(()=>VerifiedMoves({...S,transactions:{...T,rows:[odd]}},'0008'));
 assert.match(page,/Name not listed/);assert.match(page,/Sent: nothing recorded/);
});
test('moves can be filtered by owner: whoever had that franchise in that season, never today’s owner put back in time',()=>{
 const now=ownersIn(PAST_SEASONS,2026);assert.equal(now.length,12);assert.equal(new Set(now.map(o=>o.franchiseId)).size,12);
 for(const o of now){const owner=PAST_SEASONS.owners.find(x=>x.id===o.id);assert.equal(owner.now,o.franchiseId);assert.equal(owner.name,null);assert.match(o.label,/ · owner since 20\d\d$/);}
 for(const s of PAST_SEASONS.seasons){const then=ownersIn(PAST_SEASONS,s.season);
  assert.deepEqual(then.map(o=>o.franchiseId+o.id).sort(),s.rows.map(r=>r.id+r.owner).sort());   // the register's owner for that season
  for(const o of then){const joint=o.franchiseId==='0002'&&s.season===2018;assert.equal(/ · joint owners in 2018$/.test(o.label),joint,o.label);
   if(!joint){const [,a,b=/ in \d{4}$/.test(o.label)?a:9999]=/owner (?:since |in )?(\d{4})(?:–(\d{4}))?$/.exec(o.label);assert.ok(Number(a)<=s.season&&Number(b)>=s.season,o.label);}}}
 // a franchise that changed hands has a different owner before and after, and the earlier one is not said to have it "since"
 const then=ownersIn(PAST_SEASONS,2010),moved=now.filter(o=>then.find(x=>x.franchiseId===o.franchiseId).id!==o.id);assert.ok(moved.length>=5);
 for(const o of moved)assert.doesNotMatch(then.find(x=>x.franchiseId===o.franchiseId).label,/since/);
 const page=draw(()=>VerifiedMoves(S,'0008',{history:PAST_SEASONS}));assert.match(page,/ · owner since 20/);assert.match(page,/earlier owners aren’t listed/);assert.doesNotMatch(draw(()=>VerifiedMoves(S,'0008')),/ · owner since 20/);
});
test('each franchise says how long today’s owner has had it, and the league only when that differs',()=>{
 // from the ownership register, all twelve; 0002's owner left after 2017 and came back in 2023, and 2018 is credited to nobody
 const SINCE={'0001':'since 2011 · in UPS since 2010','0002':'since 2023 · also in UPS 2012–2017','0003':'since 2017','0004':'since 2011 · in UPS since 2010','0005':'since 2023','0006':'since 2025','0007':'since 2012','0008':'since 2011 · in UPS since 2010','0009':'since 2011','0010':'since 2011','0011':'since 2010','0012':'since 2011'};
 for(const [id,words] of Object.entries(SINCE)){
  const owner=ownerNow(PAST_SEASONS,id),held=PAST_SEASONS.seasons.map(s=>s.rows.find(r=>r.id===id));assert.equal(ownerSince(owner),words,id);
  // season by season: theirs every year from "since" on, somebody else's the year before
  for(let i=0;i<held.length;i++)if(PAST_SEASONS.seasons[i].season>=owner.since)assert.equal(held[i].owner,owner.career.owner.id,id);
  const before=held[PAST_SEASONS.seasons.findIndex(s=>s.season===owner.since-1)];if(before)assert.notEqual(before.owner,owner.career.owner.id,id);
  assert.ok(draw(()=>FranchiseProfile(S,id,'Overview',()=>{},{history:PAST_SEASONS})).includes('same owner '+words),id);
 }
 assert.ok(!ownerNow(PAST_SEASONS,'0002').career.rows.some(r=>r.season===2018));
 // an owner who took over this year has it since this year, and nobody else's years
 const sold={...PAST_SEASONS,owners:[...PAST_SEASONS.owners.map(o=>o.now==='0006'?{...o,now:null}:o.id==='o01'?{...o,now:'0006'}:o)]};assert.equal(ownerNow(sold,'0006').since,2026);
});
test('a trade links only to stories that tell of it, and to none without the issues’ text',()=>{
 const articles=readPinnedArticles(APP,S),name=x=>S.transactions.players.find(p=>'p'+p.playerId===x).name,day=at=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date(at*1000));let linked=0;
 for(const r of S.transactions.rows.filter(x=>x.kind==='trade')){const players=[...r.added,...r.removed].filter(x=>x[0]==='p').map(name),q={day:day(r.at),teams:[r.franchiseId,r.partnerId],players,index},got=tradeStories(S.center,q,articles);
  assert.deepEqual(tradeStories(S.center,q,null),[]);if(!players.length)assert.deepEqual(got,[]);linked+=got.length?1:0;assert.equal(new Set(got.map(x=>x.issue.id)).size,got.length);
  for(const {issue} of got){assert.ok(issue.publishedOn>=q.day);const all=JSON.stringify(articles.issues.find(a=>a.id===issue.id));assert.ok(players.some(p=>all.includes(spoken(p).split(' ').at(-1))));for(const t of q.teams)assert.ok(t===issue.franchiseId||all.toLowerCase().includes(franchiseById(t).name.toLowerCase()));}}
 assert.ok(linked>=10);assert.equal(spoken('Last, First'),'First Last');assert.deepEqual(playerStories(S.center,'Nobody Atall',articles),[]);
});
test('losing bids, private offers, plans and unsent tags are nowhere in League’s moves or trackers',()=>{
 const kinds=new Set(['taxi','freeAgent','blindBid','ir','trade','freeAgentAuction','commissioner','expiredRookieAuction','draft']);
 for(const r of S.transactions.rows){assert.ok(kinds.has(r.kind),r.kind);assert.deepEqual(Object.keys(r).filter(k=>/lost|losing|bids|offer|plan|proxy|comment|max/i.test(k)),[]);assert.doesNotMatch(moveTitle(r),/lost|outbid|offer|propos/i);}
 assert.doesNotMatch(draw(()=>LeagueTrackers()),/\$\d|outbid|high bid/i);
});
test('trackers keep activity apart from the commissioner’s decisions',()=>{
 assert.deepEqual(LEAGUE_TRACKERS.filter(t=>t.official).map(t=>t.name),['Rulings and penalties']);const text=draw(()=>LeagueTrackers());
 assert.ok(text.indexOf('League activity')<text.indexOf('Commissioner decisions'));assert.ok(text.indexOf('Auction nominations')<text.indexOf('Commissioner decisions'));assert.ok(text.indexOf('Rulings and penalties')>text.indexOf('Commissioner decisions'));
});
test('every mention of changed scores leads to the one list in Statistics, and none says it isn’t here',()=>{
 onPage(()=>{document.documentElement={classList:{contains:()=>true},dataset:{}};
  for(const [name,part] of [['Reports Library',ReportsLibrary({report:'',group:null})],['Standings',VerifiedStandings(S,'0008')]]){const box=drawn(part),links=box.all(p=>p.tagName==='A'&&p.attrs.href===CORRECTIONS);
   if(name==='Reports Library')assert.equal(links.length,1);assert.doesNotMatch(box.textContent,/isn’t on this site yet|isn’t connected yet, so there are no counts/,name);}});
 for(const f of ['standings_verified.js','center_reader.js'])assert.match(fs.readFileSync(APP+'/src/components/standings/'+f,'utf8'),/href:CORRECTIONS\},'See every score change'/,f);
});
