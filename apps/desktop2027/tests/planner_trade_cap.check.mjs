// A trade that puts a team over the cap is shown with the exact amount and never stopped (commissioner ruling, September 28, 2026). Every other kind of move
// keeps its own rule. The cap ends with the fantasy season; whether it returns when the Free Agent Auction starts or when it ends isn't ruled, so during the
// auction it "may apply". Every player and amount here is made up. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {planStatus} from '../src/data/planner.js';
import {capWindow,CAP_RETURNS} from '../src/data/cap_window.js';
import {ceilingApplies} from '../src/data/cap_room.js';
import {plannerInputs} from '../src/data/planner_inputs.js';
import {at,deal,league,run,MINE,OTHER,ROOKIE} from './lib/planner_world.mjs';

const DATES={finals:'2026-12-31',auctionEnds:'2027-07-30'},IN_SEASON=at('2026-12-15T12:00:00-05:00'),AFTER=at('2027-02-10T12:00:00-05:00'),AUCTION=at('2027-07-22T12:00:00-04:00'),LATER=at('2027-08-05T12:00:00-04:00');
const TWO=[['1',deal([10000,10000])],['2',deal([26500,26500]),{fid:OTHER}],['5',deal([3000]),{st:'TAXI_SQUAD'}],['990',deal([2000,2000],ROOKIE),{pos:'LB',st:'TAXI_SQUAD'}]];
const trade=(o={})=>({k:'trade',tid:'t',fid:OTHER,out:['1'],in:['2'],po:[],pi:[],cs:0,cg:0,...o});
/** left: this season's room before the plan. */
const go=(moves,now,left=4000,D={})=>run(TWO,moves,{now,D:{...DATES,room:{[MINE]:left,[OTHER]:left},...D}}),about=(list)=>list.filter(t=>/over the cap/.test(t));

test('a trade over the cap in season is counted and warned about with the exact amount, never stopped',()=>{
 const r=go([trade({cs:2000})],IN_SEASON);assert.equal(r.items[0].ok,true);assert.equal(r.room[0],4000+10000-26500-2000);assert.deepEqual(about(r.stop),[]);assert.deepEqual(about(r.info),[]);
 assert.deepEqual(about(r.warn),['2026 would be $14,500 over the cap after the trade with Away Team. Being over doesn’t stop a trade. While the cap applies, each team over it accepts its own exact amount.']);
 assert.notEqual(planStatus(r)?.key,'stop');assert.deepEqual(about(go([trade()],IN_SEASON,16500).warn),[],'exactly at the cap is not over it');assert.match(about(go([trade()],IN_SEASON,16499).warn).join(),/\$1 over/);
});
test('the same trade after the season: the cap is off, so the same amount is information only',()=>{
 const r=go([trade({cs:2000})],AFTER);assert.equal(r.items[0].ok,true);assert.deepEqual([about(r.stop),about(r.warn)],[[],[]]);
 assert.deepEqual(r.info,['2026 would be $14,500 over the cap after the trade with Away Team. The cap is off from the end of the fantasy season to the Free Agent Auction, so this is information only.']);
});
test('the same trade during the auction: the cap may apply, with the exact amount for the season the auction is for',()=>{
 const full=[['big',deal([1000,280000])]],D={...DATES,room:{[MINE]:4000,[OTHER]:4000}},r=run([...TWO,...full],[trade({cs:2000})],{now:AUCTION,D});
 assert.equal(r.room[1],300000-280000-26500-2000,'contracts have rolled over by then, so traded salary counts in 2027');assert.deepEqual(about(r.stop),[]);
 assert.deepEqual(about(r.warn).filter(t=>/^2027/.test(t)),['2027 would be $8,500 over the cap after the trade with Away Team. The cap may apply: the rules don’t settle whether it returns when the auction starts or when it ends.']);
 // once it has ended the cap is on under either answer, and a ruling settles the days between
 const say=(now,capReturns)=>{const x=run([...TWO,...full],[trade({cs:2000})],{now,D:{...D,capReturns}});return [x.warn,x.info].map(l=>l.filter(t=>/after the trade/.test(t)).join());};
 assert.match(say(LATER)[0],/While the cap applies/);assert.match(say(AUCTION,'start')[0],/While the cap applies/);assert.match(say(AUCTION,'end')[1],/information only/);assert.throws(()=>say(AUCTION,'soon'),/can't return/);
 // a planned auction buy is a bid, and a bid keeps its own rule
 const bid=run([...TWO,...full],[trade()],{now:AUCTION,D,plan:{buys:[{amt:5000,years:1,pos:'WR'}]}});assert.match(about(bid.stop).join(),/^2027 is \$/);
});
test('a mixed plan: the trade is a warning, and the move that isn’t a trade is still stopped with its exact amount',()=>{
 const up={k:'up',id:'5'},r=go([trade(),up],IN_SEASON);assert.deepEqual(r.items.map(i=>i.ok),[true,true]);
 assert.deepEqual(about(r.stop),['2026 is $15,500 over the cap after Player 5.']);assert.match(about(r.warn).join(),/^2026 would be \$12,500 over the cap after the trade with Away Team\./);assert.equal(planStatus(r).key,'stop');
 // the other way round: only the move is over on its own, and the trade still gets its own amount
 const first=go([up,trade()],IN_SEASON,2000);assert.deepEqual(about(first.stop),['2026 is $1,000 over the cap after Player 5.']);assert.match(about(first.warn).join(),/\$17,500 over/);
 // the move alone fits, and a move that gives room back isn't blamed for the trade
 assert.deepEqual(about(go([up],IN_SEASON).stop),[]);assert.deepEqual(about(go([trade(),{k:'cut',id:'901',at:'now'}],IN_SEASON).stop),[]);
});
test('a team already over before the plan: a trade alone is not a broken rule, any other move still is',()=>{
 const r=go([trade()],IN_SEASON,-1000);assert.deepEqual(about(r.stop),[]);assert.match(about(r.warn).join(' '),/already \$1,000 over the cap before this scenario.*\$17,500 over/);
 assert.match(about(go([trade(),{k:'up',id:'5'}],IN_SEASON,-1000).stop).join(),/already \$1,000 over/);
});
test('with the trade counted next season, this season is untouched',()=>{const r=go([trade({cs:2000})],IN_SEASON,4000,{afterSeason:{counts:'next'}});assert.equal(r.room[0],4000);assert.deepEqual([about(r.stop),about(r.warn),about(r.info)],[[],[],[]]);});
test('a date nobody has set never reads as no limit',()=>{const r=go([trade()],AFTER,4000,{finals:null});assert.deepEqual(r.info,[]);assert.match(about(r.warn).join(),/can’t be confirmed, so it is treated as on/);});

test('the cap’s dates: on through the title game’s week, off to the auction, “may” while it runs, then on',()=>{
 const on=(day,more={},returns)=>{const {ahead,state}=capWindow({day,season:2026,finals:'2026-12-31',opens:'2027-07-31',closes:'2027-08-10',...more},returns);return [ahead,state];};
 assert.equal(CAP_RETURNS,'open');
 assert.deepEqual([on('2027-01-04'),on('2027-01-05'),on('2027-07-30'),on('2027-07-31'),on('2027-08-10'),on('2027-08-11')],[[0,'on'],[0,'off'],[0,'off'],[1,'may'],[1,'may'],[1,'on']]);
 assert.deepEqual([on('2027-07-31',{},'start'),on('2027-08-10',{},'end'),on('2027-08-11',{},'end'),on('2027-09-01',{closes:null}),on('2027-09-01',{closes:null},'end')],[[1,'on'],[1,'off'],[1,'on'],[1,'may'],[1,'may']]);
 assert.deepEqual([on('2027-05-31',{opens:null}),on('2027-06-01',{opens:null}),on('2027-02-01',{finals:null}),on(null)],[[0,'off'],[0,null],[0,null],[0,null]]);
});
test('the cap’s end is the same day the cap room pages use, and the planner reads both dates from the calendar',()=>{
 const s=league([]);s.calendar.rows.push({season:2026,key:'finals',start:'2026-12-31'});Object.assign(s.calendar.rows.find(r=>r.season===2027&&r.key==='freeAgentAuction'),{end:'2027-07-30'});
 const D=plannerInputs(s,{franchiseId:MINE,now:IN_SEASON,charges:null,answers:{}});assert.deepEqual([D.finals,D.auctionEnds],['2026-12-31','2027-07-30']);
 for(let ms=Date.parse('2026-12-20');ms<Date.parse('2027-07-19');ms+=864e5){const day=new Date(ms).toISOString().slice(0,10);assert.equal(capWindow({day,season:2026,finals:D.finals,opens:D.cal.freeAgentAuction,closes:D.auctionEnds}).state==='on',ceilingApplies(s,2026,day),day);}
});
