// The Dec 27, 2026 review, first wave: a blind-bid run shows every award, summaries round and nothing else does, a link to a game finds that game, and the league's cap page
// says what isn't known. The awards and the three-year counts are worked out here from the pinned MFL copy, not by the page's code.
import test from 'node:test';
import assert from 'node:assert/strict';
import {APP} from './lib/files.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {onPage,read,drawn} from './lib/planner_page.mjs';
import {PulseRows} from '../src/components/home/pulse.js';
import {officeTeam,canTag,tagConfirmed} from '../src/data/cap_team.js';
import {TAG_HOLDS} from '../src/data/tag_holds.js';
import {openDesk} from '../src/components/front_office/desk.js';
import {PlanTab} from '../src/components/front_office/plan_tab.js';
import {ActionTag} from '../src/components/front_office/action_tag.js';
import {moneyAbout,moneyExact} from '../src/format/index.js';
import {nextRoomText,nextRoomAbout} from '../src/data/cap_room.js';
import {setLeagueAnswers} from '../src/data/league_answers.js';
import {playerIndex,playerName} from '../src/data/player_index.js';
import {actionsOf,stageOf} from '../src/components/front_office/action_states.js';
import {SIM_FRANCHISES} from '../src/data/sim_franchises.js';
const S=readPinnedProjection(APP),TEAM='0008',index=playerIndex(S);
const last=ref=>playerName(index.byId.get(ref.slice(1))).split(' ').slice(1).join(' ');

test('League pulse: every award in a blind-bid run is there, with its price and who was released, and no bid that lost',()=>{
 const run=Math.max(...S.transactions.rows.filter(r=>r.kind==='blindBid').map(r=>r.at)),won=S.transactions.rows.filter(r=>r.kind==='blindBid'&&r.at===run);assert.equal(won.length,12);
 const box=onPage(()=>drawn(PulseRows(S.transactions))),list=box.all(n=>n.className==='hrun');assert.equal(list.length,1);
 const lines=list[0].all(n=>n.tagName==='LI'&&!n.all(x=>x.tagName==='LI').length).map(n=>n.textContent);assert.equal(lines.length,won.length);
 for(const r of won){const line=lines.find(t=>t.includes(last(r.added[0]))&&t.startsWith('$'+r.amount/1000+'K'));assert.ok(line,r.added[0]);if(r.removed.length)assert.ok(line.includes('Released')&&line.includes(last(r.removed[0])));else assert.match(line,/Nobody released/);}
 assert.match(list[0].textContent,/Losing bids are private/);assert.doesNotMatch(box.textContent,/Largest/);
});
test('a rounded amount is only for summaries: it says "about", and never turns something into nothing',()=>{
 assert.equal(moneyAbout(161684),'about $162,000');assert.equal(moneyAbout(15000),'$15,000');assert.equal(moneyAbout(499),'$499');assert.equal(moneyAbout(500),'about $1,000');assert.equal(moneyAbout(0),'$0');assert.equal(moneyExact(161684),'$161,684');
 const cap={missing:[],room:161684,atMost:false};assert.equal(nextRoomAbout(cap),'about $162,000');assert.equal(nextRoomText(cap),'$161,684');assert.equal(nextRoomAbout({...cap,atMost:true}),'at most about $162,000');assert.equal(nextRoomAbout({...cap,missing:['x']}),null);
 assert.equal(nextRoomAbout({...cap,room:-1600}),'about $2,000 over');
});
test('the league’s cap page: three-year contracts apart from rookies, another team’s penalties never $0, and an unpriced one is "at least"',()=>{
 const page=(charge)=>{setLeagueAnswers(name=>name==='nextSeason'&&charge?{franchiseId:TEAM,season:2027,teams:[{id:TEAM,...charge}],...charge}:null);try{return onPage(()=>{const d=openDesk(S,officeTeam(S,TEAM));d.view.teams='cap';return drawn(PlanTab(d,'teams'));});}finally{setLeagueAnswers(null);}};
 const box=page(),rows=box.all(n=>n.tagName==='TR').filter(n=>n.all(x=>x.tagName==='BUTTON').length);assert.equal(rows.length,12);
 const want=[...new Set(S.contracts.rows.map(r=>r.franchiseId))].map(id=>{const l=S.contracts.rows.filter(r=>r.franchiseId===id&&r.remainingYears===3),rookie=l.filter(r=>/^Rookie-(Draft|FAA|MYM)/.test(r.contractStatus)||r.contractStatus==='Rookie').length;return (l.length-rookie)+(l.length-rookie===6?', full':'')+rookie+' rookie';}).sort();
 const got=rows.map(r=>r.all(n=>/^\d+(, (full|over))?\d+ rookie$/.test(n.textContent)&&n.tagName!=='TR')[0]?.textContent).sort();assert.deepEqual(got,want);
 const others=rows.filter(r=>r.className!=='is-mine');assert.equal(others.length,11);for(const r of others)assert.match(r.textContent,/Owner only/);
 assert.doesNotMatch(box.textContent,/At most/);assert.match(box.textContent,/As of .*Dec 24/);
});
test('a contract action’s short name says what it stands for',()=>{onPage(()=>{const tag=drawn(ActionTag('mym'));assert.equal(tag.textContent,'MYM');assert.match(tag.all(n=>n.tagName==='ABBR')[0].attrs.title,/Mid-Year Multi/);});});
test('Cap Plan explains itself, closed until asked for, in six steps',()=>{
 const box=onPage(()=>drawn(PlanTab(openDesk(S,officeTeam(S,TEAM)),'plan'))),how=box.all(n=>n.dataset?.more==='plan-how'||n.attrs?.['data-more']==='plan-how')[0];
 assert.ok(how);assert.equal(how.attrs.open,undefined);assert.equal(how.all(n=>n.tagName==='LI').length,6);assert.match(how.textContent,/Nothing here is sent to the league or MFL/);assert.doesNotMatch(read([how]),/mYM/);
});

test('another team’s extension doesn’t keep a player from being tagged; every other condition is still checked (ruled December 27, 2026)',()=>{
 // Every extension in its last year, with the last team named after "Ext:" in MFL's contract text on December 27, 2026, copied by hand. The seven are the ones whose last extension came from another team.
 const id=r=>String(r.playerId??r.id),team={CBP:'0002',PG:'0004',Hammer:'0005',LH:'0006',Bomb:'0010',Blake:'0010',Cleon:'0011',Hawks:'0012','C-Town':'0009'},said={12626:'LH',14104:'LH',14823:'Blake',14832:'Cleon',14835:'C-Town',14836:'Hammer',15708:'Blake',15710:'Hawks',15753:'CBP',15754:'Blake',15757:'LH',15794:'Hammer',16150:'Hammer',16184:'Bomb',16186:'LH',16188:'PG'};
 const last=S.contracts.rows.filter(r=>r.remainingYears===1&&/(^|-)Ext/.test(r.contractStatus)&&r.rosterStatus!=='TAXI_SQUAD');assert.deepEqual(last.map(id).sort(),Object.keys(said).sort(),'every one of them is on the list');
 const seven=last.filter(r=>team[said[id(r)]]!==r.franchiseId);assert.deepEqual(seven.map(id).sort(),['12626','14832','14836','15708','15757','16184','16188']);
 // the price of each: 110% of the average annual value written in MFL's contract text, rounded up to $1,000, or the WR price for ranks 15 and lower where that is more (T3.6)
 const price={12626:49000,14832:71000,14836:53000,15708:39000,15757:25000,16184:18000,16188:20000};
 // each condition of T3.5 for each of them, read from the contract record rather than from the page's own answer
 for(const r of seven){const p=S.rosters.rows.find(x=>String(x.playerId)===id(r));assert.equal(r.remainingYears,1);assert.equal(r.salarySchedule.length>=1,true);assert.ok(['QB','RB','WR','TE'].includes(p.position),id(r));assert.doesNotMatch(r.contractStatus,/tag/i,'not tagged for 2026');assert.notEqual(team[said[id(r)]],r.franchiseId,'the extension wasn’t this owner’s');}
 onPage(()=>{let n=0;for(const {id:f} of SIM_FRANCHISES){const team=officeTeam(S,f),d=openDesk(S,team);for(const r of team.rows){const a=actionsOf(d,r).find(x=>x.k==='tag');if(a)assert.notEqual(stageOf(a),'ask',r.name);if(seven.some(x=>id(x)===r.id)){n++;assert.ok(a,r.name);assert.equal(canTag(r),true);assert.equal(tagConfirmed(r),true);assert.equal(r.tag.price,price[r.id],r.name);}}}assert.equal(n,7);});
 assert.deepEqual({...TAG_HOLDS},{});
 const label=onPage(()=>drawn(ActionTag('tag','ask')));assert.ok(label.all(n=>/at-ask/.test(n.className??n.attrs?.class??'')).length,'its own outline');assert.doesNotMatch(label.textContent,/✓|Tagged|eligible/i);
});
