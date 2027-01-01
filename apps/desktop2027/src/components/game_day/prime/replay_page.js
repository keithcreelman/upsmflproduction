// The Prime Time demonstration: a finished week played back through the same page and the same scoring that would run live. Nothing is read or sent.
import {h} from '../../../lib/dom.js';
import {dateTimeLabel} from '../../../format/index.js';
import {createReplay,replayBook} from '../../../plays/replay.js';
import {openPointsEarned} from '../../player/points_earned.js';
import {bioOf} from '../../../data/player_stats.js';
import {connected,heldRead,liveRead} from '../../kit/act.js';
import {savedScoresText} from '../../league/result_label.js';
import {PrimePage,freshUi} from './page.js';
import {pairsOf} from './live.js';
import {gameName,heading} from './moment.js';
const seen={value:null,get(){return this.value;},set(v){this.value=v;}};   // the demonstration's own last look: only Skip an Hour leaves one behind
const kept={ui:freshUi(),replay:null,at:null,on:false,speed:30},SPEEDS=[[1,'Real time'],[10,'10× speed'],[30,'30× speed'],[120,'120× speed']],asked=new Set();
/** The places worth jumping to: each kickoff window, then the biggest moments of the week. */
function jumps(r,world){
 const windows=[...new Set(r.games.map(g=>Math.round(g.kickoff/1800)*1800))].sort((a,b)=>a-b),big=world.items().filter(i=>i.weight>=8.5||i.kind==='correction'&&i.weight).sort((a,b)=>a.at-b.at),who=i=>world.people[(i.what??i.credits).find(c=>c.starter).id].name;
 return {windows:windows.map(t=>({t:t-30,label:dateTimeLabel(t*1000).replace(/ ET$/,'')+' kickoff'})),big:big.map(i=>({t:i.at,key:i.key,weight:i.weight,label:heading(i)+': '+who(i)+', '+gameName(world,i.game)}))};
}
/** Where the demonstration opens: the biggest moment while the most games were on. */
const busiest=(book,big)=>{const on=t=>Object.values(book.games).filter(g=>g.start<t&&g.end>t).length,most=Math.max(...big.map(b=>on(b.t)));return big.filter(b=>on(b.t)===most).reduce((a,b)=>(b.weight>a.weight?b:a));};
export function ReplayPage({id,snapshot,back}){
 const host=h('div',{class:'pt-replay'},h('p',{class:'gd-soft',role:'status'},'Opening the saved week…')),label=h('b',{class:'pt-now'});
 (async()=>{
  const book=await replayBook();if(!book){host.replaceChildren(back,h('p',{class:'gd-soft'},'This copy has no saved week to play back.'));return;}
  if(!kept.replay){const same=l=>l.map(([a,b])=>[a,b].sort().join()).sort().join('|'),league=pairsOf(snapshot,book.week),pairs=same(league.map(p=>[p.a,p.b]))===same(book.pairs)?league:[];kept.replay=createReplay(book,pairs.length?pairs:undefined);kept.end=createReplay(book,pairs.length?pairs:undefined);kept.places=jumps(kept.end,kept.end.go(kept.end.to));kept.end=null;const first=busiest(book,kept.places.big);kept.at=first.t;kept.ui.stage={key:first.key,asked:true,since:performance.now()};}
  const r=kept.replay,places=kept.places,finals=world=>world.games().every(g=>g.state==='final');
  const bios=ids=>{const need=['playerBios',{ids:ids.join(',')}];if(ids.length&&connected()&&!asked.has(ids.join())){asked.add(ids.join());liveRead(...need).then(()=>{if(host.isConnected)show();});}const got=ids.length?heldRead(...need)?.data?.players??null:null;return x=>bioOf(got?.[x]??null);};
  const onPoints=(x,opener)=>{const w=r.world,p=w.people[x];openPointsEarned({playerId:x,name:p.name,week:w.week,official:w.points(x),live:!finals(w),pos:p.pos,opener,replay:{plays:w.playsOf(x),ours:w.counted(x)}});};
  const page=PrimePage({visit:seen,links:false,ui:kept.ui,id,snapshot,bios,onPoints,quiet:()=>'The week is about to begin.',empty:(w,ui)=>ui.game||ui.pair||ui.filter!=='all'||ui.big?'Nothing yet for this choice.':'Nothing has happened yet.'});
  const show=()=>{const w=r.go(kept.at);w.checked=true;label.textContent=dateTimeLabel(kept.at*1000);range.value=String(Math.round(kept.at));range.setAttribute('aria-valuetext',label.textContent);play.textContent=kept.on?'Pause':'Play';page.show(w);};
  /** key: the moment that was asked for, which takes the big spot. */
  const go=(t,key=null,skipped=false)=>{if(!skipped){seen.value=null;kept.ui.away=null;}kept.at=Math.min(r.to,Math.max(r.from,t));Object.assign(kept.ui,{stage:key?{key,asked:true,since:performance.now()}:null,held:null,hold:null});show();};
  const play=h('button',{type:'button',class:'ubtn pri',id:'pt-play',on:{click:()=>{if(kept.at>=r.to)kept.at=r.from;kept.on=!kept.on;show();}}},'Play');
  const range=h('input',{type:'range',id:'pt-range','aria-label':'Time in the week',min:String(Math.round(r.from)),max:String(Math.ceil(r.to)),step:'60',on:{input:e=>go(Number(e.target.value))}});
  const next=h('button',{type:'button',class:'ubtn',id:'pt-next',on:{click:()=>{const b=places.big.find(b=>b.t>kept.at)??places.big[0];go(b.t,b.key);}}},'Next big moment');
  const skip=h('button',{type:'button',class:'ubtn',id:'pt-skip',on:{click:()=>go(kept.at+3600,null,true)}},'Skip an hour');
  const jump=h('select',{id:'pt-jump','aria-label':'Go to',on:{change:e=>{const [t,key]=e.target.value.split('|');if(t)go(Number(t),key);e.target.value='';}}},h('option',{value:''},'Go to…'),h('optgroup',{label:'Kickoffs'},places.windows.map(p=>h('option',{value:p.t},p.label))),h('optgroup',{label:'Big moments'},places.big.map(p=>h('option',{value:p.t+'|'+p.key},p.label))));
  const speed=h('select',{id:'pt-speed','aria-label':'Speed',on:{change:e=>{kept.speed=Number(e.target.value);}}},SPEEDS.map(([v,t])=>h('option',{value:v,selected:v===kept.speed},t)));
  host.replaceChildren(h('div',{class:'pt-deck'},h('p',{class:'pt-demo'},h('strong',null,'Demonstration'),' Week '+book.week+', played back. '+savedScoresText(snapshot,book,Object.assign({},...Object.values(book.games).map(g=>g.finals)))),back,h('div',{class:'pt-controls'},play,next,skip,label,range,speed,jump)),page.node,
   h('details',{class:'gd-about',id:'pt-about'},h('summary',null,'About this demonstration'),h('p',null,'The plays are nflverse’s play-by-play for Week '+book.week+' (CC BY 4.0), which comes out the day after a game. Points are worked out from MFL’s scoring rules and compared with MFL’s own scores.'),h('p',null,'Each play shows here '+r.delay+' seconds after it happened. For '+gameName(r.go(kept.at),r.recorded)+' MFL’s scores were recorded every half minute that night, so its numbers arrive when they really did. For the other games only MFL’s scores after the game are compared.'),h('p',null,'One correction is shown the way it happened that night: Jahmyr Gibbs’s run late in the third quarter. The first version and both times come from the play feed our test recorded during the game.')));
  show();const beat=setInterval(()=>{if(!host.isConnected){clearInterval(beat);return;}if(!kept.on||document.visibilityState!=='visible')return;kept.at=Math.min(r.to,kept.at+kept.speed);if(kept.at>=r.to)kept.on=false;show();},1000);
 })().catch(()=>host.replaceChildren(back,h('p',{class:'gd-soft',role:'status'},'The saved week couldn’t be opened.')));
 return host;
}
