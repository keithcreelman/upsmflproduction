// Past drafts against the league's own saved records: the draft results, the ownership register, the trade log and the final finishes. Owner names are read
// while the test runs; none is written here, and none may reach the page.
import {readDraft,newestFirst} from '../src/live_rooms/draft_engine.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {APP} from './lib/files.mjs';
import {itemOf,tradeRow,readPickTrades,pickTradesText,OUTPUT} from '../scripts/build_pick_trades.mjs';
import {readBookSources,bookFrom,bookModule,seasonOf} from '../scripts/lib/draft_book_snapshot.mjs';
import {isHeld} from '../scripts/lib/ownership_register.mjs';
import {HELD_TEAM} from '../src/components/league/history_model.js';
import {earnersOf} from '../scripts/lib/pick_earners.mjs';
import {HANDOFFS,changesFrom} from '../scripts/lib/ownership_handoffs.mjs';
import {readPlayoffHistory} from '../scripts/lib/playoffs_history_snapshot.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {SECRET_PATTERNS,NETWORK_CODE_PATTERNS} from '../scripts/deploy_private.mjs';
import {pastPicks,median,byRound,bySlot,ownerRows,ownerByRound,groupCounts,sixOrders,sixPlaces,pickTrades,draftsIn,earnedName,earnerOf,firstOwner} from '../src/components/draft/history_model.js';
import {DRAFT_BOOK} from '../src/data/draft_book.js';
import {noKind,NO_WORDS} from '../src/live_rooms/draft_sheet.js';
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
const PH=readPlayoffHistory(APP),plainName=v=>String(v).replace(/[^\x20-\x7e\u00c0-\u024f]/g,'').replace(/\s+/g,' ').trim(),regName=(y,id)=>{const n=plainName(reg.rows.find(r=>r.season===y&&r.franchise_id===id).team_name);return isHeld(n)?HELD_TEAM:n;};
test('earned by: every pick in Rounds 1 to 5 names the team that earned it, the same one Playoffs names; 1.04 in 2026 is a known chain',()=>{
 const earned=B.picks.filter(p=>p.round<6),playoffs=PH.seasons.flatMap(s=>(s.draft?.rows??[]).map(r=>[s.season+1,r]));
 assert.deepEqual(earned.filter(p=>!p.earnedBy).map(p=>p.year+' '+p.round+'.'+p.slot),[]);assert.ok(playoffs.length>=12*14);
 for(const [year,r] of playoffs){const p=at(year,1,r.slot);if(p&&r.earnedBy)assert.equal(p.earnedBy,r.earnedBy,year+' 1.'+r.slot);}
 // 34 picks from 2012 to 2019 went through a trade nobody recorded: the earner stands, and the way to the team that picked is said to be missing
 const lost=earned.filter(p=>p.untraced);assert.equal(lost.length,34);assert.ok(lost.every(p=>p.year<2020&&p.moves===null));
 assert.deepEqual([at(2026,1,4).earnedBy,at(2026,1,4).franchiseId],['0008',official['1.4']]);assert.notEqual(official['1.4'],'0008');
 for(const p of B.picks.filter(p=>p.year===2026))assert.equal(p.franchiseId,official[p.round+'.'+p.slot]);
 assert.ok(B.picks.filter(p=>p.round===6).every(p=>p.earnedBy===null&&p.moves===null));
 for(const p of B.picks.filter(p=>p.moves)){let who=p.earnedBy;for(const [,from,to] of p.moves){assert.equal(from,who,'given up by its holder');who=to;}assert.equal(who,p.franchiseId,p.year+' '+p.round+'.'+p.slot);}
 assert.ok(B.picks.filter(p=>p.year>=2020&&p.round<6).every(p=>p.earnedBy&&!p.untraced),'every pick since 2020 can be followed');
});
test('earned by, in words: every pick shows the team name of the season that earned it, the same words Playoffs shows, never the draft year’s',()=>{
 let changed=0;
 for(const p of picks.filter(p=>p.round<6)){
  assert.equal(earnedName(B,p),regName(p.year-1,p.earnedBy),p.year+' '+p.label);
  const season=PH.seasons.find(s=>s.season===p.year-1);assert.equal(earnedName(B,p),season.teams[p.earnedBy].name,'Playoffs, '+p.year+' '+p.label);
  if(p.round===1)assert.equal(earnedName(B,p),season.teams[season.draft.rows.find(r=>r.slot===p.slot).earnedBy].name);
  if(ownerOf(p.year-1,p.earnedBy)!==ownerOf(p.year,p.earnedBy)){changed++;assert.equal(p.ownerChanged,p.earnedBy===p.franchiseId,p.year+' '+p.label);}else assert.equal(p.ownerChanged,false);
 }
 // twelve changes of owner between a season and its draft since 2012, five rounds each
 assert.equal(changed,60);
 assert.equal(earnedName(B,picks.find(p=>p.year===2025&&p.round===1&&p.slot===6)),'The Main Event Mafia');
});
test('earned by with a season or a team missing from the book is not recorded, never an error and never today’s name',()=>{
 const p={year:2025,earnedBy:'0006',franchiseId:'0010'};assert.deepEqual(earnerOf(B,p),{name:'The Main Event Mafia',kept:false});assert.equal(earnerOf(B,{...p,earnedBy:'0010'}).kept,true);
 for(const cut of [t=>delete t[2024],t=>delete t[2025],t=>delete t[2024]['0006'],t=>delete t[2025]['0006']]){const b=structuredClone(B);cut(b.teams);assert.equal(earnerOf(b,p),null);}
 assert.equal(earnerOf(null,p),null);assert.equal(earnerOf(B,{...p,earnedBy:null}),null);
 const b=structuredClone(B);delete b.teams[2024];assert.ok(pastPicks(snapshot.draft.history,b).filter(p=>p.year===2025).every(p=>p.ownerChanged===false));
});
test('2015 Rounds 2 to 5 and 2018 Round 4 weren’t in the usual order: the dated trades say who earned each pick',()=>{
 // Read by hand from the trade log. 2015: 0003’s own picks end at the team that used slot 3, 0005’s at the team that used slot 4.
 for(const round of [2,3,4,5])assert.deepEqual([3,4].map(s=>at(2015,round,s).earnedBy),['0003','0005'],'2015 Round '+round);
 // 2018 Round 4 has 11 picks and none for 0005, so everyone after it moved up one place.
 assert.deepEqual([1,2,3,4,5,6,7,8,9,10,11].map(s=>at(2018,4,s).earnedBy),['0003','0010','0008','0011','0002','0007','0001','0004','0009','0012','0006']);
 assert.ok([...B.picks.filter(p=>p.year===2015&&p.round>1&&[3,4].includes(p.slot)),...B.picks.filter(p=>p.year===2018&&p.round===4)].every(p=>!p.untraced));
});
test('a slot order the trades contradict is settled only when they allow exactly one other; otherwise nobody is named',()=>{
 const order=['0001','0002','0003','0004'],own=(id,to,t=1)=>[t,'f2015-2-'+id,id,to],pick=(slot,usedBy)=>({slot,usedBy}),run=(picks,trades,o=order)=>[...earnersOf({year:2015,round:2,order:o,picks,trades}).values()];
 const usual=[pick(1,'0001'),pick(2,'0002'),pick(3,'0003'),pick(4,'0004')];
 assert.deepEqual(run(usual,[]),order);
 assert.deepEqual(run([pick(1,'0001'),pick(2,'0003'),pick(3,'0002'),pick(4,'0004')],[]),['0001','0003','0002','0004'],'two picks swapped');
 assert.deepEqual(run([pick(1,'0001'),pick(2,'0009'),pick(3,'0003'),pick(4,'0004')],[]),order,'one trade nobody recorded: the finish still says who earned it');
 assert.deepEqual(run([pick(1,'0007'),pick(2,'0008'),pick(3,'0008'),pick(4,'0007')],[own('0001','0008'),own('0002','0007'),own('0003','0007'),own('0004','0008')]),[null,null,null,null],'more than one way');
 assert.deepEqual(run([pick(1,'0001'),pick(2,'0003'),pick(3,'0004')],[]),['0001','0003','0004'],'a missing pick moves the rest up');
 assert.deepEqual(run([pick(1,'0001'),pick(2,'0009'),pick(3,'0004')],[]),['0001',null,null],'a short round the trades can’t explain');
});
test('a pick with no recorded trade path says so on the page, and only that pick',()=>{
 for(const p of picks)assert.equal(p.untraced,Boolean(at(p.year,p.round,p.slot).untraced));
 assert.equal(picks.filter(p=>p.untraced).length,34);
});
test('Used by: Playoffs and Rookie Draft name the same team for every first-round pick, or both say it isn’t recorded',()=>{
 let none=0;for(const s of PH.seasons)for(const r of s.draft?.rows??[]){const p=at(s.season+1,1,r.slot);assert.equal(r.usedBy,p.franchiseId,p.year+' 1.'+r.slot);if(!r.usedBy)none++;}
 assert.equal(none,2,'the two 2017 picks under a team name nobody had that season');
 const used=(y,slot)=>PH.seasons.find(s=>s.season===y-1).draft.rows.find(r=>r.slot===slot).usedBy;
 assert.equal(regName(2012,used(2012,10)),'Bad Newz Kennels');assert.equal(regName(2014,used(2014,7)),'Crystal Blue Persuasion');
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
// The settled days a team changed hands during or before a season, as the commissioner ruled them. Franchise, moment, and the season whose owner has it from then on.
const RULED=[['0002','2017-10-31T04:00:00Z',2018],['0005','2019-02-20T02:21:43Z',2019],['0002','2022-08-18T11:31:19Z',2023],['0005','2022-08-18T11:31:19Z',2023],['0006','2023-03-25T23:48:36Z',2023],['0006','2024-08-31T11:29:43Z',2025]];
/** Who had a franchise at a moment, worked out from the register and those days alone. null: that change of owner has no recorded day. */
function heldBy(id,at,year,draftDay){
 for(const [f,when,first] of RULED)if(f===id){const t=Date.parse(when)/1000;if(at>=t&&year===first-1)return first;if(at<t&&year===first)return first-1;}
 return ownerOf(year,id)!==ownerOf(year-1,id)&&!RULED.some(([f,,first])=>f===id&&first===year)&&draftDay&&new Date(at*1000).toISOString().slice(0,10)<draftDay?null:year;
}
test('pick trades: the owner on the day of the trade, draft-day trades by the Eastern date, and what a pick became',()=>{
 const all=pickTrades(B);assert.equal(all.length,raw.trades.trades.length);assert.ok(all.every((t,i)=>!i||all[i-1].at>=t.at));assert.equal(B.days[2026],'2026-05-24');
 const t=all.find(t=>t.draftDay&&t.year===2026&&t.sides.some(s=>s.gave.some(i=>i.kind==='pick'&&i.round===1&&i.slot===4)));
 assert.equal(t.sides[0].gave[0].made.franchiseId,official['1.4']);assert.deepEqual(draftsIn(t),[2026]);
 let moved=0,unsure=0;
 for(const x of all)for(const s of x.sides){
  const season=heldBy(s.id,x.at,x.year,raw.trades.days[x.year]),say=x.date+' '+s.id;
  if(season===null){unsure++;assert.equal(s.owner,null,say);assert.equal(s.name,regName(x.year-1,s.id)+' or '+regName(x.year,s.id),say);continue;}
  assert.equal(s.name,regName(season,s.id),say);assert.equal(s.owner,B.teams[season][s.id][1],say);if(season!==x.year)moved++;
 }
 assert.equal(moved,28,'3 after the 2017 change, 13 after the two in 2022, 12 after the one in 2024');assert.equal(unsure,9);
 // Autumn 2024: the owner who came in, not the one whose season it was
 const autumn=all.filter(x=>x.date>='2024-09-01'&&x.date<='2024-12-31').flatMap(x=>x.sides).filter(s=>s.id==='0006');assert.equal(autumn.length,12);assert.ok(autumn.every(s=>s.owner==='0006'&&s.name==='The Long Haulers'));
 assert.ok(all.filter(x=>x.date>='2024-01-01'&&x.date<='2024-08-30').flatMap(x=>x.sides).filter(s=>s.id==='0006').every(s=>s.owner[0]==='x'&&s.name==='The Main Event Mafia'));
 for(const x of all)for(const i of x.sides.flatMap(s=>s.gave).filter(i=>i.kind==='future')){const y=heldBy(i.original,x.at,x.year,raw.trades.days[x.year]);assert.equal(i.originalName,y===null?regName(x.year-1,i.original)+' or '+regName(x.year,i.original):regName(y,i.original));}
 assert.ok(all.flatMap(t=>t.sides.flatMap(s=>s.gave)).filter(i=>i.kind==='player').every(i=>i.name),'every traded player has a name');
});
test('changes of owner: a takeover the register records without a day here, or a day that fits no change, stops the build',()=>{
 const run=(change,list=HANDOFFS)=>{const r=structuredClone(reg);change(r);return ()=>changesFrom(r,raw.trades.days,2026,list);};
 assert.doesNotThrow(run(()=>{}));assert.throws(run(()=>{},HANDOFFS.filter(x=>x.after!==2025)),/refused/);
 assert.throws(run(r=>{for(const x of r.rows)if(x.franchise_id==='0006'&&x.season>=2025)x.owner=r.rows.find(y=>y.franchise_id==='0006'&&y.season===2024).owner;}),/refused/);
 assert.throws(run(()=>{},[...HANDOFFS,{id:'0011',at:1700000000,after:2024}]),/refused/);
});
test('the 2026 class: only what MFL and the NFL publish, no other site’s rank, and a player with no average spot has none',()=>{
 assert.equal(B.rookies.rows.length,raw.prospects.prospects.length);
 for(const r of B.rookies.rows)assert.deepEqual(Object.keys(r).sort(),['adp','adpDrafts','age','college','height','id','name','nfl','pos','team','weight']);
 assert.ok(B.rookies.rows.some(r=>r.adp===null));assert.equal(B.rookies.rows.find(r=>r.name==='Jeremiyah Love').nfl.join(),'1,3');
});
test('“via” is the franchise that first had the pick, not the last one that sold it: 1.09 in 2026, against the saved trades themselves',()=>{
 const sold=raw.trades.trades.flatMap(([at,a,b,gave,got])=>gave.includes('f2026-1-0009')?[[at,a,b]]:got.includes('f2026-1-0009')?[[at,b,a]]:[]).sort((x,y)=>x[0]-y[0]);
 assert.deepEqual(sold.map(t=>t.slice(1)),[['0009','0010'],['0010','0008']],'sold twice');assert.equal(official['1.9'],'0008');
 const name=id=>B.teams[2026][id][0],ask=(round,pick,holder,more={})=>firstOwner(B,{season:2026,round,pick,holder,...more},name);
 assert.equal(ask(1,9,'0008'),'C-Town Chivalry');assert.equal(ask(1,1,official['1.1']),null,'never traded');assert.equal(ask(6,8,'0008'),null,'Round 6 is drawn');
 assert.equal(firstOwner(null,{season:2026,round:1,pick:9,holder:'0008',original:'0010'},name),'Blake Bombers','no record: who held it when the draft opened');assert.equal(firstOwner(null,{season:2026,round:1,pick:9,holder:'0008'},name),null);
});
test('a damaged source stops the build instead of leaving a hole',()=>{
 const bad=change=>{const c=structuredClone(raw);change(c);return ()=>bookFrom(c,2026);};
 assert.throws(bad(c=>c.history.picks.push(c.history.picks[0])),/refused/);assert.throws(bad(c=>{c.history.picks[0].franchise_id='0099';}),/refused/);assert.throws(bad(c=>{c.prospects.prospects[1].player_id=c.prospects.prospects[0].player_id;}),/refused/);
 assert.throws(bad(c=>{c.trades.trades=[];}),/refused/);assert.throws(bad(c=>{c.history.picks=[];}),/refused/);
});
test('a pick that wasn’t made says how it ended, and only MFL’s own no reads as MFL’s',()=>{
 const past=steps=>({history:steps.map(step=>({step}))}),CASES=[[{step:'refused',...past(['checking','sending','refused'])},'refused'],[{step:'refused',...past(['checking','refused'])},'stopped'],[{step:'refused'},'stopped'],[{step:'not_made',...past(['checking','sending','not_confirmed','not_made'])},'lost'],
  [{step:'refused',fromServer:true,code:'mfl_refused'},'refused'],[{step:'not_made',fromServer:true,code:'mfl_refused'},'refused'],[{step:'refused',fromServer:true,code:'not_your_pick'},'stopped'],[{step:'refused',fromServer:true,code:null},'stopped'],[{step:'not_made',fromServer:true,code:'never_arrived'},'lost']];
 for(const [r,kind] of CASES)assert.equal(noKind(r),kind,JSON.stringify(r));assert.deepEqual(NO_WORDS,{refused:'MFL refused it',lost:'it never reached MFL',stopped:'not sent'});
});
test('two picks MFL gives the same second are listed with the later pick first, and a trade under the pick it was made for',()=>{
 const order=[[1,1,'0001'],[1,2,'0002'],[1,3,'0003']],at=1000,read=readDraft({order,picks:[[1,1,'0001','11',at,false],[1,2,'0002','12',at,true],[1,3,'0004','13',at+5,false]],trades:[[at+5,'0003','0004',['DP_00_02'],[]]]});
 assert.deepEqual(newestFirst(read).map(x=>x.s?.label??'trade'),['1.03','trade','1.02','1.01']);
});
