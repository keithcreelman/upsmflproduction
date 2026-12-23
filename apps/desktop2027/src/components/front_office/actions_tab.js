// Contract Actions: what is open now, what comes next season, and every option for one player.
// Every button goes through startAction (kit/act.js): it checks, shows the review, and holds the only way to send.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {DataTable} from '../table/table.js';
import {moneyExact} from '../../format/index.js';
import {Name,Chip,field,block} from './parts.js';
import {startAction,canStart,actionNote} from '../kit/act.js';
import {extensionPrice} from '../../data/cap_team.js';
// What each open option starts. An extension or mid-year deal asks for its length, so it gets one button per length.
/** The buttons one action offers: [{label,id,args,estimate}] for startAction. The player profile uses the same ones. */
export function starts(r,a,season){
 const move=(label,move,confirm=label)=>[{label,id:'roster_move',args:{playerId:r.id,move},estimate:{title:label+': '+r.name,lines:[a.detail],confirm}}];
 if(a.key==='cut')return move('Cut','drop');
 if(a.key==='toir')return move('Place on IR','to_ir');
 if(a.key==='activate')return move('Activate','from_ir');
 if(a.key==='callup')return move('Call up','from_taxi');
 if(a.key==='extend')return [1,2].map(years=>{const p=extensionPrice(r,years,season);return p.ok&&{label:years+(years===1?' year':' years'),id:'extension',args:{playerId:r.id,years},estimate:{title:'Extend '+r.name,confirm:'Extend him',lines:Array.from({length:years},(_,i)=>(p.from+i)+': '+moneyExact(p.next))}};}).filter(Boolean);
 if(a.key==='mym')return [2,3].map(years=>({label:years+' years',id:'mym',args:{playerId:r.id,years},estimate:{title:'Mid-year deal: '+r.name,confirm:'Make the contract',lines:Array.from({length:years},(_,i)=>(season+i)+': '+moneyExact(r.contract.currentSalary))}}));
 return [];
}
const list=(title,entries,empty)=>block(title,entries.length?h('ul',{class:'fo-list'},entries):h('p',{class:'muted'},empty));
const entry=(label,tone,rows,lines)=>h('li',null,Chip(label,tone),h('div',null,rows.map(r=>h('div',{class:'fo-entry'},Name(r,{pos:true}),h('span',{class:'muted'},lines(r))))));
export function ActionsTab(team,{selected,onSelect}){
 const {rows,season}=team,next=season+1,of=(key,state)=>rows.filter(r=>r.actions.some(a=>a.key===key&&(!state||a.state===state))),act=(r,key)=>r.actions.find(a=>a.key===key);
 const line=key=>r=>[act(r,key).when,act(r,key).detail].filter(Boolean).map(t=>t.charAt(0).toUpperCase()+t.slice(1)).join('. ');
 const group=(label,tone,key,state,text=line(key))=>{const found=of(key,state);return found.length?entry(label,tone,found,text):null;};
 const tags=of('tag').sort((a,b)=>b.contract.currentSalary-a.contract.currentSalary),tagDay=tags[0]?act(tags[0],'tag').when:null;
 const now=[group('Extend','act','extend','now'),group('Mid-year deal','act','mym','now',r=>'Two or three years at '+moneyExact(r.contract.currentSalary)+' a year, '+act(r,'mym').when)].filter(Boolean);
 const names=(label,tone,found,text)=>found.length?h('li',null,Chip(label,tone),h('div',null,h('div',{class:'fo-names'},found.map(r=>Name(r))),h('span',{class:'muted'},text))):null;
 const ahead=[
  names('Extend','act',of('extendLater'),'In the last contract year next season. Open through the '+next+' contract deadline; rookie contracts through the '+(next+1)+' rookie deadline.'),
  names('Tag','act',tags,'Optional, '+(tagDay??'date not set')+'. One for offense and one for defense, kickers and punters.'),
  names('Rookie option','act',of('option').filter(r=>r.end===next),'Optional. Decided in '+next+'.'),
  names('Restructure','act',of('restructure'),'Opens after this season.'),
  names('Auction only','warn',of('auction'),'Tagged in '+season+', so they go to the '+next+' auction.')].filter(Boolean);
 return [OnePlayer(team,selected,onSelect),h('div',{class:'fo-two'},list('Open now',now,'No extension or mid-year deal is open for your players right now.'),list('What you can do in '+next,ahead,'Nothing to decide for '+next+'.'))];
}
function OnePlayer(team,selected,onSelect){
 const rows=team.rows.slice().sort((a,b)=>a.name.localeCompare(b.name)),out=h('div',{class:'fo-one'});
 if(!rows.length)return null;
 let id=rows.some(r=>r.id===selected)?selected:(rows.find(r=>r.todo?.tone==='act')??rows[0]).id;
 const draw=()=>{
  const r=rows.find(x=>x.id===id);
  out.replaceChildren(h('p',{class:'fo-one-who'},Name(r,{pos:true}),h('span',{class:'muted'},r.contract?r.words+' · ends after '+r.end:'Contract not available')),
   r.actions.length?DataTable({caption:'What you can do with '+r.name,tableClass:'dt-text fo-wide',rows:r.actions,columns:[
    {key:'label',label:'Move',id0:true,render:a=>h('strong',null,a.label)},{key:'when',label:'When',render:a=>h('span',null,a.state==='now'?'Now':'Later',a.when?h('small',{class:'muted gd-block'},a.when):null)},
    {key:'detail',label:'What it costs or does'},{key:'go',label:'Action',render:a=>{const go=a.state==='now'?starts(r,a,team.season):[];return go.length?h('span',{class:'fo-go'},go.map(x=>Button({label:x.label,variant:'sm',disabled:!canStart(team.franchiseId),describedBy:'fo-send-note',onClick:e=>startAction({id:x.id,args:x.args,estimate:x.estimate,opener:e.currentTarget})}))):h('span',{class:'muted'},a.state==='now'?'Price not available':'Not open yet');}}]})
    :h('p',{class:'muted'},'His contract isn’t available, so his options can’t be listed.'));
 };
 draw();
 return block('What you can do now',h('div',{class:'fo-controls'},field('Player','fo-action-player',rows.map(r=>[r.id,r.name+' · '+(r.pos??r.rawPos)]),id,v=>{id=v;onSelect(v);draw();}),h('p',{class:'muted',id:'fo-send-note'},actionNote(team.franchiseId))),out);
}
