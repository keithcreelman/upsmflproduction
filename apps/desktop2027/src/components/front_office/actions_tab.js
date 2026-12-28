// Contract Actions: what is open now, what comes next season, and every option for one player.
// Every button goes through startAction (kit/act.js): it checks, shows the review, and holds the only way to send.
import {h} from '../../lib/dom.js';
import {Button} from '../controls/controls.js';
import {table} from './desk.js';
import {moneyExact} from '../../format/index.js';
import {Name,Chip,field,block} from './parts.js';
import {startAction,canStart,actionNote,askLeague,liveRead} from '../kit/act.js';
import {extensionPrice,RULES} from '../../data/cap_team.js';
import {positionText} from '../../data/player_index.js';
import {Segmented} from '../controls/controls.js';
import {viewParts,keepView,sectionSlug} from '../kit/kit.js';
import {RestructureView} from './restructure_view.js';
import {ExtendView} from './extend_view.js';
import {TagsView,tagLines} from './tags_view.js';
import {OptionView,optionLines} from './option_view.js';
import {Outcomes} from './outcomes.js';
import {AllActions} from './action_states.js';
import {AuctionView} from './auction_view.js';
const VIEWS=[{id:'all',label:'All actions'},{id:'player',label:'By player'},{id:'restructure',label:'Restructure'},{id:'tags',label:'Tags'},{id:'extend',label:'Extend'},{id:'option',label:'Rookie options'},{id:'auction',label:'Auction contracts'}];
// What each open option starts. An extension or MYM asks for its length, so it gets one button per length.
/** The buttons one action offers: [{label,id,args,estimate}] for startAction. The player profile uses the same ones. */
export function starts(r,a,season){
 const move=(label,move,confirm=label,more={})=>[{label,id:'roster_move',args:{playerId:r.id,move,...more},estimate:{title:label+': '+r.name,lines:a.lines??[a.detail],confirm}}];
 if(a.key==='cut')return move('Cut','drop','Cut',{estimate:r.cut.own??r.cut.cost});   // this site's own figure, so the review can say when the league's differs
 if(a.key==='toir')return move('Place on IR','to_ir');
 if(a.key==='activate')return move('Activate','from_ir');
 if(a.key==='callup')return move('Call up','from_taxi');
 if(a.key==='totaxi')return move('Send to taxi','to_taxi');
 if(a.key==='option')return [{label:'Use the option',id:'rookie_option',args:{playerId:r.id,season:r.end},estimate:optionLines(r)}];
 if(a.key==='tag')return r.tag?.ok?[{label:'Tag',id:'tag',args:{playerId:r.id,season:season+1},estimate:tagLines(r,season+1)}]:[];
 if(a.key==='extend'||a.key==='extendLater')return [1,2].map(years=>{const p=extensionPrice(r,years,season);return p.ok&&{label:(a.key==='extend'?'':'Extend ')+years+(years===1?' year':' years'),id:'extension',args:{playerId:r.id,years,...(a.key==='extend'?{estimate:p.league?p.own:p.next}:{forSeason:season+1})},estimate:{title:'Extend '+r.name,confirm:'Extend him',lines:Array.from({length:years},(_,i)=>(p.from+i)+': '+moneyExact(p.next))}};}).filter(Boolean);
 if(a.key==='mym')return [2,3].map(years=>({label:years+' years',id:'mym',args:{playerId:r.id,years},estimate:{title:'MYM: '+r.name,confirm:'Make the contract',lines:Array.from({length:years},(_,i)=>(season+i)+': '+moneyExact(r.contract.currentSalary))}}));
 return [];
}
const list=(title,entries,empty)=>block(title,entries.length?h('ul',{class:'fo-list'},entries):h('p',{class:'muted'},empty));
const entry=(label,tone,rows,lines)=>h('li',null,Chip(label,tone),h('div',null,rows.map(r=>h('div',{class:'fo-entry'},Name(r,{pos:true}),h('span',{class:'muted'},lines(r))))));
export function ActionsTab(d,{selected,onSelect}){
 const {snapshot,team}=d;
 let id=selected;const choose=v=>{id=v;onSelect(v);},body=h('div'),state={view:VIEWS.find(v=>sectionSlug(v.label)===viewParts()[0])?.id??VIEWS[0].id},tools=h('div',{class:'fo-tools sx-sub'});
 const keep=()=>keepView('front-office','Contract Actions',sectionSlug(VIEWS.find(v=>v.id===state.view).label));
 const pick=()=>tools.replaceChildren(Segmented({name:'fo-actions',label:'Contract actions view',options:VIEWS,value:state.view,onChange:v=>{state.view=v;keep();draw();}}));
 const open=(view,player)=>{choose(player);state.view=view;keep();pick();draw();tools.querySelector('[aria-checked="true"]')?.focus();};
 const draw=()=>body.replaceChildren(...{all:()=>[d.view.league?null:Outcomes(d),...AllActions(d,{open})],player:()=>ByPlayer(team,{selected:id,onSelect:choose,open}),restructure:()=>RestructureView(team,{selected:id,onSelect:choose}),tags:()=>TagsView(d,{selected:id,onSelect:choose}),extend:()=>ExtendView(team,{selected:id,onSelect:choose}),option:()=>OptionView(d,{selected:id,onSelect:choose}),auction:()=>AuctionView(d,{selected:id,onSelect:choose})}[state.view]().flat(3).filter(Boolean));
 pick();draw();
 return [tools,body];
}
function Lists(team){
 const {rows,season,off}=team,next=season+1,of=(key,state)=>rows.filter(r=>r.actions.some(a=>a.key===key&&(!state||a.state===state))),act=(r,key)=>r.actions.find(a=>a.key===key);
 const line=key=>r=>[act(r,key).when,act(r,key).detail].filter(Boolean).map(t=>t.charAt(0).toUpperCase()+t.slice(1)).join('. ');
 const group=(label,tone,key,state,text=line(key))=>{const found=of(key,state);return found.length?entry(label,tone,found,text):null;};
 const tags=of('tag').sort((a,b)=>b.contract.currentSalary-a.contract.currentSalary),tagDay=tags[0]?act(tags[0],'tag').when:null;
 const now=[group('Extend','act','extend','now'),group('MYM','act','mym','now',r=>'Two or three years at '+moneyExact(r.contract.currentSalary)+' a year, '+act(r,'mym').when)].filter(Boolean);
 const names=(label,tone,found,text)=>found.length?h('li',null,Chip(label,tone),h('div',null,h('div',{class:'fo-names'},found.map(r=>Name(r))),h('span',{class:'muted'},text))):null;
 const ahead=[
  names('Extend','act',of('extendLater'),'In the last contract year next season. Open through the '+next+' contract deadline; rookie contracts through the '+(next+1)+' rookie deadline.'),
  names('Tag','act',tags,'Optional, '+(tagDay??'date not set')+'. One for offense and one for defense, kickers and punters.'),
  names('Rookie option','act',of('option').filter(r=>r.end===next),'Optional. Adds a fourth year at the third-year salary plus '+moneyExact(RULES.optionRaise)+', by the '+next+' contract deadline.'),
  names('Restructure','act',of('restructure'),(of('restructure','now').length?'Open now for ':'Planning for ')+off.season+'. The total stays the same; the years can change.'),
  names('Auction only','warn',of('auction'),'Tagged in '+season+', so they go to the '+next+' auction.')].filter(Boolean);
 return h('div',{class:'fo-two'},list('Open now',now,'No extension or MYM is open for this roster right now.'),list('What you can do in '+next,ahead,'Nothing to decide for '+next+'.'));
}
function ByPlayer(team,{selected,onSelect,open}){
 let lists=Lists(team);
 return [OnePlayer(team,selected,onSelect,open,()=>{const fresh=Lists(team);lists.replaceWith(fresh);lists=fresh;}),lists];
}
const MORE={restructure:['restructure','Set the years'],extend:['extend','Loaded two years'],extendLater:['extend','See prices'],tag:['tags','Compare tags'],option:['option','See the option']};
function OnePlayer(team,selected,onSelect,open,onAnswer){
 const rows=team.rows.slice().sort((a,b)=>a.name.localeCompare(b.name)),out=h('div',{class:'fo-one'});
 if(!rows.length)return null;
 let id=rows.some(r=>r.id===selected)?selected:(rows.find(r=>r.todo?.tone==='act')??rows[0]).id;
 const draw=()=>{
  const r=rows.find(x=>x.id===id);
  const actionCell=a=>{const go=a.state==='now'?starts(r,a,team.season):[],more=a.state==='closed'?null:MORE[a.key];return go.length||more?h('span',{class:'fo-go'},go.map(x=>Button({label:x.label,variant:'sm',disabled:!canStart(team.franchiseId),describedBy:'fo-send-note',onClick:e=>startAction({id:x.id,args:x.args,estimate:x.estimate,opener:e.currentTarget})})),more?h('span',{'data-view':more[0]},Button({label:more[1],variant:'sm',onClick:()=>open(more[0],r.id)})):null):h('span',{class:'muted'},a.say?a.say:a.state==='closed'?'The league says no':a.state==='now'?'Price not available':'Not open yet');};
  out.replaceChildren(h('p',{class:'fo-one-who'},Name(r,{pos:true}),h('span',{class:'muted'},r.contract?r.words+' · ends after '+r.end:'Contract not available')),
   r.actions.length?table('What you can do with '+r.name,[['Move','l'],['When','l'],['What it costs or does','l wrap'],['Action','l']],r.actions.map(a=>[h('strong',null,a.label),[a.state==='now'?'Now':a.state==='closed'?'Not open now':'Later',a.when?h('small',{class:'gd-block'},a.when):null],a.detail,actionCell(a)]),{stack:true,cls:'fo-top'})
    :h('p',{class:'muted'},'His contract isn’t available, so his options can’t be listed.'));
 };
 // the league's own prices and limits, for the player being looked at
 const ask=()=>{const at=id,r=rows.find(x=>x.id===id),has=key=>r.actions.some(a=>a.key===key&&a.state!=='later'),args={playerId:id},fill=()=>{if(id===at)redraw();onAnswer();};
  askLeague(team.franchiseId,'cutPrices',{},fill);if(has('extend'))askLeague(team.franchiseId,'extensionTerms',args,fill);if(has('mym'))liveRead('midYear',{}).then(()=>{if(id===at)askLeague(team.franchiseId,'midYear',args,fill);});};   // the team's own answer first: a league server that has none is asked once, not twice
 const redraw=()=>{const on=out.contains(document.activeElement)?document.activeElement.textContent:null;draw();if(on)[...out.querySelectorAll('button')].find(b=>b.textContent===on)?.focus({preventScroll:true});};
 draw();ask();
 return block('What you can do now',h('div',{class:'fo-controls'},field('Player','fo-action-player',rows.map(r=>[r.id,r.name+' · '+positionText(r)]),id,v=>{id=v;onSelect(v);draw();ask();}),h('p',{class:'muted',id:'fo-send-note'},actionNote(team.franchiseId))),out);
}
