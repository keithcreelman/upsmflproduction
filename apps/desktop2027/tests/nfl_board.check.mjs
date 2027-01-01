// The NFL's games, from real saved answers (one finished week, one that hasn't started) and made-up changes to them for what a live game does. Headlines are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boardFrom,boxFrom,newsFrom,gameOfTeam,gameStands,clockWords,ballTag,clockFor} from '../src/data/nfl_board.js';
import {oldGame} from '../src/data/nfl_board.js';
import {PLAYER_NEWS_ON} from '../src/data/news_switch.js';
const real=JSON.parse(readFileSync(new URL('./fixtures/nfl_answers.json',import.meta.url),'utf8')),T=Date.parse('2026-12-27T19:00:00Z');
const done=boardFrom(real.board,{season:2026,week:15}),next=boardFrom(real.nextBoard,{season:2026,week:16});
/** A made-up live game out of a real one that hasn't started. */
const live=(over={},sides=[{},{}],at=T)=>{const b=structuredClone(real.nextBoard),g=b.games[0];b.fetched_at=new Date(at).toISOString();Object.assign(g,{state:'in',completed:false,period:3,clock:'5:32',detail:'5:32 - 3rd Quarter',...over});g.teams=g.teams.map((t,i)=>({...t,score:7,...sides[i]}));return boardFrom(b,{season:2026,week:16});};
test('a finished week: sixteen games, scores, records, and a tie in overtime',()=>{
 assert.equal(done.games.length,16);const g=gameOfTeam(done,'PIT');assert.deepEqual([g.away.code,g.away.score,g.home.code,g.home.score],['BAL',13,'PIT',13]);assert.deepEqual(gameStands(g),{state:'final',words:'Final, overtime'});
 const sf=gameOfTeam(done,'SF');assert.deepEqual([sf.away.score,sf.home.score,sf.away.record,sf.home.record,gameStands(sf).words],[31,21,'13-1','2-12','Final']);
});
test('a week that hasn’t started: no score is not 0–0',()=>{
 for(const g of next.games.filter(g=>g.state==='pre')){assert.deepEqual([g.away.score,g.home.score],[null,null]);assert.equal(gameStands(g).state,'before');assert.ok(g.kickoff>Date.parse('2026-12-01'));}
});
test('the quarter and clock in words; 0:00 is never called final',()=>{
 const say=over=>gameStands(live(over).games[0]);
 assert.deepEqual(say({}),{state:'on',words:'Q3 5:32'});assert.equal(say({period:2,clock:'0:00',detail:'Halftime'}).words,'Halftime');assert.equal(say({period:1,clock:'0:00',detail:'End of 1st Quarter'}).words,'End of Q1');
 assert.deepEqual(say({period:4,clock:'0:00',detail:'End of 4th Quarter'}),{state:'on',words:'End of Q4'},'it may go to overtime');assert.equal(say({period:5,clock:'7:12',detail:'7:12 - OT'}).words,'OT 7:12');assert.equal(say({period:0,clock:null}).words,'Started');
 assert.deepEqual(gameStands(live({state:'post',completed:false,detail:'Postponed'}).games[0]),{state:'odd',words:'Postponed'});assert.equal(clockWords(gameOfTeam(done,'SF')),null);
});
test('who has the ball: fresh, in progress and one team only; a defender is the other way around',()=>{
 const own=live({},[{possession:true},{}]),[a,b]=[own.games[0].away.code,own.games[0].home.code],tag=(board,team,pos,now=T+5000)=>ballTag(board,{team,pos},now);
 assert.deepEqual([tag(own,a,'WR'),tag(own,a,'LB'),tag(own,b,'WR'),tag(own,b,'LB'),tag(own,b,'CB')],['has ball',null,null,'defending','defending']);
 assert.equal(tag(own,a,'WR',T+90000),'has ball');assert.equal(tag(own,a,'WR',T+90001),null,'over 90 seconds old');
 for(const other of [live(),live({},[{possession:true},{possession:true}]),live({state:'post',completed:true},[{possession:true},{}]),live({state:'pre'},[{possession:true},{}])])assert.equal(tag(other,a,'WR'),null);
 const noTime=structuredClone(real.nextBoard);noTime.fetched_at=null;Object.assign(noTime.games[0],{state:'in'});noTime.games[0].teams[0].possession=true;assert.equal(tag(boardFrom(noTime,{season:2026,week:16}),a,'WR'),null,'an answer that doesn’t say when it was read');
 assert.equal(tag(own,'ZZZ','WR'),null);
 assert.equal(clockFor(own,a,T+1000),'Q3 5:32');assert.equal(clockFor(own,a,T+181000),null,'an old clock is not shown');assert.equal(clockFor(done,'SF',T+1e9),'Final','a finished game stays finished');
});
test('a wrong week, season or empty answer is refused, never drawn as a week without games',()=>{
 for(const bad of [{ok:false},{season:2025},{week:14},{games:[]},{games:null}])assert.equal(boardFrom({...real.board,...bad},{season:2026,week:15}),null);assert.equal(boardFrom(null,{season:2026,week:15}),null);
});
test('a box score: both teams, only the columns shown here, players by MFL id, a missing number stays missing',()=>{
 const id=String(real.game.event),box=boxFrom(real.game,{season:2026,event:id});assert.deepEqual(box.teams.map(t=>[t.code,t.home,t.score]),[['BAL',false,13],['PIT',true,13]]);
 const g=(t,k)=>box.teams[t].groups.find(x=>x.key===k),row=(t,k,name)=>g(t,k).rows.find(r=>r.name===name);
 assert.deepEqual(g(0,'passing').heads,['Comp/Att','Yards','TD','Int','Sacks']);assert.deepEqual(row(0,'passing','Jacoby Brissett'),{id:'12616',name:'Jacoby Brissett',stats:['23/37','181','0','1','3-18']});
 assert.deepEqual(row(0,'defensive','Marlon Humphrey').stats,['9','5','0','0','1','0']);assert.deepEqual(row(1,'punting','Cameron Johnston').stats,['8','46.8','3','57']);assert.equal(g(0,'interceptions'),undefined,'nobody intercepted a pass, so there is no empty table');
 const cut=structuredClone(real.game);cut.teams[0].groups.find(x=>x.group==='passing').rows[0].stats[1]='';assert.equal(boxFrom(cut,{season:2026,event:id}).teams[0].groups[0].rows[0].stats[1],null);
 for(const bad of [{ok:false},{event:'1'},{season:'2025'},{teams:[]}])assert.equal(boxFrom({...real.game,...bad},{season:2026,event:id}),null);
});
test('news is off, and what it would keep is a headline, a time and espn.com’s own page',()=>{
 assert.equal(PLAYER_NEWS_ON,false,'turning it on is a ruling, not a code change');
 const item=(id,over={})=>({id,kind:'Story',headline:'Made-up headline '+id,published:'2026-12-2'+id+'T12:00:00Z',link:'https://www.espn.com/nfl/story/_/id/'+id,description:'Made-up story text',image:'https://a.espncdn.com/x.png',athletes:[{mfl:'100',name:'Made Up'}],teams:['SF'],...over});
 const n=newsFrom({ok:true,team:'SF',fetched_at:'2026-12-24T12:00:00Z',items:[item(1),item(3),item(2,{link:'https://example.com/a'}),item(4,{published:null}),item(5,{headline:''}),item(3)]},'SF');
 assert.deepEqual(n.items.map(i=>i.id),['3','1'],'newest first; no page, time or headline, no item');assert.doesNotMatch(JSON.stringify(n),/story text|espncdn/);assert.deepEqual(n.items[0].players,['100']);
 assert.equal(newsFrom({ok:true,team:'LAC',items:[]},'SF'),null);assert.deepEqual(newsFrom({ok:true,team:'SF',items:[]},'SF').items,[]);
});

test('a game shown from an old read is marked with its time; a finished one, or one still to come, isn’t',()=>{
 const now=Date.parse('2026-12-27T19:00:00Z'),board=age=>({readAt:age===null?null:now-age*60000}),on={state:'in',completed:false,kickoff:now-3600000},done={state:'post',completed:true,kickoff:now-9e6},next={state:'pre',completed:false,kickoff:now+3600000},begun={...next,kickoff:now-60000};
 assert.deepEqual([oldGame(board(1),on,now),oldGame(board(10),on,now),oldGame(board(null),on,now),oldGame(board(10),done,now),oldGame(board(10),next,now),oldGame(board(10),begun,now)],[false,true,true,false,false,true]);
});
