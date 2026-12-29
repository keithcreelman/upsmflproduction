// Compare inside Statistics, as approved: up to four players over the period being studied, in four sections. The dot marks the highest figure in a row, which is a fact and not a grade.
// Contract rows are never marked. The same picks are used by Players, the player page and every Statistics table.
import {followState} from '../../core/view_state.js';
import {h} from '../../lib/dom.js';
import {moneyExact,plural} from '../../format/index.js';
import {sectionHref} from '../kit/kit.js';
import {playerIndex,indexForWeeks,playerName} from '../../data/player_index.js';
import {franchiseById} from '../../data/sim_franchises.js';
import {boxTotals,pastIndex,bookSeasons,recentIndex,recordedGuarantee} from '../../data/statistics_model.js';
import {USE,isDefense} from '../../data/statistics_columns.js';
import {halfUpText} from '../../data/half_up.js';
import {comparison,COMPARE_LIMIT} from '../player/parts.js';
import {openPlayerProfile} from '../player/profile.js';
import {PlayerPicker} from '../player/search.js';
import {note} from './parts.js';
import {filters,periodWeeks} from './state.js';
import {controls,spring,help,about,menu,labeled,stateWord,noFigure,freshness} from './ui.js';
import {PeriodMenu,periodTitle} from './period.js';
import {statLine} from './lines.js';
import {typeWords} from '../front_office/deals.js';
const SECTIONS=['Production','Opportunity','Contract','Availability'],view={shown:new Set(SECTIONS),two:false,order:false};
followState('statistics:compare',view);
/** MFL writes a February date for a player it expects to miss the rest of the season. */
const seasonEnd=(when,season)=>new RegExp('^Feb \\d+, '+(season+1)+'$').test(when??'');
export function Compare({snapshot,full,book,franchiseId,redraw}){
 const picks=comparison(franchiseId),ids=picks.ids().filter(id=>full.byId.has(id)),shown=view.two?ids.slice(0,2):ids,past=book&&filters.season!==null&&bookSeasons(book).includes(filters.season)?pastIndex(book,filters.season,full):null,whole=past??full;
 if(!periodWeeks(whole,filters.period))filters.period={kind:'regular'};
 const {from,to}=periodWeeks(whole,filters.period),recent=filters.period.kind==='games',index=recent?recentIndex(whole):indexForWeeks(whole,from,to),weeks=to-from+1,positionOf=id=>full.byId.get(id)?.pos;
 const only=recent?new Map(index.players.map(p=>[p.id,new Set(p.recentWeeks)])):null,box=book?boxTotals(book,index.season,from,to,positionOf,only):null;
 const list=shown.map(id=>({p:full.byId.get(id),line:index.byId.has(id)?statLine(index.byId.get(id)):null,box:box?.byId.get(id)??null})),positions=[...new Set(list.map(r=>r.p.pos))],same=positions.length===1,open=(p,opener)=>openPlayerProfile(p.id,opener,{snapshot,onClose:()=>redraw()});
 const change=(turn,focus)=>()=>{turn();redraw(focus);},setOrder=order=>{picks.clear();order.forEach(id=>picks.add(id));},move=(i,by)=>change(()=>{const o=[...ids],[x]=o.splice(i,1);o.splice(i+by,0,x);setOrder(o);},'stats-compare-order');
 const crumb=h('p',{class:'st-crumb'},h('b',null,'Compare ('+ids.length+' of '+COMPARE_LIMIT+')'),' · opened from ',h('a',{class:'ulink',href:sectionHref('statistics','Player stats')},['Player stats',filters.pos==='all'?'All':filters.pos,periodTitle(index)].join(' · ')),' · the same players stay picked in Players and on the player page');
 const tool=(id,text,on,turn,off=false)=>h('button',{type:'button',class:'ubtn sm',id,'aria-pressed':on===null?null:String(on),disabled:off,on:{click:change(turn,id)}},text);
 const sections=menu(labeled('Sections',SECTIONS.filter(s=>view.shown.has(s)).join(' · ')),h('div',{role:'group','aria-label':'Sections'},SECTIONS.map(s=>h('label',{class:'st-option',for:'stats-section-'+s.toLowerCase()},h('span',null,h('b',null,s)),h('input',{id:'stats-section-'+s.toLowerCase(),type:'checkbox',checked:view.shown.has(s),disabled:view.shown.size===1&&view.shown.has(s),on:{change:e=>{if(e.target.checked)view.shown.add(s);else view.shown.delete(s);redraw('stats-section-'+s.toLowerCase());}}})))));
 sections.querySelector('summary').id='stats-sections';
 const add=ids.length<COMPARE_LIMIT?PlayerPicker({id:'compare-add',label:'Add a player',index:playerIndex(snapshot),exclude:p=>picks.has(p.id),onPick:p=>{picks.add(p.id);redraw('compare-add');}}):null;
 const top=[crumb,controls(PeriodMenu({index,book,change:redraw,byWeek:false}),sections,spring(),tool('stats-compare-two','Two-player focus',view.two,()=>{view.two=!view.two;},ids.length<3&&!view.two),tool('stats-compare-order','Reorder',view.order,()=>{view.order=!view.order;},ids.length<2),tool('stats-compare-clear','Clear',null,()=>{picks.clear();view.two=false;view.order=false;},!ids.length)),add?h('div',{class:'st-add'},add):note('Compare holds '+COMPARE_LIMIT+' players. Remove one to add another.')];
 if(!list.length)return [...top,h('div',{class:'st-box'},h('h2',null,'Nobody picked yet'),h('p',null,'Tick the box beside players in any Statistics table, or add them above. Any positions, up to four.'))];
 // ---- rows. figure: the number a row compares; low: the smallest is the best place
 const dash=why=>noFigure(why),row=(label,figure,show,{mark=false,low=false,sub=null}={})=>{
  const values=list.map(figure),known=values.filter(v=>v!==null&&v!==undefined),best=mark&&same&&known.length>1&&new Set(known).size>1?(low?Math.min(...known):Math.max(...known)):null;
  return h('tr',null,h('th',{scope:'row'},label,sub?h('small',null,sub):null),values.map((v,i)=>{const top=best!==null&&v===best;return h('td',{class:top?'is-top':null},v===null||v===undefined?dash('Not available'):show(v,list[i]),top?h('span',{class:'sr-only'},low?', best place here':', highest here'):null);}));};
 const cells=(label,show,sub=null)=>h('tr',null,h('th',{scope:'row'},label,sub?h('small',null,sub):null),list.map(r=>h('td',null,show(r)))),head=(name,words)=>h('tr',{class:'cp-h'},h('th',{scope:'colgroup',colspan:list.length+1},name,h('small',null,' · '+words)));
 const one=v=>halfUpText(v),at=r=>same?'':r.p.pos,place=k=>r=>r.line?.p[k]?.rank??null,scored=k=>r=>r.line?.games?r.line[k]??null:null,contract=r=>r.p.contract??null,none=t=>h('span',{class:'muted'},t);
 const production=()=>[head('Production','UPS scoring · per MFL score week'),row('Games: MFL score weeks',r=>r.line?.games??null,String),box?row('Games: NFL box scores',r=>r.box?.games??null,String):null,row('Points',r=>r.line?.games?r.line.p.points:null,one,{mark:true}),row('Points per game (÷ MFL score weeks)',r=>r.line?.games?r.line.p.ppg:null,one,{mark:true}),
  recent?null:row('Points per week (÷ '+plural(weeks,'week')+')',r=>r.line?.games?r.line.p.points/weeks:null,one,{mark:true}),cells('Points rank · PPG rank',r=>h('span',null,place('pointsRank')(r)===null?dash('No points rank'):at(r)+place('pointsRank')(r),' · ',place('ppgRank')(r)===null?dash('Below the '+index.ppgMinimum+'-week minimum'):at(r)+place('ppgRank')(r))),
  cells('Top-12 weeks · Top-24 weeks',r=>r.line?.games&&r.line.top12!==null?r.line.top12+' · '+r.line.top24:dash('Not ranked')),row('Median weekly finish',scored('median'),(v,r)=>r.p.pos+Math.round(v),{mark:true,low:true})];
 // receivers and tight ends alone are compared on receiving yards, as approved; with anyone else in the table it is rushing and receiving together
 const catchers=positions.every(p=>['WR','TE'].includes(p)),uses=[...new Map(positions.flatMap(p=>USE[p]??[]).map(c=>[c.key,c])).values()],defenders=positions.some(isDefense);
 const opportunity=()=>[head('Opportunity','NFL box score · figures per game divide by NFL games'),...(box?uses.map(c=>row(({'Tgt/G':'Targets per NFL game','Car/G':'Carries per NFL game','Att/G':'Pass attempts per NFL game','Tgt share':'Target share',Yds:catchers?'Receiving yards':'Rushing and receiving yards',TD:'Rushing and receiving touchdowns',Rec:'Receptions'})[c.label]??c.name,r=>r.box&&(USE[r.p.pos]??[]).some(x=>x.key===c.key)?catchers&&c.key==='u:yds'?r.box.totals.rec_yds??null:c.value(r.box.totals,r.box.games):null,v=>(c.decimals?halfUpText(v,c.decimals):v.toLocaleString('en-US'))+(/%|share/.test(c.label)?'%':''),{mark:c.key!=='u:int'||defenders,sub:c.label==='Tackles'?'solo + assisted':null})):[h('tr',null,h('td',{colspan:list.length+1},'NFL box scores aren’t available here.'))]),
  cells('Snap share',()=>stateWord('review')),cells('Snap-based rank or signal',()=>none('withheld'))];
 const money=k=>r=>{const c=contract(r);return !r.p.franchiseId?none('Not on a UPS roster'):c&&c[k]!=null?moneyExact(c[k]):dash('Not recorded');};
 const contracts=()=>[head('Contract','as recorded in MFL'),cells(full.season+' salary',money('currentSalary')),cells('Years left, including '+full.season,r=>contract(r)?String(r.p.contract.remainingYears):dash('No contract')),cells('Contract type',r=>contract(r)?typeWords(contract(r).contractStatus):dash('No contract')),cells('Total contract value (incl. played years)',money('tcv')),
  cells('Average annual value, as recorded',r=>contract(r)?.aavSegments?.length?r.p.contract.aavSegments.map(v=>moneyExact(v)).join(', '):dash('Not recorded')),cells(list.some(r=>recordedGuarantee(contract(r)))&&list.every(r=>recordedGuarantee(contract(r))?.share!==false)?'Guarantee (75% of total value)':'Guarantee, as recorded',r=>{const g=recordedGuarantee(contract(r));return !r.p.franchiseId?none('Not on a UPS roster'):g?moneyExact(g.amount):dash('Not recorded');}),cells('Cost to release',()=>none('Front Office’s cut preview only'))];
 const availability=()=>[head('Availability','MFL injury report'+(snapshot.injuries?.snapshotDate?'':' isn’t available here')),cells('MFL injury report',r=>{const i=r.p.injury;return i?h('span',{class:'dr-from'},h('span',null,[i.status,i.detail].filter(Boolean).join(' · ')),i.expectedReturn?h('small',null,(seasonEnd(i.expectedReturn,full.season)?'Through season end · ':'')+'MFL estimate · MFL date '+i.expectedReturn):null):r.p.injuryRead?none('none listed'):dash('Not available');})];
 const body={Production:production,Opportunity:opportunity,Contract:contracts,Availability:availability};
 const table=h('div',{class:'dt-scroll cp-scroll',role:'region',tabindex:'0','aria-label':'Player comparison'},h('table',{class:'cp-table n'+list.length},h('caption',{class:'sr-only'},'Player comparison, '+periodTitle(index)),h('thead',null,h('tr',null,h('td',null,h('span',{class:'sr-only'},'Measure')),list.map(({p},i)=>h('th',{scope:'col'},h('button',{type:'button',class:'ubtn fo-player','data-player':p.id,on:{click:e=>open(p,e.currentTarget)}},playerName(p)),h('small',null,[p.pos,p.team??'No NFL team',p.franchiseId?franchiseById(p.franchiseId).name:'not on a UPS roster'].join(' · ')),
   h('span',{class:'cp-tools'},view.order?[h('button',{type:'button',class:'ubtn sm','aria-label':'Move '+playerName(p)+' left',disabled:i===0,on:{click:move(i,-1)}},'←'),h('button',{type:'button',class:'ubtn sm','aria-label':'Move '+playerName(p)+' right',disabled:i===list.length-1,on:{click:move(i,1)}},'→')]:null,h('button',{type:'button',class:'ubtn sm','aria-label':'Remove '+playerName(p),on:{click:change(()=>picks.remove(p.id),'stats-period')}},'×')))))),SECTIONS.filter(s=>view.shown.has(s)).map(s=>h('tbody',null,body[s]().filter(Boolean)))));
 return [...top,table,about(h('span',{class:'cp-key'},h('i',{'aria-hidden':'true'}),same?'A dot marks the highest value in a row, or the best place. It is a fact, not a grade':'These players are at different positions, so no row is marked'),'Contract rows are never marked',view.two?'Showing the first two of '+ids.length:null,
  help('Definitions',[['MFL score weeks and NFL games','A week with an MFL score counts for points. A week with an NFL box score counts for football figures. They can differ.'],['Points per week','Points divided by every week in the period, played or not.'],['Contract','As MFL has it today, whatever period is chosen. The average is the recorded one and isn’t worked out again.'],['Through season end','MFL gives a February date for a player it doesn’t expect back this season. It is MFL’s estimate, not a medical report.']])),
  past?note('Teams and contracts are today’s; production and opportunity are '+index.season+'.'):null,freshness(full,book)].filter(Boolean);
}
