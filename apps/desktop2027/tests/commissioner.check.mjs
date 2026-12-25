// The commissioner's workspace without a browser: who is let in, what the pages count, what is read from the league server's answers, and the request list.
// Every answer below is made up in the shape the server's own code sends. The first tests are the ones that matter most: anything short of the league's own
// clear yes, for this very sign-in, is no.
import test, {afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {APP,srcFiles,read as readFile} from './lib/files.mjs';
import {readPinnedProjection} from '../scripts/lib/hosted_snapshot.mjs';
import {onPage,read,drawn} from './lib/planner_page.mjs';
import {createStore} from '../src/core/store.js';
import {setWhose,keepApart} from '../src/core/whose.js';
import {createCommissioner,saysCommissioner,COMMISSIONER_TEAM} from '../src/live/commissioner.js';
import {isCommissioner,useCommissioner,windowFor,forgetWith,onCommissioner} from '../src/components/commissioner/access.js';
import {ANSWERS,useAnswers,answer,askAll} from '../src/components/commissioner/answers.js';
import {createLog} from '../src/components/commissioner/request_log.js';
import {REQUEST_TYPES} from '../src/components/commissioner/request_types.js';
import {allChecks,attention,countIn,notSeen,commissionerMoves,postedCharges,teamChecks,contractFindings,SECTIONS} from '../src/components/commissioner/model.js';
import {TOOLS,STANDS} from '../src/components/commissioner/tools.js';
import {SAVED_DATES,leagueDates} from '../src/data/league_dates_2027.js';
import {draftAfter,whyNotEnter,shuffled,auctionWatch} from '../src/components/commissioner/seasonal.js';
import {replayNominationDays} from '../src/live_rooms/nomination_days.js';
import {GroupCards,dayRuling,verifiedLine} from '../src/components/commissioner/nominations.js';
import {readRooms} from '../scripts/lib/live_rooms_snapshot.mjs';
import {names} from '../src/live_rooms/replay.js';
import {itemsNow,CommissionerPage} from '../src/components/commissioner/workspace.js';
import {readDraft} from '../src/live_rooms/draft_engine.js';
import {readVotes,whyNotVote} from '../src/data/rule_votes.js';
import {VoteLists,Votes} from '../src/components/rules/votes.js';
import {alertChoices,forServer,fromServer} from '../src/data/alert_choices.js';
import {boardPost,ownerEmail} from '../src/data/mfl_messages.js';
import {addToQueue,loadQueue} from '../src/feedback/report.js';
import {store} from '../src/core/store.js';
const S=readPinnedProjection(APP),YES={status:200,body:{ok:true,configured:true,franchise_id:'0008',franchise_name:'x',is_commish:true}},IN={signedIn:true,fid:'0008',state:'signed_in'},OUT={signedIn:false,fid:'',state:'signed_out'};
afterEach(()=>{useCommissioner(null);useAnswers(null);setWhose(null);keepApart(false);});
/** A session a test can sign in and out, and the league's answer to it. */
function world(answerTo=()=>YES){
 const listeners=new Set(),W={now:OUT,asked:0,storage:null};
 W.session={current:()=>W.now,subscribe:fn=>listeners.add(fn),check(){}};
 W.go=async next=>{W.now=next;listeners.forEach(fn=>fn(next));await W.rest();};W.rest=async()=>{for(let i=0;i<5;i++)await new Promise(r=>setImmediate(r));};
 W.c=createCommissioner({session:W.session,ask:async()=>{W.asked++;return answerTo(W);},listen:(name,fn)=>{if(name==='storage')W.storage=fn;}});return W;
}

test('only a clear yes from the league, for the commissioner’s own team, is a yes',()=>{
 assert.equal(COMMISSIONER_TEAM,'0008');assert.equal(saysCommissioner(YES,'0008'),true);
 const b=YES.body,no=[null,undefined,{},{status:200},{status:200,body:null},{status:200,body:'true'},{...YES,status:201},{...YES,status:401},{...YES,status:500},...[{is_commish:'true'},{is_commish:1},{is_commish:undefined},{is_commish:false},{configured:false},{configured:'true'},{configured:undefined},{franchise_id:'0002'},{franchise_id:8},{franchise_id:'8'},{franchise_id:undefined}].map(x=>({status:200,body:{...b,...x}}))];
 for(const r of no)assert.equal(saysCommissioner(r,'0008'),false,JSON.stringify(r));
 // another team is no even when the league's answer says yes for it
 for(const team of ['0002','','8',undefined])assert.equal(saysCommissioner({status:200,body:{...b,franchise_id:team}},team),false,String(team));
});
test('it is asked about the sign-in only, never for another team, and every way out closes it',async()=>{
 const W=world();useCommissioner(W.c);assert.equal(isCommissioner(),false);
 await W.go({signedIn:true,fid:'0002',state:'signed_in'});assert.equal(W.asked,0,'another team is never asked about');assert.equal(isCommissioner(),false);
 await W.go(IN);assert.equal(isCommissioner(),true);
 await W.go({signedIn:false,fid:'',state:'checking'});assert.equal(isCommissioner(),false,'not while the sign-in is being checked');
 await W.go(IN);assert.equal(isCommissioner(),true);await W.go(OUT);assert.equal(isCommissioner(),false);
 await W.go(IN);W.now={signedIn:true,fid:'0002',state:'signed_in'};assert.equal(isCommissioner(),false,'the session is looked at each time, not remembered');
});
test('a sign-out or a change in another tab closes it at once',async()=>{
 const W=world();useCommissioner(W.c);for(const e of [{key:'x-other'},{key:null},{key:(await import('../src/live/phone.js')).SIGN_IN_KEY}]){await W.go(IN);assert.equal(isCommissioner(),true);W.storage(e);assert.equal(isCommissioner(),e.key==='x-other',String(e.key));}
});
test('an answer that comes after a sign-out, or no answer at all, is no',async()=>{
 let done;const W=world(()=>new Promise(r=>{done=r;}));useCommissioner(W.c);
 await W.go(IN);await W.go(OUT);done(YES);await W.rest();assert.equal(isCommissioner(),false);
 await W.go(IN);const first=done;await W.go({signedIn:true,fid:'0002',state:'signed_in'});first(YES);await W.rest();assert.equal(isCommissioner(),false);
 const X=world(()=>{throw Error('down');});useCommissioner(X.c);await X.go(IN);assert.equal(isCommissioner(),false);
 useCommissioner({proven:()=>{throw Error('x');},subscribe(){}});assert.equal(isCommissioner(),false);useCommissioner({proven:()=>'yes',subscribe(){}});assert.equal(isCommissioner(),false,'only true is true');
});
test('losing it closes every window and forgets everything read or written behind the gate, before anyone is told',async()=>{
 const W=world(),log=[];let kept='private';forgetWith(()=>{kept='';log.push('forgot');});useCommissioner(W.c);const layer={isConnected:true},open=()=>({layer,setBusy(){},close:why=>{layer.isConnected=false;log.push('closed '+why);}});
 assert.equal(windowFor(open),null,'nothing opens for anyone else');await W.go(IN);const off=onCommissioner(on=>log.push('told '+on+kept));windowFor(open);log.length=0;await W.go(OUT);off();
 assert.deepEqual(log,['closed signed_out','forgot','told false']);
});
test('a page, a count or an answer behind the gate is nothing without it',async()=>{
 let asked=0;useAnswers(async()=>{asked++;return {status:200,body:{ok:true,checked:1,missing:[{key:'A',category:'b'}]}};});
 assert.equal(await askAll(),false);assert.equal(asked,0);assert.equal(answer('settings').state,'not_connected');assert.deepEqual(itemsNow(),[]);assert.equal(CommissionerPage(),null);
 const W=world();useCommissioner(W.c);await W.go(IN);assert.equal(answer('settings').state,'loading');assert.equal(await askAll(),true);assert.equal(answer('settings').data.missing[0].key,'A');
 assert.equal(answer('charges').state,'failed','an answer in another shape is a failure, not an empty list');
 await W.go(OUT);assert.equal(answer('settings').data,null);await W.go(IN);assert.equal(answer('settings').state,'loading','a new sign-in starts with nothing');
 let done;useAnswers(()=>new Promise(r=>{done=r;}));const late=askAll();await W.go(OUT);done({status:200,body:{ok:true,checked:1,missing:[]}});await new Promise(r=>setImmediate(r));void late;await W.go(IN);assert.equal(answer('settings').data,null,'an answer that came late is thrown away');
});
test('the commissioner’s code never reads what an owner keeps privately, and never talks to the network or the browser’s storage',()=>{
 const files=srcFiles('.js').map(String).filter(f=>/components\/commissioner\//.test(f));assert.ok(files.length>=9);
 for(const f of files){const code=readFile(f).replace(/^\s*(?:\/\/|\*|\/\*).*$/gm,'');
  assert.doesNotMatch(code,/core\/store|core\/whose|data\/plans|planBook|draft_board|boardBook|privatePlan|privateQueue|watchlist\(|kit\/saved|data\/account|saved_items|localStorage|sessionStorage|indexedDB/,f);
  assert.doesNotMatch(code,/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|discord\.com|webhook/i,f);assert.doesNotMatch(code,/from '[^']*(?:live\/phone|live\/connect|live\/actions)/,f);}
});

test('contract moves and held requests: only what a page draws is taken, and a list that couldn’t be read isn’t empty',()=>{
 const row={table:'ups_ext',id:4,kind:'extension',player_id:'100',player_name:'Sample One',franchise_id:'3',source:'owner',submitted_at_utc:'2026-10-01T12:00:00Z',prior:{salary:5000,contract_year:1,contract_status:'Vet-FAA',contract_info:''},new:{salary:5000,contract_year:2,contract_status:'Vet-Ext1',contract_info:''},revertable:true,voided_at_utc:null,secret:'no'};
 const b={ok:true,submissions:[row],held_requests:[{kind:'tag',player_id:'5',player_name:'Sample Two',franchise_id:'0004',received_at_utc:'2026-12-01T00:00:00Z'}],commish_entries:[{player_name:'S',franchise_id:'0001',waived:[{rule:'Loaded limit'}],reason:'r',recorded_at_utc:null}]},r=ANSWERS.submissions.read(b);
 assert.equal(r.whole,true);assert.equal(r.data.moves[0].team,'0003');assert.equal(r.data.held.length,1);assert.deepEqual(r.data.entries[0].passed,['Loaded limit']);assert.ok(!JSON.stringify(r).includes('secret'));
 const part=ANSWERS.submissions.read({...b,held_requests:[],held_requests_error:'timeout'});assert.equal(part.whole,false);assert.equal(part.data.held,null);
});
test('charges: a list with a missing part says so; owner questions, Discord names and open counts are never taken',()=>{
 const c={kind_label:'Cut',charge_id:'a',franchise_id:'0002',label:'Sample',season:'2027',amount:3000,amount_now:null,state:'outcome_unknown',sent_at:null},r=ANSWERS.charges.read({ok:false,items:[c],errors:['x'],lists_unread:[]});assert.equal(r.whole,false);assert.equal(r.data[0].word,'Not confirmed');
 assert.equal(ANSWERS.charges.read({ok:true,items:[{...c,state:'a new word'}],errors:[],lists_unread:[]}).data[0].word,'Not confirmed','an unknown state is never read as settled');
 const v=ANSWERS.votes.read({ok:true,proposals:[{proposal_id:1,title:'T',tldr:'s',voting_deadline_utc:'2027-01-01T00:00:00Z',final_outcome:null,yes:3,no:2,abstain:0,qa_log:'private words',thread_url:'https://discord.com/x',test_only:0},{proposal_id:2,title:'Test',test_only:1}]});
 assert.equal(v.data.length,1);assert.equal(v.data[0].counts,null);assert.doesNotMatch(JSON.stringify(v),/private words|discord|"yes"/);
 const h=ANSWERS.health.read({ok:true,heartbeats:{cron_cf:{last_ts:1,age_sec:5,status:'ok'}},flags:[{key:'A',label:'Known',value:false,unknown:false},{key:'B',label:'Not available',value:true,unknown:true}],errors:[]});assert.deepEqual(h.data.flags.map(f=>f.on),[false,null],'a switch that couldn’t be read isn’t on or off');
});

test('team checks agree with a plain count of the real rosters, and nothing is made up when a part is missing',()=>{
 for(const t of allChecks(S)){const mine=S.rosters.rows.filter(r=>r.franchiseId===t.franchiseId),n=s=>mine.filter(r=>r.rosterStatus===s).length,of=id=>t.checks.find(c=>c.id===id);
  assert.deepEqual([of('active').shown,of('ir').shown,of('taxi').shown],[n('ROSTER'),n('INJURED_RESERVE'),n('TAXI_SQUAD')].map(String),t.franchiseId);
  assert.equal(of('active').state,n('ROSTER')>30||n('ROSTER')<27?'over':'ok');assert.equal(of('taxi').state,n('TAXI_SQUAD')>10?'over':'ok');}
 const mine=S.rosters.rows.filter(r=>r.franchiseId==='0008'&&r.rosterStatus==='ROSTER')[0],big={...S,rosters:{...S.rosters,rows:[...S.rosters.rows,...Array.from({length:4},(_,i)=>({...mine,playerId:'99990'+i}))]}};
 assert.equal(contractFindings(big).missing.length,4,'a player with no contract is found');
 const gone=teamChecks({...S,rosters:{...S.rosters,rows:[]}},'0008');assert.ok(gone.checks.every(c=>c.state!=='over'));assert.equal(gone.checks.find(c=>c.id==='active').state,'unknown');
});
test('what needs the commissioner: each problem once, in one section; ordinary moves, open votes and things not read don’t count',()=>{
 assert.deepEqual(attention({snapshot:S,dates:leagueDates(SAVED_DATES,S.calendar.rows,2027)}),[],'nothing is wrong in the saved league data');
 const ready=data=>({state:'ready',whole:true,data}),charge={key:'c1',team:'0002',label:'Sample',kind:'Cut',word:'Not confirmed',amount:3000},now=Date.parse('2027-02-01T00:00:00Z');
 const answers={now,submissions:ready({moves:[{key:'m'}],held:[{playerId:'5',name:'Sample',team:'0004'}],entries:[]}),charges:ready([charge,charge]),lineups:ready([{key:'a',team:'0001',week:3,excused:false,ruled:''},{key:'b',team:'0001',week:4,excused:true,ruled:''}]),votes:ready([{key:1,title:'Over',open:true,closes:now-1},{key:2,title:'Still open',open:true,closes:now+1}]),health:{state:'failed',data:null,whole:false}};
 const items=attention({snapshot:S,answers});assert.deepEqual(items.map(i=>i.id),['contract:5','charge:c1','lineup:a','vote:1']);assert.equal(countIn(items,'Transactions and repairs'),2);assert.equal(countIn(items,'Overview'),0);
 assert.deepEqual(notSeen(answers).map(x=>x.name),['health']);assert.equal(notSeen({charges:{state:'ready',whole:false,data:[]}})[0].part,true);
 for(const t of TOOLS){assert.ok(SECTIONS.includes(t.section));assert.ok(STANDS[t.state]);}
});
test('charges on MFL: a team whose entries don’t add up is said to be so, not shown as having none',()=>{
 assert.equal(postedCharges({...S,adjustments:undefined}),null);const rows=postedCharges({adjustments:{teams:[{franchiseId:'0001',total:3000,items:[{amount:3000}]}]}});assert.equal(rows.length,12);assert.equal(rows[0].items.length,1);assert.deepEqual(rows[1],{franchiseId:'0002',total:null,items:null});
 const moves=commissionerMoves(S),plain=S.transactions.rows.filter(r=>r.kind==='commissioner'||r.byCommissioner).length;assert.equal(moves.length,plain);assert.ok(moves.every((m,i)=>!i||moves[i-1].at>=m.at));
});
test('2027 dates: the league’s own answer first, the site’s day when the league has none, a difference said, nothing guessed',()=>{
 const rows=leagueDates(SAVED_DATES,S.calendar.rows,2027),by=Object.fromEntries(rows.map(r=>[r.id,r]));
 assert.deepEqual(['ups_tag_deadline','ups_rookie_draft','ups_expired_rookie_auction_start','ups_last_day_for_cuts','ups_fa_auction_start','ups_contract_deadline'].map(k=>by[k].day),['2027-05-27','2027-05-30','2027-05-31','2027-07-29','2027-07-31','2027-09-05']);
 assert.equal(by.ups_expired_rookie_auction_start.time,'6:00 AM ET');assert.equal(by.ups_last_day_for_cuts.time,'12:00 PM ET');assert.equal(by.ups_contract_deadline.time,null);assert.equal(by.preseason_mymdeadline.day,null);
 const moved=leagueDates(SAVED_DATES,[{season:2027,key:'tagDeadline',basis:'set',start:'2027-05-20'}],2027)[0];assert.equal(moved.site,'differs');assert.equal(moved.day,'2027-05-27');
 assert.equal(leagueDates({...SAVED_DATES,season:'2026'},[],2027)[0].day,null,'another season’s answer isn’t used');assert.equal(leagueDates(null,[],2027)[0].from,null);
});
test('every kind of request is off, and one that arrives is received, then accepted, then entered, then checked: no step is skipped or erased',()=>{
 assert.equal(REQUEST_TYPES.length,6);assert.ok(REQUEST_TYPES.every(t=>t.on===false));
 let t=1000;const log=createLog({now:()=>t}),ask={team:'0002',player:'Sample One',type:'Franchise tag',terms:'One year',how:'Email',receivedAt:900};
 for(const [k,v] of [['team',''],['player',' '],['type',''],['terms',''],['how','A dream'],['receivedAt',2000],['receivedAt',NaN]])assert.equal(log.receive({...ask,[k]:v}).ok,false,k);
 const a=log.receive(ask).number;t=1100;const b=log.receive({...ask,team:'0003',receivedAt:800}).number;assert.deepEqual(log.open().map(r=>r.number),[b,a],'the one that arrived first, not the one written down first');assert.deepEqual(log.earlier(a).map(r=>r.number),[b]);
 assert.equal(log.move(a,'entered').ok,false,'received isn’t accepted');assert.equal(log.move(a,'accepted').ok,true);assert.equal(log.move(a,'checked').ok,false,'accepted isn’t entered');assert.equal(log.move(a,'entered').ok,true);assert.equal(log.move(a,'not_confirmed').ok,true);assert.equal(log.move(a,'entered').ok,false,'something not confirmed is never entered again before it is checked');
 assert.equal(log.move(a,'checked').ok,true);assert.equal(log.move(a,'withdrawn',{reason:'x'}).ok,false);assert.equal(log.move(b,'declined').ok,false,'a no needs a reason');assert.equal(log.move(b,'declined',{reason:'Too late'}).ok,true);
 assert.deepEqual(log.lines(a).map(l=>l.step),['received','accepted','entered','not_confirmed','checked']);assert.throws(()=>{log.lines(a)[0].step='declined';});
 const c=log.receive(ask).number,d=log.receive({...ask,terms:'Other',replaces:c});assert.equal(d.ok,true);assert.equal(log.lines(c).at(-1).step,'withdrawn');assert.equal(log.receive({...ask,team:'0005',replaces:d.number}).ok,false);
});
test('entering a pick: only the pick on the clock, only a player who can be taken, Round 6 by its own rule',()=>{
 const d={order:[[1,1,'0001'],[1,2,'0002'],[6,1,'0003']],picks:[[1,1,'0001','10',100,false],[1,2,'0004','11',200,false]],trades:[[150,'0002','0004',['d2026-1-02'],['p9']]],prospects:['10','11','12','13'],onRosters:['14']},pos=id=>({10:'QB',11:'WR',12:'WR',13:'LB'})[id]??null;
 const start=draftAfter(d,1);assert.equal(start.picks.length,1);assert.equal(start.moved.get('1.02'),'0004','a trade made before the pick counts');
 const now=readDraft({order:d.order.map(([r,n,f])=>[r,n,start.moved.get(r+'.0'+n)??f]),picks:start.picks});assert.equal(now.current.holder,'0004');
 assert.match(whyNotEnter(now,'1.01','12',d,pos),/already been made/);assert.match(whyNotEnter(now,'1.02','10',d,pos),/Taken at 1\.01/);assert.match(whyNotEnter(now,'1.02','14',d,pos),/already on a UPS roster/);assert.equal(whyNotEnter(now,'1.02','11',d,pos),null);assert.match(whyNotEnter(now,'1.02','',d,pos),/Choose/);
 const six=readDraft({order:d.order,picks:d.picks.map(p=>[p[0],p[1],p[1]===2?'0002':p[2],p[3],p[4],false])});assert.match(whyNotEnter(six,'6.01','12',d,pos),/Round 6/);assert.equal(whyNotEnter(six,'6.01','13',d,pos),null);
});
test('the Round 6 drawing gives every order the same chance',()=>{
 const seen=new Map();for(const a of [0,1,2])for(const b of [0,1]){const q=[a,b],k=shuffled(['x','y','z'],()=>q.shift()).join('');seen.set(k,(seen.get(k)??0)+1);}
 assert.equal(seen.size,6);assert.ok([...seen.values()].every(n=>n===1));
});
test('the auction list never holds who pushed a price, a bidder’s name or a maximum',()=>{
 const T=Date.parse('2026-07-26T14:00:00Z')/1000,replay={events:{faa:{opensAt:T-7200,lastNominationDay:'2026-08-03',rows:[[T,'N','0001','10',1000,null],[T+60,'B','0001','10',5000,'0007'],[T+120,'N','0002','11',1000,null]]}}};
 const w=auctionWatch(replay,'faa',(T+3600)*1000);assert.deepEqual(w.open.map(p=>[p.playerId,p.price,p.leader]),[['10',5000,'0001'],['11',1000,'0002']]);
 const deep=v=>v instanceof Map?[...v].map(([k,x])=>[k,deep(x)]):v instanceof Set?[...v]:Array.isArray(v)?v.map(deep):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,deep(x)])):v;
 assert.doesNotMatch(JSON.stringify([deep(w.board),w.open,w.late]),/0007/,'the losing bidder is in none of it');
 assert.deepEqual(w.teams.filter(t=>t.made).map(t=>[t.team,t.made]),[['0001',1],['0002',1]]);assert.equal(auctionWatch(replay,'faa',(T+86400*3)*1000).late.length,2,'a result MFL never recorded is said to be missing');
});

const vote=(o={})=>({id:'p1',type:'vote',status:'open',title:'Sample change',tldr:'short',body_md:'long',deadline_utc:'2027-02-01T00:00:00Z',created_by:'an owner',discord_announce_channel_id:'123',tally:{vote:{yes:4,no:2,abstain:1}},final_tally_json:null,...o});
test('rule votes: while one is open no count, name or Discord number is read; a finished one has its count or says it has none',()=>{
 const list=readVotes({ok:true,proposals:[vote({id:'done',status:'passed',closed_at_utc:'2026-05-08T00:00:00Z',final_tally_json:'{"vote":{"yes":7,"no":0,"abstain":5}}'}),vote(),vote({id:'later',deadline_utc:null}),vote({id:'fyi',type:'fyi'}),vote({id:'draft',status:'draft'})]});
 assert.deepEqual(list.map(v=>v.id),['p1','later','done']);assert.equal(list[0].counts,null);assert.deepEqual(list[2].counts,{yes:7,no:0,abstain:5});assert.doesNotMatch(JSON.stringify(list.slice(0,2)),/an owner|123|"yes"/);
 assert.equal(readVotes({ok:true,proposals:[vote({status:'rejected',tally:{vote:{yes:'7',no:0,abstain:0}}})]})[0].counts,null);assert.throws(()=>readVotes({ok:false}));assert.throws(()=>readVotes({ok:true,proposals:[vote({title:''})]}));
 onPage(()=>{const words=read(VoteLists(list));assert.match(words,/Counts stay hidden until a vote closes/);assert.match(words,/7 yes, 0 no, 5 abstained/);assert.doesNotMatch(words,/4 yes/);assert.match(read(VoteLists([])),/No vote is open/);assert.match(read(Votes()),/Try the vote screen/);});
});
test('a vote can be cast only by a signed-in owner, for their own team, while it is open',()=>{
 const v=readVotes({ok:true,proposals:[vote()]})[0],before=v.closes-1,o={now:before,team:'0002',viewing:'0002'};assert.equal(whyNotVote(v,'yes',o),null);assert.match(whyNotVote(v,null,o),/Choose/);assert.match(whyNotVote(v,'maybe',o),/Choose/);
 assert.match(whyNotVote(v,'yes',{...o,team:''}),/Sign in/);assert.match(whyNotVote(v,'yes',{...o,viewing:'0003'}),/another team/);assert.match(whyNotVote(v,'yes',{...o,now:v.closes}),/closed/);assert.match(whyNotVote({...v,closes:null},'yes',o),/closing time/);assert.match(whyNotVote({...v,open:false},'yes',o),/over/);
});
test('posts and emails hold exactly the fields MFL lists, or there is none',()=>{
 assert.deepEqual(boardPost({subject:' A ',body:'B'}),{TYPE:'messageBoard',SUBJECT:'A',BODY:'B'});assert.deepEqual(boardPost({body:'B',thread:9}),{TYPE:'messageBoard',THREAD:'9',BODY:'B'});assert.equal(boardPost({subject:'A',body:' '}),null);
 assert.deepEqual(ownerEmail({to:'0003',subject:'A',body:'B'}),{TYPE:'emailMessage',SEND_TO:'0003',SUBJECT:'A',BODY:'B'});for(const to of ['','3','0013',undefined])assert.equal(ownerEmail({to,subject:'A',body:'B'}),null);
});
test('alert choices and reports belong to the owner who made them; the server gets its two and nothing else',()=>{
 let person='';const disk=new Map(),s=createStore({getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,String(v)),removeItem:k=>disk.delete(k)});setWhose(()=>person);
 person='0002';alertChoices(s).set('news',false);alertChoices(s).set('editorial',false);assert.deepEqual(forServer(alertChoices(s).get()),{injury:false});assert.equal(forServer({editorial:true}),null);
 person='';assert.deepEqual(alertChoices(s).get(),{});person='0003';assert.deepEqual(alertChoices(s).get(),{});person='0002';assert.deepEqual(alertChoices(s).get(),{news:false,editorial:false});
 assert.deepEqual(fromServer({editorial:false,news:false},{outbid:true,wild:true}),{editorial:false,auction:true},'the account’s two replace this browser’s two; the other four stay');
 person='0002';addToQueue({note:'mine'});person='';assert.ok(!loadQueue().some(r=>r.note==='mine'));person='0008';assert.ok(!loadQueue().some(r=>r.note==='mine'),'not the commissioner either');person='0002';assert.ok(loadQueue().some(r=>r.note==='mine'));
 for(const k of store.keys())if(k.startsWith('reports'))store.remove(k);
});
test('nomination days: the approved three groups, on Wednesday, July 29, 2026 at 8 PM. No verdict, no amount, and a day that isn’t over is never called short',()=>onPage(()=>{
 const replay=readRooms(APP),who=names(replay),TEAMS=Array.from({length:12},(_,i)=>String(i+1).padStart(4,'0')),draw=(t,more)=>drawn(GroupCards(replayNominationDays(replay,{who,teams:TEAMS,now:Date.parse(t),...more}))),group=(n,k)=>n.all(p=>/\bis-/.test(p.className??p.attrs.class??'')&&(p.className??p.attrs.class).endsWith('is-'+k))[0].textContent;
 const x=draw('2026-07-30T00:00:00Z');assert.match(group(x,'potential'),/^Potential: needs your decision 1 team dayHawks, Tue(sday)?,? Jul(y)? 28/);assert.doesNotMatch(group(x,'potential'),/Looks|Gride/);
 assert.match(group(x,'unresolved'),/L\.A\. Looks/);assert.match(group(x,'unresolved'),/Gride/);assert.match(group(x,'unresolved'),/not yet made\. The deadline is midnight ET/);assert.doesNotMatch(group(x,'unresolved'),/Hawks/);assert.match(group(x,'verified'),/All 12 made 2 of 2\./);
 for(const t of ['2026-07-30T00:00:00Z','2026-08-04T12:00:00Z'])assert.doesNotMatch(draw(t).textContent,/miss|fine|violation|owe|\$/i,t);
 assert.match(group(draw('2026-07-29T03:59:00Z'),'potential'),/None\. No closed day needs a decision/,'a minute before midnight');assert.match(group(draw('2026-07-30T00:00:00Z',{excused:new Map([['0012:2026-07-28','told us ahead']])}),'potential'),/None/);
 assert.equal(verifiedLine([{code:'made',needed:2},{code:'optional',needed:2},{code:'excused',needed:2}]),'1 made 2 of 2, 1 not required, the lineup could be filled, 1 excused.');
}));
test('a day on the league server: not over yet, then the commissioner’s to decide, and counted only once a fine was recorded',()=>{
 const day={day:'2027-07-31',excused:false,reason:'',fines:[]},before=Date.parse('2027-08-01T03:59:00Z'),after=Date.parse('2027-08-01T04:00:00Z');
 assert.equal(dayRuling(day,before),'Not over yet');assert.equal(dayRuling(day,after),'Needs your decision');assert.equal(dayRuling({...day,fines:[{amount:1}]},after),'Counted');assert.equal(dayRuling({...day,excused:true,reason:'asked first'},after),'Excused: asked first');assert.match(dayRuling({...day,day:null},after),/Unresolved/);
});
