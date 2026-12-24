// What first-round picks can cost in the cap planner. Expected answers are worked out by hand from the rookie scale in docs/league_context_v1.md (A1):
// 1.01 is $15,000 and each later spot $1,000 less, down to $5,000 at 1.11; 1.12 is $5,000 too. Two picks never share a spot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {make} from '../src/data/planner.js';
import {world,MINE,OTHER,NOW} from './lib/planner_world.mjs';

const PRICE=[15,14,13,12,11,10,9,8,7,6,5,5].map(n=>n*1000);
// Two brackets, each settled in one of a few ways. The lower one gives 1.01 to 1.06, the upper one 1.07 to 1.12.
const LOWER=[{[MINE]:1,'0003':2,'0004':3},{[MINE]:2,'0003':1,'0004':3},{[MINE]:2,'0003':1,'0004':4}],UPPER=[{[OTHER]:12,'0005':11},{[OTHER]:9,'0005':10}];
const pick=(o,r=1)=>({y:2027,r,o,h:MINE}),key=o=>`2027-1-${o}`;
const plan=(picks,{firsts=[LOWER,UPPER],pk={}}={})=>{const E=make(world([],{D:{picks,firsts}}));return {E,x:E.evaluate({moves:[],pk:{'2027-6-0001':{taxi:true},...pk}},{now:NOW})};};   // the team's own Round 6 pick goes to the taxi squad and costs nothing
const cost=(x,o)=>x.picks.find(p=>p.o===o).cost;
/** What the picks take from next season in all, as [least, most]. */
const taken=(picks,o)=>{const r=[].concat(plan(picks,o).x.rook);return [r[0],r.at(-1)];};

test('a first-round pick is priced only from the spots it can still land on',()=>{
 const {E,x}=plan([pick(MINE),pick(OTHER)]);
 assert.deepEqual(cost(x,MINE),[PRICE[1],PRICE[0]]);assert.deepEqual(cost(x,OTHER),[PRICE[11],PRICE[8]]);
 assert.deepEqual(E.spotsOf(MINE),[1,2]);assert.deepEqual(E.spotsOf(OTHER),[9,12]);assert.equal(E.spotsOf('0099'),null);
});
test('two picks from one bracket are counted together, so the best spot is never paid for twice',()=>{
 // 1.01 and 1.02 whichever way it ends: exactly $29,000. Added one at a time it would read $28,000 to $30,000.
 assert.deepEqual(taken([pick(MINE),pick('0003')]),[29000,29000]);
 assert.deepEqual(cost(plan([pick(MINE),pick('0003')]).x,'0003'),[14000,15000]);
});
test('three from one bracket, and picks from both brackets, add up to the ends that can really happen',()=>{
 assert.deepEqual(taken([pick(MINE),pick('0003'),pick('0004')]),[41000,42000]);
 assert.deepEqual(taken([pick(MINE),pick(OTHER)]),[14000+5000,15000+7000]);
});
test('a spot the owner tries out is kept, and the others are worked out around it',()=>{
 const o={pk:{[key(MINE)]:{slot:1}}},{x}=plan([pick(MINE),pick('0003'),pick('0004')],o);
 assert.equal(cost(x,MINE),15000);assert.equal(cost(x,'0003'),14000);assert.equal(cost(x,'0004'),13000);
});
test('before the playoff teams are set any spot could come up, but two picks still never share one',()=>{
 assert.deepEqual(taken([pick(MINE)],{firsts:null}),[5000,15000]);
 assert.deepEqual(taken([pick(MINE),pick(OTHER)],{firsts:null}),[10000,29000]);
 assert.deepEqual(taken([pick(MINE),pick(OTHER),pick('0003')],{firsts:null}),[16000,42000]);
 const tried=plan([pick(MINE),pick(OTHER)],{firsts:null,pk:{[key(MINE)]:{slot:1}}}).x;assert.equal(cost(tried,MINE),15000);
 assert.deepEqual(taken([pick(MINE),pick(OTHER)],{firsts:null,pk:{[key(MINE)]:{slot:1}}}),[20000,29000]);
});
test('a saved scenario says when the playoffs narrowed a first-round cost, or ruled out the spot it tried',()=>{
 const picks=[pick(MINE)],before=make(world([],{D:{picks,firsts:[LOWER,UPPER]}})),after=make(world([],{D:{picks,firsts:[[{[MINE]:2,'0003':1,'0004':3}],UPPER]}}));
 const said=pk=>{return after.recheck(before.capture({moves:[],pk},{now:NOW}),{now:NOW}).found.map(f=>f.x).join(' ');};
 assert.match(said({}),/first-round pick could cost \$14,000 to \$15,000 a season\. Now \$14,000/);
 assert.match(said({[key(MINE)]:{slot:1}}),/can’t land at 1\.01 anymore/);
});
