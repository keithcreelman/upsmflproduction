// What both rooms share: the replay strip and its clock, times in words, and what an owner keeps privately in this browser.
import {h} from '../lib/dom.js';
import {store} from '../core/store.js';
import {placeFor,whose} from '../core/whose.js';
import {boardBook} from '../data/draft_board.js';
import {announce,releaseAnnouncement} from '../core/announcer.js';
import {etClock,etDay} from '../live/when.js';
import {weekdayDateLabel,plural} from '../format/index.js';
import {openAction,LiveNotice} from '../components/kit/kit.js';
import {openDialog} from '../components/dialog/dialog.js';
import {canSend} from '../components/kit/act.js';
import {replayClock,nextMoment} from './replay.js';
/**
 * A room that is drawn again while a button is held down takes that button away, and the press is lost. So while something is pressed nothing is drawn again; what changed
 * shows right after the press has done its work. Never for longer than PRESS: a finger left on the page doesn't stop the board.
 */
const PRESS=3000,waiting=new Set();let downAt=null,listening=false;
const pressing=()=>downAt!==null&&Date.now()-downAt<PRESS;
function notWhilePressed(){
 if(listening)return;listening=true;
 document.addEventListener('pointerdown',()=>{downAt=Date.now();},true);
 for(const end of ['pointerup','pointercancel'])document.addEventListener(end,()=>{const press=downAt;setTimeout(()=>{if(downAt!==press)return;downAt=null;for(const fn of [...waiting]){waiting.delete(fn);fn();}},60);},true);   // the click comes just after
}
const MIN=60000,HOUR=60*MIN;
/** "1 day 3 h", "3 h 12 min", "4 min", "less than a minute". */
export function spanText(ms){
 if(!Number.isFinite(ms))return 'Not available';
 if(ms<MIN)return 'less than a minute';
 const d=Math.floor(ms/(24*HOUR)),hr=Math.floor(ms%(24*HOUR)/HOUR),m=Math.floor(ms%HOUR/MIN);
 return d?d+(d===1?' day':' days')+(hr?' '+hr+' h':''):hr?hr+' h'+(m?' '+m+' min':''):m+' min';
}
/** "4:09", for the draft's time since the last pick. */
export const clockText=ms=>{const s=Math.max(0,Math.floor(ms/1000)),hr=Math.floor(s/3600),p=n=>String(n).padStart(2,'0');return (hr?hr+':'+p(Math.floor(s%3600/60)):Math.floor(s/60))+':'+p(s%60);};
export const when=ms=>etClock(ms,0);
/** A choice of a few, drawn as pressed buttons. Each keeps its own focus name, so a redraw doesn't lose the reader's place. */
export const choice=(label,name,options,value,change,{hide=false}={})=>h('div',{class:'research-presets',role:'group','aria-label':label},hide?null:h('span',{class:'research-filter-label'},label),
 options.map(([v,t])=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(v===value),'data-fk':name+':'+v,on:{click:()=>change(v)}},t)));
export const pick=(id,label,options,value,change)=>h('label',{class:'fo-field',for:id},label,h('select',{id,class:'field',on:{change:e=>change(e.target.value)}},options.map(([v,t])=>h('option',{value:v,selected:String(v)===String(value)},t))));

/** On every row, total and dialog that practice made or changed. Words, not a color, so it can't be taken for a 2026 result. */
export const practiceTag=(text='Practice')=>h('b',{class:'lr-tag'},text);
/**
 * The strip that says this is a replay, always in view of what it drives, with its clock.
 * times: every moment something happened (ms). days: the days to jump to. onMove() after the clock moved; onStop() once it stops.
 */
const LONGEST=1000;   // a hidden tab wakes up late; the replay goes on from where it was instead of jumping
export function createReplay({name,from,to,speeds,start,times,days,jump='Choose a day'}){
 const clock=replayClock({from,to,speed:speeds[start][2],at:from}),listeners=new Set();let last=0,timer=null,drawn=null,practicing=false,speed=speeds[start][0];
 const tell=()=>{for(const fn of [...listeners])if(fn()===false)listeners.delete(fn);if(!listeners.size)stop();paint();};
 const stop=()=>{clearInterval(timer);timer=null;clock.pause();};
 const run=()=>{const now=Date.now(),past=Math.min(LONGEST,now-last);last=now;if(document.hidden)return;clock.tick(past);tell();if(!clock.playing)stop();};
 const play=()=>{if(clock.play()){last=Date.now();timer??=setInterval(run,250);}paint();};
 const pause=()=>{stop();paint();};
 const go=ms=>{clock.go(ms);tell();};
 function paint(){
  if(!drawn)return;const {time,button,next,badge,node}=drawn;badge.textContent=practicing?'Practice, not the 2026 results':'Replay of 2026';node.setAttribute('aria-label',practicing?'Practice':'Replay');time.textContent=when(clock.at);button.textContent=clock.playing?'Pause':clock.ended?'Start over':'Play';next.disabled=clock.ended;
 }
 function strip(...more){
  const time=h('strong',{class:'num'}),button=h('button',{type:'button',class:'ubtn pri','data-fk':'replay-play',on:{click:()=>clock.playing?pause():clock.ended?(go(from),play()):play()}}),
   next=h('button',{type:'button',class:'ubtn','data-fk':'replay-next',on:{click:()=>{const t=nextMoment(times,clock.at);pause();go(t??to);}}},'Next event');
  const badge=h('b',{class:'lr-badge'}),node=h('section',{class:'lr-replay'},h('div',{class:'lr-replay-head'},badge,time),
   h('div',{class:'lr-replay-tools'},button,next,pick('lr-speed','Speed',speeds.map(([v,t])=>[v,t]),speed,v=>{speed=v;clock.setSpeed(speeds.find(s=>s[0]===v)[2]);}),
    days?.length>1?pick('lr-day','Go to',[['',jump],...days.map(d=>[d.at,d.label])],'',v=>{if(v){pause();go(Number(v));}}):null,more));
  drawn={time,button,next,badge,node};paint();return node;
 }
 return {name,clock,strip,play,pause,go,practice(on){practicing=on;paint();},watch(fn){listeners.add(fn);return ()=>listeners.delete(fn);}};
}
/** The strip for an event the room server runs. The same place on the page and the same uses as the replay's; its clock can't be moved. */
export function createLive(feed){
 let drawn=null;const none=()=>{};
 const paint=()=>{if(!drawn)return;drawn.time.textContent=when(feed.clock.at);drawn.read.textContent=feed.readAt===null?'':'MFL’s list was last read '+when(feed.readAt)+'.';};
 function strip(...more){
  const time=h('strong',{class:'num'}),read=h('p',{class:'muted cap'});drawn={time,read};paint();
  return h('section',{class:'lr-replay','aria-label':'Practice'},h('div',{class:'lr-replay-head'},h('b',{class:'lr-badge'},'Practice'),time),read,more);
 }
 return {name:feed.id,clock:feed.clock,strip,play:none,pause:none,go:none,practice:none,watch:fn=>{notWhilePressed();return feed.watch(()=>{paint();if(pressing()){waiting.add(fn);return true;}return fn();});}};
}
/** Back on this tab, or back online: look now, instead of at the next turn. */
export function lookOnReturn(feeds){const look=()=>{if(!document.hidden)for(const f of feeds())if(f.watched)f.look({own:true});};document.addEventListener('visibilitychange',look);window.addEventListener('online',look);}
/** MFL's list is read every 20 seconds in the daytime and every 5 minutes at night (the room server's own times). Twice that without a read is worth saying. */
export function behindLine(feed,now){
 const night=Number(etHour.format(now))<8,late=feed.readAt!==null&&now-feed.readAt>(night?11*MIN:2*MIN);
 return feed.lostAt===null&&(late||feed.behind)?h('p',{class:'lr-notice is-out'},'MFL’s list couldn’t be read again since '+(feed.readAt===null?'the start':when(feed.readAt))+'. This board may be behind.'):null;
}
/** For the commissioner only: how many of the other teams' requests need attention. Never whose, on whom or what kind. The server leaves raises out, so it is "at least". */
export const othersLine=own=>own?.othersUnsettled>0?h('p',{class:'lr-notice'},'At least '+plural(own.othersUnsettled,'request')+' from other teams '+(own.othersUnsettled===1?'hasn’t':'haven’t')+' been settled for two minutes or more.'):null;
/** This owner's own bid, nomination or pick is on MFL and the shared board hasn't read it yet. That is no fault, and the page says so. what: "Your bid on …" */
export const aheadLine=what=>h('p',{class:'lr-notice'},'Practice: '+what+' is in. The board can take up to a minute to show it.');
const etHour=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',hour:'2-digit'});
/** Places to jump to: the opening, then 8 AM Eastern on each later day. */
export function dayJumps(from,to){
 const out=[{at:from,label:weekdayDateLabel(etDay(from))+', opening'}];let day=etDay(from);
 for(;;){day=new Date(Date.parse(day+'T00:00:00Z')+24*HOUR).toISOString().slice(0,10);const at=Date.parse(day+'T12:00:00Z');if(at>=to)break;out.push({at,label:weekdayDateLabel(day)});}
 return [...out,{at:to,label:'The end'}];
}

// ---------- whose room this is ----------
/**
 * The one question before anything of an owner's own is worked out or shown, in the replays too: is the reader signed in as this team? Nobody signed in, another
 * owner, the commissioner, and a copy with no sign-in at all all get the public board. feed: a practice event on one Mac has a sign-in of its own.
 */
export const ownRoom=(team,feed=null)=>{const self=whose();return self===team||self===null&&!!feed&&feed.signedInAs()===team;};

// ---------- kept in this browser, for one team ----------
/** Target prices and notes: {player: {target, note}}. Nobody else sees them and they are never sent. */
export function privatePlan(team){
 const place=placeFor(store,team),key=place.key('auctionplan.'+team),all=()=>{const v=place.store.get(key,{});return v&&typeof v==='object'&&!Array.isArray(v)?v:{};};
 return {get:id=>all()[id]??null,all,set(id,{target=null,note=''}){const v=all();if(target===null&&!note)delete v[id];else v[id]={target,note};place.store.set(key,v);}};
}
/** Your own queue of rookies, the same one the Prospects page keeps. A player who gets taken stays in his place, crossed out. */
export function privateQueue(team,year){
 const b=()=>boardBook(store,team,String(year));
 return {ids:()=>b().queue,has:id=>b().queued(id),add:id=>b().enqueue(id),remove:id=>b().dequeue(id),move:(id,by)=>b().nudgeQueue(id,by)};
}

/** Which of this team's requests this browser hasn't heard the end of. Numbers only, never an amount. */
export function sentHere(team,event){const place=placeFor(store,team),key=place.key('auctionplan.'+team+'.sent.'+event);return {get(){const v=place.store.get(key,[]);return Array.isArray(v)?v:[];},set(v){place.store.set(key,v);}};}

// ---------- a lost connection ----------
// The board stays as it was last read and says so, and nothing can be sent until it has been read again. room.lostAt: when it was last read, or null.
export const STALE='Actions are paused until the board is up to date again.';
export const staleLine=(room,now)=>room.lostAt===null?null:h('p',{class:'lr-notice is-out'},'Reconnecting. The board was last read '+when(room.lostAt)+', '+spanText(now-room.lostAt)+' ago. '+STALE);
/** Practice only: lets an owner see what a lost connection looks like, and the board catch up. */
export function connectionButton(room,redraw){
 const text=()=>room.lostAt===null?'Lose the connection':'Reconnect',b=h('button',{type:'button',class:'ubtn','data-fk':'lr-connection',on:{click:()=>{room.lostAt=room.lostAt===null?room.replay.clock.at:null;b.textContent=text();speak(room.lostAt===null?'The board is up to date.':'Reconnecting. '+STALE);redraw();}}},text());
 return b;
}

// ---------- the last step ----------
/** A number nobody else has: two devices of one team can press in the same moment, and the same number would be taken for the same request. */
export const requestId=()=>'room-'+Date.now().toString(36)+'-'+[...crypto.getRandomValues(new Uint8Array(8))].map(b=>b.toString(16).padStart(2,'0')).join('');
/** Something that isn't settled hasn't failed. After a lost answer it takes the server more than two minutes to be sure. */
export const STILL='It’s still being checked, which can take a few minutes. It hasn’t failed.';
const stillText=r=>r.fromServer&&!r.done?' '+STILL:'';
const OUTCOME={confirmed:'confirmed',refused:'refused',not_confirmed:'not_confirmed',not_made:'refused'};
const PRACTICE='Practice only. Nothing went to MFL.';
/** Review, one press, a receipt: the app's one action window. practice(): sends to the stand-in; without it the last step says that sending is off. */
export function finalStep({title,lines,confirm,opener,practice=null,after}){
 return openAction({title:practice?'Practice: '+title:title,confirm,opener,review:[h('ul',{class:'kit-lines'},lines.map(t=>h('li',null,t))),practice?h('p',{class:'muted'},'This is a practice step. Nothing goes to MFL.'):LiveNotice(canSend())],
  run:async()=>{
   if(!practice)return {outcome:canSend()?'refused':'sending_off'};
   const r=await practice();after?.(r);
   const title={confirmed:r.status?'Practice: '+r.status:'Practice: confirmed',refused:'Practice: not changed',not_confirmed:'Practice: not confirmed'}[OUTCOME[r.step]];
   return {outcome:r.notMatched||r.named?'not_confirmed':OUTCOME[r.step],title:r.notMatched||r.named?'Practice: '+r.word:title,message:r.why?r.why+stillText(r):PRACTICE,lines:r.why?[PRACTICE]:[]};
  }});
}
/** What a check found, in words. x: the request after it. */
const lower=t=>t[0].toLowerCase()+t.slice(1);
const FOUND={confirmed:'confirmed.',not_made:'it never reached MFL. Nothing was changed.',refused:'MFL didn’t accept it. Nothing was changed.'};
/** The buttons beside something that isn't confirmed: check MFL again and, when the send itself never ended, stop it first. Neither ever sends. done(x, text) after. */
/** What became of a request that ended while nobody was looking. */
export const endedAs=x=>x.notMatched||x.named?lower(x.word)+'. '+x.why:x.step==='confirmed'?'confirmed.':'not changed. '+(x.why??'');
export function settleButtons(r,desk,done){
 const tell=x=>done(x,x.notMatched||x.named||x.step==='confirmed'?endedAs(x):x.fromServer&&x.why?(x.done?'not changed. ':'not confirmed yet. ')+x.why+stillText(x):FOUND[x.step]??(x.stuck?'still not confirmed. It may still arrive.':'still not confirmed.'+(x.checkAfter?' '+x.why:'')));
 const go=run=>async()=>tell(await run(r.id));
 const still=r.fromServer?h('small',{class:'muted'},(r.why?r.why+' ':'')+STILL):null;
 if(r.byCommissioner)return h('span',{class:'lr-queue-act'},h('span',{class:'muted'},'Sent by the commissioner'),still);
 return h('span',{class:'lr-queue-act'},still,r.checkAfter?h('small',{class:'muted'},r.why):null,h('button',{type:'button',class:'ubtn','data-fk':'check:'+r.id,on:{click:go(desk.recheck)}},'Check MFL'),
  r.stuck?h('button',{type:'button',class:'ubtn','data-fk':'stop:'+r.id,on:{click:go(desk.stopAndSettle)}},'Stop it and check MFL'):null);
}
export const refuse=(title,why,opener)=>openDialog({title,returnFocus:opener,body:h('p',null,why),actions:[{label:'Close',reason:'cancel'}]});
export const speak=text=>{releaseAnnouncement('live-room');announce('live-room',text);};
