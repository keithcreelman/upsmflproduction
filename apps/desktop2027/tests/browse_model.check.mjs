// Players › Browse: what each list keeps, how ties read, contracts that disagree with themselves, the acquisition words, and files in and out. Made-up players only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import * as m from '../src/data/browse_model.js';
import {reviewReason} from '../src/data/contract_review.js';
import {csvText,parseCsv,csvCell} from '../src/data/table_file.js';
import {rankAll} from '../src/data/player_index.js';
import {statRows} from '../src/data/player_stats.js';
const player=(id,o={})=>({id,name:'Sample '+id,pos:'WR',team:'SEA',noTeam:false,franchiseId:null,rosterStatus:null,contract:null,injury:null,injuryRead:true,games:3,points:30,ppg:10,recentGames:3,counted:[10,10,10],pointsRank:null,ppgRank:null,weeks:[10,10,10],finishes:[],...o});
const keep=(list,f,ctx={})=>list.filter(p=>m.fits(p,{...m.NO_FILTERS,...f},{season:2026,...ctx})).map(p=>p.id);
test('the eight lists are plain filters, and an unknown age is never counted as young',()=>{
 const all=[player('1',{franchiseId:'0008',rosterStatus:'ROSTER',contract:{endSeason:2026,remainingYears:1,currentSalary:5000}}),player('2'),player('3',{team:null,noTeam:true}),player('4',{injury:{status:'IR'}}),player('5',{games:0,points:null,recentGames:0})],ages={1:24,2:25,4:null};
 const rule=(k,ctx)=>keep(all,m.presetRules(k,{franchiseId:'0008'}),ctx);
 assert.deepEqual(rule('free'),['2','4','5'],'no UPS team, with an NFL team');assert.deepEqual(rule('expiring'),['1']);assert.deepEqual(rule('mine'),['1']);assert.deepEqual(rule('injured'),['4']);assert.deepEqual(rule('recent'),['1','2','3','4']);assert.deepEqual(rule('watch',{watched:new Set(['3'])}),['3']);
 assert.deepEqual(rule('young',{ageOf:id=>ages[id]}),['1'],'25 is too old; no birth date and not read yet are both left out');
 assert.deepEqual(m.ageCandidates(all,{...m.NO_FILTERS,...m.presetRules('young')},{season:2026}).map(p=>p.id),['1','2','3','4'],'only players with a score are asked about');
 assert.deepEqual(keep(all,{salaryMin:1000}),['1'],'nobody without a salary passes a salary filter');assert.deepEqual(keep(all,{injury:'clear'}),['1','2','3','5']);
 assert.deepEqual(keep([player('6',{injuryRead:null})],{injury:'clear'}),[],'a list nobody read is not a clean bill');
});
test('every filter in use has a chip that puts it back',()=>{
 const f={...m.NO_FILTERS,...m.presetRules('free'),pos:'LB',ageMax:24};const chips=m.chipsOf(f);
 assert.deepEqual(chips.map(c=>c.text),['Not on a UPS roster','Position: LB','On an NFL team','Age 24 or less']);
 assert.deepEqual(chips.reduce((x,c)=>({...x,...c.clear}),f),{...m.NO_FILTERS});
});
test('before any week is final the period says so, and never counts to Week 0',()=>{
 const words=(through,regularThrough)=>m.periodChoices({through,regularThrough,season:2026},null).map(x=>x[1]);
 assert.deepEqual(words(0,0),['Regular season 2026 · no finished weeks yet']);assert.deepEqual(words(1,1),['Regular season 2026 · Week 1']);
 assert.deepEqual(words(15,14),['Regular season 2026 · Weeks 1–14','Last 4 weeks · Weeks 12–15','UPS playoffs · Week 15','All weeks · Weeks 1–15']);
});
test('ranks say T- only for an exact tie, and a filter can’t change them',()=>{
 const scored=(id,...counted)=>player(id,{counted,allWeeks:counted}),list=[scored('1',10,10,null),scored('2',5,5,10),scored('3',1,2,2),scored('4',null,null,null)];
 rankAll(list,1,3,1);const index={players:list};
 assert.deepEqual(list.map(p=>m.rankLabel(index,p,'pointsRank')),['T-1','T-1','3',null]);assert.equal(m.rankLabel(index,list[0],'ppgRank'),'1');assert.deepEqual(m.rankedCounts(index,'WR').scored,3);
});
test('a contract is under review only when the league’s own rule says its word is wrong',()=>{
 // Real records: the rule names 14/14/24 marked front-loaded as right, and a raise from 20 to 33 is front-loaded although the next year is higher.
 const c=(playerId,contractStatus,years,o={})=>({playerId,franchiseId:'0010',contractStatus,salarySchedule:[...years,null,null].slice(0,3),term:years.length,explicitSchedule:true,...o});
 const row=(player,kind,was,now,o={})=>({player,team:'0010',kind,void:false,was:was&&{type:null,years:was},now:{type:'Vet-Ext2',years:now},...o});
 assert.equal(reviewReason(c('15972','Vet-Ext2-FL',[14000,24000],{term:3})),null,'raised by its 2025 restructure, ruled front-loaded');
 assert.equal(reviewReason(c('15751','Vet-Ext1-FL',[33000,62000])),null,'raised by its restructure');assert.match(reviewReason(c('15751','Vet-Ext1-BL',[33000,62000])),/raised this year’s salary, which makes it front-loaded/);
 // Restructured on 2025-08-31 from $10,000 to $14,000, $1,000, $55,000: raised, so front-loaded, whatever the years that are left look like. Judged by the rule, not by his name.
 assert.equal(reviewReason(c('16185','Vet-Ext2-FL',[1000,55000],{term:3})),null);assert.equal(reviewReason(c('16185','Vet-Ext2-FL',[1000,55000],{term:3,franchiseId:'0004'})),null,'a trade doesn’t change the move');
 assert.match(reviewReason(c('16185','Vet-Ext2-BL',[1000,55000],{term:3})),/raised his 2025 salary, which makes it front-loaded/);
 assert.equal(reviewReason(c('99999','Vet-Ext2-FL',[1000,55000],{term:3})),null,'the same shape with no move on record is never judged');
 const lowered=[row('1','restructure',[20000,20000],[10000,30000])];assert.equal(reviewReason(c('1','Vet-Ext2-BL',[10000,30000]),lowered),null);assert.match(reviewReason(c('1','Vet-Ext2',[10000,30000]),lowered),/lowered/);
 assert.match(reviewReason(c('1','Vet-Ext2-BL',[10000,31000]),lowered),/The league’s contract log has \$10,000, \$30,000 .* MFL’s record has \$10,000, \$31,000/,'MFL and the league’s own history disagree');assert.equal(reviewReason(c('1','Vet-MYM-BL',[10000,31000]),lowered),null,'he has a different deal now');assert.equal(reviewReason({...c('1','Vet-Ext2',[10000,30000]),franchiseId:'0002'},lowered),null,'traded since');assert.equal(reviewReason(c('1','Vet-Ext2-FL',[10000,30000]),[{...lowered[0],void:true}]),null,'an entry that was taken back');
 assert.equal(reviewReason(c('1','Vet-Ext2',[20000,20000]),[row('1','restructure',[9000,31000],[20000,20000])]),null,'level years are never loaded');
 const deal=[row('2','myac',null,[30000,10000])];assert.equal(reviewReason(c('2','Vet-FAA-FL',[30000,10000]),deal),null);assert.match(reviewReason(c('2','Vet-FAA-BL',[30000,10000]),deal),/its years make it front-loaded/);
 assert.equal(reviewReason(null),null);assert.equal(reviewReason(c('16185','Vet-Ext2-FL',[1000,55000],{term:3,explicitSchedule:false})),null);
});
test('no contract the league has now is flagged: every one with a documented move carries the word its move gives it',()=>{
 const rows=readPinnedProjection(fileURLToPath(new URL('..',import.meta.url))).contracts.rows,loaded=rows.filter(r=>/-(FL|BL)$/.test(r.contractStatus));
 assert.ok(rows.length>450&&loaded.length>30);assert.deepEqual(rows.filter(r=>reviewReason(r)).map(r=>r.playerId+': '+reviewReason(r)),[]);
});
test('a list leaves out a free agent no NFL team has, until he is searched for, asked for or watched',()=>{
 const gone=player('1',{team:null,noTeam:true}),f=o=>({...m.NO_FILTERS,...o});assert.equal(m.withoutTeam(gone,f()),true);
 for(const o of [{query:'player'},{nfl:'none'},{watched:true}])assert.equal(m.withoutTeam(gone,f(o)),false,JSON.stringify(o));
 assert.equal(m.withoutTeam({...gone,franchiseId:'0001'},f()),false,'on a UPS roster');assert.equal(m.withoutTeam({...gone,noTeam:false},f()),false,'his team isn’t recorded: not the same as none');assert.equal(m.withoutTeam(player('2'),f()),false);
});
test('Bid and Add come only from the league’s answer; a roster spot never reads as available',()=>{
 const free=player('9'),mine=player('8',{franchiseId:'0008',contract:{endSeason:2027}}),last=player('7',{franchiseId:'0008',contract:{endSeason:2026}}),at=(p,o)=>m.acquisitionOf(p,{season:2026,signedIn:true,...o}).value;
 assert.equal(at(free,{signedIn:false}),'notVerified');assert.equal(at(free,{read:null}),'checking');assert.equal(at(free,{read:{state:'failed'}}),'notVerified');
 const read=o=>({state:'ready',data:{players:{},others:{},...o}});
 assert.equal(at(free,{read:read({players:{9:'add'}})}),'add');assert.equal(at(free,{read:read({players:{9:'bid'}})}),'bid');assert.equal(at(free,{read:{...read({players:{9:'add'}}),state:'stale'}}),'notVerified','an old answer offers nothing');
 assert.equal(at(free,{read:read({others:{9:{sure:true,why:'His game has started.'}}})}),'locked');assert.equal(at(free,{read:read({others:{9:{sure:false,why:''}}})}),'notVerified');
 assert.equal(at(mine,{read:read({players:{8:'add'}})}),'rostered');assert.equal(at(last,{}),'mayEnter');
});
test('Production names only statistics the player page has, and a list of free agents shows acquisition instead of UPS money',()=>{
 for(const [pos,list] of Object.entries(m.PRODUCTION))if(pos!=='all'){const has=statRows(pos,null,null,1).map(r=>r.label);for(const [label] of list)assert.ok(has.includes(label),pos+' '+label);assert.equal(new Set(list.map(x=>x[1])).size,list.length);}
 assert.deepEqual(m.setColumns('production'),['age','games','nflGames','points','ppg','@xfp','@stats','acquisition']);
 const free=m.setColumns('balanced',{free:true});assert.ok(free.includes('acquisition')&&!free.includes('salary')&&!free.includes('franchiseId'));assert.deepEqual(m.setColumns('custom',{custom:['salary'],free:true}),['salary'],'the owner’s own columns are left alone');
});
test('a search nobody matches offers close names and never guesses at a short one',()=>{
 const list=[player('1',{name:'Justin Jefferson'}),player('2',{name:'Van Jefferson'}),player('3',{name:'Puka Nacua'})];
 assert.deepEqual(m.didYouMean(list,'justin jeferson').map(p=>p.id),['1']);assert.deepEqual(m.didYouMean(list,'ju'),[]);assert.deepEqual(m.didYouMean(list,'zzzzzz'),[]);
});
test('saved lists are checked when they come back',()=>{
 assert.equal(m.readRules('x'),null);assert.deepEqual(m.readRules({roster:'none',injury:'made up',ageMax:'24',team:'9999',extra:1}),{...m.NO_RULES,roster:'none'});assert.equal(m.readPosition('XX'),'all');
});
test('files: formulas are made harmless, and what goes out comes back the same',()=>{
 assert.equal(csvCell('=1+1'),"'=1+1");assert.equal(csvCell(-3),'-3');
 const rows=[['a','=HYPERLINK("x")','say "hi", twice\nthen stop'],['b','-5 pounds','3']];assert.deepEqual(parseCsv(csvText(rows)),rows);assert.equal(parseCsv('a,"b'),null);
});
