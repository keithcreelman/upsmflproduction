// The play-description reader, the name list and the accuracy record. Every player, team name and play here is made up; the wording follows the league's own play descriptions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {APP} from './lib/files.mjs';
import {read} from '../src/plays/readers/text.js';
import {createNames} from '../src/plays/readers/names.js';
import {createRecord,card,grade,between,delays,SIZES,STAGES} from '../src/plays/accuracy.js';
import {total,add,loadRules,lines,sum} from '../src/plays/scoring.js';
import {createLedger} from '../src/plays/ledger.js';
import {SCORING_CHECKS,MFL_DELAY} from '../src/data/scoring_checks.js';
import {LABEL} from '../src/plays/words.js';
const man=(id,team,first,last,...jerseys)=>({id,team,last,first:[first],short:first[0]+'.'+last,jerseys});
const PEOPLE=[man('1','KC','Paul','Passer',9),man('2','KC','Rory','Runner',22),man('3','KC','Cal','Catcher',81),man('4','LV','Lou','Linebacker',50),man('5','LV','Ed','Edge',90),man('6','LV','Cory','Corner',21),man('7','KC','Ken','Kicker',3),man('8','LV','Dan','Same',31),man('9','LV','Dave','Same',32),man('10','KC','Dex','Same',33)];
const play=(text,extra={})=>({text,type:'',offCode:'KC',start:{team:'k',down:1,distance:10,yte:60},end:{team:'k',down:2},parts:[],...extra});
const got=(text,extra)=>{const N=createNames(PEOPLE),r=read({...play(text,extra),teamOf:N.teamOf},N.who);return {...r,by:r.evs.map(e=>e.join(' ')).sort(),N};};
test('ordinary plays: a run, a pass, a sack, an interception and a kick are read as MFL counts them',()=>{
 assert.deepEqual(got('(9:15) R.Runner left tackle to KC 47 for 7 yards (L.Linebacker; E.Edge).').by,['2 RY 7','4 AS 1','5 AS 1']);
 assert.deepEqual(got('(9:15) P.Passer pass short right to C.Catcher to LV 48 for 12 yards (C.Corner).',{end:{team:'k',down:1}}).by,['1 FD 1','1 PY 12','3 CC 1','3 CY 12','3 FD 1','6 TK 1']);
 assert.deepEqual(got('(9:15) (Shotgun) P.Passer sacked at KC 33 for -7 yards (E.Edge).').by,['1 TSY 7','5 QH 1','5 SK 1','5 TK 1','5 TKL 1']);
 assert.deepEqual(got('(9:15) P.Passer pass deep left intended for C.Catcher INTERCEPTED by C.Corner at LV 20. C.Corner to LV 25 for 5 yards (C.Catcher).').by.filter(x=>/ I[NC] /.test(x)),['1 IN 1','6 IC 1']);
 assert.deepEqual(got('(9:15) K.Kicker 47 yard field goal is GOOD, Center-X.Snapper, Holder-Y.Holder.').by,['7 FG 47']);
});
test('what doesn’t count: a play called back, and a call reversed on review reads only what was ruled',()=>{
 const back=got('(9:15) R.Runner left end to LV 20 for 40 yards (C.Corner). PENALTY on KC-C.Catcher, Offensive Holding, 10 yards, enforced at KC 40 - No Play.');assert.deepEqual([back.void,back.evs],[true,[]]);
 const r=got('(9:15) P.Passer pass short right to C.Catcher to LV 48 for 12 yards (C.Corner). The Replay Official reviewed the pass completion ruling, and the play was REVERSED. P.Passer pass incomplete short right to C.Catcher (C.Corner).');assert.deepEqual([r.reversed,r.by],[true,['6 PD 1']]);
 assert.deepEqual(got('(9:15) R.Runner left tackle to KC 47 for 7 yards (N.Nobody).').odd,['N.Nobody'],'a name on neither team is reported and given to no one');
});
test('two men with one short name: settled by the side of the ball or the jersey, and otherwise left out and marked, never guessed',()=>{
 assert.deepEqual(got('(9:15) D.Same left tackle to KC 47 for 7 yards (L.Linebacker).').by,['10 RY 7','4 TK 1']);
 const open=got('(9:15) R.Runner left tackle to KC 47 for 7 yards (D.Same).');assert.deepEqual(open.by,['2 RY 7']);assert.deepEqual([...open.N.unsure].sort(),['10','8','9']);assert.equal(open.N.missed.unsettled,1);
 assert.deepEqual(got('(9:15) R.Runner left tackle to KC 47 for 7 yards (D.Same).',{jerseys:[[32,'D.Same']]}).by,['2 RY 7','9 TK 1']);
});
test('the engine stands alone: nothing in it reaches outside its folder except the saved demonstration week, and no file names a provider’s address',()=>{
 const dir=APP+'/src/plays/',files=[...readdirSync(dir),...readdirSync(dir+'readers').map(f=>'readers/'+f)].filter(f=>f.endsWith('.js'));assert.ok(files.length>=11);
 for(const f of files){const t=readFileSync(dir+f,'utf8');for(const [,from] of t.matchAll(/from '([^']+)'/g))assert.ok(/^\.\/|^\.\.\/scoring\.js$/.test(from)||f==='replay.js'&&from==='../data/prime_replay.js',f+' imports '+from);assert.doesNotMatch(t,/https?:|\bfetch\(|document\.|window\.|localStorage/,f);}
});
const RULES=loadRules({rules:{positionRules:[{positions:'RB',rule:[{event:{$t:'RY'},range:{$t:'-99-999'},points:{$t:'*0.1'}},{event:{$t:'RS'},range:{$t:'0-99'},points:{$t:'6'}}]}]}}),sums=(...evs)=>{const T=total();for(const [e,v] of evs)add(T,e,v);return T;};
test('our count is kept three times and never written over, and using MFL’s number is never a match',()=>{
 const R=createRecord();assert.equal(R.keep(16,'2','RB','live',RULES,sums(['RY',84]),100),true);R.official(16,'2','RB',8.4,130,30);
 assert.equal(R.keep(16,'2','RB','live',RULES,sums(['RY',99]),200),false,'what was counted live stays as it was');assert.equal(R.rows('live')[0].ours,8.4);
 R.keep(16,'2','RB','postgame',RULES,sums(['RY',84]),900);R.official(16,'2','RB',8.7,5000);R.keep(16,'2','RB','corrected',RULES,sums(['RY',87]),6000);   // a stat correction, days later
 assert.deepEqual(STAGES.map(s=>card(R.rows(s)).all.exact),[0,0,1],'judged by the score it became');
 R.keep(16,'3','RB','live',RULES,null,100);R.official(16,'3','RB',12.2,130);const c=card(R.rows('live'));assert.deepEqual([c.all.n,c.all.exact,c.noCount],[1,0,1],'no count of ours is not a match');
 assert.deepEqual(['match','differs','no count','no score'],[grade(8.4,8.4),grade(8.4,8.7),grade(null,8.4),grade(8.4,null)]);assert.throws(()=>R.keep(16,'2','RB','final',RULES,null,1),RangeError);
 const again=createRecord(JSON.parse(JSON.stringify(R.save())));assert.deepEqual(again.rows('live'),R.rows('live'));assert.equal(again.keep(16,'2','RB','live',RULES,null,1),false);assert.deepEqual(again.waits(),[30]);
});
test('where the ledger shows MFL’s number, its own count is still what is judged',()=>{
 const L=createLedger({rules:RULES,positionOf:()=>'RB'});L.play('2','a',1,[['RY',40]],10);L.official('2',9,20);L.tick(5000);L.finish('2',6000);assert.equal(L.points('2'),9);assert.equal(L.oursOf('2'),4);assert.equal(grade(L.oursOf('2'),9),'differs');assert.equal(L.oursOf('77'),null);
});
test('sizes, the kinds of scoring two counts differ on, and how long MFL takes',()=>{
 const rows=[0,0.3,1,2.5,9].map((d,i)=>({pos:i?'RB':'QB',ours:10+d,official:10})),c=card(rows);assert.equal(c.sizes.length,SIZES.length);assert.deepEqual(c.sizes,[1,1,1,1,1]);assert.deepEqual([c.all.exact,c.all.within,c.pos.QB.exact,c.pos.RB.n],[1,3,1,4]);
 assert.deepEqual(between({RY:4,RS:6},{RY:4.2}),[['RS',6],['RY',-0.2]]);assert.deepEqual(delays([5,1,3,2]),{n:4,half:2,most:5,last:5});assert.equal(delays([]),null);
});
test('the saved check adds up: every season’s totals, positions, sizes and differences agree with each other',()=>{
 for(const s of SCORING_CHECKS){const P=Object.values(s.pos),n=k=>P.reduce((a,p)=>a+p[k],0);assert.equal(n('n'),s.all.n);assert.equal(n('exact'),s.all.exact);assert.equal(s.sizes.reduce((a,b)=>a+b,0),s.all.n);assert.equal(s.sizes[0],s.all.exact);assert.equal(s.misses.length,s.all.n-s.all.exact);assert.ok(s.misses.every(m=>Math.abs(m[4]-m[5])>0.05&&m[0]<=s.through&&(m[6]===null||m[6]==='name'||LABEL[m[6]])));for(const [e,[a,b]] of Object.entries(s.kinds)){assert.ok(LABEL[e],e);assert.ok(b<=a);}}
 assert.ok(MFL_DELAY.half<MFL_DELAY.most&&MFL_DELAY.most<MFL_DELAY.last);
});
