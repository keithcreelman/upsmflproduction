// What an owner writes for the drafts and auctions is private to that owner, on a browser two owners share. Each case is played out: one writes,
// the other looks and changes, the first comes back. No page is needed; nothing here can send.
import {describe,test,beforeEach,after} from 'node:test';
import assert from 'node:assert/strict';
import {createStore} from '../src/core/store.js';
import {setWhose,whoseChanged} from '../src/core/whose.js';
import {boardBook,forgetBoards} from '../src/data/draft_board.js';
import {mockShelf} from '../src/components/draft/mock_model.js';
const browser=()=>{const m=new Map();return createStore({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)});};
let who='';const as=team=>{who=team;whoseChanged();};
// every offline test shares one process, so the sign-in used here is put away again and never reaches another file
describe('private drafts',()=>{
beforeEach(()=>{forgetBoards();who='';setWhose(()=>who);});after(()=>{setWhose(null);forgetBoards();});

test('draft board: another owner looking at my team sees an empty board, and nothing they do there touches mine',()=>{
 const store=browser(),mine=()=>boardBook(store,'0003','2026');
 as('0003');mine().add('16161');mine().setNote('16161','mine only');mine().enqueue('16162');
 as('0008');assert.deepEqual([mine().order,mine().queue,mine().note('16161')],[[],[],'']);mine().add('17001');mine().enqueue('17002');mine().clear();
 as('0003');assert.deepEqual([mine().order,mine().queue,mine().note('16161')],[['16161'],['16162'],'mine only']);
});
test('draft board: signed out, no saved board shows, and what is done then isn’t kept',()=>{
 const store=browser();as('0003');boardBook(store,'0003','2026').add('16161');
 as('');const out=boardBook(store,'0003','2026');assert.deepEqual(out.order,[]);out.add('17001');assert.equal(out.kept,false);
 as('0003');assert.deepEqual(boardBook(store,'0003','2026').order,['16161']);
});
test('draft board: a copy with no sign-in keeps one board for the browser, as before',()=>{
 setWhose(null);const store=browser();boardBook(store,'0003','2026').add('16161');forgetBoards();assert.deepEqual(boardBook(store,'0003','2026').order,['16161']);assert.deepEqual(store.get('draftboard.0003.2026').order,['16161']);
});
test('practice drafts: kept apart the same way',()=>{
 const store=browser(),m={v:1};as('0003');assert.equal(mockShelf(store,'0003').saved.length,0);store.set('mocks.0003',{now:null,saved:[m]});
 const before=JSON.stringify(store.get('mocks.0003'));as('0008');const theirs=mockShelf(store,'0003');theirs.set(null);theirs.forget('x');assert.equal(JSON.stringify(store.get('mocks.0003')),before);assert.deepEqual(store.get('mocks.0003.by.0008').saved,[]);
});
});
