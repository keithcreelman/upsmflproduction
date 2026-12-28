// Extend: one or two more years at the league's price, or two with the money moved between them.
import {h} from '../../lib/dom.js';
import {Segmented} from '../controls/controls.js';
import {extensionPrice,loadedPrice,leagueExtension} from '../../data/cap_team.js';
import {positionText} from '../../data/player_index.js';
import {priceNote} from '../../data/league_answers.js';
import {askLeague} from '../kit/act.js';
import {loadedLeast} from '../../data/cap_extension.js';
import {moneyExact} from '../../format/index.js';
import {money,field,block,facts} from './parts.js';
import {kindOpen} from '../../data/cap_season.js';
import {salaryBox,Checks,loadedCheck,RoomTable,Buttons,planOf,kept} from './deals.js';
const SHAPES=[{id:'1',label:'One year'},{id:'2',label:'Two years, even'},{id:'loaded',label:'Two years, loaded'}];
export function ExtendView(team,{selected,onSelect}){
 const find=r=>r.actions.find(a=>a.key==='extend'||a.key==='extendLater'),list=team.rows.filter(find).sort((a,b)=>a.name.localeCompare(b.name));
 if(!list.length)return [block('Extend',h('p',{class:'muted'},'Nobody on this roster can be extended for '+team.off.season+'.'))];
 const shapeKept=kept(['extend',team.franchiseId].join(),team.season);let row=list.find(r=>r.id===selected)??list[0],shape=shapeKept.get()??'1',first=null;
 const box=h('div',{class:'fo-controls fo-years'}),out=h('div',{class:'fo-whatif',role:'region','aria-label':'What changes'}),when=h('p',{class:'muted'});
 const show=()=>{
  const a=find(row),shut=a.state==='closed',even=extensionPrice(row,shape==='1'?1:2,team.season),p=shape!=='loaded'||!even.ok?even:first===null?{ok:false,reason:'Enter the first added year.'}:loadedPrice(row,first,team.season);
  const move={id:row.id,kind:'extend',years:shape==='1'?1:2,...(shape==='loaded'?{first}:{})},plan=planOf(team,p.ok?[move]:[]),added=p.ok?p.added??Array(p.years).fill(p.next):[],loaded=p.loaded&&loadedCheck(plan);
  when.textContent=shut?'Not open now. '+a.detail:(a.state==='now'?'Open now: ':'Opens later: ')+a.when+'.'+(a.because?' '+a.because:'');
  // Until MFL opens the season he'd be in his last year, the league has no price for him; the review says so.
  const forSeason=a.key==='extendLater'?team.season+1:undefined;
  out.replaceChildren(...[p.ok?null:Checks([[false,p.reason]],'fo-extend-checks'),
   p.ok?facts([...added.map((v,i)=>[String(p.from+i),money(v)]),['How it is priced',h('span',null,money(p.average),' average annual value, plus ',money(p.raise))],['Total with '+(p.from-1),money(p.tcv)],['Guaranteed',money(p.guaranteed)],p.loaded?['Contract',p.loaded==='FL'?'Front-loaded':'Back-loaded','More money '+(p.loaded==='FL'?'early.':'late.')]:null]):null,
   p.ok&&p.league?h('p',{class:'muted cap'},priceNote(p.next,p.own,' a year')):null,
   p.ok?Checks([shape==='loaded'?[true,'The two years add up to '+moneyExact(p.next*2)+', and each is at least '+moneyExact(loadedLeast(p))+'.']:null,loaded||null].filter(Boolean),'fo-extend-checks'):null,
   p.ok?RoomTable(plan):null,
   ...Buttons(team,{label:'Review extension',id:'extension',open:a.state==='now'||(a.key==='extend'?false:kindOpen(team.off,'extension')),later:a.key==='extend'?'It can be reviewed once his window opens.':null,args:{playerId:row.id,years:move.years,...(shape==='loaded'?{nextSeason:first}:{}),...(forSeason?{forSeason}:{})},move,ready:!shut&&p.ok&&(!loaded||loaded[0]!==false),estimate:p.ok&&{title:'Extend '+row.name,confirm:'Extend him',lines:[...added.map((v,i)=>(p.from+i)+': '+moneyExact(v)),'Total '+moneyExact(p.tcv)+', guaranteed '+moneyExact(p.guaranteed),...(loaded?[loaded[1]]:[])]}})].filter(Boolean));
 };
 // the league prices only what is open in MFL's own season
 const ask=()=>{const at=row,a=find(row);if(a.key==='extend'&&a.state!=='later')askLeague(team.franchiseId,'extensionTerms',{playerId:row.id},()=>{if(row===at)show();});};
 const draw=()=>{
  const even=extensionPrice(row,2,team.season);const mine=kept(['extend',team.franchiseId,row.id].join(),[team.season,row.contract?.currentSalary,row.contract?.remainingYears]);first=shape==='loaded'&&even.ok?mine.get()??loadedLeast(even):null;
  box.replaceChildren(...(shape==='loaded'&&even.ok?[salaryBox('fo-first-added','First added year, '+even.from,first,x=>{first=x;mine.set(x);show();},'fo-extend-checks')]:[]));
  show();ask();
 };
 draw();
 return [block('Extend a contract',when,h('div',{class:'fo-controls'},field('Player','fo-extend-player',list.map(r=>[r.id,r.name+' · '+positionText(r)]),row.id,v=>{row=list.find(r=>r.id===v);onSelect(v);draw();}),
  Segmented({name:'fo-extend-shape',label:'Length and shape',options:SHAPES,value:shape,onChange:v=>{shape=v;shapeKept.set(v);draw();}})),box,out)];
}
