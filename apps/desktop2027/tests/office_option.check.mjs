// The rookie option. Rules: docs/league_context_v1.md A1, C6 and T3.7. Case numbers are from the independent list for this area (OPT-01 to OPT-12).
import test from 'node:test';
import assert from 'node:assert/strict';
import {officeTeam,extensionPrice} from '../src/data/cap_team.js';
import {starts} from '../src/components/front_office/actions_tab.js';
import {optionLines} from '../src/components/front_office/option_view.js';
import {createActions} from '../src/live/actions.js';
import {league,MINE} from './lib/planner_world.mjs';

/** A first-rounder in a made-up league. season: the season MFL shows; day: today. left: his salaries from that season on. */
function rookie({on=['option'],season=2027,day='2027-08-20',left=[11000],paid=[11000,11000],round=1,year=2025,pos='WR',type='Rookie-Draft',deadline='2027-09-05',got}={}){
 const s=league([{id:'71',pos,type,left,paid,draft:{year,round},got}],{});
 Object.assign(s,{season,snapshotDate:day,sourceCommitUtc:day+'T16:00:00Z',throughWeek:0});s.rosters.week=1;
 for(const c of s.contracts.rows)c.endSeason=season+c.remainingYears-1;
 s.calendar.rows=[{season:2026,key:'contractDeadline',start:'2026-09-06'},{season:2026,key:'freeAgentAuction',start:'2026-07-20'},{season:2027,key:'freeAgentAuction',start:'2027-07-20'},...(deadline?[{season:2027,key:'contractDeadline',start:deadline}]:[])];
 s.kindsOn={2027:on};const t=officeTeam(s,MINE);return t.rows.find(r=>r.id==='71');
}
const option=o=>rookie(o).actions.find(a=>a.key==='option');
test('the option year is his third-year salary plus $5,000, at every position and pick',()=>{
 for(const [third,price,pos] of [[11000,16000,'WR'],[15000,20000,'QB'],[5000,10000,'LB']]){          // OPT-01, 02, 07
  const a=option({left:[third],paid:[third,third],pos});assert.equal(a.state,'now');assert.deepEqual([a.option.year,a.option.salary],[2028,price]);}
 assert.match(option().detail,/Adds 2028 at \$16,000: his 2027 salary plus \$5,000/);
});
test('only a first-round pick from 2025 or later has one',()=>{
 assert.equal(option({season:2026,day:'2026-08-20',year:2024}),undefined);                              // OPT-03
 assert.equal(option({round:2,left:[5000],paid:[5000,5000]}),undefined);                               // OPT-04
 assert.equal(option({type:'Vet-WW'}),undefined,'let go and picked up again: the rookie contract is over');
});
test('decided in the third season, by its contract deadline and no later',()=>{
 const early=option({season:2026,day:'2026-08-20',left:[11000,11000],paid:[11000]});assert.equal(early.state,'later');assert.equal(early.option.last,2027);   // OPT-05
 assert.equal(option({day:'2027-09-05'}).state,'now','the last day still counts');assert.equal(option({on:[]}).state,'later','not until the commissioner turns options on');
 const late=option({day:'2027-09-06'});assert.equal(late.state,'closed');assert.match(late.detail,/2027 contract deadline has passed/);                        // OPT-06
 assert.match(option({deadline:null}).when,/date not set/);
});
test('it goes with him in a trade, and an extension is still the other choice',()=>{
 assert.equal(option({left:[13000],paid:[13000,13000],got:{kind:'trade',on:'2027-06-15T12:00:00-04:00'}}).option.salary,18000);     // OPT-11
 const r=rookie();assert.equal(extensionPrice(r,1,2027).ok,true);                                                                   // OPT-12
});
test('the review says the price, the last day and what isn’t settled, and it can’t be sent',async()=>{
 const r=rookie(),[go]=starts(r,r.actions.find(a=>a.key==='option'),2027);assert.equal(go.id,'rookie_option');
 const text=optionLines(r).lines.join(' ');assert.match(text,/2028: \$16,000/);assert.match(text,/Sep 5, 2027/);assert.match(text,/hasn’t settled what is guaranteed/);assert.match(text,/not in the same summer/);   // OPT-09, OPT-A1
 const actions=createActions({phone:{U:{},cfg:{},loader:{}},session:{},reads:{}});const plan=await actions.prepare('rookie_option',go.args);assert.deepEqual([plan.ok,plan.notAvailable],[false,true]);assert.equal((await actions.send(plan)).outcome,'sending_off');
});
// Injured reserve, canon B3: an NFL designation is needed, and a team at 27 active can't use it at all.
test('injured reserve: only with a designation, never from the 27-player floor, and the reason is said',()=>{
 const ir=(status,active)=>{const s=league([{id:'71',pos:'WR',type:'Vet-FAA',left:[5000],paid:[]},],{filler:active-1});
  s.injuries={snapshotDate:s.snapshotDate,sourceCommit:s.sourceCommit,rows:[{playerId:'71',status,details:null,expectedReturn:null}]};const t=officeTeam(s,MINE);assert.equal(t.counts.active,active);return t.rows.find(r=>r.id==='71').actions.find(a=>a.key==='toir');};
 assert.equal(ir('IR',28).state,'now');assert.deepEqual([ir('IR',27).state,ir('IR',27).say],['closed','No room now']);assert.deepEqual([ir('Questionable',28).state,ir('Questionable',28).say],['closed','Not eligible']);
});
