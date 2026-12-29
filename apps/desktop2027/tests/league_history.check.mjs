// League › History against the league's own records. Owner names are read from the ownership register at test time; none is written here.
// Expected answers come from the register, MFL's saved standings and arithmetic done again below, never from the code under test.
import {shownOwnerName} from '../scripts/lib/owner_names.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readLeagueHistory,readLeagueHistorySources,leagueHistoryFrom,FRANCHISES} from '../scripts/lib/league_history_snapshot.mjs';
import {plainTeamName,isHeld} from '../scripts/lib/ownership_register.mjs';
import {ERAS,HELD_TEAM,careers,champions,titleCounts,records,rivalries,jointSeasons,divisionSeasons,divisionCycle,cycleStarts,cycleStart,finalTable,seasonOf,searchOwners,yearsText,pairedSeasons,allPlay} from '../src/components/league/history_model.js';
import {forecastsFrom,readForecastSources} from '../scripts/lib/forecast_snapshot.mjs';
import {LEAGUE_REPORTS,LEAGUE_TRACKERS} from '../src/data/reports.js';
import {PAST_SEASONS} from '../src/data/past_seasons.js';
import {pastSeasonsModule,withoutNames,PAST_SEASONS_FILE} from '../scripts/lib/past_seasons_snapshot.mjs';
import {JOINT,jointOwner} from '../scripts/lib/joint_owners.mjs';
import {people,hasNames} from '../src/components/league/people.js';
import {LeagueHistory,HISTORY_VIEWS} from '../src/components/league/history.js';
import {onPage,read} from './lib/planner_page.mjs';
import fs from 'node:fs';
import {finishRows,finishText} from '../src/components/league/final_standings.js';
import {currentView} from '../src/components/game_day/playoffs/model.js';
import {readPlayoffHistory} from '../scripts/lib/playoffs_history_snapshot.mjs';
import {league} from './lib/playoffs_league.mjs';
const raw=readLeagueHistorySources(APP),H=leagueHistoryFrom(raw,2026),alias=raw.register.owner_aliases,person=n=>shownOwnerName(alias[n]??n,alias);
const reg=new Map(raw.register.rows.map(r=>[r.season+'|'+r.franchise_id,r])),nameOf=id=>H.owners.find(o=>o.id===id).name,copy=v=>JSON.parse(JSON.stringify(v));
// The one season two people owned a team together (DR-OWNER2018REC-02): written out here on purpose, so the page can't widen the list by itself.
const open=(year,id)=>id==='0002'&&year===2018,solo=['0002','0005'].map(id=>person(reg.get('2019|'+id).owner)),PAIR=H.owners.filter(o=>o.joint)[0],heldBy=(year,id)=>open(year,id)?PAIR.name:person(reg.get(year+'|'+id).owner);
test('every team in every finished season is credited to the owner the register names for that season',()=>{
 assert.deepEqual(H.seasons.map(s=>s.season),Array.from({length:16},(_,i)=>2010+i));
 for(const s of H.seasons){assert.equal(s.rows.length,12);for(const r of s.rows){const want=reg.get(s.season+'|'+r.id);assert.equal(nameOf(r.owner),heldBy(s.season,r.id),s.season+' '+r.id);
  const team=plainTeamName(want.team_name);assert.equal(r.team,isHeld(team)?null:team,s.season+' '+r.id);}}
});
test('every champion and runner-up is the register’s, by season, team name and owner',()=>{
 const list=champions(H);assert.equal(list.length,16);assert.equal(raw.register.finals.length,16);
 for(const f of raw.register.finals){const c=list.find(c=>c.season===f.season);
  assert.deepEqual([c.id,c.owner.name,c.label],[f.champion_franchise_id,person(f.champion),plainTeamName(f.champion_team)],String(f.season));
  assert.deepEqual([c.runnerUp.id,c.runnerUp.owner.name],[f.runner_up_franchise_id,person(f.runner_up)],String(f.season));}
 // 2010 belongs to that season's owner of the team R-11, who isn't the person holding that franchise now
 const first=list.at(-1),holder=person(reg.get('2026|'+first.id).owner);assert.equal(first.season,2010);assert.equal(first.label,'R-11');assert.notEqual(first.owner.name,holder);assert.equal(first.owner.now,null);
 assert.equal(careers(H).find(c=>c.owner.name===holder).titles.length,0,'today’s owner of that franchise has no title');
 assert.deepEqual([titleCounts(list).length,titleCounts(list)[0].years.length],[11,3]);
 const dynasty=champions(H,ERAS[1]);assert.deepEqual([dynasty.length,titleCounts(dynasty).length,dynasty.at(-1).season],[15,10,2011]);
 const counted=new Map();for(const f of raw.register.finals)counted.set(person(f.champion),[...(counted.get(person(f.champion))??[]),f.season]);
 for(const t of titleCounts(list))assert.deepEqual(t.years,counted.get(t.owner.name),t.owner.id);
});
test('every ownership change splits the record: no season is given to the owner before or after',()=>{
 let changes=0;const all=careers(H),by=new Map(all.map(c=>[c.owner.name,c]));
 for(const id of FRANCHISES)for(let y=2011;y<=2025;y++){const was=person(reg.get((y-1)+'|'+id).owner),now=person(reg.get(y+'|'+id).owner);if(was===now)continue;changes++;if(open(y,id)||open(y-1,id))continue;
  assert.ok(by.get(now).rows.some(r=>r.season===y&&r.id===id),y+' '+id);assert.ok(!by.get(was).rows.some(r=>r.season===y&&r.id===id),y+' '+id);assert.ok(!by.get(now).rows.some(r=>r.season===y-1&&r.id===id),y+' '+id);}
 // the register's own list of who held what, and when, counts the same changes
 assert.equal(changes,raw.register.tenures.length-12-raw.register.tenures.filter(t=>t.first_season===2026).length);
 assert.equal(all.reduce((n,c)=>n+c.seasons,0),16*12,'every season is credited exactly once');
 for(const c of all)assert.equal(new Set(c.rows.map(r=>r.season)).size,c.rows.length,'one team a season for each person');
});
test('records, points and All-Play are MFL’s and the league’s own for every season they can be checked against',()=>{
 for(const s of H.seasons){
  const saved=raw.standings[s.season].rows,table=finalTable(s),games={2010:16}[s.season]??(s.season<2021?26:37);assert.deepEqual(table.map(r=>r.finish),[1,2,3,4,5,6,7,8,9,10,11,12]);
  for(const r of table){const o=saved.find(x=>x.franchise_id===r.id);assert.deepEqual(r.record,[o.overall.w,o.overall.l,o.overall.t]);assert.equal(r.record.reduce((a,b)=>a+b),games);
   assert.equal(r.allPlay.reduce((a,b)=>a+b),11*s.weeks);if(s.season>2010){assert.ok(Math.abs(r.points-o.points_for)<.05);assert.deepEqual(r.allPlay,raw.allPlay.seasons[s.season].franchises[r.id].ap[s.weeks-1]);}}
  const total=table.map(r=>r.allPlay).reduce((a,b)=>a.map((v,i)=>v+b[i]));assert.equal(total[0],total[1]);
 }
 // 2010 by hand from MFL's 13 weekly scores: the champion won 96 and lost 47
 const ap=allPlay(seasonOf(H,2010));assert.deepEqual(ap.get('0008'),[96,47,0]);assert.notDeepEqual(ap.get('0008'),raw.allPlay.seasons[2010].franchises['0008'].ap[12],'the saved file’s 2010 is known to be wrong');
 assert.equal(Math.round(finalTable(seasonOf(H,2010))[0].perWeek*10)/10,144.7,'MFL’s own average');
});
test('2010 weekly scores are the right ones where the older archive holds another week’s score',()=>{
 // the eight corrections in the independent check of 2026-12-24, typed in from its table
 const s=seasonOf(H,2010);for(const [week,id,score] of [[2,'0008',128],[2,'0012',94.7],[3,'0008',108.2],[4,'0012',63],[5,'0008',110.7],[5,'0012',109.3],[6,'0003',100.2],[6,'0008',117.7]])assert.equal(s.rows.find(r=>r.id===id).scores[week-1],score,week+' '+id);
});
test('a missing season, owner, team, score, finish or champion stops everything; nothing falls back',()=>{
 for(const [what,break_] of Object.entries({
  season:r=>delete r.standings[2015],scores:r=>delete r.scores[2019],finishes:r=>delete r.finishes.finishes[2013],allPlay:r=>delete r.allPlay.seasons[2018],
  owner:r=>{r.register.rows=r.register.rows.filter(x=>!(x.season===2016&&x.franchise_id==='0003'));},two:r=>r.register.rows.push({...r.register.rows[0],owner:'Second'}),
  champion:r=>{r.register.finals=r.register.finals.filter(f=>f.season!==2010);},wrongChampion:r=>{r.register.finals.find(f=>f.season===2010).champion=r.register.rows.find(x=>x.season===2026&&x.franchise_id==='0008').owner;},
  score:r=>{r.scores[2014]['0004'][3]=0;},points:r=>{r.scores[2014]['0004'][3]+=1;},finish:r=>{r.finishes.finishes[2012]['0003']=2;},swapped:r=>{const f=r.finishes.finishes[2022];[f['0003'],f['0004']]=[f['0004'],f['0003']];},
  pairing:r=>{r.games.games.find(g=>g[0]===2021&&!g[6])[4]+=5;},record:r=>{r.standings[2023].rows[0].overall.w--;},division:r=>{r.standings[2017].rows[0].division='0'+(3-Number(r.standings[2017].rows[0].division));}})){
  const bad=copy(raw);break_(bad);assert.throws(()=>leagueHistoryFrom(bad,2026),/refused/,what);}
 assert.throws(()=>seasonOf(H,2009),/missing/);assert.throws(()=>divisionCycle(H,2008),/missing/);
});
test('a held name keeps its seasons and numbers under a neutral label, and search never finds it',()=>{
 const rows=H.seasons.flatMap(finalTable).filter(r=>r.team===null);assert.ok(rows.length>0);for(const r of rows){assert.equal(r.label,HELD_TEAM);assert.ok(r.points>0&&r.finish>0);}
 const text=JSON.stringify(H).toLowerCase(),held=[...new Set(raw.register.rows.map(r=>plainTeamName(r.team_name)).filter(isHeld))];assert.equal(held.length,2);
 for(const n of held){assert.ok(!text.includes(n.toLowerCase()));assert.deepEqual(searchOwners(careers(H),n),[]);}
});
test('careers join one person’s seasons across team names and franchises, and search finds them by an old name',()=>{
 const moved=[...new Set(raw.register.rows.map(r=>person(r.owner)))].filter(n=>new Set(raw.register.rows.filter(r=>person(r.owner)===n).map(r=>r.franchise_id)).size>1);assert.ok(moved.length>=5);
 for(const n of moved){const c=careers(H).find(c=>c.owner.name===n),want=raw.register.rows.filter(r=>person(r.owner)===n&&r.season<2026);if(!want.length)continue;assert.equal(c.seasons,want.length);assert.deepEqual(c.rows.map(r=>r.season+'|'+r.id),want.sort((a,b)=>a.season-b.season).map(r=>r.season+'|'+r.franchise_id));}
 const c=careers(H).find(c=>c.names.length>1&&c.names[0].team);assert.ok(searchOwners(careers(H),c.names[0].team.toUpperCase()).some(x=>x.owner.id===c.owner.id));
});
test('head to head: both sides agree, games are credited to that season’s owners, and seasons without pairings are not counted',()=>{
 assert.deepEqual(pairedSeasons(H),[2012,2020,2021,2022,2023,2024,2025]);
 for(const o of H.owners)for(const r of rivalries(H,o.id)){const back=rivalries(H,r.owner.id).find(x=>x.owner.id===o.id);assert.deepEqual([back.total[0],back.total[1],back.total[2]],[r.total[1],r.total[0],r.total[2]]);}
 // counted again straight from the game list and the register
 const want=new Map(),key=(y,a,b)=>[heldBy(y,a),heldBy(y,b)].join('>');
 for(const [y,,a,b,x,z] of raw.games.games)if(y<=2025){const w=x>z?[a,b]:x<z?[b,a]:null;if(w)want.set(key(y,...w),(want.get(key(y,...w))??0)+1);}
 for(const o of H.owners)for(const r of rivalries(H,o.id))assert.equal(r.total[0],want.get(o.name+'>'+r.owner.name)??0,o.id+' '+r.owner.id);
 assert.ok(rivalries(H,H.owners[0].id).every(r=>r.games.every(g=>g.playoff||pairedSeasons(H).includes(g.season))));
});
test('division cycles run three seasons, and strength is the three teams’ combined All-Play',()=>{
 assert.deepEqual(cycleStarts(H),[2023,2020,2017,2014,2011]);assert.deepEqual([2011,2013,2014,2025,2026].map(cycleStart),[2011,2011,2014,2023,2026]);
 const all=divisionSeasons(H);assert.equal(all.length,15*4);assert.equal(all.filter(d=>d.champion).length,15);
 for(const d of all){const [w,l,t]=[0,1,2].map(i=>d.teams.reduce((n,r)=>n+r.allPlay[i],0));assert.equal(d.teams.length,3);assert.equal(d.strength,(w+t/2)/(w+l+t));}
 for(const start of cycleStarts(H)){const c=divisionCycle(H,start);assert.equal(c.divisions.length,4);assert.equal(c.divisions.flatMap(d=>d.titles).length,3);assert.equal(c.owners.reduce((n,o)=>n+o.seasons,0),36);}
});
test('records list level marks together and say whose season it was',()=>{
 const r=records(H),rows=H.seasons.flatMap(finalTable);assert.equal(r.best[0].allPlayPct,Math.max(...rows.map(x=>x.allPlayPct)));assert.equal(r.worst[0].allPlayPct,Math.min(...rows.map(x=>x.allPlayPct)));
 assert.equal(r.high[0].score,Math.max(...H.seasons.flatMap(s=>s.rows.flatMap(x=>x.scores))));assert.ok(r.best.length>=5&&r.wins.every(x=>x.season>2010));
 assert.ok(records(H,ERAS[1]).worst.every(x=>x.season>2010));assert.equal(yearsText([2012,2025,2020,2021]),'2012, 2020–2021 and 2025');assert.equal(yearsText([2011]),'2011');
});
test('saved forecasts are copied as they were: dates, missing weeks, and first place is the title chance',()=>{
 const raw=readForecastSources(APP),f=forecastsFrom(raw,2026);assert.deepEqual(f.saved.map(s=>s.through),[0,1,2,5,6,7,8,9,10,11]);
 for(const s of f.saved){const file=s.through?raw.weeks[s.through]:raw.preseason;assert.equal(s.madeAt,file.generatedAtUtc);for(const r of s.rows){const t=file.teams.find(t=>t.franchiseId===r.franchiseId);assert.equal(r.title,s.through?t.currentTitleOdds:t.pTitle);assert.equal(r.playoffs,s.through?t.currentPlayoffOdds:t.pPlayoffs);
  if(r.finishes){assert.equal(r.finishes[0],r.title);const top=r.finishes.slice(0,6).reduce((a,b)=>a+b);assert.ok(Math.abs(top-r.playoffs)<.002,'the top six places are the championship bracket');assert.ok(Math.abs(r.seeds.slice(0,2).reduce((a,b)=>a+b)-r.bye)<.002);}}}
 assert.ok(f.saved.at(-1).rows.every(r=>r.finishes));assert.doesNotMatch(JSON.stringify(f),/shadow/i);
 for(const b of [r=>r.weeks[9].throughWeek=8,r=>r.weeks[9].teams.pop(),r=>r.weeks[9].teams[0].currentTitleOdds=1.2,r=>r.preseason.season=2025,r=>delete r.weeks[9].generatedAtUtc,r=>r.weeks[11].teams[0].currentTitleOdds-=.01]){const r=copy(raw);b(r);assert.throws(()=>forecastsFrom(r,2026),/refused/);}
});
test('every report and tracker that says it exists has a home, and the forecast report counts the saved ones',()=>{
 for(const r of [...LEAGUE_REPORTS,...LEAGUE_TRACKERS]){assert.equal(['later','building'].includes(r.state),r.home===null,r.name);if(r.state==='building')assert.ok(r.planned,r.name+' says where it will be');}
 assert.equal(LEAGUE_REPORTS.find(r=>r.name==='Forecast history').covers,'2026, '+forecastsFrom(readForecastSources(APP),2026).saved.length+' saved forecasts');
});
test('final standings: open places list every finish, a tie places neither team, and finished seasons come out as recorded',()=>{
 const early=Date.parse('2026-12-15T12:00:00Z')/1000,rows=(o,at=early)=>{const {s,ids}=league(o);return {ids,rows:finishRows(currentView(s,ids[0],at))};};
 // before Round 1: seeds 1 and 2 are sure of the top four, seeds 3 to 6 can finish anywhere in the bracket; the same six places lower for H1 to H6
 const start=rows({through:14}),of=(x,i)=>x.rows.find(r=>r.franchiseId===x.ids[i]);
 for(const [i,want] of [[0,[1,2,3,4]],[1,[1,2,3,4]],[2,[1,2,3,4,5,6]],[5,[1,2,3,4,5,6]],[6,[7,8,9,10]],[8,[7,8,9,10,11,12]]]){assert.deepEqual(of(start,i).finishes,want);assert.equal(of(start,i).state,'open');}
 assert.equal(finishText([5,6]),'5th or 6th');assert.equal(finishText([1,2,3,4]),'1st to 4th');assert.equal(finishText([12]),'12th');
 const tied=rows({through:17,scores:(week,n,won,g)=>['final','third','placement'].includes(g)?100:won?120:90});
 assert.ok(tied.rows.every(r=>r.state==='tied'&&r.finishes.length===2),'nobody is named after a tie');assert.deepEqual(of(tied,0).finishes,[1,2]);assert.deepEqual(of(tied,6).finishes,[7,8]);
 assert.equal(finishRows({sides:null}),null);
 const P=readPlayoffHistory(APP);
 for(const h of P.seasons.filter(h=>h.season>=2021)){
  const seeds=[...h.sides.championship.seeds,...h.sides.hawktuah.seeds],completed=['championship','hawktuah'].flatMap(k=>h.sides[k].games).map(g=>{const [a,b]=[...g.slots].sort((x,y)=>x.id<y.id?-1:1),r=(x,y)=>x>y?'W':'L';return {week:g.week,franchiseA:a.id,franchiseB:b.id,pointsA:a.points,pointsB:b.points,resultA:r(a.points,b.points),resultB:r(b.points,a.points)};});
  const s={season:h.season,throughWeek:14,snapshotDate:h.season+'-12-30',rows:seeds.map(franchiseId=>({franchiseId})),matchups:[],seeds:{rows:seeds.map(franchiseId=>({franchiseId}))},postseason:{currentWeek:17,finalThrough:17,completed,upcoming:[]}};
  for(const r of finishRows(currentView(s,seeds[0],0)))assert.deepEqual(r.finishes,[raw.finishes.finishes[h.season][r.franchiseId]],h.season+' '+r.franchiseId);
 }
});

// ---- the copy without anyone's name, which every build can carry
// a one-word name has to stand by itself: a team name that only starts with it isn't the owner's name
const wordIn=(text,name)=>new RegExp('(?<![A-Za-z])'+name.replace(/[^A-Za-z0-9 ]/g,'\\$&')+'(?![A-Za-z])','i').test(text);
test('the past seasons without names are the league’s own, up to date, and hold no owner’s name and no held team name',()=>{
 const file=fs.readFileSync(PAST_SEASONS_FILE,'utf8');assert.ok(file===pastSeasonsModule(withoutNames(readLeagueHistory(APP))),'out of date: run node scripts/lib/past_seasons_snapshot.mjs');
 const names=[...new Set(raw.register.rows.flatMap(r=>[r.owner,person(r.owner)]))];assert.ok(names.length>=26);for(const n of names)assert.ok(!wordIn(file,n),'an owner’s name');
 for(const n of new Set(raw.register.rows.map(r=>plainTeamName(r.team_name)).filter(isHeld)))assert.ok(!file.toLowerCase().includes(n.toLowerCase()),'a held team name');
 assert.ok(PAST_SEASONS.owners.every(o=>o.name===null)&&!hasNames(PAST_SEASONS)&&hasNames(H));
});
test('without names every number stays the same, and each owner has a label of their own that says who has the team now or when they played',()=>{
 const P=withoutNames(H),bare=list=>JSON.stringify(list,(k,v)=>k==='name'?undefined:v);
 for(const era of ERAS){assert.equal(bare(careers(P,era)),bare(careers(H,era)));assert.equal(bare(titleCounts(champions(P,era))),bare(titleCounts(champions(H,era))));assert.equal(bare(records(P,era)),bare(records(H,era)));}
 const who=[...people(P).values()];assert.equal(new Set(who.map(p=>p.full)).size,P.owners.length,'no two owners read the same');
 for(const p of who){const c=careers(P).find(c=>c.owner.id===p.id);if(p.now)assert.match(p.today,/^Now /);else assert.equal(p.today,(p.joint?'Joint owners (':'Former owner (')+(c.from===c.to?c.from:c.from+'–'+c.to)+')');}
});
test('the history pages without names show no owner’s name anywhere, and with names they do',()=>{
 const names=[...new Set(H.owners.filter(o=>o.name).map(o=>o.name))];
 for(const view of HISTORY_VIEWS)for(const era of ERAS)onPage(()=>{document.documentElement={classList:{contains:name=>name==='ups-theme-dark'},dataset:{}};const draw=history=>read(LeagueHistory({history,view,me:'0008',state:{era},set(){},next:'In progress'}));const bare=draw(PAST_SEASONS);for(const n of names)assert.ok(!wordIn(bare,n),view);assert.doesNotMatch(bare,/\bnull\b|undefined|native code/,view);if(['Champions','Owner careers','Records'].includes(view))assert.ok(names.some(n=>draw(H).includes(n)),view);});
});
test('a ruling can pick another recorded name for the screen, for that owner only',()=>{
 const changed=H.owners.filter(o=>o.name&&Object.hasOwn(alias,o.name));assert.equal(changed.length,1);assert.equal(shownOwnerName('Pat Example',alias),'Pat Example');
 assert.ok(H.owners.every(o=>o.name!==alias[changed[0].name]),'the other form isn’t shown');assert.throws(()=>shownOwnerName(alias[changed[0].name],{}),/refused/);
});
test('0002’s 2018 season is the joint pair’s own: one row, both names from the register, and in neither one’s solo career',()=>{
 assert.equal(H.owners.filter(o=>o.joint).length,1);assert.deepEqual(JOINT.map(j=>[j.ruling,j.season,j.franchiseId]),[['DR-OWNER2018REC-02',2018,'0002']]);
 for(const n of solo)for(const part of n.split(' '))assert.ok(PAIR.name.includes(part),'both people are named');assert.notEqual(solo[0],solo[1]);assert.equal(PAIR.now,null);
 for(const h of [H,PAST_SEASONS]){
  assert.deepEqual(h.seasons.flatMap(s=>s.rows.filter(r=>r.owner===PAIR.id).map(r=>[s.season,r.id])),[[2018,'0002']]);assert.deepEqual(jointSeasons(h).map(x=>[x.owner,x.season]),[[PAIR.id,2018]]);
  const c=careers(h).find(c=>c.owner.id===PAIR.id),table=finalTable(seasonOf(h,2018)).find(r=>r.id==='0002');
  assert.deepEqual([c.seasons,c.from,c.to,c.record,Math.round(table.points*10)/10,c.titles.length],[1,2018,2018,[6,20,0],2347.4,0]);
  assert.equal(careers(h).reduce((n,c)=>n+c.seasons,0),16*12);assert.equal(careers(h,ERAS[1]).reduce((n,c)=>n+c.seasons,0),15*12);
  const cycle=divisionCycle(h,2017);assert.equal(cycle.owners.find(o=>o.owner.id===PAIR.id).seasons,1);assert.equal(cycle.owners.reduce((n,o)=>n+o.seasons,0),36);}
 // each of the two starts in 2019, at the franchise they had alone, and the 2017 season stays with that season's owner
 for(const [i,id] of ['0002','0005'].entries()){const c=careers(H).find(c=>c.owner.name===solo[i]);assert.deepEqual(c.rows.map(r=>[r.season,r.id]),[2019,2020,2021,2022].map(y=>[y,id]));}
 assert.equal(nameOf(seasonOf(H,2017).rows.find(r=>r.id==='0002').owner),person(reg.get('2017|0002').owner));assert.equal(reg.get('2017|0002').owner,reg.get('2026|0002').owner);
 // Rivalries: the pair's recorded games are its own, on both sides, and in neither person's series
 const games=seasonOf(H,2018).playoffs.filter(g=>g.includes('0002')).length,all=rivalries(H,PAIR.id);assert.ok(games>0);assert.equal(all.reduce((n,r)=>n+r.count,0),games);
 for(const r of all)assert.equal(rivalries(H,r.owner.id).find(x=>x.owner.id===PAIR.id).count,r.count);
 for(const n of solo)assert.ok(rivalries(H,H.owners.find(o=>o.name===n).id).every(r=>r.games.every(g=>g.season>=2019)));
 // Records: wherever that team's season or a week of it is listed, it is the pair's
 for(const era of ERAS)for(const list of Object.values(records(H,era,200)))for(const r of list)if(r.season===2018&&r.id==='0002')assert.equal(r.owner,PAIR.id);
 assert.ok(records(H,ERAS[0],200).best.some(r=>r.owner===PAIR.id));
});
test('a rivalry card counts only the games there are: owners who met only in the playoffs show no regular season',()=>{
 let late=0;for(const o of H.owners){const rows=rivalries(H,o.id).slice(0,6),text=onPage(()=>{document.documentElement={classList:{contains:()=>true},dataset:{}};return read(LeagueHistory({history:H,view:'Rivalries',me:'0008',state:{era:ERAS[0],rival:o.id},set(){},next:'In progress'}));});
  assert.doesNotMatch(text,/\b0 games?/,o.id);const only=rows.filter(r=>!r.regular.some(Boolean));late+=only.length;assert.equal(text.match(/ · \d+ games? in the playoffs/g)?.length??0,only.length,o.id);}
 assert.ok(late>0,'some owners met only in the playoffs');
});
test('the joint season reads as joint, by name only where past owners are named, and nothing calls it unsettled',()=>{
 for(const h of [H,PAST_SEASONS])for(const [view,state] of [['Season archive',{season:2018}],['Owner careers',{era:ERAS[0],owner:PAIR.id}],['Records',{era:ERAS[0]}],['Rivalries',{era:ERAS[0],rival:PAIR.id}],['Division cycles',{cycle:2017}]])onPage(()=>{document.documentElement={classList:{contains:()=>true},dataset:{}};
  const text=read(LeagueHistory({history:h,view,me:'0008',state,set(){},next:'In progress'})),team=seasonOf(h,2018).rows.find(r=>r.id==='0002').team;
  assert.doesNotMatch(text,/being confirmed|not yet verified|not settled|Provisional/i,view);if(view!=='Records')assert.ok(text.includes(team),view);
  if(h===PAST_SEASONS)for(const n of [...solo,PAIR.name])assert.ok(!text.includes(n),view);else if(view!=='Records')assert.ok(text.includes(PAIR.name),view);
  if(['Season archive','Owner careers','Division cycles'].includes(view))assert.match(text,/2018: two owners ran this team together\. The season is credited to them jointly/,view);});
 onPage(()=>{document.documentElement={classList:{contains:()=>true},dataset:{}};assert.doesNotMatch(read(LeagueHistory({history:H,view:'Season archive',me:'0008',state:{season:2019},set(){},next:'In progress'})),/ran this team together/);});
});
test('the joint entry and the ownership register can’t drift apart: today’s register and the corrected one give the same pages, and anything else stops the build',()=>{
 const at=(register,y,id)=>register.rows.find(r=>r.season===y&&r.franchise_id===id),changed=change=>{const register=copy(raw.register);change(register);return register;},[a,b]=['0002','0005'].map(id=>reg.get('2019|'+id).owner);
 assert.equal(jointOwner(raw.register,2019,'0002'),null);assert.equal(jointOwner(raw.register,2018,'0005'),null);
 // the corrected register: the pair as the owner, both people listed, and the first one's run starting a season later
 const right=(register,both=[a,b],owner=PAIR.name)=>{Object.assign(at(register,2018,'0002'),{owner,joint_owners:both});const run=register.tenures.find(t=>t.franchise_id==='0002'&&t.first_season<=2018&&t.last_season>=2018);if(run.first_season===2018&&run.last_season>2018){run.first_season=2019;register.tenures.push({franchise_id:'0002',owner,first_season:2018,last_season:2018});}};
 for(const both of [[a,b],[b,a]])assert.deepEqual(leagueHistoryFrom({...raw,register:changed(r=>right(r,both))},2026),H);
 const today=changed(r=>{const row=at(r,2018,'0002');delete row.joint_owners;row.owner=a;});assert.deepEqual(leagueHistoryFrom({...raw,register:today},2026),H);
 const stops=(change,why)=>assert.throws(()=>leagueHistoryFrom({...raw,register:changed(change)},2026),why);
 for(const owner of [b,'Pat Example',PAIR.name])stops(r=>{const row=at(r,2018,'0002');delete row.joint_owners;row.owner=owner;},/disagree about 2018 0002/);
 for(const both of [[a],[a,'Pat Example'],[a,b,'Pat Example'],a+', '+b])stops(r=>right(r,both),/disagree about 2018 0002/);
 for(const owner of [a,'Pat Example'])stops(r=>right(r,[a,b],owner),/disagree about 2018 0002/);
 stops(r=>{at(r,2016,'0002').joint_owners=[a,b];},/no ruling listed here, 2016 0002/);stops(r=>{at(r,2019,'0005').owner=a;},/one person twice/);stops(r=>{at(r,2019,'0005').joint_owners=[a,b];},/isn’t one person|no ruling listed/);
});
test('the seasons around the joint one read as the register has them',()=>{
 for(const [y,id] of [[2017,'0002'],[2019,'0002'],[2017,'0005'],[2018,'0005'],[2019,'0005']])assert.equal(nameOf(seasonOf(H,y).rows.find(r=>r.id===id).owner),person(reg.get(y+'|'+id).owner),y+' '+id);
});
