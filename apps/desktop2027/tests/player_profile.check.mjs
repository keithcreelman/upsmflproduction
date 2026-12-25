// The shared player index, search, presets, sorting and profile wording. Sample rows only; no page is drawn and nothing is read from the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {playerIndex,searchPlayers,matchesPlayer,contractText,acquisition,release,moveText,NFL_BYES,playerName} from '../src/data/player_index.js';
import {inPreset,sortPlayers} from '../src/components/player/browse.js';
import {injuryLine,coverageLine,openPlayerProfile} from '../src/components/player/profile.js';
import {openSiteSearch} from '../src/components/player/search.js';
import {nflTeam} from '../src/format/index.js';

const none=()=>Array(14).fill(null),weeks=set=>{const w=none();for(const [k,v] of Object.entries(set))w[k-1]=v;return w;};
const full=v=>{const w=Array(14).fill(v);w[10]=null;return w;}; // no score in Week 11, the ATL bye
function fixture(){
 const roster=(playerId,name,position,nflTeam,franchiseId,rosterStatus='ROSTER')=>({playerId,name,position,nflTeam,franchiseId,rosterStatus});
 const score=(playerId,w)=>({playerId,weeks:w});
 const contract=(playerId,franchiseId,contractStatus,schedule)=>({playerId,franchiseId,rosterStatus:'ROSTER',currentSalary:schedule[0],remainingYears:schedule.filter(v=>v!==null).length,term:2,contractStatus,tcv:0,aavSegments:[],recordedGuarantee:null,guaranteeAmbiguous:false,explicitSchedule:true,salarySchedule:schedule,endSeason:2025+schedule.filter(v=>v!==null).length});
 const move=(at,kind,franchiseId,added,removed=[],rest={})=>({at,kind,franchiseId,partnerId:null,added,removed,amount:null,byCommissioner:false,...rest});
 return {season:2026,throughWeek:14,snapshotDate:'2026-12-20',
  rosters:{rows:[roster('10','Álvaro O’Sample Jr.','RB','ATL','0001'),roster('11','Second Sample','RB','GBP','0002'),roster('12','Tied Sample','RB','DAL','0002'),roster('13','Taxi Sample','S','KCC','0001','TAXI_SQUAD'),roster('14','Odd Position','XX','NEP','0003')]},
  playerScores:{throughWeek:14,rows:[score('10',full(10)),score('11',weeks({1:30,2:0,14:-1.5})),score('12',weeks({1:30,2:0,14:-1.5})),score('13',none()),score('14',weeks({3:4}))],
   lineups:[{week:1,franchiseId:'0003',points:1,players:[{playerId:'20',points:7.1,status:'starter'},{playerId:'11',points:30,status:'starter'}]},{week:2,franchiseId:'0003',points:1,players:[{playerId:'20',points:7.2,status:'nonstarter'}]}]},
  market:{rows:[{playerId:'20',name:'Sample Free Agent',position:'CB',locked:true},{playerId:'21',name:null,position:null,locked:false}]},
  contracts:{rows:[contract('10','0001','Vet-Ext2-BL',[14000,56000,null]),contract('11','0002','Tag',[9000,null,null])]},
  injuries:{rows:[{playerId:'10',status:'Questionable',detail:'Knee',expectedReturn:null}]},
  transactions:{players:[{playerId:'21',name:'Named By The Log',position:'TE'}],rows:[move(500,'ir','0001',['p10']),move(400,'trade','0002',['p11'],['p10'],{partnerId:'0001'}),move(300,'freeAgent','0003',[],['p20']),move(200,'blindBid','0003',['p20'],[],{amount:3000})]}};
}
const index=playerIndex(fixture()),get=id=>index.byId.get(id);

test('one record a player: missing stays missing, a scored zero counts, and free-agent weeks come from the lineups',()=>{
 assert.equal(get('13').points,null);assert.equal(get('13').ppg,null);assert.equal(get('13').games,0);assert.equal(get('13').gaps,null);
 assert.deepEqual([get('11').games,get('11').points,get('11').ppg],[3,28.5,9.5]);
 assert.deepEqual([get('20').games,get('20').points,get('20').franchiseId,get('20').team],[2,14.3,null,null]);
 assert.deepEqual(get('20').lineups.slice(0,3),[{franchiseId:'0003',started:true},{franchiseId:'0003',started:false},null]);
 assert.equal(get('21').name,'Named By The Log');assert.equal(get('21').pos,'TE');
 assert.equal(get('14').pos,null);assert.equal(get('14').rawPos,'XX');assert.equal(get('14').pointsRank,null,'an unknown position is never ranked');
 assert.equal(playerName({name:null,id:'9'}),'MFL player 9');
 assert.equal(playerIndex(null),null);
 const s=fixture();assert.equal(playerIndex(s),playerIndex(s),'built once');
});
test('ranks are competition ranks by position, PPG rank needs half the weeks, and byes are told apart from gaps',()=>{
 assert.deepEqual([get('10').pointsRank,get('11').pointsRank,get('12').pointsRank],[{rank:1,of:3},{rank:2,of:3},{rank:2,of:3}]);
 assert.equal(index.ppgMinimum,7);assert.deepEqual(get('10').ppgRank,{rank:1,of:1});assert.equal(get('11').ppgRank,null);
 assert.deepEqual(get('10').finishes[10],{week:11,points:null,place:null,of:null,bye:true});assert.equal(get('10').gaps,0);
 assert.deepEqual([get('11').finishes[0].place,get('12').finishes[0].place,get('10').finishes[0].place],[1,1,3]);
 assert.equal(get('11').gaps,10,'three scores and one bye leave ten weeks without a UPS score');
 assert.deepEqual([get('11').lastFour,get('11').lastFourGames,get('11').recentGames],[9.5,3,1]);
});
test('NFL byes match the saved public list',()=>{
 const saved=JSON.parse(readFileSync(new URL('../../../tests/fixtures/nfl_bye_weeks_2026.json',import.meta.url))).nflByeWeeks.team;
 assert.equal(saved.length,32);
 assert.deepEqual({...NFL_BYES[2026]},Object.fromEntries(saved.map(t=>[nflTeam(t.id),Number(t.bye_week)])));
});
test('contracts and moves read in plain words, never codes',()=>{
 assert.equal(contractText(get('10').contract),'2 yrs · Extension · back-loaded');assert.equal(contractText(get('11').contract),'Final year · Tag');assert.equal(contractText(null),null);
 const got=acquisition(get('10'));assert.deepEqual([got.kind,got.at],['trade',400],'an injured-reserve move is not how he arrived');
 assert.equal(acquisition(get('12')),null);assert.equal(release(get('20')).franchiseId,'0003');assert.equal(release(get('10')),null);
 assert.deepEqual(get('20').moves.map(moveText),['Dropped','Won on a blind bid']);assert.equal(moveText(get('10').moves[0]),'Moved to injured reserve');
});
test('search ignores accents and punctuation, finds teams, and puts the best name first',()=>{
 const ids=q=>searchPlayers(index,q).players.map(p=>p.id);
 assert.deepEqual(ids('alvaro osample'),['10']);assert.deepEqual(ids('O’Sample'),['10']);assert.deepEqual(ids('atl'),['10']);
 assert.equal(searchPlayers(index,'s').total,0,'one letter is not a search');assert.deepEqual(searchPlayers(null,'sample'),{players:[],total:0});
 assert.equal(ids('sample')[0],'20','a name starting with the word leads');assert.equal(searchPlayers(index,'sample',2).players.length,2);assert.equal(searchPlayers(index,'sample',2).total,4);
 assert.ok(matchesPlayer(get('10'),''));assert.ok(!matchesPlayer(get('10'),'nobody'));
});
test('presets and sorting: unknown values last in both directions',()=>{
 const keep=(preset,rest)=>index.players.filter(p=>inPreset(p,preset,{franchiseId:'0001',season:2026,...rest})).map(p=>p.id);
 // The approved Free agents list also needs an NFL team: MFL's player list holds hundreds of retired and unsigned players. Neither of these has one.
 assert.deepEqual(keep('free'),[]);assert.deepEqual(index.players.filter(p=>!p.franchiseId).map(p=>p.id),['20','21']);assert.ok(inPreset({...get('20'),team:'SEA'},'free',{franchiseId:'0001',season:2026}));assert.deepEqual(keep('mine'),['10','13']);assert.deepEqual(keep('expiring'),['11']);assert.deepEqual(keep('injured'),['10']);
 assert.deepEqual(keep('recent'),['10']);assert.deepEqual(keep('watch',{watched:new Set(['21'])}),['21']);assert.equal(keep('all').length,7);
 const by=(key,dir)=>sortPlayers(index.players,{key,dir}).map(p=>p.id);
 assert.deepEqual(by('points','desc').slice(0,3),['10','11','12']);assert.deepEqual(by('points','desc').slice(-2),by('points','asc').slice(-2));
 assert.deepEqual(by('salary','asc').slice(0,2),['11','10']);
});
test('profile wording: not listed is never healthy, free agents are not covered, and gaps are explained',()=>{
 assert.equal(injuryLine(get('10'),'2026-12-20'),'Questionable · Knee · MFL injury list, Dec 20, 2026');
 assert.equal(injuryLine(get('11'),'2026-12-20'),'Not on MFL’s injury list, Dec 20, 2026');assert.match(injuryLine(get('20'),'2026-12-20'),/UPS rosters only/);
 assert.equal(coverageLine(get('10'),14),null);assert.match(coverageLine(get('11'),14),/^In Weeks 1–14, 10 weeks have no UPS score/);assert.match(coverageLine(get('13'),14),/^No UPS scores/);
});
test('the shared entry points: nothing opens without league data or for an unknown player',()=>{
 assert.equal(openPlayerProfile('10',null,{snapshot:null}),null);assert.equal(openPlayerProfile('no-such',null,{snapshot:fixture()}),null);assert.equal(typeof openSiteSearch,'function');
});
test('profile actions are Front Office’s own, open ones only, with the length spelled out',async()=>{
 const {ownActions}=await import('../src/components/player/profile.js'),{starts}=await import('../src/components/front_office/actions_tab.js'),{officeTeam}=await import('../src/data/cap_team.js');
 const s=fixture(),row=officeTeam(s,'0001').rows.find(r=>r.id==='10'),open=row.actions.filter(a=>a.state==='now'),mine=ownActions(s,'0001','10');
 assert.ok(mine.some(x=>x.label==='Cut'&&x.id==='roster_move'&&x.args.move==='drop'));
 assert.deepEqual(mine.map(x=>[x.id,x.args]),open.flatMap(a=>starts(row,a,2026)).map(x=>[x.id,x.args]));assert.ok(mine.every(x=>!/^\d/.test(x.label)));
 assert.deepEqual(ownActions(s,'0001','11'),[],'another team’s player has none');assert.deepEqual(ownActions({...s,contracts:undefined},'0001','10'),[]);
});
