// Expected points (approved December 30, 2026, for the private build): the three figures that always go together, who is ranked, and a status that can only fail closed.
import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import test from 'node:test';
import {APP,walk} from './lib/files.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';import {expectedPointsModule,readExpectedPoints,statusLine} from '../scripts/lib/expected_points_snapshot.mjs';
import * as X from '../src/data/expected_points.js';import {EXPECTED_POINTS_TEXT} from '../src/data/expected_points_book.js';import {indexForWeeks,playerIndex} from '../src/data/player_index.js';
import {OK,folder,lines,madeUpBook,seasonFile} from './fixtures/expected_points_made_up.mjs';
const S=readPinnedProjection(APP),index=playerIndex(S),four=index.players.filter(p=>X.XFP_POSITIONS.includes(p.pos)),near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' is not '+b);
const bookOf=(list,status)=>madeUpBook({[index.season]:{through:14,players:list}},status),player=four.find(p=>p.pos==='RB'&&p.games>=index.ppgMinimum&&p.weeks.filter(v=>v!==null).length===p.games);
const inFolder=(files,how,run)=>{const f=folder(files,how);try{return run(f.dir);}finally{f.done();}},file=()=>seasonFile(2026,14,[['1','QB',[[1,20,21]]],['2','RB',[[1,10,9],[2]]]]);

test('one tenth: halves go up, and there is no minus zero',()=>{
 for(const [v,want] of [[-0.25,-0.2],[0.25,0.3],[-0.04,0],[24.949999,24.9],[-0.3,-0.3]])assert.ok(Object.is(X.tenth(v),want),v+' '+X.tenth(v));
 assert.deepEqual([X.overText(1.3),X.overText(-0.2),X.overText(0)],['+1.3','−0.2','0.0']);
});
test('a row always adds up as it is shown, and is sorted on the exact difference',()=>{
 const weeks=player.weeks.map((v,i)=>v===null?null:i+1).filter(Boolean).slice(0,player.games);
 const a=X.expectedOf(player,index,bookOf([[player.id,'RB',weeks.map(w=>[w,10.25,10.04])]]));near(a.over,.21);assert.deepEqual(a.shown,{comparable:10.3,expected:10,over:.3});
 let n=0;for(const p of four){const x=X.expectedOf(p,index,bookOf(lines(four,14)));if(!x?.shown)continue;n++;near(x.shown.over,X.tenth(x.shown.comparable-x.shown.expected));}assert.ok(n>200);
});
test('the weeks are the ones PPG counts; a week with no figures is left out of all three and said, never read as 0',()=>{
 const weeks=index.players.find(p=>p.id===player.id).weeks.map((v,i)=>v===null?null:i+1).filter(w=>w&&w<=index.regularThrough),[first,...rest]=weeks;
 const x=X.expectedOf(player,index,bookOf([[player.id,'RB',[[first],...rest.map(w=>[w,10,8,...(w===rest[0]?[1]:[])]),...(player.weeks[17]===undefined?[[18,99,99]]:[])]]]));
 assert.deepEqual([x.games,x.used,x.comparable,x.expected,x.over],[weeks.length,weeks.length-1,10,8,2]);assert.match(X.gapWords(x),new RegExp('^From '+(weeks.length-1)+' of his '+weeks.length+' games\\. One has no expected points\\. In Week '+rest[0]+' the plays'));
 near(x.unpriced,rest.reduce((a,w)=>a+player.weeks[w-1],0)/rest.length-10);
 const none=X.expectedOf(player,index,bookOf([]));assert.deepEqual([none.used,none.comparable,none.over,none.shown],[0,null,null,null]);
 assert.equal(X.expectedOf(player,index,bookOf([[player.id,'WR',weeks.map(w=>[w,1,1])]])).used,0,'figures made for another position aren’t his');
 assert.equal(X.expectedOf(index.players.find(p=>p.pos==='LB'),index,bookOf([])),null);assert.equal(X.expectedOf(player,index,null),null);
 const four_=indexForWeeks(index,index.regularThrough-3,index.regularThrough),q=four_.byId.get(player.id),late=X.expectedOf(q,four_,bookOf(lines(four,14)));assert.ok(late.used<=4&&late.used===q.games,'other weeks, other figures');
});
test('suspended and waiting for approval isn’t called a failed check',()=>{
 inFolder([file()],{status:{...OK,TE:'suspended'},change:v=>{Object.assign(v.positions.TE,{missed:[],waiting_for_keith:true});return v;}},d=>{const b=readExpectedPoints(d);assert.equal(b.status.TE,'suspended');assert.deepEqual(b.waiting,['TE']);assert.match(statusLine(b),/TE suspended \(it passed its last check and waits for approval\)/);});
 for(const change of [v=>{Object.assign(v.positions.TE,{missed:['coverage'],waiting_for_keith:true});return v;},v=>{Object.assign(v.positions.TE,{missed:[]});return v;}])inFolder([file()],{status:{...OK,TE:'suspended'},change},d=>assert.deepEqual(readExpectedPoints(d).waiting,[]));
 assert.match(X.statusWords('TE','suspended',true),/passed its latest check and waits for the league’s approval, so it is still out of every ranking/);assert.match(X.statusWords('TE','suspended',false),/hasn’t passed/);
});
test('who is ranked: half the weeks, and a position that isn’t suspended',()=>{
 const r=X.expectedReader(index,bookOf(lines(four,14))),few=four.find(p=>p.pos==='RB'&&p.games&&p.games<index.ppgMinimum);
 assert.ok(r.here&&r.enough(player)&&!r.enough(few));assert.equal(r.value(few,'xpm'),null);assert.equal(r.rank(few,'xpm'),null);assert.ok(r.of(few).shown,'his figures stay');assert.equal(r.rank(player,'cppg').of,four.filter(p=>p.pos==='RB'&&p.games>=index.ppgMinimum).length);
 for(const status of ['suspended','sound',undefined,null]){const b=bookOf(lines(four,14),{...OK,RB:status}),s=X.expectedReader(index,b);assert.equal(X.xfpStatus('RB',b),'suspended');for(const k of X.XFP_KEYS){assert.equal(s.value(player,k),null);assert.equal(s.rank(player,k),null);}assert.ok(s.of(player).shown,'kept for review');}
 const q=four.find(p=>p.pos==='QB'&&p.games>=index.ppgMinimum);assert.equal(X.xfpStatus('QB',bookOf([])),'provisional');assert.ok(r.rank(q,'xfp'),'provisional is ranked');assert.match(X.statusWords('QB','provisional'),/^Provisional: /);assert.equal(X.statusWords('RB','validated'),null);
 assert.equal(X.xfpStatus('RB',null),'suspended');assert.equal(X.expectedReader(index,null).here,false);
});
test('scoring that isn’t covered is said from half a point a game',()=>{
 assert.equal(X.unpricedWords({unpriced:.49}),null);assert.match(X.unpricedWords({unpriced:6.12}),/^6\.1 a game of his PPG comes from/);assert.match(X.unpricedWords({unpriced:-1.98}),/was lost on/);assert.equal(X.unpricedWords({unpriced:null}),null);
});
test('the private folder: each status is passed on as it is, and anything doubtful suspends every position',()=>{
 const st=(how,files=[file()])=>inFolder(files,how,d=>readExpectedPoints(d).status),all={QB:'suspended',RB:'suspended',WR:'suspended',TE:'suspended'};
 assert.deepEqual(st({}),OK);assert.deepEqual(st({status:{...OK,RB:'suspended'}}),{...OK,RB:'suspended'});assert.deepEqual(st({status:{...OK,TE:'fine'}}),{...OK,TE:'suspended'});
 assert.deepEqual(st({change:v=>{delete v.positions.WR;return v;}}),{...OK,WR:'suspended'});
 for(const missed of [['farthest_third'],undefined,'none'])assert.deepEqual(st({change:v=>{v.positions.RB.missed=missed;return v;}}),{...OK,RB:'suspended'},'a pass that lists a miss is not a pass');
 for(const how of [{change:v=>({...v,seasons:[]})},{change:v=>({...v,seasons:undefined})},{change:v=>({...v,seasons:[2025]})},{change:()=>null},{change:()=>'{not json'},{change:()=>'null'},{change:v=>({...v,method:'another'})},{change:v=>({...v,through:13})},{change:v=>({...v,files:{}})},{change:v=>({...v,files:{...v.files,'expected_2020.json':'0'}})},{spoil:['expected_2026.json']}])assert.deepEqual(st(how),all,JSON.stringify(how));
 assert.deepEqual(st({},[{...file(),method:'another'}]),all);
 inFolder([seasonFile(2025,14,[['1','QB',[[1,1,1]]]]),file()],{spoil:['expected_2025.json']},d=>{const b=readExpectedPoints(d);assert.deepEqual(b.status,all,'an older season’s file counts too');assert.match(statusLine(b),/QB suspended \(the figures aren’t the ones that were checked: expected_2025\.json\)/);assert.equal(b.seasons[2026].players.length,2,'the figures are kept');});
});
test('a file in the wrong shape stops the build',()=>{
 for(const bad of [{season:2025},{fields:['a']},{players:[]},{players:[['1','LB',[]]]},{players:[['1','QB',[[1,2]]]]},{players:[['1','QB',[[15,2,2]]]]},{players:[['1','QB',[[1,2,2],[1,2,2]]]]},{players:[['x','QB',[]]]}])inFolder([file()],{},d=>{fs.writeFileSync(path.join(d,'expected_2026.json'),JSON.stringify({...file(),...bad}));assert.throws(()=>readExpectedPoints(d),/Expected points refused/,JSON.stringify(bad));});
 assert.throws(()=>readExpectedPoints(undefined),/UPS_EXPECTED_POINTS/);
});
test('this repository has no figures, and only one file reads them',()=>{
 assert.equal(EXPECTED_POINTS_TEXT,null);assert.match(expectedPointsModule(madeUpBook({2026:{through:14,players:[]}})),/^export const EXPECTED_POINTS_TEXT = '/);
 const src=walk(path.join(APP,'src')).filter(f=>f.endsWith('.js')).map(f=>[path.relative(path.join(APP,'src'),f),fs.readFileSync(f,'utf8')]);
 assert.deepEqual(src.filter(([,t])=>/from '[^']*expected_points_book\.js'/.test(t)).map(([f])=>f),['data/expected_points.js']);
 assert.deepEqual(src.filter(([f,t])=>f!=='data/expected_points.js'&&/\bexpectedOf\(/.test(t)).map(([f])=>f),[],'pages use the reader');
 // no page takes xFP from PPG, and none of the wording is a verdict
 for(const [f,t] of src)assert.doesNotMatch(t,/ppg\s*-\s*\w*\.?(?:expected|xfp)\b/,f);assert.doesNotMatch(JSON.stringify([X.XFP_MEANS,X.XFP_CREDIT,X.statusWords('QB','provisional'),X.statusWords('RB','suspended')]),/\b(?:buy|sell|hold|breakout|regress)/i);
});
test('the three columns go together: in every list they are added and taken away as one',async()=>{
 const {expectedColumns,withExpected}=await import('../src/components/kit/expected.js'),{PRESETS,EVERY,LEAGUE_VIEWS}=await import('../src/components/front_office/roster_presets.js'),{setColumns}=await import('../src/data/browse_model.js');
 assert.deepEqual(Object.keys(expectedColumns(index)),[...X.XFP_KEYS]);assert.deepEqual(withExpected(['ppg','xfp','stw']),['ppg',...X.XFP_KEYS,'stw']);
 for(const list of [EVERY,...Object.values(PRESETS).map(p=>p.columns.map(([k])=>k)),...Object.values(LEAGUE_VIEWS).filter(p=>p.columns).map(p=>p.columns.map(([k])=>k))])assert.ok(!list.includes('cppg')&&!list.includes('xpm'),'only the bundle can be chosen');assert.ok(EVERY.includes('xfp'));
 assert.ok(setColumns('production').includes('@xfp'));
});
test('how current the figures are: said in words, and out of date only when a finished week is missing from them',()=>{
 const book={...bookOf([]),checkedOn:'2026-12-31'},week=index.everyoneThrough;assert.ok(week>=16);
 assert.equal(X.expectedWhen(index,{...book,through:week}),`Expected points through Week ${week}, 2026, checked Dec 31, 2026.`);
 assert.equal(X.expectedWhen(index,book),`Expected points through Week 14, 2026, checked Dec 31, 2026. Out of date: scores are in through Week ${week}.`);
 assert.doesNotMatch(X.expectedWhen(index,{...book,checkedOn:null}),/checked/,'a day nobody wrote down isn’t made up');assert.equal(X.expectedWhen(index,null),null);
 // the UPS regular season ends at Week 14, so a season table with figures through Week 14 covers the same weeks as its PPG
 assert.equal(X.expectedLate(index,book),null);assert.deepEqual(X.expectedLate(indexForWeeks(index,1,14),{...book,through:12}),{through:12,to:14});assert.deepEqual(X.expectedLate({...index,games:4},book),{through:14,to:index.through},'each player’s latest games run past it');
 const words=(from,to,more={})=>X.lateWords({...indexForWeeks(index,from,to),...more},{...book,through:14});assert.deepEqual([words(1,14),words(13,16),words(14,16),words(15,16),words(1,16),words(1,16,{games:4})],[null,'Weeks 13–14','Week 14','none of these weeks yet','Weeks 1–14','games through Week 14'],'the weeks named are the ones the figures cover');
 assert.equal(X.expectedLate({...index,past:true},{...book,through:3}),null,'a finished season is whole');
 assert.ok(X.expectedNotes(['QB'],index,book).some(t=>/Out of date/.test(t))&&X.expectedNotes(['QB'],index,book).some(t=>/^Provisional: /.test(t)));
});
test('Provisional is said once for a table of one position, and on each row when positions are mixed',async()=>{
 const {expectedColumns}=await import('../src/components/kit/expected.js'),heads=pos=>Object.values(expectedColumns(index,undefined,{pos})).map(c=>[c.label,c.sub]);
 // this copy has no figures, so every position reads as suspended and nothing is called provisional
 assert.deepEqual(heads('QB'),[['Comparable PPG','same scoring as xFP'],['xFP/G','expected, a game'],['vs. xFP','Comparable less xFP/G']]);assert.deepEqual(heads('QB'),heads(null));
 inFolder([file()],{},d=>{const b=readExpectedPoints(d);assert.match(b.checkedOn,/^2026-\d\d-\d\d$/,'the day of the check goes with the figures');});
});
