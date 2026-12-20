import {h} from '../lib/dom.js';
import {defineScreen} from '../core/tier.js';
import {PageTitle,Note} from './shared.js';
import {DataTable} from '../components/table/table.js';
import {Button} from '../components/controls/controls.js';
import {PlayerCell,FranchiseCell} from '../components/cell/cell.js';
import {openDialog} from '../components/dialog/dialog.js';
import {dateTimeLabel,orNotAvailable} from '../format/index.js';
import {franchiseById} from '../data/sim_franchises.js';
import {gameModel,lineupRows,availablePlayers,projection} from '../data/sim_game_day.js';
const sections=['My Matchups','Lineup','Scoreboard','Playoffs'];
const views=new Map(), drafts=new Map();
const fmt=n=>orNotAvailable(n,v=>v.toFixed(1));
const player=p=>p?h('span',null,PlayerCell({name:p.name,pos:p.pos,team:p.team}),p.injury?h('small',{class:'state sample'},p.injury):null):'Empty slot';
const lock=p=>p?h('span',null,h('span',{class:'state '+(p.locked?'replay':'confirmed')},p.locked?'Locked':'Unlocked'),h('small',{class:'muted gd-block'},dateTimeLabel(p.kickoff))):'Not set';
export const gameDayScreen=defineScreen({id:'game-day',title:'Game Day',destination:'Game Day',tier: 'simulated',render:({franchise,scenario})=>{
 const model=gameModel(franchise.id,scenario.id),key=franchise.id+':'+scenario.id;
 let active=views.get(franchise.id)||sections[0],changes=drafts.get(key)||{}, filter='All';
 const body=h('section',{class:'fo-panel',id:'gd-body','aria-labelledby':'gd-heading'});
 const tabs=sections.map(name=>h('button',{type:'button',class:'ubtn','aria-current':name===active?'page':null,on:{click:()=>navigate(name)}},name));
 const title=h('h2',{id:'gd-heading',tabindex:'-1'},active);
 function navigate(name){active=name;views.set(franchise.id,name);tabs.forEach((b,i)=>sections[i]===name?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));draw();}
 function setChange(slot,p){changes={...changes};if(p===slot.playerId)delete changes[slot.key];else changes[slot.key]=p;drafts.set(key,changes);draw();title.focus();}
 function matchCards(){return model.home.opponents.map(o=>h('div',{class:'gd-score'},
   ...[[franchise,model.home.myProjected],[franchiseById(o.franchiseId),o.projected]].map(([f,proj],i)=>h('div',{class:'gd-team'+(!i?' gd-own':'')},FranchiseCell({franchise:f}),h('strong',{class:'gd-points'},fmt(0)),h('p',{class:'muted'},'Sample projected final ',h('strong',null,fmt(proj))),h('p',{class:'muted cap'},'Win chance: Not available'))),
   h('p',{class:'gd-stakes'},model.home.stakes,' · Next sample kickoff ',dateTimeLabel(o.kickoff))));}
 function pick(slot,opener){
   const candidates=availablePlayers(model,changes,slot.key);
   const rows=DataTable({caption:'Eligible sample candidates for '+slot.name,rows:candidates,columns:[{key:'name',label:'Player',id0:true,render:player},{key:'lock',label:'Game',render:lock},{key:'projection',label:'Projection',num:true,render:p=>fmt(p.projection)},{key:'ppg',label:'Season PPG',num:true,render:p=>fmt(p.ppg)},{key:'use',label:'Action',render:p=>Button({label:'Choose '+p.name,onClick:()=>{dlg.close('chosen');setChange(slot,p.id);}})}]});
   const dlg=openDialog({title:slot.name+' · choose a player',returnFocus:opener,size:'large',body:[Note('Only eligible sample bench players are shown. Locked starters cannot be changed. This is not live eligibility.'),candidates.length?rows:Note('No available sample candidates.')],actions:[{label:'Close'}]});
 }
 function review(opener){
   const changed=lineupRows(model,changes).filter(s=>s.changed);
   openDialog({title:'Review your sample lineup',returnFocus:opener,size:'large',body:[Note('Nothing is sent. Shared kickoff-order arrangement, authoritative eligibility and live lock revalidation are pending.'),h('ul',{class:'ulist'},changed.map(s=>h('li',null,h('span',null,s.name,': ',model.pool.find(p=>p.id===s.playerId)?.name||'Empty slot',' → ',s.player?.name||'Empty slot')))),Note('If staged: '+fmt(projection(lineupRows(model,changes)))+' sample projection. Win chance: Not available.'),Button({label:'Save lineup',disabled:true})],actions:[{label:'Back to editing'}]});
 }
 function lineup(){
   const rows=lineupRows(model,changes),filled=rows.filter(s=>s.player).length,changed=Object.keys(changes).length;
   const used=new Set(rows.flatMap(s=>s.player?[s.player.id]:[])),bench=model.pool.filter(p=>!used.has(p.id));
   const controls=h('div',{class:'gd-sticky'},h('div',null,h('strong',null,filled+' of '+rows.length+' slots filled'),h('span',{class:'muted gd-block'},'Submitted sample projection '+fmt(model.home.myProjected)+' · If staged '+fmt(projection(rows))),h('span',{class:'muted cap'},changed?changed+' unsaved change(s) · kept in this rehearsal':'No staged changes')),
   h('div',{class:'fo-controls'},Button({label:'Optimal Lineup',disabled:true}),Button({label:'Clear unlocked',disabled:!rows.some(s=>s.player&&!s.player.locked),onClick:()=>{for(const s of rows.filter(s=>s.player&&!s.player.locked)){if(s.playerId==null)delete changes[s.key];else changes[s.key]=null;}drafts.set(key,{...changes});draw();title.focus();}}),Button({label:'Discard',disabled:!changed,onClick:()=>{changes={};drafts.delete(key);draw();title.focus();}}),Button({label:'Review and save',variant:'pri',disabled:!changed,onClick:e=>review(e.currentTarget)})));
   const filtered=rows.filter(s=>filter==='All'||s.allowed.includes(filter));
   const cols=[{key:'name',label:'Slot',id0:true},{key:'player',label:franchise.name,render:s=>player(s.player)},{key:'lock',label:'Lock · kickoff',render:s=>lock(s.player)},{key:'projection',label:'Sample projection',num:true,render:s=>fmt(s.player?.projection)},{key:'ppg',label:'Season PPG',num:true,render:s=>fmt(s.player?.ppg)},{key:'action',label:'Action',render:s=>s.changed?Button({label:'Undo '+s.name,disabled:s.playerId!=null&&rows.some(other=>other.key!==s.key&&other.player?.id===s.playerId),onClick:()=>setChange(s,s.playerId)}):Button({label:(s.player?'Swap ':'Fill ')+s.name,disabled:!!s.player?.locked,onClick:e=>pick(s,e.currentTarget)})}];
   const grouped={groups:['Offense','Kicker and punter','Defense'],key:s=>s.group,collapsed:new Set()};
   const benchCols=[{key:'name',label:'Player',id0:true,render:player},{key:'lock',label:'Lock · kickoff',render:lock},{key:'projection',label:'Sample projection',num:true,render:p=>fmt(p.projection)},{key:'ppg',label:'Season PPG',num:true,render:p=>fmt(p.ppg)}];
   return [controls,Note('Questionable starters are optional injury updates, not counted Alerts. Slot order is illustrative; the shared lineup engine is not connected.'),h('div',{class:'research-presets',role:'group','aria-label':'Lineup position filter'},['All','QB','RB','WR','TE','PK','PN','DL','LB','DB'].map(pos=>h('button',{type:'button',class:'ubtn sm','aria-pressed':String(pos===filter),on:{click:()=>{filter=pos;draw();body.querySelector('[aria-pressed="true"]')?.focus();}}},pos))),DataTable({caption:'Sample starting lineup',columns:cols,rows:filtered,grouping:grouped,mineKey:s=>s.changed}),h('h3',null,'Bench, taxi and IR'),DataTable({caption:'Sample non-starting players',columns:benchCols,rows:bench}),Note('Taxi and IR assignment is not available in the sample roster. Promotion never starts a player automatically.'),h('h3',null,'Still to play, by kickoff'),h('ul',{class:'ulist'},model.home.opponents.map(o=>h('li',null,h('span',null,FranchiseCell({franchise:franchiseById(o.franchiseId)}),h('small',null,dateTimeLabel(o.kickoff)))))),h('div',{class:'gd-prime'},h('h3',null,'Prime Time'),Note('Sample upcoming kickoff · '+dateTimeLabel(model.home.opponents[0].kickoff)),Note('Game-level scoring: Not available.'))];
 }
 function draw(){
   title.textContent=active;
   body.replaceChildren(title);
   if(active==='My Matchups'||active==='Lineup'){
     if(active==='My Matchups')body.append(h('div',{class:'gd-matches'},matchCards()));
     body.append(...lineup());
   }else if(active==='Scoreboard'){
     body.append(Note('All twelve franchises · only the selected matchup has sample scoring.'),DataTable({caption:model.home.week+' sample scoreboard',rows:model.scoreboard,columns:[{key:'franchise',label:'Franchise',id0:true,render:r=>FranchiseCell({franchise:r.franchise})},{key:'score',label:'Score',num:true,render:r=>fmt(r.score)},{key:'projection',label:'Projected final',num:true,render:r=>fmt(r.projection)}],mineKey:r=>r.franchise.id===franchise.id}));
   }else body.append(Note('Playoff seeds, placement games and draft implications require the verified bracket. None is inferred from sample projections.'),h('a',{class:'ulink',href:'#/league'},'League › playoff picture'));
 }
 draw();
 return h('div',{class:'pg research-page gd-page'},PageTitle('Game Day',model.home.week+' · Sample'),h('nav',{class:'fo-nav','aria-label':'Game Day sections'},tabs),body);
}});
