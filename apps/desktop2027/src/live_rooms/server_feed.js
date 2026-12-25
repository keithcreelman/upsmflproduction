// One event as the room server gives it: the shared board, what the server tells the signed-in owner about their own team, and what happened to each request.
// Plain code: no page, and no network of its own. `server.ask` is given from outside (connection.js). What it holds to:
//   the board is the same for everyone, and asks the server only whether anything is newer
//   what is private belongs to the person signed in: it is shown only on the page of the team the server says that is, and dropped at a sign-out
//   a request is sent once. After no answer the page asks what became of it, under the same number, and never sends it again
//   an amount stays in this page's memory until its answer is final. It is never kept in the browser
//   nothing here decides that somebody was won, or that a request was made. The server says so, from MFL's list
import {WORDS,DONE} from './requests.js';
import {onWhose} from '../core/whose.js';
const MINUTE=60000;
/**
 * How long to wait before asking again: the only place that decides it. The server's own time comes first when an answer carries one. Otherwise once a minute in
 * the day and every five minutes before 8 AM Eastern, as MFL's list is read then (the server's times); every 30 seconds in the last five minutes of somebody's
 * time, every 15 in a draft, and a few quick ones right after a press. Twenty-four pages open all day stay under 50,000 questions (live_rooms_server.check.mjs).
 */
export const READS=Object.freeze({usual:MINUTE,near:MINUTE/2,nearBy:5*MINUTE,draft:MINUTE/4,night:5*MINUTE,pressed:2000,lost:MINUTE/4,least:2000,most:10*MINUTE});
export function waitFor({id,now,readAgainAt=null,pressed=false,lost=0,endsAt=null}){
 if(pressed)return READS.pressed;if(lost)return lost<5?READS.lost:READS.usual;
 if(Number.isFinite(readAgainAt))return Math.min(READS.most,Math.max(READS.least,readAgainAt-now));
 if(Number(etHour.format(now))<8)return READS.night;
 return id==='draft'?READS.draft:endsAt!==null&&endsAt-now<READS.nearBy?READS.near:READS.usual;
}
const etHour=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',hour:'2-digit'});
/** Something of this team's is on MFL and the server can't say it was this request. It is told as that, and is never "Confirmed". The one place for the server's code. */
export const NOT_MATCHED=Object.freeze(['team_bid_on_mfl']);
const ON_MFL={bid:'A bid by your team is on MFL',nominate:'A nomination by your team is on MFL',pick:'A pick for your team is on MFL'};
/** With no trace of a request on the server this long after it was pressed, it isn't on its way any more. */
export const GONE_AFTER=MINUTE;
const said=(a,status)=>a&&a.status===status&&a.body&&typeof a.body==='object'&&a.body.ok===true?a.body:null;
/** A refusal in the server's own words. Anything else that isn't an answer (a page from something in between, say) is no answer at all. */
const refusal=a=>a&&a.body&&typeof a.body==='object'&&a.body.ok===false&&a.body.status==='refused'&&typeof a.body.message==='string'?a.body:null;

/** keepIn(team) → {get, set}: where that team's own browser keeps the numbers of requests it hasn't heard the end of. */
export function createFeed({server,id,keepIn=null,real=()=>Date.now(),hidden=()=>false}){
 const pace=server.pace??1,watchers=new Set(),sent=new Map(),news=[];
 let board=null,version=null,asOf=null,heardAt=null,readAt=null,behind=false,lostAt=null,note=null,own=null,ownWhy=null,ownAsked=0,looking=null,timer=null,soon=0,person=0,again=null,failed=0;
 const now=()=>asOf===null?real():asOf+(real()-heardAt)*pace;
 const tell=()=>{for(const fn of [...watchers])if(fn()===false)watchers.delete(fn);if(!watchers.size)stop();};
 /** One question with a time limit. Past it the question itself is stopped, so it can't arrive later. */
 const ask=(method,path,body,ms=20000)=>{const stopIt=new AbortController();let limit;return Promise.race([Promise.resolve().then(()=>server.ask(method,path,body,stopIt.signal)),new Promise((_,late)=>{limit=setTimeout(()=>{stopIt.abort();late(Error('no answer'));},ms);})]).finally(()=>clearTimeout(limit));};

 // ---------- the shared board ----------
 function look(){
  if(looking)return looking;dueAt=Infinity;
  return looking=(async()=>{
   let a=null;try{a=await ask('GET',id+'/board'+(version===null?'':'?since='+version));}catch{a=null;}
   const b=said(a,200),no=refusal(a);let moved=false;again=b?.readAgainAt??null;
   if(b&&Number.isFinite(b.asOf)&&['ok','no_change','no_board'].includes(b.status)){
    asOf=b.asOf;heardAt=real();readAt=b.mflReadAt??null;behind=b.behind===true;lostAt=null;if(b.status!=='no_board')failed=0;note=b.status==='no_board'?b.message:null;
    if(b.status==='ok'){moved=b.version!==version;version=b.version;board=b.board;}
   }else if(no&&!board)note=no.message;
   else if(lostAt===null)lostAt=asOf===null?real():asOf;   // the last moment this page heard from the server
   if(lostAt!==null||board===null)failed++;   // with nothing to show yet, ask again soon, at night too
   if(b?.mine){ownAsked++;await takeOwn({status:200,body:b.mine});}   // one answer can carry the board and the owner's own view
   else if(lostAt===null&&(moved||own===null&&ownWhy===null||waiting().length))await readOwn();
   tell();
  })().finally(()=>{looking=null;plan();});
 }
 /** When the next open player's time runs out, from the records alone. */
 function firstEnds(){const clock=id==='era'?36:24,since=new Map();for(const r of board.records)if(r[1]==='W')since.delete(r[3]);else{const p=since.get(r[3]);if(!p||p.team!==r[2])since.set(r[3],{team:r[2],at:r[0]*1000});}
  const all=[...since.values()].map(p=>p.at+clock*60*MINUTE).filter(t=>t+10*MINUTE>now());return all.length?Math.min(...all):null;}
 // One timer. Every second it redraws the clock and, when the wait is over, asks. A page nobody is looking at does neither.
 let dueAt=0;
 const plan=()=>{dueAt=real()+waitFor({id,now:now(),readAgainAt:again,pressed:soon>0,lost:failed,endsAt:board?.records?firstEnds():null})/pace;if(soon>0)soon--;};
 function start(){if(timer!==null)return;timer=setInterval(()=>{if(hidden())return;if(real()>=dueAt)look();tell();},Math.min(1000,1000/Math.min(pace,4)));if(hidden())dueAt=0;else look();}
 function stop(){clearInterval(timer);timer=null;}
 /** Something was just sent: the shared copy can be a few seconds behind, so ask a few times quickly. */
 const nudge=()=>{soon=3;plan();};

 // ---------- the signed-in owner ----------
 async function readOwn(){
  const mine=++ownAsked,who=person;let a=null;try{a=await ask('GET',id+'/mine');}catch{a=null;}
  if(mine===ownAsked&&who===person)await takeOwn(a);   // otherwise a newer answer is on its way, or this was for somebody who has left
 }
 async function takeOwn(a){
  const b=said(a,200),no=refusal(a);
  if(b&&typeof b.team==='string'){if(own&&own.team!==b.team)sent.clear();own=ownOnly(b);ownWhy=null;await followUp();}
  else if(no&&(a.status===401||a.status===403)){own=null;ownWhy=no.message;sent.clear();}
  else if(own)own={...own,maximumsRead:false,maximums:null};   // it couldn't be read: what was read before isn't what is true now
  tell();
 }
 const drop=()=>{person++;own=null;ownWhy=null;ownAsked=0;sent.clear();news.length=0;};
 onWhose(()=>{drop();if(watchers.size)readOwn();tell();});
 const mine=team=>own?.team===team?own:null;
 /** The commissioner bids too. Whatever the server tells the commissioner about other teams' requests is dropped here, before any screen can have it. */
 function ownOnly({commissioner:_,waiting,...mineOnly}){return {...mineOnly,waiting:(waiting??[]).filter(x=>x.team===mineOnly.team)};}

 // ---------- requests ----------
 const view=r=>Object.freeze({id:r.id,kind:r.kind,team:r.team,target:r.target,step:r.step,word:NOT_MATCHED.includes(r.code)?ON_MFL[r.kind]:WORDS[r.step]??'Not confirmed',notMatched:NOT_MATCHED.includes(r.code),why:r.why??null,code:r.code??null,status:r.status??null,at:r.at,done:DONE.includes(r.step),stuck:false,fromServer:true,
  byCommissioner:r.byCommissioner===true,needsAmount:r.code==='raise_unclear'&&!Number.isInteger(r.amount)});
 const fromServer=x=>({id:x.id,kind:x.kind,team:x.team,target:x.target,step:x.step,why:x.why,code:x.code,at:x.madeAt,byCommissioner:x.byCommissioner});
 const open=r=>!DONE.includes(r.step);
 /** Everything of this team's that isn't settled: what this page sent, and what the server says is open, from any device. */
 function waiting(){const all=new Map((own?.waiting??[]).filter(x=>!x.done).map(x=>[x.id,fromServer(x)]));for(const r of sent.values())if(open(r))all.set(r.id,{...all.get(r.id),...r});else all.delete(r.id);return [...all.values()];}
 /** Which requests this browser made and hasn't heard the end of. No amounts. Kept so a page that was closed can say what became of them. */
 const keep=team=>keepIn&&team?keepIn(team):null;
 function remember(r,on){const kept=keep(r.team);if(!kept)return;const list=kept.get().filter(x=>x.id!==r.id);if(on)list.push({id:r.id,kind:r.kind,target:r.target,at:r.at});kept.set(list.slice(-20));}
 const SENDING='It’s still going through.',NO_TRACE='MFL hasn’t confirmed this. Check before you try again.',ON_ITS_WAY='The server hasn’t heard of it yet. It may still be on its way, so check again in a minute.',NEVER='It never reached the server. Nothing was changed.';
 /** What the server said about one request, put into this page's copy. */
 function take(r,x,{most=null,least=null}={}){
  const settled=DONE.includes(x.step);Object.assign(r,{step:settled?x.step:'not_confirmed',why:x.step==='checking'||x.step==='sending'?SENDING:x.why,code:x.code,most,least});
  if(settled){r.amount=undefined;remember(r,false);}return r;
 }
 /** Asks what became of a request. Never sends it. */
 async function receipt(r,{check=false}={}){
  let a=null;try{a=await ask(check?'POST':'GET','requests/'+r.id+(check?'/check':''),check?(Number.isInteger(r.amount)?{amount:r.amount}:{}):undefined,60000);}catch{a=null;}
  const b=said(a,200);if(b?.request?.id===r.id)return take(r,b.request);
  const no=refusal(a);
  if(no?.reason==='no_request'){if(!r.going&&now()-(r.over??r.at)>=GONE_AFTER)return take(r,{step:'not_made',why:NEVER,code:'never_arrived'});Object.assign(r,{step:'not_confirmed',why:ON_ITS_WAY});return r;}
  return Object.assign(r,{step:'not_confirmed',why:no?.message??NO_TRACE});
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
  const r={id:number,kind,team,target,amount:request.amount,at:now(),step:'sending',why:SENDING,going:true};sent.set(number,r);remember(r,true);tell();
  r.answer=(async()=>{
   let a=null;try{a=await ask('POST',id+'/requests',{id:number,kind,team,player:kind==='pick'?request.player:target,...(kind==='pick'?{pick:target}:{amount:request.amount})},server.sendMs??75000);}catch{a=null;}
   r.going=false;r.over=now();const b=said(a,200),refused=refusal(a);
   if(b?.request?.id===number)take(r,b.request,b);
   else if(refused)take(r,{step:'refused',why:refused.message,code:refused.reason});   // refused before it was saved
   else await receipt(r);   // no answer, or one that isn't the server's: ask, never send again
   nudge();await look();await readOwn();
   if(r.step==='confirmed'&&!NOT_MATCHED.includes(r.code))r.status=kind==='pick'?'Selected':standingNow(team,target);
   const out={...view(r),most:r.most??null,least:r.least??null};tell();return out;
  })();
  return r.answer;
 }
 /** Leading or outbid, from the owner's own MFL page, which can be ahead of the shared copy. null when neither can be told. */
 function standingNow(team,player){const o=mine(team);if(!o?.maximumsRead)return null;if(player in o.maximums)return 'Leading';const last=board?.records?.filter(r=>r[3]===player).at(-1);return last?.[1]==='W'?null:'Outbid';}
 const desk={submit,
  async recheck(number,amount=null){
   const r=sent.get(number)??waiting().find(x=>x.id===number);if(!r)return null;if(!open(r))return view(r);
   sent.set(number,r);if(Number.isInteger(amount))r.amount=amount;
   await receipt(r,{check:true});nudge();await look();await readOwn();const at=news.findIndex(x=>x.id===number);if(at>=0)news.splice(at,1);tell();return view(r);
  },
  waiting:team=>mine(team)?waiting().map(view):[],
  holds:team=>mine(team)?waiting().filter(r=>r.kind!=='pick').map(r=>({id:r.id,kind:r.kind,playerId:r.target,amount:r.amount,at:r.at})):[],
  moneyKnown:team=>!mine(team)||!waiting().some(r=>r.kind==='bid'||r.kind==='nominate')};
 return {id,desk,clock:{get at(){return now();},playing:false,ended:false},look,readOwn,start,stop,
  get board(){return board;},get version(){return version;},get lostAt(){return lostAt;},get readAt(){return readAt;},get behind(){return behind;},get note(){return note;},get why(){return ownWhy;},
  get watched(){return watchers.size>0;},own:mine,signedInAs:()=>own?.team??null,
  /** What ended since the last time this was asked: a request settled while the page was closed, or by another device's check. */
  news(){return news.splice(0);},
  watch(fn){watchers.add(fn);start();return ()=>{watchers.delete(fn);if(!watchers.size)stop();};}};
}
