// Two owners, one browser. What an owner keeps here is theirs whether or not saving to an account is on: nobody signed out and no other owner sees, counts or
// clears it, and what is done before the league says who this is lasts only until it does.
// THE RULE FOR OLD THINGS: before this, some lists were kept once for the whole browser. They are never shown to anyone the thing itself doesn't name as its
// maker, never handed to the first owner who signs in, and never deleted. Settings says they exist in one sentence, with no name, number or team.
import {describe,test,beforeEach,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {store} from '../src/core/store.js';
import {setLive} from '../src/components/kit/act.js';
import {watchlist} from '../src/components/player/parts.js';
import {savedViews,saveView} from '../src/screens/statistics.js';
import {lists,saveOwnList,dropOwnList} from '../src/components/draft/prospects_page.js';
import {savedDrafts,removeSaved,clearOldDrafts,currentDraft,keepDraft,blank} from '../src/components/market/trade_drafts.js';
import {addToQueue,loadQueue,saveDraft as saveReport,loadDraft} from '../src/feedback/report.js';
import {alertChoices} from '../src/data/alert_choices.js';
import {personal,mine,placeFor} from '../src/core/whose.js';
import {localKeys,clearLocal} from '../src/core/app_state.js';
import {storedNames} from '../src/screens/others.js';
import {srcFiles,read as readFile} from './lib/files.mjs';
const A='0008',B='0002',SNAP={season:2026},VIEW=name=>({name,section:'Player stats',pos:'all',team:'all',minimum:false,period:{kind:'regular'},hidden:[],sort:{key:'points',dir:'desc'}});
let listeners,now;
const go=(fid,state=fid?'signed_in':'signed_out')=>{now={state,fid,signedIn:state==='signed_in'};listeners.forEach(f=>f(now));};
describe('two owners, one browser',()=>{   // a group of its own, so its hooks reach no other file's tests
beforeEach(()=>{for(const k of store.keys())store.remove(k);listeners=new Set();now={state:'signed_out',fid:'',signedIn:false};setLive({connected:true,session:{current:()=>now,subscribe:f=>listeners.add(f)}});});
afterEach(()=>{setLive(null);for(const k of store.keys())store.remove(k);});
const trade=(who,id)=>({id,at:1,was:{},draft:{who,saved:id,note:'n '+id,ext:{},teams:['0001','0003'],gives:Object.fromEntries(['0001','0003'].map(t=>[t,{players:{},picks:{},salary:{}}]))}});
const sets=()=>personal(store).get('office.sets.roster',{});
/** Everything private an owner can leave here, whoever's team is on screen. */
function leave(tag){watchlist(now.fid||'0001').toggle('77'+tag);saveView('0001',VIEW('view '+tag));saveOwnList('0001',2027,[{id:'m1',name:'prospect '+tag}]);addToQueue({note:'report '+tag});saveReport({note:'draft '+tag});alertChoices(store).set('news',false);personal(store).set('office.sets.roster',{['set '+tag]:['a']});personal(store).set('office.set.roster','set '+tag);}
const seen=()=>JSON.stringify([[A,B,'0001'].flatMap(t=>[...watchlist(t).ids()]),savedViews('0001'),lists({season:2026},'0001').find(l=>l.id==='mine')?.rows??null,loadQueue(),loadDraft(),alertChoices(store).get(),sets(),personal(store).get('office.set.roster'),savedDrafts('0001')]);

test('[1] each owner’s own, with saving off: gone after a sign-out, never another owner’s, and back for the one who made it',()=>{
 const nothing=seen();go(A);leave('A');const kept=seen();assert.match(kept,/77A.*view A.*prospect A.*report A.*draft A.*set A/);
 go('');assert.equal(seen(),nothing,'signed out');go(B);assert.equal(seen(),nothing,'the next owner');
 leave('B');watchlist(B).toggle('77B');alertChoices(store).set('news',true);dropOwnList('0001',2027);go(A);assert.equal(seen(),kept,'what the next owner did changed nothing');go('','checking');assert.equal(seen(),nothing,'nor while a sign-in is checked');
});
test('[1] a watchlist belongs to its owner: while another team is on screen nothing of it shows and no star, tag, note or order can be set',()=>{
 const player={tags:['fa'],note:'private words'};go(A);const own=watchlist(A);assert.equal(own.toggle('771'),true);own.write('771',player);const kept=store.keys().map(k=>[k,store.get(k)]);
 for(const [who,team] of [[A,B],[B,A],[A,'0001']]){go(who);const other=watchlist(team);assert.equal(other.locked,true);assert.equal(other.toggle('772'),false);assert.equal(other.write('771',{note:'changed'}),false);assert.equal(other.move('771',1),false);assert.equal(other.put(['5'],{own:[],players:{}}),false);assert.equal(other.clear(),false);assert.deepEqual([other.list(),other.details().players],[[],{}]);}
 assert.deepEqual(store.keys().map(k=>[k,store.get(k)]),kept,'nothing was written');go(A);assert.equal(watchlist(A).detail('771').note,'private words');
 // taken off and put back in the same visit, his tags and note come back
 watchlist(A).toggle('771');assert.equal(watchlist(A).detail('771').note,'');watchlist(A).toggle('771');assert.equal(watchlist(A).detail('771').note,'private words');
 assert.equal(watchlist(A).clear(),true);assert.deepEqual(store.keys().filter(k=>/^watchlist/.test(k)),[]);
});
test('[1] a list kept before owners were kept apart is shown to nobody it doesn’t name, whichever team is theirs, and is still there',()=>{
 const old={'watchlist.0008':['OLD1'],'watchlist.0001':['OLD1'],'statsViews.0001':[VIEW('OLD2')],'statsViews.0008':[VIEW('OLD2')],'draftlist.0001.2027':{v:1,rows:[{id:'m1',name:'OLD3'}]},reports:[{note:'OLD4'}],reportDraft:{note:'OLD5'},alertChoices:{news:false},'office.sets.roster':{OLD6:['a']},'office.set.roster':'OLD6','market.trades.0001':[trade(A,'byA'),trade(null,'OLD7')]};
 for(const [k,v] of Object.entries(old))store.set(k,v);
 for(const who of ['',B,A]){go(who);assert.doesNotMatch(seen(),/OLD/,who||'signed out');assert.deepEqual([...watchlist('0008').ids()],[]);assert.deepEqual(savedViews('0008'),[]);assert.deepEqual(alertChoices(store).get(),{});}
 assert.deepEqual(savedDrafts('0001').map(x=>x.id),['byA'],'a draft that names its writer is theirs');go(B);assert.deepEqual(savedDrafts('0001'),[]);removeSaved('0001','byA');leave('B');clearOldDrafts();clearLocal(localKeys());
 for(const [k,v] of Object.entries(old))assert.deepEqual(store.get(k),v,k+' was not deleted or changed');
 go(A);clearOldDrafts();assert.deepEqual(savedDrafts('0001'),[]);assert.deepEqual(store.get('market.trades.0001').map(x=>x.id),['OLD7']);
});
test('[1] a trade being built, or saved, before a sign-in isn’t the next person’s',()=>{
 keepDraft('0001',blank('0001','0003'));assert.ok(currentDraft('0001'));go(A);assert.equal(currentDraft('0001'),null);keepDraft('0001',blank('0001','0003'));go('');assert.equal(currentDraft('0001'),null);go(B);assert.equal(currentDraft('0001'),null);go(A);assert.ok(currentDraft('0001'));
});
test('[2] Settings shows and clears the signed-in owner’s own and what belongs to nobody, and nothing else',()=>{
 store.set('prefs',{theme:'hc'});store.set('viewingAs','0001');store.set('player.tab','Stats');const nobodys=['player.tab','prefs','viewingAs'];
 const owned=who=>{leave(who);const p=placeFor(store,who);p.store.set(p.key('plans.'+who+'.2027'),{v:2});const q=placeFor(store,'0005');q.store.set(q.key('plans.0005.2027'),{v:2});q.store.set(q.key('auctionplan.0005'),{});store.set('account.'+who,{v:1});store.set('ruleProposal.by.'+who,{title:'x'});};
 go(A);owned(A);const asA=new Set(localKeys());go(B);owned(B);store.set('watchlist.0008',['OLD']);const asB=localKeys();
 for(const k of asB)assert.ok(nobodys.includes(k)||k.endsWith('.by.'+B)||[`plans.${B}.2027`,`account.${B}`].includes(k),k);assert.ok(asB.some(k=>k.startsWith('plans.0005.2027')));for(const k of nobodys)assert.ok(asB.includes(k)&&asA.has(k),k);
 go('');assert.deepEqual(localKeys().sort(),nobodys);assert.doesNotMatch(storedNames(localKeys()).join(),/plan|report|watch|draft|list|account/i);
 go('','checking');assert.deepEqual(localKeys().sort(),nobodys);
 go(B);clearLocal(localKeys());assert.deepEqual(localKeys(),[]);for(const k of asA)if(!nobodys.includes(k))assert.ok(store.get(k)!==null,k+' is still there for the owner who left it');assert.deepEqual(store.get('watchlist.0008'),['OLD']);
 // a key this list has never heard of that names a team is hidden, not shown
 store.set('newthing.0009',{});store.set('newthing',{});assert.deepEqual(localKeys(),['newthing']);
 setLive(null);assert.ok(localKeys().includes('newthing.0009'),'a copy with no sign-in shows all of its one set, as before');
});
test('[3] what an owner was writing stays in storage under their name, and no page shows or counts it to anyone else',()=>{
 go(A);leave('A');store.set('ruleProposal.by.'+A,{title:'words of A'});const stay=store.keys().filter(k=>k.endsWith('.by.'+A));assert.ok(stay.length>=8);
 for(const who of ['',B]){go(who);assert.equal(loadQueue().length,0);assert.deepEqual(loadDraft(),{note:'',doing:null});assert.ok(!localKeys().some(k=>k.includes(A)));assert.deepEqual(storedNames(localKeys()),[]);}
 for(const k of stay)assert.ok(store.get(k)!==null,k);
});
test('[4] what is written before the league says who this is is held for the visit only, and never reaches the browser’s own place',()=>{
 for(const state of ['checking','signed_out','check_failed']){
  go('',state);const before=store.keys();leave('X');assert.match(seen(),/77X.*view X.*prospect X.*report X.*draft X/,'it is on the page meanwhile');assert.deepEqual(store.keys(),before,state+': nothing was kept');
  go(B);assert.doesNotMatch(seen(),/X/,'nor handed to whoever it turns out to be');go('');assert.doesNotMatch(seen(),/X/,'nor back after them');
 }
 go('');const k=mine('board');go(A);assert.equal(mine('board'),'board.by.'+A);go('');assert.notEqual(mine('board'),k,'words held in the page belong to one visit as well');
});
test('every place in the code that keeps something is one of these: a new one has to be sorted before it can ship',()=>{
 // no page reaches for the browser's own storage, or for the shared store with a name of its own that isn't in the list below
 const direct=/\bstore\.(?:get|set|remove)\(\s*(['"`])([^'"`]+)\1?/g,known=/^(?:prefs|home|viewingAs|returnTo|scenario|dismissed|alertPrefs|player\.(?:tab|wide|width)|_probe|alertChoices\.by\.|market\.trades)/,odd=[];
 for(const f of srcFiles('.js').map(String).filter(f=>!/live\/phone\//.test(f))){const code=readFile(f);if(!/core\/store\.js$|live\/client\.js$|live\/phone\.js$|src\/boot\.js$/.test(f)&&/(?:window\.|\b)(?:localStorage|sessionStorage)\s*[.[]/.test(code))odd.push(f+' uses the browser’s storage itself');
  for(const m of code.matchAll(direct))if(!known.test(m[2]))odd.push(f+' '+m[2]);}
 assert.deepEqual(odd,[]);
});
});
