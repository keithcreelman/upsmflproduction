// Golden cases: the league's rules, worked out by hand in tests/lib/planner_rules.mjs, against what the planner says. Nothing here compares two copies of the
// same code. A failure prints the rule, its section and the arithmetic. Made-up players only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CASES,CUTS,TAGS,UNCLEAR} from './lib/planner_rules.mjs';
import {MINE,NOW,OTHER,office} from './lib/planner_world.mjs';
import {known} from '../src/data/planner.js';
import {cutCost} from '../src/data/cap_cut.js';
import {tagPrice} from '../src/data/tag_prices.js';

const title=c=>`golden ${c.id} (${c.where}): ${c.math}`,because=c=>`${c.id}, ${c.where}: “${c.quote}” ${c.math}`;
const plain=text=>text.replace(/[*`\\]/g,'').replace(/’/g,"'").replace(/\s+/g,' ');

test('golden: every rule quoted is still in the league’s rules, word for word',()=>{
 const canon=plain(readFileSync(new URL('../../../docs/league_context_v1.md',import.meta.url),'utf8')),all=[...CUTS,...TAGS,...CASES];
 assert.deepEqual(all.filter(c=>c.from!=='ruling'&&!canon.includes(plain(c.quote))).map(c=>c.id+': '+c.quote),[]);
 assert.equal(new Set(all.map(c=>c.id)).size,all.length,'one id each');assert.ok(all.every(c=>c.where&&c.quote&&c.math));assert.equal(new Set(UNCLEAR).size,UNCLEAR.length);
});
for(const c of CUTS)test(title(c),()=>{assert.equal(cutCost(c.contract,{completedWeeks:c.o.weeks,startWeek:c.o.start,taxi:c.o.taxi??false}).cost,c.cost,because(c));});
for(const c of TAGS)test(title(c),()=>{assert.equal(tagPrice({position:'QB',rank:null,average:c.average,prices:{QB:[c.group]}}).price,c.price,because(c));});

const mirrored=m=>({...m,fid:MINE,out:m.in,in:m.out,po:m.pi,pi:m.po,cs:m.cg,cg:m.cs});
for(const c of CASES)test(title(c),()=>{
 const {plan}=office(c.team,c.o),now=c.o?.now??NOW,none=plan.evaluate({moves:[],pk:c.pk},{now}),r=plan.evaluate({moves:c.moves,pk:c.pk},{now}),w=c.want,why=because(c)+'\n'+JSON.stringify({items:r.items.map(i=>i.why??'counts'),stop:r.stop,warn:r.warn}),same=(a,b)=>assert.deepEqual(a,b,why);
 if(w.ok)same(r.items.map(i=>i.ok),w.ok);
 if(w.why)assert.match(r.items.filter(i=>!i.ok).map(i=>i.why).join(' | '),w.why,why);
 if(w.room)same(r.room.slice(1),w.room);
 if(w.room1)same(r.room[1],w.room1);
 if(w.room0==='same')same(r.room[0],none.room[0]);
 if(w.before1!==undefined)same(none.room[1],w.before1);
 if(w.freed0!==undefined)same(r.room[0]-none.room[0],w.freed0);
 if(w.after!==undefined)same(r.after[1],w.after);
 if(w.pen!==undefined)same(r.pen[1],w.pen);
 if(w.pen0!==undefined)same(r.pen[0],w.pen0);
 for(const [key,list] of Object.entries(w.lim??{}))same([key,r.lim.map(l=>l[key])],[key,list]);
 if(w.stop){
  if(!w.stop.length)same(r.stop,[]);
  for(const said of w.stop)assert.ok(r.stop.some(s=>said.test(s)),why+'\nexpected a stop like '+said);
 }
 if(w.ask)w.ask.length?w.ask.forEach(said=>assert.ok(r.asks.some(t=>said.test(t)),why+'\nexpected it to say the rules leave open '+said)):same(r.asks,[]);
 if(w.partner){const other=plan.evaluate({moves:c.moves.map(mirrored)},{f:OTHER,now});same(other.room.slice(1),w.partner);}
 assert.ok(w.room1||known(r.room[1])||c.id.startsWith('TAG'),why);
});
