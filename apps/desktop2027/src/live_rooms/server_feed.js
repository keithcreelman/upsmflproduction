// One event as the room server gives it: the shared board, what the server tells the signed-in owner about their own team, and what happened to each request.
// Plain code: no page, and no network of its own. `server.ask` is given from outside (connection.js). What it holds to:
//   the board is the same for everyone, and asks the server only whether anything is newer
//   what is private belongs to the person signed in: it is shown only on the page of the team the server says that is, and dropped at a sign-out
//   a request is sent once. After no answer the page asks what became of it, under the same number, and never sends it again
//   an amount stays in this page's memory until its answer is final. It is never kept in the browser
//   nothing here decides that somebody was won, or that a request was made. The server says so, from MFL's list
import {WORDS,DONE as PRACTICE_DONE} from './requests.js';
import {OWN_CUT} from './rules.js';
import {onWhose} from '../core/whose.js';
const MINUTE=60000;
/**
 * When to ask again is the server's to say: every answer carries it, counted from when the answer arrived and used as it is, because the server already spreads the
 * pages out. This is the only place that reads it. With no time in the answer, or no answer: 40 seconds, then 80, then 160, up to 5 minutes.
 * readAgain on a board: {in, sooner, soonerFor: {teams, players}}. sooner is for a page with something close. On a request: {in, id, check}, or null when none is open.
 */
export const LOST=Object.freeze({first:40000,most:5*MINUTE});
export function waitFor({readAgain=null,failed=0,close=()=>false}){
 const t=readAgain;if(!t||!Number.isFinite(t.in))return Math.min(LOST.most,LOST.first*2**Math.max(0,failed-1));
 return Number.isFinite(t.sooner)&&close(t.soonerFor??{})?t.sooner:t.in;
}
/** The server has one last step practice doesn't: something of this team's is on MFL, and nobody can say whether it was this request. It is never "Confirmed". */
const DONE=Object.freeze([...PRACTICE_DONE,'on_mfl']);
const ON_MFL={bid:'A bid by your team is on MFL',nominate:'A bid by your team is on MFL',pick:'A pick for your team is on MFL'};
/** An end that "Not changed" would tell wrongly: something did change at that pick, or a raise went out and nobody can say whether MFL took it. */
const ENDED=Object.freeze({other_pick:'Another selection recorded',raise_moot:'That raise no longer matters'});
const NOT_THIS='We can’t tell whether it’s this one. The maximum on your MFL auction page is the one that counts.';
/** Plainer words, or words that say what to do next, for some of the server's reasons. Any other reason is shown as the server wrote it. */
const PICK_AGAIN=' Nothing was sent. Look at the board, then open the pick again.';
const IN_WORDS=Object.freeze({
 team_missing:'The request didn’t say whose pick it was.'+PICK_AGAIN,not_your_pick:'That pick isn’t yours any more. It may have been traded.'+PICK_AGAIN,pick_moved:'That team doesn’t have this pick any more.'+PICK_AGAIN,
 not_this_pick:'That isn’t the pick on the clock any more.'+PICK_AGAIN,own_cut:OWN_CUT.replace('bid on him','nominate him or bid on him'),
 raise_moot:'You don’t lead him now, or his auction has ended. We can’t tell whether MFL took it first.',
 unclear:'MFL hasn’t confirmed this yet.',stopped_before:'This stopped before it was sent. Nothing was changed.'});
/** With no trace of a request on the server this long after it was pressed, it isn't on its way any more. Until then it is looked for this often. */
export const GONE_AFTER=MINUTE,LOOK_FOR=10000;
const said=(a,status)=>a&&a.status===status&&a.body&&typeof a.body==='object'&&a.body.ok===true?a.body:null;
/** A refusal in the server's own words. Anything else that isn't an answer (a page from something in between, say) is no answer at all. */
const refusal=a=>a&&a.body&&typeof a.body==='object'&&a.body.ok===false&&a.body.status==='refused'&&typeof a.body.message==='string'?a.body:null;

/** keepIn(team) → {get, set}: where that team's own browser keeps the numbers of requests it hasn't heard the end of. */
export function createFeed({server,id,keepIn=null,real=()=>Date.now(),hidden=()=>false}){
 const pace=server.pace??1,watchers=new Set(),sent=new Map(),news=[];
 let reading=null,board=null,version=null,asOf=null,heardAt=null,readAt=null,behind=false,lostAt=null,note=null,own=null,ownWhy=null,ownAt=null,ownAsked=0,looking=null,wantOwn=false,timer=null,person=0,failed=0,eyes=null;
 // One timer watches these two moments: the next look at the board, and the next look at a request that isn't settled {at, id, check}.
 let dueAt=0,next=null,checking=false,quiet=0;
 const now=()=>asOf===null?real():asOf+(real()-heardAt)*pace;
 const tell=()=>{for(const fn of [...watchers])if(fn()===false)watchers.delete(fn);if(!watchers.size)stop();};
 /** One question with a time limit. Past it the question itself is stopped, so it can't arrive later. */
 const ask=(method,path,body,ms=20000)=>{const stopIt=new AbortController();let limit;return Promise.race([Promise.resolve().then(()=>server.ask(method,path,body,stopIt.signal)),new Promise((_,late)=>{limit=setTimeout(()=>{stopIt.abort();late(Error('no answer'));},ms);})]).finally(()=>clearTimeout(limit));};

 // ---------- the shared board ----------
 /** own: read the owner's own view too, whether or not the board changed. */
 function look({own:mineToo=false}={}){
  wantOwn||=mineToo;if(looking)return looking;dueAt=Infinity;
  return looking=(async()=>{
   let a=null;try{a=await ask('GET',id+'/board'+(version===null?'':'?since='+version));}catch{a=null;}
   const b=said(a,200),no=refusal(a),heard=real();let moved=false,time=null;
   if(b&&Number.isFinite(b.asOf)&&['ok','no_change','no_board'].includes(b.status)){
    asOf=b.asOf;heardAt=real();readAt=b.mflReadAt??null;behind=b.behind===true;lostAt=null;time=b.readAgain??null;note=b.status==='no_board'?b.message:null;
    if(b.status==='ok'){moved=b.version!==version;version=b.version;board=b.board;}
   }else if(no&&!board)note=no.reason==='not_found'?'This room isn’t open.':no.message;
   else if(lostAt===null)lostAt=asOf===null?real():asOf;   // the last moment this page heard from the server
   failed=time?0:failed+1;const due=()=>{dueAt=heard+waitFor({readAgain:time,failed,close})/pace;};due();
   // the own view: on opening, when shown again, after acting, and when the board changed. Never on a timer
   if(lostAt===null&&(wantOwn||moved||own===null&&ownWhy===null)){wantOwn=false;await readOwn();due();}
   tell();
  })().finally(()=>{looking=null;if(wantOwn&&lostAt===null)return look();});   // asked for while this look was already past it
 }
 /** Something close, for this page: the server says which teams and players, and it is this owner's team, or a player they have open or just pushed. An open request isn't:
  *  a board asked for out of step would show everyone that somebody had just pressed. */
 function close({teams=[],players=[]}){
  if(own&&teams.includes(own.team))return true;
  const pushed=(own?.yourPushes??[]).map(x=>String(x).split('|')[3]);return players.some(p=>p===eyes||pushed.includes(p));
 }
 function start(){if(timer!==null)return;timer=setInterval(()=>{if(hidden())return;if(real()>=dueAt)look();if(next&&real()>=next.at)lookAtRequest();tell();},Math.min(1000,1000/Math.min(pace,4)));if(hidden())dueAt=0;else look();}
 function stop(){clearInterval(timer);timer=null;}

 // ---------- the signed-in owner ----------
 /** Ends only when the newest question about the own view has its answer: one that was overtaken has nothing to say, and whoever waits for it would judge by the old view. */
 function readOwn(){const p=askOwn(()=>reading!==p?reading:null);return reading=p;}
 async function askOwn(newer){
  const mine=++ownAsked,who=person;let a=null;try{a=await ask('GET',id+'/mine');}catch{a=null;}
  if(mine===ownAsked&&who===person)await takeOwn(a);else await newer();   // a newer answer is on its way, or this was for somebody who has left
 }
 async function takeOwn(a){
  const b=said(a,200),no=refusal(a);
  if(b&&typeof b.team==='string'){
   if(own&&own.team!==b.team){sent.clear();next=null;}own=ownOnly(b);ownWhy=null;ownAt=Number.isFinite(b.asOf)?b.asOf:null;
   for(const x of own.waiting){const r=sent.get(x.id);if(r&&open(r)&&!r.going&&!open(take(r,x)))news.push(view(r));}   // what the server says now, not what it said at the press
   await followUp();plan(b.readAgain??null,{sooner:true});
  }
  else if(no&&(a.status===401||a.status===403)){own=null;ownWhy=no.message;sent.clear();}
  else if(own)own={...own,maximumsRead:false,maximums:null};   // it couldn't be read: what was read before isn't what is true now
  tell();
 }
 const drop=()=>{person++;next=null;own=null;ownWhy=null;ownAt=null;ownAsked=0;sent.clear();news.length=0;};
 onWhose(()=>{drop();if(watchers.size)readOwn();tell();});
 const mine=team=>own?.team===team?own:null;
 /** The commissioner bids too. Of other teams' requests only how many need attention is kept. Anything else the server may say about them is dropped here, before any
  *  screen can have it: whose, on whom and what kind. */
 function ownOnly({commissioner,waiting,...mineOnly}){const n=commissioner?.notConfirmedCount;return {...mineOnly,othersUnsettled:Number.isInteger(n)?n:null,waiting:(waiting??[]).filter(x=>x.team===mineOnly.team)};}

 // ---------- requests ----------
 const view=r=>Object.freeze({id:r.id,kind:r.kind,team:r.team,target:r.target,step:r.step,word:r.step==='on_mfl'?ON_MFL[r.kind]:DONE.includes(r.step)&&ENDED[r.code]||(WORDS[r.step]??'Not confirmed'),notMatched:r.step==='on_mfl',named:DONE.includes(r.step)&&r.code in ENDED,why:r.step==='on_mfl'?NOT_THIS:r.why??null,code:r.code??null,status:r.status??null,at:r.at,done:DONE.includes(r.step),stuck:false,fromServer:true,byCommissioner:r.byCommissioner===true});
 const fromServer=x=>({id:x.id,kind:x.kind,team:x.team,target:x.target,step:x.step,why:IN_WORDS[x.code]??x.why,code:x.code,at:x.madeAt,byCommissioner:x.byCommissioner});
 const open=r=>!DONE.includes(r.step);
 /** Everything of this team's that isn't settled: what this page sent, and what the server says is open, from any device. */
 function waiting(){const all=new Map((own?.waiting??[]).filter(x=>!x.done).map(x=>[x.id,fromServer(x)]));for(const r of sent.values())if(open(r))all.set(r.id,{...all.get(r.id),...r});else all.delete(r.id);return [...all.values()];}
 /** Which requests this browser made and hasn't heard the end of. No amounts. Kept so a page that was closed can say what became of them. */
 const keep=team=>keepIn&&team?keepIn(team):null;
 function remember(r,on){const kept=keep(r.team);if(!kept)return;const list=kept.get().filter(x=>x.id!==r.id);if(on)list.push({id:r.id,kind:r.kind,target:r.target,at:r.at});kept.set(list.slice(-20));}
 const SENDING='It’s still going through.',NO_TRACE=IN_WORDS.unclear,ON_ITS_WAY='The server hasn’t heard of it yet. It may still be on its way.',NEVER='It never reached the server. Nothing was changed.';
 /** What the server said about one request, put into this page's copy. */
 function take(r,x,{most=null,least=null}={}){
  const settled=DONE.includes(x.step);Object.assign(r,{step:settled?x.step:'not_confirmed',why:x.step==='checking'||x.step==='sending'?SENDING:IN_WORDS[x.code]??x.why,code:x.code,most,least});
  if(settled){r.amount=undefined;r.endedAt=now();if(r.kind==='pick')r.player??=x.player;remember(r,false);}return r;
 }
 /** Asks what became of a request. Never sends it, and says nothing about it: the server takes nothing an owner says as proof. */
 async function receipt(r,{check=false}={}){
  let a=null;try{a=await ask(check?'POST':'GET','requests/'+r.id+(check?'/check':''),undefined,60000);}catch{a=null;}
  if(!open(r))return r;   // another answer settled it first
  const b=said(a,200);if(b?.request?.id===r.id){take(r,b.request);if(open(r))plan(b.readAgain??null);return r;}
  const no=refusal(a);
  if(no?.reason==='no_request'){if(!r.going&&now()-(r.over??r.at)>=GONE_AFTER)return take(r,{step:'not_made',why:NEVER,code:'never_arrived'});Object.assign(r,{step:'not_confirmed',why:ON_ITS_WAY,code:'no_trace'});return r;}
  return Object.assign(r,{step:'not_confirmed',why:no?.message??NO_TRACE});
 }
 /** sooner: from the own view, which is read whenever the board changes. It can bring the next look forward and never puts it off, or in a busy room it would never come.
  *  The next look at whatever isn't settled, as the server says. One the server hasn't heard of has no time from it, so this page looks for that one itself. */
 function plan(time,{sooner=false}={}){
  const w=waiting().filter(r=>!sent.get(r.id)?.going);if(!w.length){next=null;return;}
  if(time&&Number.isFinite(time.in)){quiet=0;const at=real()+time.in/pace,id=time.id??null;next={at:sooner&&next?.id===id?Math.min(next.at,at):at,id,check:time.check===true};return;}
  next={at:real()+Math.min(LOST.most,LOOK_FOR*2**quiet++)/pace,id:w[0].id,check:false};
 }
 /** The turn of a request that isn't settled: its receipt, or a check when the server says one can settle it. Neither ever sends. No number: it was made for this team by the commissioner. */
 async function lookAtRequest(){
  if(checking)return;checking=true;const {id:number,check}=next;next=null;
  try{
   const r=number===null?null:sent.get(number)??waiting().find(x=>x.id===number);
   if(!r||sent.get(number)?.going){await readOwn();return;}
   sent.set(r.id,r);await receipt(r,{check});
   if(!open(r)){news.push(view(r));await readOwn();}else if(!next)plan(null);
  }finally{checking=false;tell();}
 }
 /** Something this browser sent that the server no longer lists as open has an end. Say what it was, once. */
 async function followUp(){
  if(!own)return;const listed=new Set((own.waiting??[]).map(x=>x.id));
  for(const x of keep(own.team)?.get()??[])if(!sent.has(x.id))sent.set(x.id,{...x,team:own.team,step:'not_confirmed',why:NO_TRACE});
  for(const r of [...sent.values()].filter(r=>open(r)&&!r.going&&!listed.has(r.id))){await receipt(r);if(!open(r))news.push(view(r));}
 }
 async function submit(request){
  const {id:number,kind,team,target}=request,first=sent.get(number);if(first)return first.answer??view(first);
  const no=why=>view({id:number,kind,team,target,step:'refused',why,at:now()});
  if(!mine(team))return no(ownWhy??'Sign in as this team first. Nothing was sent.');
  const busy=waiting()[0];if(busy)return no('Your last one isn’t settled yet. Check it first. Nothing was sent.');
  const r={id:number,kind,team,target,player:request.player,amount:request.amount,at:now(),step:'sending',why:SENDING,going:true};sent.set(number,r);remember(r,true);tell();
  r.answer=(async()=>{
   let a=null;try{a=await ask('POST',id+'/requests',{id:number,kind,team,player:kind==='pick'?request.player:target,...(kind==='pick'?{pick:target}:{amount:request.amount})},server.sendMs??75000);}catch{a=null;}
   r.going=false;r.over=now();const b=said(a,200),refused=refusal(a);
   if(b?.request?.id===number)take(r,b.request,b);
   else if(refused)take(r,{step:'refused',why:refused.message,code:refused.reason});   // refused before it was saved
   else await receipt(r);   // no answer, or one that isn't the server's: ask, never send again
   await readOwn();if(open(r)&&!next)plan(b?.readAgain??null);   // the board keeps its own time (rule 4 of the server's section 5)
   if(r.step==='confirmed')r.status=kind==='pick'?'Selected':standingNow(team,target);
   const out={...view(r),most:r.most??null,least:r.least??null};tell();return out;
  })();
  return r.answer;
 }
 /** Leading or outbid, from the owner's own MFL page, which can be ahead of the shared copy. null when neither can be told. */
 function standingNow(team,player){const o=mine(team);if(!o?.maximumsRead)return null;if(player in o.maximums)return 'Leading';const last=board?.records?.filter(r=>r[3]===player).at(-1);return last?.[1]==='W'?null:'Outbid';}
 /** This owner's bids and picks that MFL has and the shared board hasn't read yet: {kind, target, player, at}. The board can be 45 seconds behind them. */
 const ahead=team=>!mine(team)?[]:[...sent.values()].filter(r=>r.step==='confirmed'&&(readAt===null||readAt<r.endedAt)).map(r=>({kind:r.kind,target:r.target,player:r.player??null,at:r.endedAt}));
 const desk={submit,ahead,
  async recheck(number){
   const r=sent.get(number)??waiting().find(x=>x.id===number);if(!r)return null;if(!open(r))return view(r);
   sent.set(number,r);await receipt(r,{check:true});await readOwn();const at=news.findIndex(x=>x.id===number);if(at>=0)news.splice(at,1);tell();return view(r);
  },
  waiting:team=>mine(team)?waiting().map(view):[],
  holds:team=>mine(team)?waiting().filter(r=>r.kind!=='pick').map(r=>({id:r.id,kind:r.kind,playerId:r.target,amount:r.amount,at:r.at})):[],
  moneyKnown:team=>!mine(team)||!waiting().some(r=>r.kind==='bid'||r.kind==='nominate')};
 /** The player this owner has open to bid on, or null: the board is looked at sooner while his time is close. */
 const watching=player=>{eyes=player;};
 return {id,desk,watching,clock:{get at(){return now();},playing:false,ended:false},look,readOwn,start,stop,
  get board(){return board;},get version(){return version;},get lostAt(){return lostAt;},get readAt(){return readAt;},get behind(){return behind;},get note(){return note;},get why(){return ownWhy;},
  /** Whether the owner's own view is newer than MFL's list on the board. */
  get ownNewer(){return own!==null&&ownAt!==null&&readAt!==null&&ownAt>readAt;},
  get watched(){return watchers.size>0;},own:mine,signedInAs:()=>own?.team??null,
  /** What ended since the last time this was asked: a request settled while the page was closed, or by another device's check. */
  news(){return news.splice(0);},
  watch(fn){watchers.add(fn);start();return ()=>{watchers.delete(fn);if(!watchers.size)stop();};}};
}
