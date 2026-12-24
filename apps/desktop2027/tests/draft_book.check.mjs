// Past drafts against the league's own saved records: the draft results, the ownership register, the trade log and the final finishes. Owner names are read
// while the test runs; none is written here, and none may reach the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {APP} from './lib/files.mjs';
import {itemOf,tradeRow,readPickTrades,pickTradesText,OUTPUT} from '../scripts/build_pick_trades.mjs';
import {readBookSources,bookFrom,bookModule,seasonOf} from '../scripts/lib/draft_book_snapshot.mjs';
import {readPlayoffHistory} from '../scripts/lib/playoffs_history_snapshot.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {SECRET_PATTERNS,NETWORK_CODE_PATTERNS} from '../scripts/deploy_private.mjs';
import {pastPicks,median,byRound,bySlot,ownerRows,ownerByRound,groupCounts,sixOrders,sixPlaces,pickTrades,draftsIn} from '../src/components/draft/history_model.js';
import {DRAFT_BOOK} from '../src/data/draft_book.js';
const raw=readBookSources(APP),B=bookFrom(raw,2026),snapshot=readPinnedProjection(APP),picks=pastPicks(snapshot.draft.history,B);
// Who made each 2026 pick, by MFL's official draft results.
const official=Object.fromEntries(raw.results.draftResults.draftUnit.draftPick.map(p=>[+p.round+'.'+ +p.pick,p.franchise]));
const reg=raw.register,alias=n=>reg.owner_aliases[n]??n,ownerOf=(y,id)=>alias(reg.rows.find(r=>r.season===y&&r.franchise_id===id).owner),at=(y,r,s)=>B.picks.find(p=>p.year===y&&p.round===r&&p.slot===s);
test('MFL’s pick tokens count from zero: DP_00_02 is 1.03, and Round 6 is DP_05',()=>{
 assert.equal(itemOf('DP_00_02',2026),'d2026-1-03');assert.equal(itemOf('DP_00_00',2026),'d2026-1-01');assert.equal(itemOf('DP_05_11',2026),'d2026-6-12');
 assert.equal(itemOf('FP_0008_2027_1',2026),'f2027-1-0008','a future pick names its round as it is');assert.equal(itemOf('BB_5000',2026),'m5000');assert.equal(itemOf('15281',2026),'p15281');
 for(const bad of ['DP_06_00','DP_00_12','FP_0013_2027_1','FP_0008_2027_7','x'])assert.throws(()=>itemOf(bad,2026),/refused/);
});
test('a trade with no pick in it is left out, and one that can’t be read stops the build',()=>{
 const t={timestamp:'1779663720',franchise:'0008',franchise2:'0004',franchise1_gave_up:'DP_00_03,',franchise2_gave_up:'15281,DP_00_06,'};
 assert.deepEqual(tradeRow(t),[1779663720,'0008','0004',['d2026-1-04'],['p15281','d2026-1-07']]);assert.equal(tradeRow({...t,franchise1_gave_up:'1,',franchise2_gave_up:'2,'}),null);assert.throws(()=>tradeRow({...t,franchise2:'0008'}),/refused/);
});
test('the saved pick trades are exactly what the two saved sources give, and no Round 6 pick was ever traded',async()=>{
 assert.equal(pickTradesText(await readPickTrades(APP)),readFileSync(OUTPUT,'utf8'));
 assert.deepEqual(raw.trades.trades.flatMap(t=>[...t[3],...t[4]]).filter(x=>/^[fd]\d{4}-6-/.test(x)),[]);
});
test('every recorded pick from 2012 to 2026 is there once, credited to the owner who had that team that season',()=>{
 assert.equal(B.picks.length,raw.history.picks.length);assert.equal(new Set(B.picks.map(p=>[p.year,p.round,p.slot].join())).size,B.picks.length);
 for(const p of B.picks.filter(p=>p.franchiseId)){
  const who=ownerOf(p.year,p.franchiseId),now=reg.rows.filter(r=>r.season===2026&&alias(r.owner)===who).map(r=>r.franchise_id);
  if(p.owner[0]==='x'){assert.equal(now.length,0,'an owner with a team today is never listed as gone');assert.ok(B.former[p.owner].every(([y,id])=>ownerOf(y,id)===who));}else assert.deepEqual(now,[p.owner]);
 }
 assert.equal(B.picks.filter(p=>!p.franchiseId).length,6,'six 2017 picks whose team can’t be told apart stay unmatched');assert.ok(B.picks.filter(p=>!p.franchiseId).every(p=>p.owner===null&&p.year===2017));
});
test('the 2010 champion’s owner is never credited to today’s owner of that franchise number',()=>{
 for(const p of B.picks.filter(p=>p.franchiseId==='0008'&&p.year<2026))assert.equal(p.owner==='0008',ownerOf(p.year,'0008')===ownerOf(2026,'0008'),p.year);
});
test('no owner name, address or key reaches the page’s file, and the source copy of it is empty',()=>{
 const text=bookModule(B),names=[...new Set(reg.rows.flatMap(r=>[r.owner,alias(r.owner)]))];
 assert.ok(names.length>=12);
 // A few team names hold an owner's first name, so the whole name is what is checked.
 for(const n of names.filter(n=>n.includes(' ')))assert.ok(!text.includes(n));assert.ok(!/@|https?:/.test(text),'no address');
 assert.ok([...B.picks.map(p=>p.owner),...Object.values(B.teams).flatMap(t=>Object.values(t).map(x=>x[1]))].every(o=>o===null||/^(00(0[1-9]|1[0-2])|x\d+)$/.test(o)),'an owner is a plain key');
 for(const re of [...SECRET_PATTERNS,...NETWORK_CODE_PATTERNS].map(x=>x.re??x[1]??x))if(re instanceof RegExp)assert.ok(!new RegExp(re.source,re.flags.replace('g','')).test(text),String(re));
 assert.equal(DRAFT_BOOK,null);
});
test('unknown is never 0: a kicker or punter the record never scored is not recorded, and a season not played yet is empty',()=>{
 const row=(over={})=>({position:'WR',points_y1:0,gp_y1:0,mfl_starts_y1:0,pts_rank_y1:null,...over});
 assert.deepEqual(seasonOf(row(),1),[0,0,0,null]);assert.equal(seasonOf(row({position:'PK'}),1),null);assert.equal(seasonOf(row({position:'PN'}),1),null);assert.equal(seasonOf(row({points_y1:null}),1),null);
 assert.deepEqual(seasonOf(row({position:'PK',points_y1:80.25,gp_y1:12,mfl_starts_y1:4,pts_rank_y1:6}),1),[80.3,12,4,6]);
 for(const p of B.picks)[0,1,2].forEach(i=>{if(p.year+i>2025)assert.equal(p.seasons[i],null);});
 assert.ok(picks.filter(p=>p.year>=2024).every(p=>p.total===null),'no three-season total before three seasons are over');
});
test('points add up: every total is the sum of three recorded seasons, against the source',()=>{
 let n=0;for(const p of picks.filter(p=>p.total!==null)){const r=raw.history.picks.find(x=>x.season===p.year&&x.round===p.round&&x.slot===p.slot);assert.ok(Math.abs(p.total-(r.points_y1+r.points_y2+r.points_y3))<.2,p.year+' '+p.label);n++;}
 assert.ok(n>700);assert.deepEqual([median([]),median([3]),median([1,9,2]),median([1,2,3,10])],[null,3,2,2.5]);
});
test('earned by: every pick in Rounds 1 to 5 names the team that earned it, the same one Playoffs names; 1.04 in 2026 is a known chain',()=>{
 const earned=B.picks.filter(p=>p.round<6),playoffs=readPlayoffHistory(APP).seasons.flatMap(s=>(s.draft?.rows??[]).map(r=>[s.season+1,r]));
 assert.deepEqual(earned.filter(p=>!p.earnedBy).map(p=>p.year+' '+p.round+'.'+p.slot),[]);assert.ok(playoffs.length>=12*14);
 for(const [year,r] of playoffs){const p=at(year,1,r.slot);if(p&&r.earnedBy)assert.equal(p.earnedBy,r.earnedBy,year+' 1.'+r.slot);}
 // 49 picks from 2012 to 2019 went through a trade nobody recorded: the earner stands, and the way to the team that picked is said to be missing
 const lost=earned.filter(p=>p.untraced);assert.equal(lost.length,49);assert.ok(lost.every(p=>p.year<2020&&p.moves===null));
 assert.deepEqual([at(2026,1,4).earnedBy,at(2026,1,4).franchiseId],['0008',official['1.4']]);assert.notEqual(official['1.4'],'0008');
 for(const p of B.picks.filter(p=>p.year===2026))assert.equal(p.franchiseId,official[p.round+'.'+p.slot]);
 assert.ok(B.picks.filter(p=>p.round===6).every(p=>p.earnedBy===null&&p.moves===null));
 for(const p of B.picks.filter(p=>p.moves)){let who=p.earnedBy;for(const [,from,to] of p.moves){assert.equal(from,who,'given up by its holder');who=to;}assert.equal(who,p.franchiseId,p.year+' '+p.round+'.'+p.slot);}
 assert.ok(B.picks.filter(p=>p.year>=2020&&p.round<6).every(p=>p.earnedBy&&!p.untraced),'every pick since 2020 can be followed');
});
test('by round, by spot and by owner all count the same picks',()=>{
 const rounds=byRound(picks);assert.deepEqual(rounds.map(r=>r.round),[1,2,3,4,5,6]);assert.equal(rounds.reduce((n,r)=>n+r.picks,0),picks.length);
 for(const r of rounds){const spots=bySlot(picks,r.round);assert.equal(spots.reduce((n,s)=>n+s.picks,0),r.picks);assert.equal(spots.reduce((n,s)=>n+s.known,0),r.known);assert.equal(r.middle,median(picks.filter(p=>p.round===r.round&&p.total!==null).map(p=>p.total)));}
 const owners=ownerRows(picks,B);assert.equal(owners.reduce((n,o)=>n+o.picks,0),picks.filter(p=>p.owner).length);assert.equal(owners.filter(o=>!o.former).length,12,'all of today’s teams');
 assert.ok(owners.findIndex(o=>o.former)>=12,'today’s teams first');
 for(const o of owners)assert.equal(ownerByRound(picks,o.owner).reduce((n,r)=>n+r.picks,0),o.picks);
 const g=groupCounts([{pos:'PK'},{pos:'PN'},{pos:null}]);assert.deepEqual([g['PK and PN'],g.unknown],[2,1]);
});
test('Round 6: every team picks once a year since it began in 2018, and one team’s places are its owner’s',()=>{
 const six=sixOrders(picks);assert.deepEqual(six.map(y=>y.year),[2026,2025,2024,2023,2022,2021,2020,2019,2018]);
 for(const y of six){const teams=y.slots.filter(Boolean).map(p=>p.franchiseId);assert.equal(new Set(teams).size,teams.length,y.year);}
 assert.deepEqual(sixPlaces(picks,'0008')[0],[2026,8]);
});
test('pick trades: that season’s team names, draft-day trades by the Eastern date, and what a pick became',()=>{
 const all=pickTrades(B);assert.equal(all.length,raw.trades.trades.length);assert.ok(all.every((t,i)=>!i||all[i-1].at>=t.at));assert.equal(B.days[2026],'2026-05-24');
 const t=all.find(t=>t.draftDay&&t.year===2026&&t.sides.some(s=>s.gave.some(i=>i.kind==='pick'&&i.round===1&&i.slot===4)));
 assert.equal(t.sides[0].gave[0].made.franchiseId,official['1.4']);assert.deepEqual(draftsIn(t),[2026]);
 for(const x of all)for(const s of x.sides)assert.equal(s.name,B.teams[x.year][s.id][0]);
 assert.ok(all.flatMap(t=>t.sides.flatMap(s=>s.gave)).filter(i=>i.kind==='player').every(i=>i.name),'every traded player has a name');
});
test('the 2026 class: only what MFL and the NFL publish, no other site’s rank, and a player with no average spot has none',()=>{
 assert.equal(B.rookies.rows.length,raw.prospects.prospects.length);
 for(const r of B.rookies.rows)assert.deepEqual(Object.keys(r).sort(),['adp','adpDrafts','age','college','height','id','name','nfl','pos','team','weight']);
 assert.ok(B.rookies.rows.some(r=>r.adp===null));assert.equal(B.rookies.rows.find(r=>r.name==='Jeremiyah Love').nfl.join(),'1,3');
});
test('a damaged source stops the build instead of leaving a hole',()=>{
 const bad=change=>{const c=structuredClone(raw);change(c);return ()=>bookFrom(c,2026);};
 assert.throws(bad(c=>c.history.picks.push(c.history.picks[0])),/refused/);assert.throws(bad(c=>{c.history.picks[0].franchise_id='0099';}),/refused/);assert.throws(bad(c=>{c.prospects.prospects[1].player_id=c.prospects.prospects[0].player_id;}),/refused/);
 assert.throws(bad(c=>{c.trades.trades=[];}),/refused/);assert.throws(bad(c=>{c.history.picks=[];}),/refused/);
});
