// The Round 6 Order Reveal, as it will look on the night: 6.12 down to 6.01. Only the rehearsal can be run here. The real draw is made once, by the server, and this
// file never makes one: it is handed an order and says whose it is.
import {h} from '../../lib/dom.js';
import {Identity} from '../identity/identity.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {ROOKIE_SCHEDULE,plural} from '../../format/index.js';
import {announce,releaseAnnouncement} from '../../core/announcer.js';
import {slotLabel} from './draft_model.js';
import {fname,button} from './bits.js';
import {revealAt} from './reveal_model.js';
const LAST=ROOKIE_SCHEDULE.rounds,at=pick=>slotLabel({round:LAST,slot:pick});
/** Seconds between spots when the show runs by itself, as in the league's reveal until now. */
const EVERY=10;
const mark=id=>h('span',{class:'rv-mark','aria-hidden':'true'},Identity({franchise:franchiseById(id),slot:'eventBroadcast'}));
/** order: a rehearsal's own order. again(): a new rehearsal. close(): put it away. */
export function RevealStage({year,order,again,close}){
 let open=0,timer=null;const node=h('section',{class:'rv-stage',tabindex:'-1','aria-label':'Round 6 Order Reveal, rehearsal'});
 const stop=()=>{clearInterval(timer);timer=null;};
 const say=()=>{const v=revealAt(order,open),last=v.spots[v.shown-1];releaseAnnouncement('reveal');announce('reveal','Rehearsal. '+at(last.pick)+': '+fname(last.team)+(v.done?'. That is the whole order.':''));};
 function show(){if(open>=order.length)return stop();open++;if(open>=order.length)stop();draw();say();}
 function auto(){if(timer)stop();else timer=setInterval(()=>{if(!node.isConnected)return stop();show();},EVERY*1000);draw();}
 function draw(){
  const on=node.contains(document.activeElement)?document.activeElement.getAttribute('data-fk'):null,v=revealAt(order,open),full=document.fullscreenElement===node;
  node.replaceChildren(...[h('header',{class:'rv-top'},h('b',{class:'rv-ups'},'UPS'),h('h2',null,'Round 6 Order Reveal ',h('small',null,String(year))),h('p',{class:'rv-at'},v.done?'All '+v.size+' revealed':['Revealing ',h('b',null,at(v.next)),' · '+(v.shown+1)+' of '+v.size]),h('b',{class:'rv-tag'},'Rehearsal')),
   h('h3',{class:'rv-line'},'Round 6 order · revealed from '+at(v.size)+' to '+at(1)),
   h('ol',{class:'rv-spots'},v.spots.map((s,i)=>h('li',{class:'is-'+s.state+(i===v.shown-1?' is-new':'')},h('b',{class:'rv-no num'},at(s.pick)),s.team?[mark(s.team),h('span',null,fname(s.team))]:h('span',null,s.state==='next'?'Revealing…':'To come')))),
   h('p',{class:'rv-rule'},'The league’s draw is made once by the server with equal chances, recorded, published right after the reveal, and never run again.'),
   h('p',{class:'rv-rule'},'Round 6 takes defensive players, kickers and punters. Round 6 picks can’t be traded.'),
   v.left.length?h('div',{class:'rv-left'},h('h3',null,'Still to be placed · '+plural(v.left.length,'franchise')+', equal chances'),h('ul',null,v.left.map(id=>h('li',null,fname(id))))):null,
   h('footer',{class:'rv-foot'},h('b',null,'Rehearsal'),h('span',null,'A pretend draw. It isn’t the '+year+' order, and nothing is recorded or published.')),
   h('div',{class:'rv-acts',role:'group','aria-label':'Rehearsal controls'},v.done?button('Rehearse again',again,{pri:true,fk:'rv-again'}):[button('Reveal '+at(v.next),()=>{show();},{pri:true,fk:'rv-next'}),button(timer?'Pause':'Run by itself, every '+EVERY+' seconds',auto,{fk:'rv-auto'}),button('Reveal the rest',()=>{stop();open=order.length;draw();say();},{fk:'rv-rest'})],
    node.requestFullscreen?button(full?'Leave full screen':'Full screen',()=>full?document.exitFullscreen():node.requestFullscreen().catch(()=>{}),{fk:'rv-full'}):null,button('Close the rehearsal',()=>{stop();if(full)document.exitFullscreen();close();},{fk:'rv-close'}))].filter(Boolean));
  if(on)(node.querySelector('[data-fk="'+on+'"]')??node.querySelector('.rv-acts .pri'))?.focus();
 }
 node.addEventListener('fullscreenchange',draw);draw();return node;
}
