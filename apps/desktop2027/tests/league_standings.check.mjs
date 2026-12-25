// League › Standings and the franchise page: every worked-out figure is done again here from the recorded scores, and the words keep to the league's rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ForecastHistory,weeksKnown,accuracyOf,ACCURACY_CHECKED} from '../src/components/league/forecast_history.js';
import {APP} from './lib/files.mjs';
import {onPage,read} from './lib/planner_page.mjs';
import {league} from './lib/playoffs_league.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {seasonRows} from '../src/components/league/season_model.js';
import {weekFacts,seasonPlaces,Weekly,Trends,WEEKLY_MODES} from '../src/components/standings/weekly_trends.js';
import {VerifiedStandings,STANDINGS_VIEWS} from '../src/components/standings/standings_verified.js';
import {hawktuahPicks,draftStakes} from '../src/components/league/brackets.js';
import {ruleAt} from '../src/components/rules/official.js';
import {lineupFacts,efficiencyRank,FranchiseProfile,PROFILE_VIEWS,profileView,spans} from '../src/components/league/franchise.js';
import {ownerNow,pastSeasons,thisWeek} from '../src/components/league/preview.js';
import {HELD_TEAM} from '../src/components/league/history_model.js';
import {PAST_SEASONS} from '../src/data/past_seasons.js';
const S=readPinnedProjection(APP),rows=seasonRows(S),T=S.throughWeek,near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,m+' '+a+' '+b);
const draw=fn=>onPage(()=>{document.documentElement={classList:{contains:n=>n==='ups-theme-dark'},dataset:{}};return read(fn());});
test('each week’s place and All-Play come from that week’s scores and add up to the season’s',()=>{
 const facts=weekFacts(S,rows,T),places=seasonPlaces(facts,T);
 for(const r of rows){const f=facts.get(r.franchiseId),sum=k=>f.reduce((n,w)=>n+w[k],0);
  assert.deepEqual([sum('wins'),sum('losses'),sum('ties')],[r.allPlayWins,r.allPlayLosses,r.allPlayTies]);assert.deepEqual([0,1,2].map(i=>f.reduce((n,w)=>n+w.record[i],0)),[r.wins,r.losses,r.ties],'the weeks’ records make the season’s');
  near(f.at(-1).pct,r.allPlayPct,r.franchiseId);assert.equal(places.get(r.franchiseId).at(-1),r.allPlayRank);
  for(let i=0;i<T;i++)assert.equal(f[i].place,1+rows.filter(o=>o.weekly[i]>r.weekly[i]).length);}
 for(let i=0;i<T;i++)assert.equal([...facts.values()].filter(f=>f[i].low).length,1);
});
test('lineup efficiency covers every team week, never beats the best possible, and starters’ points by position make the season’s points',()=>{
 const facts=lineupFacts(S);assert.equal(facts.size,12);
 for(const [id,t] of facts){const r=rows.find(x=>x.franchiseId===id);assert.equal(t.counted,T);assert.ok(t.efficiency>0&&t.efficiency<=1);for(const w of t.weeks){assert.ok(w.best>=w.actual-1e-9);assert.ok(Math.abs(w.actual-r.weekly[w.week-1])<.051,'the recorded score');}
  assert.ok(Math.abs(Object.values(t.by).reduce((a,b)=>a+b,0)-r.pointsFor)<.51,id);}
 assert.equal(lineupFacts({rows:[]}),null,'no lineups, no figure');
 // a week whose players can't all be placed is left out and never counted as zero
 const copy=structuredClone(S);copy.playerScores.lineups.find(l=>l.franchiseId==='0008'&&l.week===3).players[0].playerId='999999999';const cut=lineupFacts(copy).get('0008');assert.equal(cut.counted,T-1);assert.equal(cut.weeks.find(w=>w.week===3).best,null);
});
test('the seeding words stop where the league’s rules stop',()=>{
 const text=draw(()=>VerifiedStandings(S,'0008',{view:'Overall'})),three=/Seeds 3 to 6:[\s\S]*?Division winners:/.exec(text)[0];
 assert.match(three,/All-Play %, then points scored/);assert.doesNotMatch(three,/head-to-head|coin|power rank|record/i);assert.match(text,/Unresolved · commissioner ruling/);assert.doesNotMatch(text,/overall record|no league rule/);assert.match(text,/H1 to H6: ?the other six teams by All-Play %, then points scored\./);
 assert.match(text,/Wild cards:[\s\S]*?Then points scored, head-to-head, power rank, coin flip/);for(const label of ['Official','Calculated','Three separate orders'])assert.ok(text.includes(label),label);
});
test('every standings view and franchise view draws, with nothing missing shown as a number',()=>{
 for(const view of STANDINGS_VIEWS)assert.doesNotMatch(draw(()=>VerifiedStandings(S,'0008',{view,more:true,forecasts:PAST_SEASONS.forecasts})),/undefined|NaN|null|\[object/,view);
 for(const mode of WEEKLY_MODES)assert.doesNotMatch(draw(()=>Weekly(S,rows,'0008',mode)),/undefined|NaN|\[object/,mode);
 for(const r of rows)for(const view of PROFILE_VIEWS)assert.doesNotMatch(draw(()=>FranchiseProfile(S,r.franchiseId,view,()=>{},{me:'0008',forecasts:PAST_SEASONS.forecasts})),/undefined|NaN|\[object/,r.franchiseId+' '+view);
 assert.match(draw(()=>Trends({...S,throughWeek:1},rows,'0008')),/once two weeks are final/);
 const bare=draw(()=>FranchiseProfile(S,'0008','Overview',()=>{},{me:'0008',forecasts:null}));assert.match(bare,/No saved forecasts in this copy/);
 assert.equal(profileView('weekly-scores'),'Performance');assert.equal(profileView('performance'),'Performance');assert.equal(profileView(undefined),'Overview');
});
test('the picks a Hawktuah Bowl team plays for follow the bracket: the byes can’t fall below the 3rd-place game',()=>{
 const {s,ids}=league({through:14}),picks=hawktuahPicks(s,ids[0],Date.parse('2026-12-15T12:00:00Z')/1000);
 assert.deepEqual(picks.map(p=>[p.seed,p.picks.length,p.picks[0],p.picks.at(-1)]),[['H1',4,'1.01','1.04'],['H2',4,'1.01','1.04'],...[3,4,5,6].map(n=>['H'+n,6,'1.01','1.06'])]);assert.deepEqual(picks.map(p=>p.franchiseId),ids.slice(6));
 assert.deepEqual(hawktuahPicks({...S,seeds:null},'0008'),[]);
});
test('a franchise page credits its present owner only, with that owner’s team names up to today',()=>{
 const H=pastSeasons();for(const r of rows){const o=ownerNow(H,r.franchiseId);assert.ok(o,r.franchiseId+' has an owner on record');assert.ok(o.career.rows.every(x=>x.owner===o.career.owner.id));
  const names=spans(o.career,r.franchiseId,S.season);assert.equal(names.filter(n=>n.now).length,1);assert.ok(names.at(-1).now);assert.equal(names[0].from,o.career.from);assert.ok(names.every(n=>n.label===HELD_TEAM||n.team||n.now));}
 assert.equal(ownerNow({...H,owners:H.owners.map(o=>({...o,now:null}))},'0008'),null);
 const now=thisWeek(S,'0008');assert.equal(now.week,S.postseason.currentWeek);
});
test('a team whose lineup efficiency is unknown is left out of the ranking, never ranked as zero',()=>{
 const facts=new Map([['a',{efficiency:.9}],['b',{efficiency:.8}],['c',{efficiency:null}],['d',{efficiency:.8}]]);
 assert.deepEqual(['a','b','c','d'].map(id=>efficiencyRank(facts,id)),['1st of 3 · 1 unknown','2nd of 3 · 1 unknown',null,'2nd of 3 · 1 unknown']);
 assert.match(efficiencyRank(lineupFacts(S),'0008'),/^\d+(st|nd|rd|th) of 12$/);
});
test('the picks the last games decide are the ones the draft rule names, and the page cites that rule',()=>{
 const rule=ruleAt('s1-a1').lines.map(l=>l.text??'').join(' | '),stakes=new Map(draftStakes(S).map(r=>[r.key,r]));
 for(const [key,winner,loser] of [['championshipfinal','1.12','1.11'],['championshipthird','1.10','1.09'],['championshipplacement','1.07','1.08'],['hawktuahfinal','1.01','1.02'],['hawktuahthird','1.03','1.04'],['hawktuahplacement','1.05','1.06']])assert.deepEqual([stakes.get(key)?.winner,stakes.get(key)?.loser],[winner,loser],key+' of '+[...stakes.keys()]);
 for(const words of ['1.01 = Toilet Bowl champion','1.02 = Toilet Bowl runner-up','1.03 = Toilet Bowl semifinal winner','winner gets 1.05, loser gets 1.06','winner gets 1.07, loser gets 1.08','1.09 = championship semifinal loser','1.11 = championship runner-up','1.12 = UPS champion'])assert.ok(rule.includes(words),words);
 assert.match(draw(()=>VerifiedStandings(S,'0008',{view:'Playoff picture',forecasts:PAST_SEASONS.forecasts})),/What each last game decides[\s\S]*A1 · Rookie Draft/);
});
test('how close a forecast came shows for the two that were checked, with the checked figures, and no other',()=>{
 const F=PAST_SEASONS.forecasts,seeds=S.seeds.rows.map((r,i)=>({franchiseId:r.franchiseId,seed:i<6?i+1:'H'+(i-5)})),made=new Set(seeds.slice(0,6).map(r=>r.franchiseId)),words=n=>n+' of 12 teams on the right side of 50% to make the playoffs';
 assert.deepEqual(F.saved.map(s=>[weeksKnown(s),accuracyOf(s,made)]).filter(([,a])=>a),[[0,{text:words(9),brier:'0.173'}],[11,{text:words(12),brier:'0.014'}]]);
 assert.deepEqual(ACCURACY_CHECKED.map(c=>c.through),[0,11]);assert.equal(accuracyOf(F.saved.at(-1),null),null);
 assert.equal(accuracyOf(F.saved.at(-1),new Set([...made].slice(1))),null,'a result that no longer matches the check isn’t shown');
 for(const s of F.saved.slice(1)){const page=draw(()=>ForecastHistory({forecasts:F,state:{forecast:s.through},set(){},me:'0008',seeds})),box=/How close it came[\s\S]*?Champion/.exec(page)[0];
  assert.ok(box.includes(words(9))&&box.includes('0.173')&&box.includes('Calculated'),'preseason');
  if(s.through===11){assert.ok(box.includes(words(12))&&box.includes('0.014'));assert.doesNotMatch(box,/Not verified/);}else assert.match(box,new RegExp('Week '+s.through+' ?Not verified'));assert.doesNotMatch(page,/called right|bracket places/);}
 assert.match(draw(()=>VerifiedStandings(S,'0008',{view:'Playoff picture',forecasts:F})),/In-season accuracy ?Not verified/);
});
