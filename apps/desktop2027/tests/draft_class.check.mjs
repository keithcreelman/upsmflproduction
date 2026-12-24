// The prospect list's file format, the published order, and an owner's own board.
import test from 'node:test';
import assert from 'node:assert/strict';
import {FILE_COLUMNS,MOST_ROWS,sampleClass,publishedOrder,cells,readList,csv} from '../src/data/draft_class.js';
import {boardBook,forgetBoards} from '../src/data/draft_board.js';
const memory=(ok=true)=>{const m=new Map();return {get:k=>m.get(k)??null,set:(k,v)=>{if(ok)m.set(k,structuredClone(v));return ok;},m};};
test('the sample class is plainly made up: every name and college says Sample',()=>{
 const rows=sampleClass();assert.equal(rows.length,108);assert.ok(rows.every(p=>/^Sample Prospect \d+$/.test(p.name)&&/^Sample College/.test(p.college)&&p.adp===null));
 assert.ok(rows.filter(p=>['DL','LB','DB','PK','PN'].includes(p.pos)).length>=12,'enough for Round 6');
});
test('published order: average spot, then the NFL draft, then the name; nobody is given a number the source didn’t have',()=>{
 const p=(name,adp,nfl)=>({name,adp,nfl}),got=publishedOrder([p('Zed',null,null),p('Abe',null,null),p('Late',null,[2,1]),p('Early',null,[1,9]),p('Second',4.5,null),p('First',1.2,[7,30])]);
 assert.deepEqual(got.map(x=>[x.name,x.rank]),[['First',1],['Second',2],['Early',3],['Late',4],['Abe',5],['Zed',6]]);assert.equal(got[4].adp,null);
});
test('a list file: columns in any order, common other names, quotes, tabs, and "Last, First"',()=>{
 const {rows,problems}=readList('\ufeffPos,Player,School,Round,Pick,Notes\r\nWR,"Doe, Jan","State, North",1,12,"says ""fast"""\r\nCB,Al Roe,,,,\r\n');
 assert.deepEqual(problems,[]);assert.deepEqual(rows.map(r=>[r.name,r.pos,r.college,r.nfl,r.note,r.rank]),[['Jan Doe','WR','State, North',[1,12],'says "fast"',1],['Al Roe','DB',null,null,null,2]]);
 assert.equal(readList('name\tposition\nA B\tQB').rows[0].pos,'QB');assert.deepEqual(cells('a,"b\nc"\n\n'),[['a','b\nc']]);
});
test('a list file with problems: each one is named, nothing is guessed, and no more than the limit is read',()=>{
 const {rows,problems}=readList('name,position,nfl_round,nfl_pick,tier\nA One,XX,1,,99\n,QB,,,\nB Two,QB,1,3,2\nb two,QB,,,\n');
 assert.deepEqual(rows.map(r=>[r.name,r.pos,r.nfl,r.tier]),[['A One',null,null,null],['B Two','QB',[1,3],2]]);assert.equal(problems.length,4);assert.match(problems.join(' '),/Row 2.*XX.*Row 3: no name.*Row 5.*already/);
 assert.deepEqual(readList('player_rank,team\n1,BUF').rows,[]);assert.equal(readList('').problems.length,1);assert.equal(readList('name').problems.length,1);
 const long=readList('name\n'+Array.from({length:MOST_ROWS+5},(_,i)=>'P '+i).join('\n'));assert.equal(long.rows.length,MOST_ROWS);assert.match(long.problems.at(-1),/400/);
});
test('a downloaded list reads back the same, and a cell can’t start a spreadsheet formula',()=>{
 const text=csv([[...FILE_COLUMNS],['Jan Doe','WR','BUF','State, North',1,12,2,'a "b"']]),{rows,problems}=readList(text);
 assert.deepEqual(problems,[]);assert.deepEqual([rows[0].name,rows[0].college,rows[0].tier,rows[0].note],['Jan Doe','State, North',2,'a "b"']);
 assert.equal(csv([['=1+1','-2','ok']]),"'=1+1,'-2,ok\n");
});
test('my board: my rank is my own, the list’s rank never changes, undo takes back one step, and each team and list has its own board',()=>{
 forgetBoards();const store=memory(),b=boardBook(store,'0001','2026');
 for(const id of ['11','12','13'])b.add(id);b.place('13',1);assert.deepEqual(b.order,['13','11','12']);assert.equal(b.rank('11'),2);assert.equal(b.rank('99'),null);
 b.nudge('13',-1);assert.deepEqual(b.order,['13','11','12'],'the top can’t go higher');b.undo();assert.deepEqual(b.order,['11','12','13']);
 b.setTier('11',3);b.setTier('12',50);b.setNote('11','  good  ');b.setStar('12',true);b.enqueue('12');b.enqueue('12');assert.deepEqual([b.tier('11'),b.tier('12'),b.note('11'),b.star('12'),b.queue],[3,null,'good',true,['12']]);
 b.drop('11');assert.deepEqual([b.rank('11'),b.tier('11'),b.note('11')],[null,3,'good'],'taking him off the board keeps the note');
 forgetBoards();assert.deepEqual(boardBook(store,'0001','2026').order,['12','13']);assert.deepEqual(boardBook(store,'0002','2026').order,[]);assert.deepEqual(boardBook(store,'0001','mine').order,[]);
});
test('my board: a list loaded over it is one step to undo, damaged storage is dropped, and a full browser is said, not hidden',()=>{
 forgetBoards();const store=memory();store.set('draftboard.0001.mine',{order:['11','11','<x>',5],queue:'no',info:{11:{t:'3',n:7},'bad id':{t:1}}});
 const b=boardBook(store,'0001','mine');assert.deepEqual([b.order,b.queue,b.tier('11')],[['11'],[],null]);
 b.load([{id:'m1',tier:1,note:'x'},{id:'m2'}]);assert.deepEqual([b.order,b.tier('m1'),b.kept],[['m1','m2'],1,true]);b.undo();assert.deepEqual(b.order,['11']);
 forgetBoards();const full=boardBook(memory(false),'0001','mine');full.add('11');assert.equal(full.kept,false);forgetBoards();
});
